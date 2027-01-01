/**
 * Takes everything from before the open music off the site: every account the loader did not make, all its content, and
 * the files behind it. Accounts named in `keep` stay, with their uploads and every file they use.
 *
 * The music is loaded first and the clean-up runs after it, so the site is never empty and a failed load costs nothing.
 */
import type { PrismaClient } from "../../src/generated/prisma/client";
import { imageObjectKeys } from "../../src/lib/artwork";
import { STORAGE_PREFIX } from "./identity";
import { removeFiles, type Storage } from "./media";
import { loaderAccounts, LONG_TRANSACTION, removeAccounts } from "./remove";

/** The folders this app writes to. Anything else in the bucket is reported and left alone. */
const APP_FOLDERS = ["uploads/", "artworks/", "avatars/", "banners/", "waveforms/", "demo/", "random-artwork-images/", STORAGE_PREFIX];
const folderOf = (key: string) => (key.includes("/") ? key.slice(0, key.indexOf("/") + 1) : key);

export interface CleanupAccount {
  id: string;
  username: string;
  name: string;
  isAdmin: boolean;
  tracks: number;
  collections: number;
}
export interface CleanupPlan {
  keep: CleanupAccount[];
  remove: CleanupAccount[];
  /** The new music, which stays. */
  loaded: { tracks: number; collections: number };
  /** Files no remaining account uses, by folder. */
  files: { folder: string; count: number; bytes: number }[];
  /** Folders in the bucket that are not this app's. */
  otherFolders: string[];
}

const toRow = (user: { id: string; username: string; name: string; role: string; _count: { tracks: number; collections: number } }): CleanupAccount => ({
  id: user.id, username: user.username, name: user.name, isAdmin: user.role === "ADMIN", tracks: user._count.tracks, collections: user._count.collections,
});

/** Keys of the files that stay when the accounts `leaving` are gone. */
async function keysInUse(db: PrismaClient, leaving: string[]) {
  const assets = await db.mediaAsset.findMany({
    where: { OR: [{ ownerId: { notIn: leaving } }, ...usedByOthers(leaving)] },
    select: { kind: true, storageKey: true, imageWidths: true, audioAnalysis: { select: { overviewWaveformAsset: { select: { storageKey: true } } } } },
  });
  return new Set(
    assets.flatMap((asset) => {
      const waveform = asset.audioAnalysis?.overviewWaveformAsset?.storageKey;
      return [...(asset.kind === "IMAGE" ? imageObjectKeys(asset) : [asset.storageKey]), ...(waveform ? [waveform] : [])];
    }),
  );
}

async function unusedFiles(db: PrismaClient, storage: Storage, leaving: string[]) {
  const inUse = await keysInUse(db, leaving);
  const all = await storage.list();
  const isOurs = (key: string) => APP_FOLDERS.some((folder) => key.startsWith(folder));
  return { unused: all.filter((file) => isOurs(file.key) && !inUse.has(file.key)), otherFolders: [...new Set(all.filter((file) => !isOurs(file.key)).map((file) => folderOf(file.key)))].sort() };
}

/** Works out what would happen. Reads only. Throws when it would be a mistake to go on. */
export async function planCleanup(db: PrismaClient, storage: Storage, { keep = [] }: { keep?: string[] } = {}): Promise<CleanupPlan> {
  const names = [...new Set(keep.map((name) => name.trim().replace(/^@/, "").toLowerCase()).filter(Boolean))];
  const [tracks, collections] = await Promise.all([db.track.count({ where: { creator: loaderAccounts } }), db.collection.count({ where: { owner: loaderAccounts } })]);
  if (tracks === 0) throw new Error("The new music is not on this site yet, so the clean-up would leave it empty. Run `pnpm music:load` first.");

  const users = await db.user.findMany({
    where: { NOT: loaderAccounts },
    select: { id: true, username: true, name: true, role: true, _count: { select: { tracks: true, collections: true } } },
    orderBy: { createdAt: "asc" },
  });
  const missing = names.filter((name) => !users.some((user) => user.username === name));
  if (missing.length > 0) throw new Error(`No account with the username ${missing.join(", ")}. Nothing was changed.`);
  const remove = users.filter((user) => !names.includes(user.username)).map(toRow);

  const { unused, otherFolders } = await unusedFiles(db, storage, remove.map((account) => account.id));
  const files = new Map<string, { folder: string; count: number; bytes: number }>();
  for (const file of unused) {
    const entry = files.get(folderOf(file.key)) ?? { folder: folderOf(file.key), count: 0, bytes: 0 };
    files.set(entry.folder, { ...entry, count: entry.count + 1, bytes: entry.bytes + file.size });
  }
  return { keep: users.filter((user) => names.includes(user.username)).map(toRow), remove, loaded: { tracks, collections }, files: [...files.values()], otherFolders };
}

const usedByOthers = (leaving: string[]) => [
  { audioTracks: { some: { creatorId: { notIn: leaving } } } },
  { trackArtwork: { some: { creatorId: { notIn: leaving } } } },
  { collectionArtwork: { some: { ownerId: { notIn: leaving } } } },
  { usersAsAvatar: { some: { id: { notIn: leaving } } } },
  { usersAsBanner: { some: { id: { notIn: leaving } } } },
];

/**
 * A kept track can play a file, or show a cover, that belongs to an account that goes (the demo data shared files
 * between accounts). Such files move to the account that uses them, so they survive.
 */
async function handOverSharedFiles(db: PrismaClient, leaving: string[]) {
  const creator = { where: { creatorId: { notIn: leaving } }, select: { creatorId: true }, take: 1 };
  const user = { where: { id: { notIn: leaving } }, select: { id: true }, take: 1 };
  await db.$transaction(async (tx) => {
    const assets = await tx.mediaAsset.findMany({
      where: { ownerId: { in: leaving }, OR: usedByOthers(leaving) },
      select: {
        id: true, audioAnalysis: { select: { overviewWaveformAssetId: true } }, audioTracks: creator, trackArtwork: creator,
        collectionArtwork: { where: { ownerId: { notIn: leaving } }, select: { ownerId: true }, take: 1 }, usersAsAvatar: user, usersAsBanner: user,
      },
    });
    for (const asset of assets) {
      const ownerId = asset.audioTracks[0]?.creatorId ?? asset.trackArtwork[0]?.creatorId ?? asset.collectionArtwork[0]?.ownerId ?? asset.usersAsAvatar[0]?.id ?? asset.usersAsBanner[0]!.id;
      const waveform = asset.audioAnalysis?.overviewWaveformAssetId;
      await tx.mediaAsset.updateMany({ where: { id: { in: waveform ? [asset.id, waveform] : [asset.id] } }, data: { ownerId } });
    }
  }, LONG_TRANSACTION);
}

/** Does what the plan says. Safe to run again when it was interrupted. Returns how many files were deleted. */
export async function runCleanup(db: PrismaClient, storage: Storage, plan: CleanupPlan, log: (line: string) => void = () => undefined) {
  const leaving = plan.remove.map((account) => account.id);
  await handOverSharedFiles(db, leaving);
  await removeAccounts(db, leaving, (done) => done % 10 === 0 && log(`  ${done}/${leaving.length} accounts`));
  // Worked out again from what is left now, so a file somebody started using in the meantime stays.
  const { unused } = await unusedFiles(db, storage, []);
  await removeFiles(storage, unused.map((file) => file.key));
  await db.storageDeletion.deleteMany({ where: { bucket: storage.bucket, key: { in: unused.map((file) => file.key) } } });
  return unused.length;
}
