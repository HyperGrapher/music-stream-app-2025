import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { now as clockNow } from "@/server/clock";
import { collectionDtoSelect, toCollectionDto } from "@/server/modules/collections/dto";
import { likedByMeSelect, toTrackDto, trackDtoSelect, userAvatarUrl } from "@/server/modules/tracks/dto";
import { publicCollectionWhere, publicTrackWhere } from "@/server/modules/visibility";

export const POSTS_WINDOW_DAYS = 7;
/** Items shown per artist: everything from the window (capped), or the latest few when nothing is recent. */
const RECENT_CAP = 20;
const FALLBACK_CAP = 3;
/** At most this many artists in the viewer (a sanity bound; people rarely follow this many active posters). */
const VIEWER_ARTIST_CAP = 50;
/** Below this many recent artists, that many older ones are added to the list. */
const MIN_LISTED = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

const authorSelect = { id: true, name: true, username: true, image: true, avatarAsset: { select: { id: true, publicUrl: true, imageWidths: true } } } as const;

/**
 * "New tracks": what the people you follow posted or reposted, grouped by artist. Two reads:
 * - `listPostArtists`: only avatar, name and whether they posted in the last 7 days, paged (the sidebar slider).
 * - `viewerPosts`: the full-screen viewer; the same artists, each with their posts (all of the last 7 days, or the
 *   latest 3 for those with nothing recent).
 */
type TrackDto = ReturnType<typeof toTrackDto>;
export type PostItem = { id: string; at: Date; verb: "posted" | "reposted" } & (
  | { kind: "track"; track: TrackDto; collection: null }
  | { kind: "collection"; track: TrackDto; collection: ReturnType<typeof toCollectionDto> & { likedByMe: boolean; repostedByMe: boolean } }
);

/** Followed artists with something showable, newest activity first (one grouped query). */
async function activeGroups(db: PrismaClient, viewerId: string, now: Date) {
  const where: Prisma.ActivityWhereInput = {
    type: { in: ["TRACK_POSTED", "TRACK_REPOSTED", "COLLECTION_POSTED", "COLLECTION_REPOSTED"] },
    actor: { status: "ACTIVE", followers: { some: { followerId: viewerId } }, blockedBy: { none: { blockerId: viewerId } }, blocking: { none: { blockedId: viewerId } } },
    // DB-06: bounded window (see FEED_WINDOW_DAYS).
    createdAt: { gte: new Date(now.getTime() - 90 * DAY_MS), lte: now },
    OR: [{ track: publicTrackWhere(now) }, { collection: publicCollectionWhere() }],
  };
  const groups = await db.activity.groupBy({ by: ["actorId"], where, _max: { createdAt: true }, orderBy: [{ _max: { createdAt: "desc" } }, { actorId: "asc" }] });
  const since = new Date(now.getTime() - POSTS_WINDOW_DAYS * DAY_MS);
  const all = groups.map((g) => ({ actorId: g.actorId, recent: (g._max.createdAt ?? new Date(0)) >= since }));
  // One list for the sidebar and the viewer: everyone who posted in the last 7 days; when that is fewer than 10, the
  // 10 most recent others follow, so neither is ever empty (and both always show the same people in the same order).
  const recent = all.filter((g) => g.recent).slice(0, VIEWER_ARTIST_CAP);
  const listed = recent.length >= MIN_LISTED ? recent : [...recent, ...all.filter((g) => !g.recent).slice(0, MIN_LISTED)];
  return { where, since, groups: listed };
}

/** The sidebar slider: avatar and name only, `limit` artists per page, paged by `offset`. */
export async function listPostArtists(
  db: PrismaClient,
  viewerId: string,
  { offset = 0, limit = 10, now = clockNow() }: { offset?: number; limit?: number; now?: Date } = {},
) {
  const { groups } = await activeGroups(db, viewerId, now);
  const page = groups.slice(offset, offset + limit);
  const nextOffset = offset + limit < groups.length ? offset + limit : null;
  if (page.length === 0) return { artists: [], nextOffset: null as number | null };
  const users = await db.user.findMany({ where: { id: { in: page.map((g) => g.actorId) } }, select: authorSelect });
  const byId = new Map(users.map((u) => [u.id, u]));
  return {
    nextOffset,
    artists: page.flatMap((g) => {
      const u = byId.get(g.actorId);
      return u ? [{ id: u.id, name: u.name, username: u.username, image: userAvatarUrl(u), recent: g.recent }] : [];
    }),
  };
}

/** The viewer's data: exactly the artists the sidebar lists (see `activeGroups`), each with their posts. */
export async function viewerPosts(db: PrismaClient, viewerId: string, { now = clockNow() }: { now?: Date } = {}) {
  const { where, since, groups } = await activeGroups(db, viewerId, now);
  return { artists: await postsFor(db, viewerId, groups, { where, since, now }) };
}

async function postsFor(
  db: PrismaClient,
  viewerId: string,
  page: { actorId: string; recent: boolean }[],
  { where: base, since, now }: { where: Prisma.ActivityWhereInput; since: Date; now: Date },
) {
  if (page.length === 0) return [];
  const artists = await Promise.all(
    page.map(async (group) => {
      const recent = group.recent;
      const cap = recent ? RECENT_CAP : FALLBACK_CAP;
      const rows = await db.activity.findMany({
        where: { ...base, actorId: group.actorId, ...(recent ? { createdAt: { gte: since, lte: now } } : {}) },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        take: cap * 3,
        select: {
          id: true, type: true, createdAt: true,
          actor: { select: authorSelect },
          track: { select: { ...trackDtoSelect, ...likedByMeSelect(viewerId) } },
          collection: { select: collectionDtoSelect },
        },
      });
      // The same target posted and reposted counts once (the newest entry wins).
      const seen = new Set<string>();
      const unique = rows.filter((row) => {
        const key = row.track ? `t:${row.track.id}` : `c:${row.collection?.id}`;
        return seen.has(key) ? false : (seen.add(key), true);
      }).slice(0, cap);
      return { actor: rows[0]!.actor, recent, rows: unique };
    }),
  );

  // Collections play their first public track; also whether the viewer liked / reposted each.
  const collectionIds = artists.flatMap((a) => a.rows.flatMap((r) => (r.collection ? [r.collection.id] : [])));
  const [firsts, likes, reposts] = collectionIds.length
    ? await Promise.all([
        db.collectionTrack.findMany({
          where: { collectionId: { in: collectionIds }, track: publicTrackWhere(now) },
          orderBy: [{ position: "asc" }],
          select: { collectionId: true, track: { select: { ...trackDtoSelect, ...likedByMeSelect(viewerId) } } },
        }),
        db.collectionLike.findMany({ where: { userId: viewerId, collectionId: { in: collectionIds } }, select: { collectionId: true } }),
        db.collectionRepost.findMany({ where: { userId: viewerId, collectionId: { in: collectionIds } }, select: { collectionId: true } }),
      ])
    : [[], [], []];
  const firstOf = new Map<string, (typeof firsts)[number]["track"]>();
  for (const row of firsts) if (!firstOf.has(row.collectionId)) firstOf.set(row.collectionId, row.track);
  const likedSet = new Set(likes.map((l) => l.collectionId));
  const repostedSet = new Set(reposts.map((r) => r.collectionId));

  return (
    artists.map(({ actor, recent, rows }) => ({
      id: actor.id,
      name: actor.name,
      username: actor.username,
      image: userAvatarUrl(actor),
      recent,
      items: rows.flatMap((row): PostItem[] => {
        const verb = row.type === "TRACK_REPOSTED" || row.type === "COLLECTION_REPOSTED" ? ("reposted" as const) : ("posted" as const);
        if (row.track) return [{ id: row.id, at: row.createdAt, verb, kind: "track" as const, track: toTrackDto(row.track, { viewerId }), collection: null }];
        if (!row.collection) return [];
        const first = firstOf.get(row.collection.id);
        if (!first) return []; // nothing playable in it
        return [{
          id: row.id, at: row.createdAt, verb, kind: "collection" as const, track: toTrackDto(first, { viewerId }),
          collection: { ...toCollectionDto(row.collection), likedByMe: likedSet.has(row.collection.id), repostedByMe: repostedSet.has(row.collection.id) },
        }];
      }),
    })).filter((artist) => artist.items.length > 0)
  );
}
