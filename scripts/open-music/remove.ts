/** Takes accounts, content and files out again, and puts right the counters of everybody else. */
import type { Prisma, PrismaClient } from "../../src/generated/prisma/client";
import { imageObjectKeys } from "../../src/lib/artwork";
import { markAccountDeleted, purgeAccountContent } from "../../src/server/modules/accounts/deletion";
import { enqueueStorageDeletion } from "../../src/server/modules/storage/deletion";
import { ACCOUNT_DOMAIN, STORAGE_PREFIX } from "./identity";
import { removeFiles, type Storage } from "./media";

export const LONG_TRANSACTION = { timeout: 60_000, maxWait: 20_000 };

/** Accounts this loader made. */
export const loaderAccounts = { email: { endsWith: `.${ACCOUNT_DOMAIN}` } } as const;

export async function countLoaderContent(db: PrismaClient) {
  const [accounts, tracks, collections] = await Promise.all([
    db.user.count({ where: loaderAccounts }),
    db.track.count({ where: { creator: loaderAccounts } }),
    db.collection.count({ where: { owner: loaderAccounts } }),
  ]);
  return { accounts, tracks, collections };
}

/**
 * Uses the app's own account deletion (content, likes, comments, counters, queued files), then drops the account row.
 * Safe to stop and run again. Accounts whose files play in other accounts' tracks go last: a file cannot go while a
 * track uses it.
 */
export async function removeAccounts(db: PrismaClient, ids: string[], onDone: (count: number) => unknown = () => undefined) {
  if (ids.length === 0) return 0;
  const sharing = new Set(
    (
      await db.$queryRaw<{ id: string }[]>`
        SELECT DISTINCT a."ownerId" AS id FROM "media_asset" a JOIN "track" t ON t."audioAssetId" = a."id"
        WHERE a."ownerId" <> t."creatorId" AND a."ownerId" = ANY(${ids}::text[])`
    ).map((row) => row.id),
  );
  const ordered = [...ids.filter((id) => !sharing.has(id)), ...ids.filter((id) => sharing.has(id))];
  for (const [index, id] of ordered.entries()) {
    await markAccountDeleted(db, id);
    await purgeAccountContent(db, id);
    await db.user.delete({ where: { id } });
    onDone(index + 1);
  }
  return ordered.length;
}

export async function removeLoaderContent(db: PrismaClient) {
  const users = await db.user.findMany({ where: loaderAccounts, select: { id: true } });
  return removeAccounts(db, users.map((user) => user.id));
}

/** Drops the stored files of these accounts that no track, cover or profile uses, and queues the objects for deletion. */
export async function queueUnusedFiles(db: PrismaClient, owner: Prisma.UserWhereInput) {
  return db.$transaction(async (tx) => {
    const unused = await tx.mediaAsset.findMany({
      where: {
        owner, status: "ATTACHED",
        audioTracks: { none: {} }, trackArtwork: { none: {} }, collectionArtwork: { none: {} }, usersAsAvatar: { none: {} }, usersAsBanner: { none: {} },
        OR: [{ kind: { not: "WAVEFORM" } }, { overviewWaveformFor: null }, { overviewWaveformFor: { audioAsset: { audioTracks: { none: {} } } } }],
      },
    });
    for (const asset of unused) await enqueueStorageDeletion(tx, asset.bucket, asset.kind === "IMAGE" ? imageObjectKeys(asset) : [asset.storageKey]);
    await tx.mediaAsset.deleteMany({ where: { id: { in: unused.map((asset) => asset.id) } } });
    return unused.length;
  }, LONG_TRANSACTION);
}

/** Deletes the loader's queued files now instead of waiting for the daily clean-up. */
export async function deleteQueuedFiles(db: PrismaClient, storage: Storage) {
  const rows = await db.storageDeletion.findMany({ where: { bucket: storage.bucket, key: { startsWith: STORAGE_PREFIX } } });
  await removeFiles(storage, rows.map((row) => row.key));
  await db.storageDeletion.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } });
  return rows.length;
}
