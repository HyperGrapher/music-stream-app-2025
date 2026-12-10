import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { now as clockNow } from "@/server/clock";
import { likedByMeSelect, toTrackDto, trackDtoSelect } from "@/server/modules/tracks/dto";
import { accessibleTrackSql, accessibleTrackWhere, collectionAccess, collectionAccessSelect } from "@/server/modules/visibility";

export const PREVIEW_TRACKS = 5;

/**
 * What a playlist/album row in a listing needs beyond the card: its first five tracks (the ones the viewer may see,
 * in order) and whether the viewer liked / reposted it. One small query per collection, run in parallel.
 */
export async function attachPreviews<T extends { id: string }>(db: PrismaClient, viewerId: string | null, items: T[], now: Date = clockNow()) {
  if (items.length === 0) return [] as (T & CollectionPreview)[];
  const ids = items.map((item) => item.id);
  // DB-05: one ranked query for the first tracks of every collection, one query for the track rows, two for likes/reposts
  // (the old version ran about eight queries per collection, all at once, against a small connection pool).
  const [ranked, likes, reposts] = await Promise.all([
    db.$queryRaw<{ collectionId: string; trackId: string }[]>(Prisma.sql`
      SELECT "collectionId", "trackId" FROM (
        SELECT ct."collectionId", ct."trackId", ct."position",
               row_number() OVER (PARTITION BY ct."collectionId" ORDER BY ct."position") AS rn
        FROM "collection_track" ct
        JOIN "track" t ON t."id" = ct."trackId"
        JOIN "user" u ON u."id" = t."creatorId"
        WHERE ct."collectionId" = ANY(${ids}::text[]) AND ${accessibleTrackSql(viewerId, now)}
      ) x WHERE rn <= ${PREVIEW_TRACKS}
      ORDER BY "collectionId", "position"`),
    viewerId ? db.collectionLike.findMany({ where: { userId: viewerId, collectionId: { in: ids } }, select: { collectionId: true } }) : [],
    viewerId ? db.collectionRepost.findMany({ where: { userId: viewerId, collectionId: { in: ids } }, select: { collectionId: true } }) : [],
  ]);
  const rows = ranked.length
    ? await db.track.findMany({ where: { id: { in: [...new Set(ranked.map((r) => r.trackId))] } }, select: { ...trackDtoSelect, ...likedByMeSelect(viewerId) } })
    : [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  const tracksOf = new Map<string, ReturnType<typeof toTrackDto>[]>();
  for (const { collectionId, trackId } of ranked) {
    const row = byId.get(trackId);
    if (!row) continue;
    const list = tracksOf.get(collectionId) ?? [];
    list.push(toTrackDto(row, { viewerId }));
    tracksOf.set(collectionId, list);
  }
  const liked = new Set(likes.map((l) => l.collectionId));
  const reposted = new Set(reposts.map((r) => r.collectionId));
  return items.map((item) => ({
    ...item,
    previewTracks: tracksOf.get(item.id) ?? [],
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
export async function playableTracks(db: PrismaClient, viewerId: string | null, collectionId: string, now: Date = clockNow(), secret?: string | null) {
  // SEC-03: a hidden, removed or suspended-owner collection lists nothing (ADR 0002: hidden = missing).
  const collection = await db.collection.findUnique({ where: { id: collectionId }, select: { ...collectionAccessSelect, secretToken: true } });
  const access = collection ? collectionAccess(collection, { viewerId, secret }) : null;
  if (!collection || !access) return [];
  const rows = await db.collectionTrack.findMany({
    // Secret-link holders also get the owner's hidden tracks of that collection (as `collections.byPermalink` does).
    where: { collectionId, track: access === "secret" ? { OR: [accessibleTrackWhere(viewerId, now), { creatorId: collection.ownerId, moderationState: "VISIBLE", creator: { status: "ACTIVE" } }] } : accessibleTrackWhere(viewerId, now) },
    orderBy: { position: "asc" },
    take: 500,
    select: { track: { select: { ...trackDtoSelect, ...likedByMeSelect(viewerId), visibility: true } } },
  });
  return rows.map((row) =>
    toTrackDto(row.track, {
      viewerId,
      // A hidden track reached through the secret link streams with that link too.
      access: access === "secret" && row.track.visibility !== "PUBLIC" && secret ? { secret, collectionId } : undefined,
    }),
  );
}
