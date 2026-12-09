import type { PrismaClient } from "@/generated/prisma/client";
import { now as clockNow } from "@/server/clock";
import { publishedTrackCondition } from "@/server/modules/visibility";

/**
 * Repairs every denormalised counter from the rows it summarises (PRD 16.4, `pnpm db:recount`),
 * and rebuilds the daily statistics from raw events. Normal code paths keep counters exact by
 * changing them in the same transaction as the rows; this is for seeds and migrations. Play counts
 * are only ever raised (never lowered) because old `play_event` rows are pruned.
 */
export async function recountCounters(db: Pick<PrismaClient, "$executeRawUnsafe">) {
  const at = clockNow(); // the application clock, like every other visibility decision
  for (const sql of COUNTER_STATEMENTS) await (sql.includes("$1") ? db.$executeRawUnsafe(sql, at) : db.$executeRawUnsafe(sql));
}

/** Rows whose counters a bulk delete may have changed (collected before the delete). */
export interface AffectedRows {
  trackIds: string[];
  collectionIds: string[];
  commentIds: string[];
  userIds: string[];
}

/**
 * Recounts likes, reposts, comments, follows and collection totals for the given rows only (account purge).
 * Play counts are never touched here: `play_event` rows are pruned after 13 months, so a recount from them would
 * shrink all-time totals. Ids are matched with `= ANY(...)`, so the statements only lock the affected rows.
 */
export async function recountRows(db: Pick<PrismaClient, "$executeRaw">, rows: AffectedRows) {
  const { trackIds, collectionIds, commentIds, userIds } = rows;
  if (trackIds.length)
    await db.$executeRaw`UPDATE "track" t SET
       "likeCount" = (SELECT count(*) FROM "track_like" x WHERE x."trackId" = t."id"),
       "repostCount" = (SELECT count(*) FROM "track_repost" x WHERE x."trackId" = t."id"),
       "commentCount" = (SELECT count(*) FROM "comment" x WHERE x."trackId" = t."id")
       WHERE t."id" = ANY(${trackIds}::text[])`;
  if (collectionIds.length)
    await db.$executeRaw`UPDATE "collection" c SET
       "likeCount" = (SELECT count(*) FROM "collection_like" x WHERE x."collectionId" = c."id"),
       "repostCount" = (SELECT count(*) FROM "collection_repost" x WHERE x."collectionId" = c."id"),
       "trackCount" = (SELECT count(*) FROM "collection_track" x WHERE x."collectionId" = c."id"),
       "durationMs" = COALESCE((SELECT sum(t."durationMs") FROM "collection_track" x JOIN "track" t ON t."id" = x."trackId" WHERE x."collectionId" = c."id"), 0)
       WHERE c."id" = ANY(${collectionIds}::text[])`;
  if (commentIds.length)
    await db.$executeRaw`UPDATE "comment" c SET "likeCount" = (SELECT count(*) FROM "comment_like" x WHERE x."commentId" = c."id")
       WHERE c."id" = ANY(${commentIds}::text[])`;
  if (userIds.length)
    await db.$executeRaw`UPDATE "user" u SET
       "followerCount" = (SELECT count(*) FROM "follow" x WHERE x."followingId" = u."id"),
       "followingCount" = (SELECT count(*) FROM "follow" x WHERE x."followerId" = u."id")
       WHERE u."id" = ANY(${userIds}::text[])`;
}

export async function rebuildDailyStats(db: Pick<PrismaClient, "$executeRawUnsafe">) {
  for (const sql of DAILY_STAT_STATEMENTS) await db.$executeRawUnsafe(sql);
}

export async function recountAll(db: Pick<PrismaClient, "$executeRawUnsafe">) {
  await recountCounters(db);
  await rebuildDailyStats(db);
}

const COUNTER_STATEMENTS = [
    `UPDATE "track" t SET
       "likeCount" = (SELECT count(*) FROM "track_like" x WHERE x."trackId" = t."id"),
       "repostCount" = (SELECT count(*) FROM "track_repost" x WHERE x."trackId" = t."id"),
       "commentCount" = (SELECT count(*) FROM "comment" x WHERE x."trackId" = t."id"),
       "playCount" = GREATEST(t."playCount", (SELECT count(*) FROM "play_event" x WHERE x."trackId" = t."id" AND x."counted"))`,
    `UPDATE "collection" c SET
       "likeCount" = (SELECT count(*) FROM "collection_like" x WHERE x."collectionId" = c."id"),
       "repostCount" = (SELECT count(*) FROM "collection_repost" x WHERE x."collectionId" = c."id"),
       "playCount" = GREATEST(c."playCount", (SELECT count(*) FROM "play_event" x WHERE x."collectionId" = c."id" AND x."counted")),
       "trackCount" = (SELECT count(*) FROM "collection_track" x WHERE x."collectionId" = c."id"),
       "durationMs" = COALESCE((SELECT sum(t."durationMs") FROM "collection_track" x JOIN "track" t ON t."id" = x."trackId" WHERE x."collectionId" = c."id"), 0)`,
    `UPDATE "comment" c SET "likeCount" = (SELECT count(*) FROM "comment_like" x WHERE x."commentId" = c."id")`,
    `UPDATE "user" u SET
       "followerCount" = (SELECT count(*) FROM "follow" x WHERE x."followingId" = u."id"),
       "followingCount" = (SELECT count(*) FROM "follow" x WHERE x."followerId" = u."id"),
       "publicTrackCount" = (SELECT count(*) FROM "track" t WHERE t."creatorId" = u."id" AND ${publishedTrackCondition("$1")})`,
];

const DAILY_STAT_STATEMENTS = [
    // Daily statistics: rebuilt from the events and rows they summarise.
    `DELETE FROM "track_daily_stat"`,
    `INSERT INTO "track_daily_stat" ("trackId", "day", "plays", "likes", "reposts", "comments", "downloads")
     SELECT "trackId", "day", sum("plays")::int, sum("likes")::int, sum("reposts")::int, sum("comments")::int, 0 FROM (
       SELECT "trackId", ("createdAt" AT TIME ZONE 'UTC')::date AS "day", 1 AS "plays", 0 AS "likes", 0 AS "reposts", 0 AS "comments" FROM "play_event" WHERE "counted"
       UNION ALL SELECT "trackId", ("createdAt" AT TIME ZONE 'UTC')::date, 0, 1, 0, 0 FROM "track_like"
       UNION ALL SELECT "trackId", ("createdAt" AT TIME ZONE 'UTC')::date, 0, 0, 1, 0 FROM "track_repost"
       UNION ALL SELECT "trackId", ("createdAt" AT TIME ZONE 'UTC')::date, 0, 0, 0, 1 FROM "comment"
     ) events GROUP BY "trackId", "day"`,
    `DELETE FROM "user_daily_stat"`,
    `INSERT INTO "user_daily_stat" ("userId", "day", "newFollowers", "lostFollowers")
     SELECT "followingId", ("createdAt" AT TIME ZONE 'UTC')::date, count(*)::int, 0 FROM "follow" GROUP BY 1, 2`,
];
