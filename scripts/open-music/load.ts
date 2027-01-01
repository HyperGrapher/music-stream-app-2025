/**
 * Brings the database and the bucket in line with the music list: real artists with their songs and releases, made-up
 * listeners with their playlists, and the follows, likes, comments and plays between them. Every row has a stable id
 * (identity.ts), so a second run updates what is there, adds what is new and never makes copies. It only ever writes
 * to its own accounts and to what those accounts own or did.
 */
import sharp from "sharp";

import { Prisma, type PrismaClient } from "../../src/generated/prisma/client";
import type { ImagePurpose } from "../../src/lib/artwork";
import { artworkVariantKey } from "../../src/lib/artwork";
import { firstFree, normalizeTags, slugBase, usernameBase } from "../../src/lib/names";
import { defaultPreviewStartMs } from "../../src/lib/track-fields";
import { buildAudiowaveformDocument } from "../../src/lib/waveform-compute";
import { renderImageRenditions } from "../../src/server/modules/media/artwork-processing";
import { recountPublicTracks } from "../../src/server/modules/publishing/fields";
import { recountRows } from "../../src/server/modules/recount";
import { isReservedName } from "../../src/server/modules/reserved";
import { newSecretToken } from "../../src/server/modules/tokens";
import { plausibleDuration } from "../../src/server/modules/tracks/analysis";
import { drawPicture } from "./covers";
import { artistEmail, chance, listenerEmail, stableId, STORAGE_PREFIX } from "./identity";
import { appLicense, artistBio, type ListPicture, type ListTrack, type MusicList, parseListDate, releaseDescription, trackDescription } from "./list";
import { fetchBytes, inParallel, type PreparedAudio, type Storage } from "./media";
import { LISTENERS, type Listener, PLAYLISTS, type PlaylistIdea } from "./people";
import { deleteQueuedFiles, loaderAccounts, LONG_TRANSACTION, queueUnusedFiles, removeAccounts } from "./remove";
import { buildSocial, choosePlaylistTracks, playsOf, type WorldCollection, type WorldTrack } from "./world";

const DAY = 86_400_000;
const AUDIO_AT_ONCE = 3;
const ROWS_AT_ONCE = 1000;

const MIME = { mp3: "audio/mpeg", ogg: "audio/ogg" } as const;

export interface LoadOptions {
  db: PrismaClient;
  storage: Storage;
  list: MusicList;
  audio: (track: ListTrack) => Promise<PreparedAudio>;
  picture?: (url: string) => Promise<Buffer>;
  listeners?: readonly Listener[];
  playlists?: readonly PlaylistIdea[];
  /** Also take out songs, releases and artists that are no longer in the list. */
  prune?: boolean;
  now?: Date;
  log?: (line: string) => void;
}
export interface LoadReport {
  artists: number;
  listeners: number;
  tracks: number;
  releases: number;
  playlists: number;
  /** What this run added (0 everywhere on a second run the same minute). */
  added: { tracks: number; follows: number; likes: number; reposts: number; comments: number; plays: number };
  failed: { key: string; reason: string }[];
  /** Loaded earlier, no longer in the list, still there because `prune` was off. */
  leftOver: { tracks: number; releases: number; artists: number };
  pruned: { tracks: number; releases: number; artists: number };
}

const chunks = <T>(items: readonly T[], size = ROWS_AT_ONCE) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

type Tx = Prisma.TransactionClient;

/** Adds freshly inserted rows to the per-day statistics, without touching what real visitors did. */
async function addTrackStats(tx: Tx, column: "plays" | "likes" | "reposts" | "comments", rows: { trackId: string; createdAt: Date }[]) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = `${row.trackId}|${row.createdAt.toISOString().slice(0, 10)}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if (counts.size === 0) return;
  const keys = [...counts.keys()].map((key) => key.split("|") as [string, string]);
  const name = Prisma.raw(`"${column}"`);
  await tx.$executeRaw`
    INSERT INTO "track_daily_stat" ("trackId", "day", ${name})
    SELECT * FROM unnest(${keys.map(([id]) => id)}::text[], ${keys.map(([, day]) => day)}::text[]::date[], ${[...counts.values()]}::int[])
    ON CONFLICT ("trackId", "day") DO UPDATE SET ${name} = "track_daily_stat".${name} + EXCLUDED.${name}`;
}

async function addFollowerStats(tx: Tx, rows: { followingId: string; createdAt: Date }[]) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = `${row.followingId}|${row.createdAt.toISOString().slice(0, 10)}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if (counts.size === 0) return;
  const keys = [...counts.keys()].map((key) => key.split("|") as [string, string]);
  await tx.$executeRaw`
    INSERT INTO "user_daily_stat" ("userId", "day", "newFollowers")
    SELECT * FROM unnest(${keys.map(([id]) => id)}::text[], ${keys.map(([, day]) => day)}::text[]::date[], ${[...counts.values()]}::int[])
    ON CONFLICT ("userId", "day") DO UPDATE SET "newFollowers" = "user_daily_stat"."newFollowers" + EXCLUDED."newFollowers"`;
}

/** Play totals only ever grow by what was really inserted: old play rows are pruned, so they cannot be recounted. */
async function addPlayTotals(tx: Tx, table: "track" | "collection", ids: (string | null)[]) {
  const counts = new Map<string, number>();
  for (const id of ids) if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  if (counts.size === 0) return;
  await tx.$executeRaw`
    UPDATE ${Prisma.raw(`"${table}"`)} t SET "playCount" = t."playCount" + x.n
    FROM unnest(${[...counts.keys()]}::text[], ${[...counts.values()]}::int[]) AS x(id, n) WHERE t."id" = x.id`;
}

export async function loadOpenMusic(options: LoadOptions): Promise<LoadReport> {
  const { db, storage, list, audio, picture = (url: string) => fetchBytes(url), listeners = LISTENERS, playlists = PLAYLISTS, prune = false, now = new Date(), log = () => undefined } = options;
  const failed: LoadReport["failed"] = [];
  const daysAgo = (days: number) => new Date(now.getTime() - days * DAY);

  // An account that was being removed when the removal stopped halfway: finish that first, then start clean.
  const ownIds = [...list.artists.map((a) => stableId(`artist:${a.key}`)), ...listeners.map((l) => stableId(`listener:${l.key}`))];
  const halfGone = await db.user.findMany({ where: { id: { in: ownIds }, status: "DELETED" }, select: { id: true } });
  await removeAccounts(db, halfGone.map((u) => u.id));

  // ------------------------------------------------------------------ dates
  // The first load spreads the releases over the last months; songs added to the list later appear as new uploads.
  const firstFile = await db.mediaAsset.aggregate({ where: { owner: loaderAccounts }, _min: { uploadedAt: true } });
  const isFirstLoad = !firstFile._min.uploadedAt || now.getTime() - firstFile._min.uploadedAt.getTime() < DAY;
  const publishMoment = (key: string) => daysAgo(isFirstLoad ? 1 + 105 * chance(`published:${key}`) : 0.05 + 6 * chance(`published:${key}`));

  const [oldUsers, oldTracks, oldCollections] = await Promise.all([
    db.user.findMany({ where: loaderAccounts, select: { id: true, createdAt: true } }),
    db.track.findMany({ where: { creator: loaderAccounts }, select: { id: true, creatorId: true, slug: true, publishedAt: true } }),
    db.collection.findMany({ where: { owner: loaderAccounts }, select: { id: true, ownerId: true, slug: true, publishedAt: true } }),
  ]);
  const userSince = new Map(oldUsers.map((u) => [u.id, u.createdAt]));
  const trackBefore = new Map(oldTracks.map((t) => [t.id, t]));
  const collectionBefore = new Map(oldCollections.map((c) => [c.id, c]));

  const artistIds = new Map(list.artists.map((a) => [a.key, stableId(`artist:${a.key}`)]));
  const artistByKey = new Map(list.artists.map((a) => [a.key, a]));
  const releaseId = (key: string) => stableId(`release:${key}`);
  const trackId = (key: string) => stableId(`track:${key}`);

  const releasePublished = new Map(list.releases.map((r) => [r.key, collectionBefore.get(releaseId(r.key))?.publishedAt ?? publishMoment(r.key)]));
  const trackPublished = new Map(
    list.tracks.map((t) => {
      const before = trackBefore.get(trackId(t.key))?.publishedAt;
      if (before) return [t.key, before];
      const isNewRelease = t.release && !collectionBefore.has(releaseId(t.release));
      // Track 1 is the newest of its release, so a profile lists an album from the top.
      return [t.key, isNewRelease ? new Date(releasePublished.get(t.release!)!.getTime() - t.trackNumber! * 60_000) : publishMoment(t.key)];
    }),
  );

  // --------------------------------------------------------------- accounts
  const saveUser = async (user: { id: string; email: string; seed: string; createdAt: Date } & Pick<Prisma.UserUncheckedCreateInput, "name" | "bio" | "city" | "countryCode" | "favoriteGenres">) => {
    const { id, email, seed, createdAt, ...profile } = user;
    if (userSince.has(id)) {
      await db.user.update({ where: { id }, data: profile });
      return;
    }
    const username = await firstFree(
      usernameBase(seed),
      async (candidate) =>
        (await isReservedName(db, candidate)) ||
        (await db.user.count({ where: { username: candidate } })) > 0 ||
        (await db.usernameRedirect.count({ where: { oldUsername: candidate } })) > 0,
      25,
      "_",
    );
    // No sign-in method is ever created for these accounts (no `account` row), so there is no password to guess.
    await db.user.create({
      data: { id, email, username, emailVerified: false, onboardedAt: createdAt, createdAt, messagePolicy: "NOBODY", emailFrequency: "OFF", ...profile },
    });
    userSince.set(id, createdAt);
  };

  log(`Accounts: ${list.artists.length} artists, ${listeners.length} listeners`);
  for (const artist of list.artists) {
    const id = artistIds.get(artist.key)!;
    const firstPost = Math.min(...list.tracks.filter((t) => t.artist === artist.key).map((t) => trackPublished.get(t.key)!.getTime()), ...list.releases.filter((r) => r.artist === artist.key).map((r) => releasePublished.get(r.key)!.getTime()));
    await saveUser({ id, email: artistEmail(artist.key), seed: artist.name, name: artist.name, bio: artistBio(artist), createdAt: new Date(firstPost - (1 + 20 * chance(`joined:${artist.key}`)) * DAY) });
    const link = { userId: id, url: artist.url, title: `More from ${artist.name}`, position: 0 };
    await db.profileLink.upsert({ where: { id: stableId(`link:${artist.key}`) }, create: { id: stableId(`link:${artist.key}`), ...link }, update: link });
  }
  const listenerId = new Map<string, string>();
  for (const listener of listeners) {
    const id = stableId(`listener:${listener.key}`);
    listenerId.set(listener.key, id);
    await saveUser({
      id, email: listenerEmail(listener.key.replace(/_/g, "-")), seed: listener.key, name: listener.name, bio: listener.bio ?? null, city: listener.city, countryCode: listener.countryCode,
      favoriteGenres: listener.genres, createdAt: daysAgo(20 + 180 * chance(`joined:${listener.key}`)),
    });
  }

  // --------------------------------------------------------------- pictures
  /** The real picture when its own licence is known and allows it, otherwise one drawn by covers.ts. */
  const savePicture = async (ownerId: string, key: string, purpose: ImagePurpose, real: ListPicture | null): Promise<{ id: string; real: ListPicture | null }> => {
    const id = stableId(`picture:${ownerId}:${purpose}:${real ? real.url : `drawn:${key}`}`);
    if (await db.mediaAsset.findUnique({ where: { id }, select: { id: true } })) return { id, real };
    let source: Buffer;
    if (real) {
      try {
        source = await picture(real.url);
        // The app crops to a square. "No derivatives" allows that only when there is nothing to crop.
        const { width = 0, height = 0 } = await sharp(source).metadata();
        if (real.license.endsWith("_ND") && Math.abs(width / height - 1) > 0.02) throw new Error("its license does not allow cropping it to a square");
      } catch (error) {
        log(`  picture for ${key} not used: ${messageOf(error)}`);
        return savePicture(ownerId, key, purpose, null);
      }
    } else source = Buffer.from(drawPicture(key, purpose));
    const renditions = await renderImageRenditions(source, purpose);
    const base = `${STORAGE_PREFIX}images/${id}`;
    await Promise.all(renditions.map(({ width, data }) => storage.put(artworkVariantKey(base, width), data, "image/webp", "public, max-age=31536000, immutable")));
    const storageKey = artworkVariantKey(base, renditions.at(-1)!.width);
    await db.mediaAsset.create({
      data: {
        id, ownerId, kind: "IMAGE", imagePurpose: purpose, status: "ATTACHED", bucket: storage.bucket, storageKey, originalFilename: `${key}.webp`, mimeType: "image/webp",
        byteSize: renditions.reduce((sum, r) => sum + r.data.length, 0), imageWidths: renditions.map((r) => r.width), publicUrl: storage.publicUrl(storageKey), uploadedAt: now, attachedAt: now,
      },
    });
    return { id, real };
  };

  log("Pictures for profiles...");
  for (const artist of list.artists) {
    const id = artistIds.get(artist.key)!;
    const avatar = await savePicture(id, `avatar-${artist.key}`, "AVATAR", artist.image ?? null);
    const banner = await savePicture(id, `banner-${artist.key}`, "BANNER", null);
    await db.user.update({ where: { id }, data: { avatarAssetId: avatar.id, bannerAssetId: banner.id, bio: artistBio({ ...artist, image: avatar.real }) } });
  }
  for (const listener of listeners) {
    if (chance(`has-avatar:${listener.key}`) > (listener.bio ? 0.95 : 0.55)) continue; // some people never set one
    const id = listenerId.get(listener.key)!;
    const avatar = await savePicture(id, `avatar-${listener.key}`, "AVATAR", null);
    await db.user.update({ where: { id }, data: { avatarAssetId: avatar.id } });
  }

  // ----------------------------------------------------------------- tracks
  const slugs = new Map<string, Set<string>>();
  for (const row of oldTracks) slugs.set(`t:${row.creatorId}`, (slugs.get(`t:${row.creatorId}`) ?? new Set()).add(row.slug));
  for (const row of oldCollections) slugs.set(`c:${row.ownerId}`, (slugs.get(`c:${row.ownerId}`) ?? new Set()).add(row.slug));
  const freeSlug = async (scope: string, title: string) => {
    const taken = slugs.get(scope) ?? new Set<string>();
    slugs.set(scope, taken);
    const slug = await firstFree(slugBase(title), async (candidate) => taken.has(candidate), 80);
    taken.add(slug);
    return slug;
  };
  const trackSlug = new Map<string, string>();
  for (const track of list.tracks) trackSlug.set(track.key, trackBefore.get(trackId(track.key))?.slug ?? (await freeSlug(`t:${artistIds.get(track.artist)!}`, track.title)));

  // One cover per release, shared by its songs. Made before the songs, one at a time.
  const releaseCover = new Map<string, { id: string; real: ListPicture | null }>();
  for (const release of list.releases) releaseCover.set(release.key, await savePicture(artistIds.get(release.artist)!, `cover-${release.key}`, "ARTWORK", release.cover ?? null));

  const loaded: (WorldTrack & { list: ListTrack })[] = [];
  let added = 0;
  let done = 0;
  log(`Songs: ${list.tracks.length} (each file is copied to the bucket once)`);
  await inParallel(list.tracks, AUDIO_AT_ONCE, async (track) => {
    const creatorId = artistIds.get(track.artist)!;
    const artist = artistByKey.get(track.artist)!;
    const id = trackId(track.key);
    const audioId = stableId(`audio:${track.key}:${track.downloadUrl}`);
    try {
      let durationMs = (await db.audioAnalysis.findUnique({ where: { audioAssetId: audioId }, select: { durationMs: true } }))?.durationMs ?? null;
      let newMedia: ((tx: Tx) => Promise<void>) | null = null;
      if (durationMs === null) {
        const { bytes, waveform } = await audio(track);
        const listed = (track.durationSeconds ?? 0) * 1000;
        if (listed && Math.abs(waveform.durationMs - listed) > Math.max(5000, listed * 0.04)) throw new Error(`the file lasts ${Math.round(waveform.durationMs / 1000)} s, the list says ${Math.round(listed / 1000)} s`);
        if (!plausibleDuration(bytes.length, waveform.durationMs)) throw new Error("the file size does not fit its length");
        durationMs = waveform.durationMs;
        const waveformId = stableId(`waveform:${audioId}`);
        const storageKey = `${STORAGE_PREFIX}audio/${audioId}.${track.format}`;
        const waveformKey = `${STORAGE_PREFIX}audio/${audioId}.waveform.json`;
        await storage.put(storageKey, bytes, MIME[track.format]);
        await storage.put(waveformKey, JSON.stringify(buildAudiowaveformDocument(waveform.peaks, waveform.sampleRate)), "application/json");
        const asset = { ownerId: creatorId, status: "ATTACHED" as const, bucket: storage.bucket, uploadedAt: now, attachedAt: now };
        newMedia = async (tx) => {
          await tx.mediaAsset.createMany({
            data: [
              { ...asset, id: audioId, kind: "AUDIO", storageKey, originalFilename: `${trackSlug.get(track.key)!}.${track.format}`, mimeType: MIME[track.format], byteSize: bytes.length },
              { ...asset, id: waveformId, kind: "WAVEFORM", storageKey: waveformKey, originalFilename: "overview.json", mimeType: "application/json" },
            ],
          });
          await tx.audioAnalysis.create({
            data: { audioAssetId: audioId, status: "READY", durationMs: waveform.durationMs, sampleRate: waveform.sampleRate, channels: waveform.channels, overviewWaveformAssetId: waveformId, completedAt: now },
          });
        };
      }

      const fromRelease = track.release ? releaseCover.get(track.release)! : null;
      const cover = track.cover || !fromRelease ? await savePicture(creatorId, `cover-${track.key}`, "ARTWORK", track.cover ?? null) : fromRelease;
      const publishedAt = trackPublished.get(track.key)!;
      const fields = {
        audioAssetId: audioId, artworkAssetId: cover.id, title: track.title, featuredArtists: track.featuredArtists ?? null, description: trackDescription(track, artist, cover.real),
        genre: track.genre, tags: normalizeTags(track.tags), license: appLicense(track.license), explicit: track.explicit,
        releaseDate: track.releaseDate ? parseListDate(track.releaseDate) : null, buyUrl: track.sourceUrl, buyTitle: "Original source",
        downloadable: true, durationMs, mimeType: MIME[track.format], previewStartMs: defaultPreviewStartMs(durationMs),
      } satisfies Prisma.TrackUncheckedUpdateInput;
      await db.$transaction(async (tx) => {
        await newMedia?.(tx);
        await tx.track.upsert({
          where: { id },
          create: { id, creatorId, slug: trackSlug.get(track.key)!, secretToken: newSecretToken(), visibility: "PUBLIC", publishedAt, createdAt: publishedAt, ...fields },
          update: fields,
        });
      }, LONG_TRANSACTION);
      if (!trackBefore.has(id)) added++;
      loaded.push({ id, key: track.key, artistId: creatorId, artistKey: track.artist, genre: track.genre, tags: fields.tags, durationMs, publishedAt, collectionId: track.release ? releaseId(track.release) : null, list: track });
      log(`  ${++done}/${list.tracks.length} ${artist.name}: ${track.title}`);
    } catch (error) {
      failed.push({ key: track.key, reason: messageOf(error) });
      log(`  ${++done}/${list.tracks.length} ${artist.name}: ${track.title}: SKIPPED, ${messageOf(error)}`);
    }
  });
  loaded.sort((a, b) => a.key.localeCompare(b.key)); // parallel downloads finish in any order

  // ------------------------------------------------- releases and playlists
  const world: WorldCollection[] = [];
  /** The releases and playlists each song is on. */
  const setsOf = new Map<string, WorldCollection[]>();
  /** Creates or updates a collection and makes its track list exactly `trackIds`. */
  const saveCollection = async (key: string, id: string, ownerId: string, publishedAt: Date, trackIds: string[], fields: Omit<Prisma.CollectionUncheckedCreateInput, "id" | "ownerId" | "slug" | "secretToken" | "visibility" | "publishedAt" | "createdAt">, genres: string[]) => {
    const slug = collectionBefore.get(id)?.slug ?? (await freeSlug(`c:${ownerId}`, fields.title));
    await db.$transaction(async (tx) => {
      await tx.collection.upsert({ where: { id }, create: { id, ownerId, slug, secretToken: newSecretToken(), visibility: "PUBLIC", publishedAt, createdAt: publishedAt, ...fields }, update: fields });
      const current = await tx.collectionTrack.findMany({ where: { collectionId: id }, orderBy: { position: "asc" }, select: { trackId: true } });
      if (current.map((row) => row.trackId).join() !== trackIds.join()) {
        await tx.collectionTrack.deleteMany({ where: { collectionId: id } });
        await tx.collectionTrack.createMany({ data: trackIds.map((track, position) => ({ collectionId: id, trackId: track, position, addedById: ownerId, addedAt: publishedAt })) });
      }
    }, LONG_TRANSACTION);
    const entry = { id, key, ownerId, genres: [...new Set(genres)], publishedAt };
    world.push(entry);
    for (const track of trackIds) setsOf.set(track, [...(setsOf.get(track) ?? []), entry]);
  };

  let releases = 0;
  for (const release of list.releases) {
    const songs = loaded.filter((t) => t.list.release === release.key).sort((a, b) => a.list.trackNumber! - b.list.trackNumber!);
    if (songs.length === 0) continue;
    const cover = releaseCover.get(release.key)!;
    const licenses = new Set(songs.map((t) => appLicense(t.list.license)));
    const genres = songs.map((t) => t.genre);
    const topGenre = [...new Set(genres)].sort((a, b) => genres.filter((g) => g === b).length - genres.filter((g) => g === a).length)[0]!;
    await saveCollection(
      release.key, releaseId(release.key), artistIds.get(release.artist)!, releasePublished.get(release.key)!, songs.map((t) => t.id),
      {
        type: release.type, title: release.title, description: releaseDescription({ ...release, complete: release.complete && songs.length === list.tracks.filter((t) => t.release === release.key).length, cover: cover.real }, artistByKey.get(release.artist)!),
        artworkAssetId: cover.id, genre: topGenre, tags: [...new Set(songs.flatMap((t) => t.tags))].slice(0, 8),
        releaseDate: parseListDate(release.releaseDate), license: licenses.size === 1 ? [...licenses][0]! : null,
      },
      genres,
    );
    releases++;
  }
  let playlistCount = 0;
  for (const idea of playlists) {
    const ownerId = listenerId.get(idea.owner);
    const songs = choosePlaylistTracks(idea, loaded);
    if (!ownerId || songs.length === 0) continue;
    const id = stableId(`playlist:${idea.key}`);
    const since = Math.max(userSince.get(ownerId)!.getTime(), daysAgo(90).getTime());
    const publishedAt = collectionBefore.get(id)?.publishedAt ?? new Date(since + (now.getTime() - DAY / 2 - since) * chance(`published:${idea.key}`));
    const cover = await savePicture(ownerId, `playlist-${idea.key}`, "ARTWORK", null);
    await saveCollection(idea.key, id, ownerId, publishedAt, songs.map((t) => t.id), { type: "PLAYLIST", title: idea.title, description: idea.description, artworkAssetId: cover.id, tags: normalizeTags(idea.tags) }, songs.map((t) => t.genre));
    playlistCount++;
  }
  log(`Releases: ${releases}, playlists: ${playlistCount}`);

  // --------------------------------------------- what the listeners have done
  const people = listeners.map((l) => ({ ...l, id: listenerId.get(l.key)!, createdAt: userSince.get(listenerId.get(l.key)!)! }));
  const artists = list.artists.map((a) => ({ id: artistIds.get(a.key)!, key: a.key, createdAt: userSince.get(artistIds.get(a.key)!)! }));
  const social = buildSocial({ listeners: people, artists, tracks: loaded, collections: world, now });
  const count = { follows: 0, likes: 0, reposts: 0, comments: 0, plays: 0 };

  await db.activity.createMany({
    data: [
      ...loaded.filter((t) => !t.collectionId).map((t) => ({ id: stableId(`activity:${t.id}`), actorId: t.artistId, type: "TRACK_POSTED" as const, trackId: t.id, createdAt: t.publishedAt })),
      ...world.map((c) => ({ id: stableId(`activity:${c.id}`), actorId: c.ownerId, type: "COLLECTION_POSTED" as const, collectionId: c.id, createdAt: c.publishedAt })),
      ...social.trackReposts.map((r) => ({ id: stableId(`activity:${r.userId}:${r.trackId}`), actorId: r.userId, type: "TRACK_REPOSTED" as const, trackId: r.trackId, createdAt: r.createdAt })),
      ...social.collectionReposts.map((r) => ({ id: stableId(`activity:${r.userId}:${r.collectionId}`), actorId: r.userId, type: "COLLECTION_REPOSTED" as const, collectionId: r.collectionId, createdAt: r.createdAt })),
    ],
    skipDuplicates: true,
  });
  for (const data of chunks(social.follows))
    await db.$transaction(async (tx) => {
      const rows = await tx.follow.createManyAndReturn({ data, skipDuplicates: true, select: { followingId: true, createdAt: true } });
      await addFollowerStats(tx, rows);
      count.follows += rows.length;
    }, LONG_TRANSACTION);
  for (const data of chunks(social.trackLikes))
    await db.$transaction(async (tx) => {
      const rows = await tx.trackLike.createManyAndReturn({ data, skipDuplicates: true, select: { trackId: true, createdAt: true } });
      await addTrackStats(tx, "likes", rows);
      count.likes += rows.length;
    }, LONG_TRANSACTION);
  for (const data of chunks(social.trackReposts))
    await db.$transaction(async (tx) => {
      const rows = await tx.trackRepost.createManyAndReturn({ data, skipDuplicates: true, select: { trackId: true, createdAt: true } });
      await addTrackStats(tx, "reposts", rows);
      count.reposts += rows.length;
    }, LONG_TRANSACTION);
  count.likes += (await db.collectionLike.createMany({ data: social.collectionLikes, skipDuplicates: true })).count;
  count.reposts += (await db.collectionRepost.createMany({ data: social.collectionReposts, skipDuplicates: true })).count;
  // Comments before their replies: a reply points at its comment.
  for (const part of [social.comments.filter((c) => !c.parentId), social.comments.filter((c) => c.parentId)])
    for (const data of chunks(part))
      await db.$transaction(async (tx) => {
        const rows = await tx.comment.createManyAndReturn({ data, skipDuplicates: true, select: { trackId: true, createdAt: true } });
        await addTrackStats(tx, "comments", rows);
        count.comments += rows.length;
      }, LONG_TRANSACTION);
  await db.commentLike.createMany({ data: social.commentLikes, skipDuplicates: true });

  const plays = loaded.flatMap((track) => playsOf(track, people, now, setsOf.get(track.id)));
  for (const data of chunks(plays))
    await db.$transaction(async (tx) => {
      const rows = await tx.playEvent.createManyAndReturn({ data, skipDuplicates: true, select: { trackId: true, collectionId: true, createdAt: true } });
      await addTrackStats(tx, "plays", rows);
      await addPlayTotals(tx, "track", rows.map((r) => r.trackId));
      await addPlayTotals(tx, "collection", rows.map((r) => r.collectionId));
      count.plays += rows.length;
    }, LONG_TRANSACTION);
  log(`New: ${count.follows} follows, ${count.likes} likes, ${count.reposts} reposts, ${count.comments} comments, ${count.plays} plays`);

  // ------------------------------------------------------------- left-overs
  const listed = { tracks: new Set(list.tracks.map((t) => trackId(t.key))), collections: new Set([...list.releases.map((r) => releaseId(r.key)), ...PLAYLISTS.concat(playlists).map((p) => stableId(`playlist:${p.key}`))]), users: new Set(ownIds) };
  const old = {
    tracks: oldTracks.filter((t) => !listed.tracks.has(t.id)).map((t) => t.id),
    releases: oldCollections.filter((c) => !listed.collections.has(c.id)).map((c) => c.id),
    artists: oldUsers.filter((u) => !listed.users.has(u.id)).map((u) => u.id),
  };
  const sizes = { tracks: old.tracks.length, releases: old.releases.length, artists: old.artists.length };
  const nothing = { tracks: 0, releases: 0, artists: 0 };
  if (prune) {
    await removeAccounts(db, old.artists);
    const inSets = await db.collectionTrack.findMany({ where: { trackId: { in: old.tracks } }, select: { collectionId: true } });
    await db.collection.deleteMany({ where: { id: { in: old.releases } } });
    await db.track.deleteMany({ where: { id: { in: old.tracks } } });
    await recountRows(db, { trackIds: [], collectionIds: [...new Set(inSets.map((row) => row.collectionId))], commentIds: [], userIds: [] });
  }

  // Files of replaced recordings and pictures that nothing shows any more.
  await queueUnusedFiles(db, loaderAccounts);
  await deleteQueuedFiles(db, storage);

  // --------------------------------------------------------------- counters
  const own = {
    trackIds: loaded.map((t) => t.id),
    collectionIds: world.map((c) => c.id),
    commentIds: social.comments.map((c) => c.id),
    userIds: ownIds,
  };
  await recountRows(db, own);
  for (const artist of artists) await recountPublicTracks(db, artist.id, now);

  return {
    artists: artists.length, listeners: people.length, tracks: loaded.length, releases, playlists: playlistCount,
    added: { tracks: added, ...count }, failed, leftOver: prune ? nothing : sizes, pruned: prune ? sizes : nothing,
  };
}
