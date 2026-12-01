import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { now as clockNow } from "@/server/clock";
import { collectionDtoSelect, RELEASE_TYPES, toCollectionDto } from "@/server/modules/collections/dto";
import { attachPreviews } from "@/server/modules/collections/preview";
import { type toTrackDto, userAvatarUrl } from "@/server/modules/tracks/dto";
import { publicCollectionWhere, publicTrackWhere } from "@/server/modules/visibility";

export const ENGAGERS_PAGE = 24;

const userSelect = {
  id: true, name: true, username: true, image: true, plan: true, followerCount: true, publicTrackCount: true,
  avatarAsset: { select: { id: true, publicUrl: true, imageWidths: true } },
} as const satisfies Prisma.UserSelect;

/** The track, if the viewer may see its engagement lists: public now, and either the creator shows stats or the viewer is the creator. */
async function openTrack(db: PrismaClient, trackId: string, viewerId: string | null, now: Date) {
  const track = await db.track.findFirst({ where: { AND: [{ id: trackId }, publicTrackWhere(now)] }, select: { creatorId: true, statsPublic: true } });
  if (!track) return null;
  return { hidden: !track.statsPublic && viewerId !== track.creatorId };
}

/**
 * People who liked or reposted a public track, newest first. Skips people who hide their likes (Settings → Privacy,
 * for likes), suspended accounts and anyone blocked either way with the viewer. `followedByMe` drives the Follow button.
 */
export async function trackEngagers(
  db: PrismaClient,
  { trackId, kind, viewerId, offset = 0, now = clockNow() }: { trackId: string; kind: "likes" | "reposts"; viewerId: string | null; offset?: number; now?: Date },
) {
  const gate = await openTrack(db, trackId, viewerId, now);
  if (!gate || gate.hidden) return { items: [], nextOffset: null as number | null, hidden: gate?.hidden ?? false };
  const userWhere: Prisma.UserWhereInput = {
    status: "ACTIVE",
    ...(kind === "likes" ? { showLikes: true } : {}),
    ...(viewerId ? { blockedBy: { none: { blockerId: viewerId } }, blocking: { none: { blockedId: viewerId } } } : {}),
  };
  const take = ENGAGERS_PAGE + 1;
  const rows =
    kind === "likes"
      ? await db.trackLike.findMany({ where: { trackId, user: userWhere }, orderBy: [{ createdAt: "desc" }, { userId: "asc" }], skip: offset, take, select: { user: { select: userSelect } } })
      : await db.trackRepost.findMany({ where: { trackId, user: userWhere }, orderBy: [{ createdAt: "desc" }, { userId: "asc" }], skip: offset, take, select: { user: { select: userSelect } } });
  const users = rows.slice(0, ENGAGERS_PAGE).map((row) => row.user);
  const mine = viewerId && users.length
    ? new Set((await db.follow.findMany({ where: { followerId: viewerId, followingId: { in: users.map((u) => u.id) } }, select: { followingId: true } })).map((f) => f.followingId))
    : new Set<string>();
  return {
    hidden: false,
    items: users.map((user) => ({ id: user.id, name: user.name, username: user.username, image: userAvatarUrl(user), pro: user.plan === "PRO", followerCount: user.followerCount, trackCount: user.publicTrackCount, followedByMe: mine.has(user.id) })),
    nextOffset: rows.length > ENGAGERS_PAGE ? offset + ENGAGERS_PAGE : null,
  };
}

/** Public albums/EPs/singles and playlists that contain the track. */
const noPreview = <T,>(item: T) => ({ ...item, previewTracks: [] as ReturnType<typeof toTrackDto>[], likedByMe: false, repostedByMe: false });

export async function trackCollections(db: PrismaClient, { trackId, viewerId = null, withPreviews = false, now = clockNow() }: { trackId: string; viewerId?: string | null; withPreviews?: boolean; now?: Date }) {
  const rows = await db.collectionTrack.findMany({
    where: { trackId, track: publicTrackWhere(now), collection: publicCollectionWhere() },
    orderBy: [{ collection: { publishedAt: "desc" } }, { collectionId: "asc" }],
    take: 100,
    select: { collection: { select: collectionDtoSelect } },
  });
  const all = rows.map((row) => ({ ...toCollectionDto(row.collection), ownerName: row.collection.owner.name, ownerUsername: row.collection.owner.username }));
  const albums = all.filter((c) => (RELEASE_TYPES as readonly string[]).includes(c.type));
  const sets = all.filter((c) => c.type === "PLAYLIST");
  if (!withPreviews) return { albums: albums.map(noPreview), sets: sets.map(noPreview) };
  const [a, p] = await Promise.all([attachPreviews(db, viewerId, albums, now), attachPreviews(db, viewerId, sets, now)]);
  return { albums: a, sets: p };
}

/** People who liked or reposted a public collection (same rules as for tracks, minus the per-track stats switch). */
export async function collectionEngagers(
  db: PrismaClient,
  { collectionId, kind, viewerId, offset = 0 }: { collectionId: string; kind: "likes" | "reposts"; viewerId: string | null; offset?: number },
) {
  const open = await db.collection.findFirst({ where: { AND: [{ id: collectionId }, publicCollectionWhere()] }, select: { id: true } });
  if (!open) return { items: [], nextOffset: null as number | null, hidden: false };
  const userWhere: Prisma.UserWhereInput = {
    status: "ACTIVE",
    ...(kind === "likes" ? { showLikes: true } : {}),
    ...(viewerId ? { blockedBy: { none: { blockerId: viewerId } }, blocking: { none: { blockedId: viewerId } } } : {}),
  };
  const take = ENGAGERS_PAGE + 1;
  const rows =
    kind === "likes"
      ? await db.collectionLike.findMany({ where: { collectionId, user: userWhere }, orderBy: [{ createdAt: "desc" }, { userId: "asc" }], skip: offset, take, select: { user: { select: userSelect } } })
      : await db.collectionRepost.findMany({ where: { collectionId, user: userWhere }, orderBy: [{ createdAt: "desc" }, { userId: "asc" }], skip: offset, take, select: { user: { select: userSelect } } });
  const users = rows.slice(0, ENGAGERS_PAGE).map((row) => row.user);
  const mine = viewerId && users.length
    ? new Set((await db.follow.findMany({ where: { followerId: viewerId, followingId: { in: users.map((u) => u.id) } }, select: { followingId: true } })).map((f) => f.followingId))
    : new Set<string>();
  return {
    hidden: false,
    items: users.map((user) => ({ id: user.id, name: user.name, username: user.username, image: userAvatarUrl(user), pro: user.plan === "PRO", followerCount: user.followerCount, trackCount: user.publicTrackCount, followedByMe: mine.has(user.id) })),
    nextOffset: rows.length > ENGAGERS_PAGE ? offset + ENGAGERS_PAGE : null,
  };
}
