import type { S3Client } from "@aws-sdk/client-s3";

import type { PrismaClient } from "@/generated/prisma/client";
import { imageObjectKeys } from "@/lib/artwork";
import { now as clockNow } from "@/server/clock";
import { purgeDeletedAccounts } from "@/server/modules/accounts/deletion";
import { pruneEmailBodies, type sendEmail } from "@/server/modules/email";
import { sendDailyDigests } from "@/server/modules/notifications/email";
import { recountPublicTracks } from "@/server/modules/publishing/fields";
import { pruneAnalytics } from "@/server/modules/analytics";
import { pruneRateLimitBuckets } from "@/server/modules/rate-limit";
import { drainStorageDeletions, enqueueStorageDeletion } from "@/server/modules/storage/deletion";
import { waveformStorageKey } from "@/server/modules/tracks/analysis";

const DAY_MS = 86_400_000;

/**
 * Unattached uploads past `expiresAt` (24 h): claim them (PENDING/READY/FAILED -> DELETING, so a
 * concurrent publish cannot win), queue their objects for deletion and drop the rows. Waveforms
 * generated for an audio asset go with it.
 */
export async function expireUnattachedAssets(db: PrismaClient, at: Date, limit = 200) {
  const expired = await db.mediaAsset.findMany({
    where: { status: { in: ["PENDING", "READY", "FAILED"] }, expiresAt: { lt: at } },
    take: limit,
  });
  let removed = 0;
  for (const asset of expired) {
    const claimed = await db.mediaAsset.updateMany({
      where: { id: asset.id, status: { in: ["PENDING", "READY", "FAILED"] } },
      data: { status: "DELETING" },
    });
    if (claimed.count !== 1) continue;
    await removeAssetRows(db, [asset.id]);
    removed++;
  }
  return removed;
}

/**
 * Deletes asset rows and queues every object behind them (all image renditions, the waveform of an
 * audio asset) in one transaction. Callers must have claimed the rows (status DELETING) first.
 */
export async function removeAssetRows(db: PrismaClient, assetIds: string[]) {
  await db.$transaction(async (tx) => {
    const assets = await tx.mediaAsset.findMany({
      where: { id: { in: assetIds } },
      include: { audioAnalysis: { include: { overviewWaveformAsset: true } } },
    });
    for (const asset of assets) {
      const keys = asset.kind === "IMAGE" ? imageObjectKeys(asset) : [asset.storageKey];
      await enqueueStorageDeletion(tx, asset.bucket, keys);
      const waveform = asset.audioAnalysis?.overviewWaveformAsset;
      if (waveform) {
        await enqueueStorageDeletion(tx, waveform.bucket, [waveform.storageKey]);
        await tx.mediaAsset.deleteMany({ where: { id: waveform.id } });
      } else if (asset.kind === "AUDIO") {
        // Waveform written before the analysis row existed (publish failed midway).
        await enqueueStorageDeletion(tx, asset.bucket, [waveformStorageKey(asset.ownerId, asset.id)]);
      }
    }
    await tx.mediaAsset.deleteMany({ where: { id: { in: assetIds } } });
  });
}

export interface DailyReport {
  expiredAssets: number;
  storage: { deleted: number; failed: number; remaining: number };
  rateLimitBuckets: number;
  /** Digest emails sent (-1 when the step failed). */
  digests: number;
  emailBodies: number;
  playEvents: number;
  /** Creators whose public track count was refreshed because a scheduled track went live (-1 when the step failed). */
  scheduledRecounts: number;
  usernameRedirects: number;
  accounts: { purged: number; removed: number };
  analytics: { ipsCleared: number; pageViewsDeleted: number };
}

/** Vercel's `maxDuration` for the cron route is 60 s; everything shares one deadline inside that. */
export const CRON_BUDGET_MS = 50_000;
const PLAY_EVENT_BATCH = 5000;

/** Deletes old play events in batches until none are left or the deadline passes. */
async function prunePlayEvents(db: PrismaClient, cutoff: Date, deadline: number) {
  let total = 0;
  while (Date.now() < deadline) {
    const count = await db.$executeRaw`DELETE FROM "play_event" WHERE "id" IN (SELECT "id" FROM "play_event" WHERE "createdAt" < ${cutoff} LIMIT ${PLAY_EVENT_BATCH})`;
    total += count;
    if (count < PLAY_EVENT_BATCH) break;
  }
  return total;
}

/** BUG-07: scheduling is decided at read time, so the stored counter of creators whose track just went live is refreshed here. */
async function recountScheduledCreators(db: PrismaClient, at: Date) {
  const rows = await db.track.findMany({
    where: { visibility: "SCHEDULED", moderationState: "VISIBLE", publishAt: { lte: at, gt: new Date(at.getTime() - 2 * DAY_MS) } },
    distinct: ["creatorId"],
    select: { creatorId: true },
    take: 1000,
  });
  for (const { creatorId } of rows) await db.$transaction((tx) => recountPublicTracks(tx, creatorId, at));
  return rows.length;
}

/**
 * The one daily cron job (Vercel Hobby runs crons at most once per day, so nothing time-critical
 * lives here). Every task is idempotent and bounded (PRD BG-1). OPS-01: the cheap retention steps run first (the
 * privacy promises: IPs cleared, buckets and old bodies removed), each step is isolated so one failure does not skip
 * the rest, all steps share one deadline, and the slow, open-ended work (emails) runs last.
 */
export async function runDailyHousekeeping(
  db: PrismaClient,
  r2: Pick<S3Client, "send">,
  at: Date = clockNow(),
  options: { deadline?: number; sendEmail?: typeof sendEmail } = {},
): Promise<DailyReport> {
  const deadline = options.deadline ?? Date.now() + CRON_BUDGET_MS;
  const step = async <T>(name: string, fn: () => Promise<T>, failed: T): Promise<T> => {
    try {
      return await fn();
    } catch (error) {
      console.error(`[cron:daily] ${name} failed`, error);
      return failed;
    }
  };
  const analytics = await step("analytics", () => pruneAnalytics(db, at), { ipsCleared: -1, pageViewsDeleted: -1 });
  const rateLimitBuckets = await step("rate-limit", () => pruneRateLimitBuckets(db, at), -1);
  const usernameRedirects = await step("redirects", async () => (await db.usernameRedirect.deleteMany({ where: { createdAt: { lt: new Date(at.getTime() - 30 * DAY_MS) } } })).count, -1);
  const emailBodies = await step("email-bodies", () => pruneEmailBodies(db, at), -1);
  const expiredAssets = await step("expired-assets", async () => {
    // SEC-06: sweep until nothing is left or the deadline passes (a fixed 200 a day could never catch up).
    let total = 0;
    for (;;) {
      const removed = await expireUnattachedAssets(db, at);
      total += removed;
      if (removed < 200 || Date.now() >= deadline) return total;
    }
  }, -1);
  // Before draining: purging a deleted account queues its R2 objects.
  const accounts = await step("accounts", () => purgeDeletedAccounts(db, at, { deadline }), { purged: -1, removed: -1 });
  const storage = await step("storage", () => drainStorageDeletions(db, r2, { limit: 200, deadline }), { deleted: -1, failed: -1, remaining: -1 });
  const scheduledRecounts = await step("scheduled-recount", () => recountScheduledCreators(db, at), -1);
  const playEvents = await step("play-events", () => prunePlayEvents(db, new Date(at.getTime() - 396 * DAY_MS), deadline), -1);
  const digests = await step("digests", () => sendDailyDigests(db, at, { deadline, send: options.sendEmail }), -1);
  return { expiredAssets, storage, rateLimitBuckets, digests, emailBodies, playEvents, scheduledRecounts, usernameRedirects, accounts, analytics };
}
