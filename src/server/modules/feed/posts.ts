import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { now as clockNow } from "@/server/clock";
import { collectionDtoSelect, toCollectionDto } from "@/server/modules/collections/dto";
import { likedByMeSelect, toTrackDto, trackDtoSelect, userAvatarUrl } from "@/server/modules/tracks/dto";
import { publicCollectionWhere, publicTrackWhere } from "@/server/modules/visibility";

export const POSTS_WINDOW_DAYS = 7;
/** Items shown per artist: everything from the window (capped), or the latest few when nothing is recent. */
const RECENT_CAP = 20;
const FALLBACK_CAP = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const authorSelect = { id: true, name: true, username: true, image: true, avatarAsset: { select: { id: true, publicUrl: true, imageWidths: true } } } as const;

/**
 * "New tracks" (Discover sidebar and its full-screen viewer): what the people you follow posted or reposted,
 * grouped by artist. Artists with something in the last 7 days come first (newest first), each with all of it;
 * the others follow with their latest 3 items. `artistLimit` artists per page, paged by `offset`.
 */
type TrackDto = ReturnType<typeof toTrackDto>;
export type PostItem = { id: string; at: Date; verb: "posted" | "reposted" } & (
  | { kind: "track"; track: TrackDto; collection: null }
  | { kind: "collection"; track: TrackDto; collection: ReturnType<typeof toCollectionDto> & { likedByMe: boolean; repostedByMe: boolean } }
);

export async function followedPosts(
  db: PrismaClient,
  viewerId: string,
  { offset = 0, artistLimit = 5, now = clockNow() }: { offset?: number; artistLimit?: number; now?: Date } = {},
) {
  const since = new Date(now.getTime() - POSTS_WINDOW_DAYS * DAY_MS);
  const base: Prisma.ActivityWhereInput = {
    type: { in: ["TRACK_POSTED", "TRACK_REPOSTED", "COLLECTION_POSTED", "COLLECTION_REPOSTED"] },
    actor: { status: "ACTIVE", followers: { some: { followerId: viewerId } }, blockedBy: { none: { blockerId: viewerId } }, blocking: { none: { blockedId: viewerId } } },
    createdAt: { lte: now },
    OR: [{ track: publicTrackWhere(now) }, { collection: publicCollectionWhere() }],
  };

  const groups = await db.activity.groupBy({ by: ["actorId"], where: base, _max: { createdAt: true }, orderBy: [{ _max: { createdAt: "desc" } }, { actorId: "asc" }] });
  const page = groups.slice(offset, offset + artistLimit);
  const nextOffset = offset + artistLimit < groups.length ? offset + artistLimit : null;
  if (page.length === 0) return { artists: [], nextOffset: null as number | null };

  const artists = await Promise.all(
    page.map(async (group) => {
      const recent = (group._max.createdAt ?? new Date(0)) >= since;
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

  return {
    nextOffset,
    artists: artists.map(({ actor, recent, rows }) => ({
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
    })).filter((artist) => artist.items.length > 0),
  };
}
