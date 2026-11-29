import type { PrismaClient } from "@/generated/prisma/client";
import { now as clockNow } from "@/server/clock";
import { likedByMeSelect, toTrackDto, trackDtoSelect } from "@/server/modules/tracks/dto";
import { accessibleTrackWhere } from "@/server/modules/visibility";

export const PREVIEW_TRACKS = 5;

/**
 * What a playlist/album row in a listing needs beyond the card: its first five tracks (the ones the viewer may see,
 * in order) and whether the viewer liked / reposted it. One small query per collection, run in parallel.
 */
export async function attachPreviews<T extends { id: string }>(db: PrismaClient, viewerId: string | null, items: T[], now: Date = clockNow()) {
  if (items.length === 0) return [] as (T & CollectionPreview)[];
  const ids = items.map((item) => item.id);
  const [tracks, likes, reposts] = await Promise.all([
    Promise.all(ids.map((collectionId) => db.collectionTrack.findMany({
      where: { collectionId, track: accessibleTrackWhere(viewerId, now) },
      orderBy: { position: "asc" },
      take: PREVIEW_TRACKS,
      select: { track: { select: { ...trackDtoSelect, ...likedByMeSelect(viewerId) } } },
    }))),
    viewerId ? db.collectionLike.findMany({ where: { userId: viewerId, collectionId: { in: ids } }, select: { collectionId: true } }) : [],
    viewerId ? db.collectionRepost.findMany({ where: { userId: viewerId, collectionId: { in: ids } }, select: { collectionId: true } }) : [],
  ]);
  const liked = new Set(likes.map((l) => l.collectionId));
  const reposted = new Set(reposts.map((r) => r.collectionId));
  return items.map((item, index) => ({
    ...item,
    previewTracks: tracks[index]!.map((row) => toTrackDto(row.track, { viewerId })),
    likedByMe: liked.has(item.id),
    repostedByMe: reposted.has(item.id),
  }));
}

export interface CollectionPreview {
  previewTracks: ReturnType<typeof toTrackDto>[];
  likedByMe: boolean;
  repostedByMe: boolean;
}

/** All tracks the viewer may play in a collection, in order (the full queue behind a listing row). */
export async function playableTracks(db: PrismaClient, viewerId: string | null, collectionId: string, now: Date = clockNow()) {
  const rows = await db.collectionTrack.findMany({
    where: { collectionId, track: accessibleTrackWhere(viewerId, now) },
    orderBy: { position: "asc" },
    take: 500,
    select: { track: { select: { ...trackDtoSelect, ...likedByMeSelect(viewerId) } } },
  });
  return rows.map((row) => toTrackDto(row.track, { viewerId }));
}
