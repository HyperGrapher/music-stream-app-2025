import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import { computePeaks } from "@/lib/waveform-compute";

import { ACCOUNT_DOMAIN, STORAGE_PREFIX } from "../../scripts/open-music/identity";
import { planCleanup, runCleanup } from "../../scripts/open-music/cleanup";
import { parseMusicList } from "../../scripts/open-music/list";
import { loadOpenMusic, type LoadOptions } from "../../scripts/open-music/load";
import type { Storage } from "../../scripts/open-music/media";
import { LISTENERS } from "../../scripts/open-music/people";
import { deleteQueuedFiles, removeAccounts, removeLoaderContent } from "../../scripts/open-music/remove";
import { callerFor, cleanup, createAsset, createCollection, createTrack, createUser, db, usernameOf } from "./helpers";

const files = new Map<string, string>();
/** Objects that were in the bucket before. */
const oldFiles = new Set<string>();
const storage: Storage = {
  bucket: "open-music-test",
  put: async (key, _body, contentType) => void files.set(key, contentType),
  remove: async (key) => void (files.delete(key), oldFiles.delete(key)),
  list: async () => [...files.keys(), ...oldFiles].map((key) => ({ key, size: 10 })),
  publicUrl: () => null,
};
const SECONDS = 20;
const waveform = computePeaks([Float32Array.from({ length: 8000 * SECONDS }, (_, i) => Math.sin(i / 9))], 8000);
let downloads = 0;
const audio: LoadOptions["audio"] = async (track) => {
  if (track.title.startsWith("Broken")) throw new Error("the source answered 404");
  downloads++;
  return { bytes: Buffer.alloc(SECONDS * 16_000, 1), waveform };
};

const artistOf = (key: string, name: string) => ({ key, name, url: `https://example.org/${key}` });
const songOf = (artist: string, n: number, over: object = {}) => ({
  key: `${artist}-${n}`, checked: true, artist, title: `Song ${n}`, release: `${artist}-lp`, trackNumber: n, releaseDate: "2009-03", genre: n % 2 ? "ambient" : "electronic", tags: ["Night"],
  license: "CC_BY", licenseVersion: "4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/", credit: `Song ${n} by ${artist}`, sourceUrl: `https://example.org/${artist}/${n}`,
  downloadUrl: `https://example.org/${artist}/${n}.mp3`, format: "mp3", durationSeconds: SECONDS, ...over,
});
const file = {
  version: 1,
  artists: [artistOf("omt-ada", "OMT Ada"), artistOf("omt-bo", "OMT Bo")],
  releases: ["omt-ada", "omt-bo"].map((artist) => ({ key: `${artist}-lp`, artist, title: "The LP", type: "ALBUM", complete: true, releaseDate: "2009", sourceUrl: `https://example.org/${artist}/lp` })),
  tracks: [1, 2, 3, 4].flatMap((n) => [songOf("omt-ada", n), songOf("omt-bo", n)]).concat(songOf("omt-bo", 9, { release: null, trackNumber: null, title: "Loose song", license: "PUBLIC_DOMAIN", licenseVersion: null })),
};
const listeners = LISTENERS.slice(0, 14);
const load = (json: unknown = file, over: Partial<LoadOptions> = {}) => loadOpenMusic({ db, storage, list: parseMusicList(json), audio, listeners, ...over });

const mine = { email: { endsWith: `.${ACCOUNT_DOMAIN}` } };
const snapshot = async () => ({
  users: await db.user.findMany({ where: mine, orderBy: { id: "asc" }, select: { id: true, username: true, followerCount: true, followingCount: true, publicTrackCount: true, createdAt: true } }),
  tracks: await db.track.findMany({ where: { creator: mine }, orderBy: { id: "asc" }, select: { id: true, slug: true, secretToken: true, publishedAt: true, playCount: true, likeCount: true, repostCount: true, commentCount: true, audioAssetId: true } }),
  collections: await db.collection.findMany({ where: { owner: mine }, orderBy: { id: "asc" }, select: { id: true, slug: true, trackCount: true, durationMs: true, likeCount: true, playCount: true } }),
  assets: await db.mediaAsset.count({ where: { owner: mine } }),
  stats: await db.trackDailyStat.aggregate({ where: { track: { creator: mine } }, _sum: { plays: true, likes: true, reposts: true, comments: true } }),
});

describe("open music loader", () => {
  const now = new Date();
  before(async () => void (await removeLoaderContent(db)));
  after(async () => {
    await removeLoaderContent(db);
    await db.storageDeletion.deleteMany({ where: { bucket: storage.bucket } });
    await cleanup();
    await db.$disconnect();
  });

  it("loads artists, songs, releases and playlists with exact counters", async () => {
    const report = await load(file, { now });
    assert.deepEqual(report.failed, []);
    assert.equal(report.tracks, 9);
    assert.equal(report.releases, 2);
    assert.ok(report.playlists >= 1);
    const { tracks, collections, stats } = await snapshot();
    for (const track of tracks) {
      assert.equal(track.playCount, await db.playEvent.count({ where: { trackId: track.id } }));
      assert.equal(track.likeCount, await db.trackLike.count({ where: { trackId: track.id } }));
      assert.equal(track.commentCount, await db.comment.count({ where: { trackId: track.id } }));
    }
    assert.equal(stats._sum.plays, tracks.reduce((sum, t) => sum + t.playCount, 0));
    assert.equal(stats._sum.likes, tracks.reduce((sum, t) => sum + t.likeCount, 0));
    for (const collection of collections) assert.equal(collection.trackCount, await db.collectionTrack.count({ where: { collectionId: collection.id } }));
  });

  it("shows the credit, licence and source, and where to find the artist", async () => {
    const ada = await db.user.findFirstOrThrow({ where: { name: "OMT Ada" } });
    const visitor = callerFor();
    const profile = await visitor.profiles.byUsername({ username: ada.username });
    assert.equal(profile.status, "ok");
    if (profile.status !== "ok") return;
    assert.match(profile.profile.bio ?? "", /^Openly licensed recordings by OMT Ada\.\n\nFind OMT Ada at https:/);
    assert.equal(profile.profile.verified, false);
    assert.equal(profile.profile.links[0]?.url, "https://example.org/omt-ada");
    assert.equal(profile.profile.publicTrackCount, 4);
    const page = await visitor.tracks.byPermalink({ username: ada.username, slug: "song-1" });
    assert.equal(page.status, "ok");
    if (page.status !== "ok") return;
    assert.equal(page.track.license, "CC_BY");
    assert.equal(page.track.buyUrl, "https://example.org/omt-ada/1");
    assert.match(page.track.description ?? "", /^Song 1 by omt-ada\nLicense: CC BY 4\.0, https:\S+\nSource: https:\/\/example\.org\/omt-ada\/1$/);
  });

  it("makes accounts nobody can sign in to, and artists who never act", async () => {
    assert.equal(await db.account.count({ where: { user: mine } }), 0);
    assert.equal(await db.session.count({ where: { user: mine } }), 0);
    assert.equal(await db.user.count({ where: { ...mine, OR: [{ role: "ADMIN" }, { verified: true }, { emailVerified: true }] } }), 0);
    const artists = { email: { endsWith: `@artists.${ACCOUNT_DOMAIN}` } };
    assert.equal(await db.comment.count({ where: { author: artists } }), 0);
    assert.equal(await db.trackLike.count({ where: { user: artists } }), 0);
    assert.equal(await db.follow.count({ where: { follower: artists } }), 0);
  });

  it("changes nothing on a second run, and downloads nothing again", async () => {
    const first = await snapshot();
    const fetched = downloads;
    const stored = files.size;
    const report = await load(file, { now });
    assert.deepEqual(report.added, { tracks: 0, follows: 0, likes: 0, reposts: 0, comments: 0, plays: 0 });
    assert.deepEqual(await snapshot(), first);
    assert.equal(downloads, fetched);
    assert.equal(files.size, stored);
  });

  it("keeps what real visitors did, and skips a song whose file is gone", async () => {
    const visitor = await createUser("omvisitor");
    await db.user.update({ where: { id: visitor }, data: { email: `${visitor}@mail.invalid` } });
    const ownTrack = await createTrack(visitor, { title: "mine", playCount: 7 });
    const ada = await db.user.findFirstOrThrow({ where: { name: "OMT Ada" }, include: { tracks: { orderBy: { slug: "asc" } } } });
    const track = ada.tracks[0]!;
    await createCollection(visitor, { title: "my list", type: "PLAYLIST", trackIds: [track.id, ownTrack.id] });
    await db.comment.create({ data: { authorId: visitor, trackId: track.id, content: "a real comment" } });
    await db.trackDailyStat.upsert({ where: { trackId_day: { trackId: ownTrack.id, day: new Date("2029-01-01") } }, create: { trackId: ownTrack.id, day: new Date("2029-01-01"), downloads: 3 }, update: {} });

    const report = await load({ ...file, tracks: [...file.tracks, songOf("omt-ada", 5), songOf("omt-ada", 6, { title: "Broken song" })] }, { now });
    assert.deepEqual(report.failed.map((f) => f.key), ["omt-ada-6"]);
    assert.equal(report.added.tracks, 1);
    const album = await db.collection.findFirstOrThrow({ where: { ownerId: ada.id }, include: { tracks: { orderBy: { position: "asc" }, include: { track: true } } } });
    assert.deepEqual(album.tracks.map((t) => t.track.title), ["Song 1", "Song 2", "Song 3", "Song 4", "Song 5"]);
    assert.equal(await db.comment.count({ where: { authorId: visitor, trackId: track.id } }), 1);
    assert.equal((await db.track.findUniqueOrThrow({ where: { id: ownTrack.id } })).playCount, 7);
    assert.equal((await db.trackDailyStat.findFirstOrThrow({ where: { trackId: ownTrack.id } })).downloads, 3);
  });

  it("replaces a changed file, and prunes only when asked", async () => {
    const withoutBo = { ...file, tracks: file.tracks.filter((t) => t.artist === "omt-ada").map((t) => (t.key === "omt-ada-1" ? { ...t, downloadUrl: "https://example.org/new.mp3" } : t)) };
    const audioFiles = () => [...files].filter(([, type]) => type === "audio/mpeg").length;
    const before = audioFiles();
    const kept = await load(withoutBo, { now });
    assert.equal(audioFiles(), before, "the old file goes when the new one is in");
    assert.deepEqual(kept.leftOver, { tracks: 6, releases: 1, artists: 1 });
    const pruned = await load(withoutBo, { now, prune: true });
    assert.deepEqual(pruned.pruned, { tracks: 6, releases: 1, artists: 1 });
    assert.equal(await db.user.count({ where: { name: "OMT Bo" } }), 0);
    assert.equal(audioFiles(), 4);
  });

  it("clears everything old, except the accounts to keep and the files they use", async () => {
    const visitor = await db.user.findFirstOrThrow({ where: { name: "it-omvisitor" } });
    const keeper = await createUser("omkeeper");
    const [admin, creator, listener] = [await createUser("omadmin", { role: "ADMIN" }), await createUser("omseed"), await createUser("omlistener")];

    // The demo data of db:seed keeps its files on the admin account; a kept track plays one of them.
    const shared = await createAsset(admin, { status: "ATTACHED" });
    const unshared = await createAsset(admin, { status: "ATTACHED" });
    const waveformAsset = await createAsset(admin, { kind: "IMAGE", status: "ATTACHED" });
    await db.mediaAsset.update({ where: { id: waveformAsset.id }, data: { kind: "WAVEFORM", imagePurpose: null } });
    await db.audioAnalysis.update({ where: { audioAssetId: shared.id }, data: { overviewWaveformAssetId: waveformAsset.id } });
    const oldTrack = await createTrack(creator, { title: "seed song" });
    const keptTrack = await createTrack(keeper, { title: "kept song", playCount: 41 });
    await db.track.update({ where: { id: oldTrack.id }, data: { audioAssetId: unshared.id } });
    await db.track.update({ where: { id: keptTrack.id }, data: { audioAssetId: shared.id, likeCount: 2 } });
    const keptList = await createCollection(keeper, { title: "kept list", type: "PLAYLIST", trackIds: [keptTrack.id, oldTrack.id] });
    const newTrack = await db.track.findFirstOrThrow({ where: { creator: mine } });
    await db.trackLike.createMany({ data: [{ userId: creator, trackId: keptTrack.id }, { userId: visitor.id, trackId: keptTrack.id }, { userId: listener, trackId: newTrack.id }] });
    for (const key of [shared.storageKey, unshared.storageKey, waveformAsset.storageKey, "demo/manifest.json", "uploads/nobody/lost.mp3", "backups/mine.zip"]) oldFiles.add(key);

    await assert.rejects(planCleanup(db, storage, { keep: ["nobody-here"] }), /nobody-here/);
    const before = await snapshot();
    const plan = await planCleanup(db, storage, { keep: [`@${usernameOf(keeper)}`, visitor.username] });
    const leaving = plan.remove.map((account) => account.id);
    assert.ok([admin, creator, listener].every((id) => leaving.includes(id)) && !leaving.includes(keeper));
    assert.deepEqual(plan.files.map((f) => [f.folder, f.count]).sort(), [["demo/", 1], ["uploads/", 2]]);
    assert.deepEqual(plan.otherFolders, ["backups/"]);
    assert.equal(await db.track.count({ where: { id: oldTrack.id } }), 1, "planning changes nothing");

    await runCleanup(db, storage, plan);
    assert.equal(await db.user.count({ where: { id: { in: [admin, creator, listener] } } }), 0);
    const kept = await db.track.findUniqueOrThrow({ where: { id: keptTrack.id }, include: { audioAsset: true } });
    assert.deepEqual([kept.playCount, kept.likeCount, kept.audioAsset.ownerId], [41, 1, keeper]);
    assert.equal((await db.collection.findUniqueOrThrow({ where: { id: keptList.id } })).trackCount, 1);
    assert.deepEqual([...oldFiles].sort(), ["backups/mine.zip", shared.storageKey, waveformAsset.storageKey].sort());
    assert.deepEqual(await snapshot(), before, "the new music and its numbers are untouched");

    // Nothing to keep: only the new music is left.
    await runCleanup(db, storage, await planCleanup(db, storage));
    assert.equal(await db.user.count({ where: { NOT: mine } }), 0);
    assert.deepEqual([...oldFiles], ["backups/mine.zip"]);
    assert.deepEqual((await snapshot()).tracks.map((t) => [t.id, t.playCount]), before.tracks.map((t) => [t.id, t.playCount]));
    await db.storageDeletion.deleteMany({ where: { bucket: "test-bucket" } });
  });

  it("takes everything out again and leaves other people's things in place", async () => {
    const visitor = await createUser("omafter");
    const own = await createTrack(visitor, { title: "mine" });
    const loaderTrack = await db.track.findFirstOrThrow({ where: { creator: mine } });
    await createCollection(visitor, { title: "my list", type: "PLAYLIST", trackIds: [loaderTrack.id, own.id] });
    await removeLoaderContent(db);
    await deleteQueuedFiles(db, storage);
    assert.equal(await db.user.count({ where: mine }), 0);
    assert.deepEqual([...files.keys()].filter((key) => key.startsWith(STORAGE_PREFIX)), []);
    const list = await db.collection.findFirstOrThrow({ where: { ownerId: visitor }, include: { tracks: true } });
    assert.equal(list.tracks.length, 1);
    assert.equal(list.trackCount, 1);
  });

  it("refuses to clean up before the new music is there", async () => {
    const keeper = await createUser("omearly");
    await assert.rejects(planCleanup(db, storage, { keep: [usernameOf(keeper)] }), /not on this site yet/);
  });

  it("removes accounts that share files in an order that works", async () => {
    const owner = await createUser("omowner");
    const user = await createUser("omuser");
    const shared = await createAsset(owner, { status: "ATTACHED" });
    const track = await createTrack(user, { title: "shared file" });
    await db.track.update({ where: { id: track.id }, data: { audioAssetId: shared.id } });
    await removeAccounts(db, [owner, user]);
    assert.equal(await db.user.count({ where: { id: { in: [owner, user] } } }), 0);
    assert.ok(usernameOf(owner));
  });
});
