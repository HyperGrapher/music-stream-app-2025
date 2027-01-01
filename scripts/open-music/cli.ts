/**
 * Fills the app with openly licensed music and made-up listeners. Guide: docs/OPEN_MUSIC.md
 *
 *   pnpm music:check                      read the list and say what it holds (no database, no bucket)
 *   pnpm music:load [--prune]             load or update everything
 *   pnpm music:cleanup                    show what would go to leave only the new music (--keep=<username> spares one)
 *   pnpm music:cleanup --yes              delete it
 *   pnpm music:remove --yes               take out everything the loader added
 *
 * `--production` is needed when the database looks like a live one.
 */
import "dotenv/config";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

import { createPrismaClient } from "../../src/server/prisma-client";
import { type CleanupAccount, planCleanup, runCleanup } from "./cleanup";
import { parseMusicList } from "./list";
import { loadOpenMusic } from "./load";
import { audioSource, r2Storage } from "./media";
import { countLoaderContent, deleteQueuedFiles, removeLoaderContent } from "./remove";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    list: { type: "string", default: resolve(import.meta.dirname, "list.json") },
    prune: { type: "boolean", default: false },
    production: { type: "boolean", default: false },
    keep: { type: "string", multiple: true, default: [] },
    yes: { type: "boolean", default: false },
  },
});
const command = positionals[0];
const readList = () => parseMusicList(JSON.parse(readFileSync(values.list, "utf8")));
const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** The database to write to, after saying out loud which one it is. */
function openDatabase() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL (see .env.example)");
  const host = new URL(url).hostname;
  const isLocal = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host) && process.env.VERCEL_ENV !== "production";
  if (!isLocal && !values.production) throw new Error(`The database is on ${host}, which may be the live one. Add --production if that is what you want.`);
  console.log(`Database: ${host}\nBucket:   ${process.env.R2_BUCKET_NAME ?? "(not set)"}\n`);
  return createPrismaClient(url);
}

function check() {
  const list = readList();
  const minutes = Math.round(list.tracks.reduce((sum, t) => sum + (t.durationSeconds ?? 0), 0) / 60);
  console.log(`${plural(list.artists.length, "artist")}, ${plural(list.tracks.length, "song")} (at least ${minutes} min), ${plural(list.releases.length, "release")}.`);
  if (list.unchecked) console.log(`${plural(list.unchecked, "entry", "entries")} left out: license not checked yet.`);
  for (const artist of list.artists) console.log(`  ${artist.name}: ${plural(list.tracks.filter((t) => t.artist === artist.key).length, "song")}`);
}

async function load() {
  const list = readList();
  const storage = r2Storage();
  const db = openDatabase();
  try {
    const report = await loadOpenMusic({ db, storage, list, audio: audioSource(resolve(".cache/open-music")), prune: values.prune, log: console.log });
    console.log(`\nDone: ${plural(report.artists, "artist")}, ${plural(report.tracks, "song")}, ${plural(report.releases, "release")}, ${plural(report.listeners, "listener")}, ${plural(report.playlists, "playlist")}.`);
    const { tracks, releases, artists } = report.leftOver;
    if (tracks + releases + artists > 0) console.log(`No longer in the list but still on the site: ${plural(tracks, "song")}, ${plural(releases, "release")}, ${plural(artists, "artist")}. Run again with --prune to take them out.`);
    if (report.failed.length > 0) {
      console.log(`\nNot loaded (run again to retry):\n${report.failed.map((f) => `  ${f.key}: ${f.reason}`).join("\n")}`);
      process.exitCode = 1;
    }
  } finally {
    await db.$disconnect();
  }
}

async function cleanup() {
  const db = openDatabase();
  try {
    const storage = r2Storage();
    const plan = await planCleanup(db, storage, { keep: values.keep.flatMap((name) => name.split(",")) });
    const uploads = (tracks: number, collections: number) => `${plural(tracks, "track")}, ${plural(collections, "release or playlist", "releases and playlists")}`;
    const show = (accounts: CleanupAccount[]) => accounts.map((a) => `  /${a.username} (${a.name})${a.isAdmin ? ", admin" : ""}: ${uploads(a.tracks, a.collections)}`).join("\n");
    console.log(`Stays: the new music (${uploads(plan.loaded.tracks, plan.loaded.collections)})`);
    if (plan.keep.length > 0) console.log(show(plan.keep));
    console.log(`\nGoes: ${plural(plan.remove.length, "account")} with everything in them\n${show(plan.remove)}`);
    const size = (bytes: number) => `${Math.ceil(bytes / 1_000_000)} MB`;
    console.log(`\nFiles in the bucket that go:\n${plan.files.map((f) => `  ${f.folder} ${plural(f.count, "file")}, ${size(f.bytes)}`).join("\n") || "  none"}`);
    if (plan.otherFolders.length > 0) console.log(`Not this app's, left alone: ${plan.otherFolders.join(", ")}`);
    if (!plan.keep.some((a) => a.isAdmin)) console.log("\nNo admin is left afterwards. To get yours back: have your email in ADMIN_EMAILS (Vercel), then sign up again with it.");
    if (!values.yes) {
      console.log("\nNothing was changed. Make a Neon branch first (deleted files cannot come back), then run this again with --yes.");
      return;
    }
    console.log("\nDeleting...");
    const files = await runCleanup(db, storage, plan, console.log);
    console.log(`Done: ${plural(plan.remove.length, "account")} and ${plural(files, "file")} deleted.`);
  } finally {
    await db.$disconnect();
  }
}

async function remove() {
  const db = openDatabase();
  try {
    const found = await countLoaderContent(db);
    const what = `${plural(found.accounts, "account")} with ${plural(found.tracks, "song")} and ${plural(found.collections, "release or playlist", "releases and playlists")}`;
    if (!values.yes) {
      console.log(`This would delete ${what}, all added by music:load. Add --yes to do it.`);
      return;
    }
    const storage = r2Storage();
    await removeLoaderContent(db);
    console.log(`Deleted ${what}, and ${plural(await deleteQueuedFiles(db, storage), "file")} in the bucket.`);
  } finally {
    await db.$disconnect();
  }
}

const commands: Record<string, () => void | Promise<void>> = { check, load, cleanup, remove };
async function main() {
  const run = command ? commands[command] : undefined;
  if (!run) throw new Error(`Use one of: ${Object.keys(commands).join(", ")}`);
  await run();
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
