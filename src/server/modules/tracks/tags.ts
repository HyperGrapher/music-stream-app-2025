import type { PrismaClient } from "@/generated/prisma/client";
import { cacheTag, sharedCache } from "@/server/cache";
import { now as clockNow } from "@/server/clock";
import { collectionDtoSelect, toCollectionDto } from "@/server/modules/collections/dto";
import { attachPreviews } from "@/server/modules/collections/preview";
import { likedByMeSelect, toTrackDto, trackDtoSelect } from "@/server/modules/tracks/dto";
import { publicCollectionWhere, publicTrackWhere } from "@/server/modules/visibility";

/** GT-2: public tracks and collections carrying a tag, or the genre with that slug, Popular or Latest. */
export async function byTag(db: PrismaClient, rawTag: string, { sort = "popular", viewerId = null, now = clockNow() }: { sort?: "popular" | "latest"; viewerId?: string | null; now?: Date } = {}) {
  const tag = rawTag.trim().toLowerCase().replace(/^#/, "").slice(0, 40);
  if (!tag) return { tag, tracks: [], collections: [] };
  const match = { OR: [{ tags: { has: tag } }, { genre: tag }] };
  const popular = sort === "popular";
  const trackOrder = popular ? [{ playCount: "desc" as const }, { likeCount: "desc" as const }, { id: "asc" as const }] : [{ publishedAt: "desc" as const }, { id: "asc" as const }];
  const collectionOrder = popular ? [{ playCount: "desc" as const }, { likeCount: "desc" as const }, { id: "asc" as const }] : [{ publishedAt: "desc" as const }, { id: "asc" as const }];
  // CACHE-02: which ids match is the same for every visitor, so it is shared across instances; the rows are read fresh
  // (visibility re-checked, counts current) and the viewer's likes are added outside the cache.
  const ids = await sharedCache(
    ["tag-ids", tag, sort],
    300,
    async () => {
      const [t, c] = await Promise.all([
        db.track.findMany({ where: { AND: [publicTrackWhere(now), match] }, orderBy: trackOrder, take: 48, select: { id: true } }),
        db.collection.findMany({ where: { AND: [publicCollectionWhere(), match] }, orderBy: collectionOrder, take: 12, select: { id: true } }),
      ]);
      return { tracks: t.map((x) => x.id), collections: c.map((x) => x.id) };
    },
    undefined,
    [cacheTag.tag(tag), cacheTag.discover],
  );
  const [tracks, collections] = await Promise.all([
    ids.tracks.length ? db.track.findMany({ where: { AND: [publicTrackWhere(now), { id: { in: ids.tracks } }] }, select: { ...trackDtoSelect, ...likedByMeSelect(viewerId) } }) : [],
    ids.collections.length ? db.collection.findMany({ where: { AND: [publicCollectionWhere(), { id: { in: ids.collections } }] }, select: collectionDtoSelect }) : [],
  ]);
  const inOrder = <T extends { id: string }>(rows: T[], order: string[]) => order.flatMap((id) => rows.filter((row) => row.id === id));
  return {
    tag,
    tracks: inOrder(tracks, ids.tracks).map((t) => toTrackDto(t, { viewerId })),
    collections: await attachPreviews(db, viewerId, inOrder(collections, ids.collections).map((c) => toCollectionDto(c))),
  };
}
