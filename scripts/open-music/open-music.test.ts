import assert from "node:assert/strict";
import { describe, it } from "node:test";

import sharp from "sharp";

import { USERNAME_PATTERN } from "../../src/lib/names";
import { drawPicture } from "./covers";
import { chance, stableId } from "./identity";
import { appLicense, artistBio, licenseName, parseListDate, parseMusicList, trackDescription } from "./list";
import { looksLike } from "./media";
import { LISTENERS, MIN_PLAYLIST_TRACKS, PLAYLISTS } from "./people";
import { buildSocial, choosePlaylistTracks, PLAY_WINDOW_DAYS, playsOf, type WorldTrack } from "./world";

const artist = { key: "ana", name: "Ana Example", url: "https://example.org/ana", image: null };
const release = { key: "ana-first", artist: "ana", title: "First", type: "EP", complete: true, releaseDate: "2011", sourceUrl: "https://example.org/first", cover: null };
const track = {
  key: "ana-one", checked: true, artist: "ana", title: "One", release: "ana-first", trackNumber: 1, genre: "jazz-blues", tags: [], license: "CC_BY_SA", licenseVersion: "3.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/", credit: "One by Ana Example", sourceUrl: "https://example.org/one", downloadUrl: "https://example.org/one.mp3", format: "mp3", durationSeconds: 100,
};
const file = (over: object = {}) => ({ version: 1, artists: [artist], releases: [release], tracks: [track], ...over });

describe("music list", () => {
  it("keeps only checked tracks, and only the artists and releases they use", () => {
    const list = parseMusicList(file({
      artists: [artist, { ...artist, key: "ben", name: "Ben" }],
      releases: [release, { ...release, key: "ben-lp", artist: "ben" }],
      tracks: [track, { ...track, key: "ben-one", artist: "ben", release: "ben-lp", checked: false }],
    }));
    assert.deepEqual(list.tracks.map((t) => t.key), ["ana-one"]);
    assert.deepEqual(list.artists.map((a) => a.key), ["ana"]);
    assert.deepEqual(list.releases.map((r) => r.key), ["ana-first"]);
    assert.equal(list.unchecked, 1);
  });

  it("refuses music without an open licence, a version, or a known release, and names every entry", () => {
    const broken = file({ tracks: [{ ...track, license: "ALL_RIGHTS_RESERVED" }, { ...track, key: "b", licenseVersion: null }, { ...track, key: "c", release: "nope" }, { ...track, key: "d", downloadUrl: "http://example.org/x.mp3" }] });
    assert.throws(() => parseMusicList(file({ tracks: [{ ...track, license: "CC_BY" }] })), /not the one of this license/);
    assert.throws(() => parseMusicList(broken), (error: Error) => ["track ana-one: license", "track b: licenseVersion", "track c: unknown release nope", "track d: downloadUrl"].every((text) => error.message.includes(text)));
  });

  it("refuses a key used twice and two songs with the same number", () => {
    assert.throws(() => parseMusicList(file({ tracks: [track, track] })), /used twice/);
    assert.throws(() => parseMusicList(file({ tracks: [track, { ...track, key: "ana-two" }] })), /two tracks number 1/);
  });

  it("writes the credit, source and exact licence on the first three lines", () => {
    const list = parseMusicList(file());
    const lines = trackDescription(list.tracks[0]!, list.artists[0]!, null).split("\n");
    assert.deepEqual(lines.slice(0, 3), ["One by Ana Example", "License: CC BY-SA 3.0, https://creativecommons.org/licenses/by-sa/3.0/", "Source: https://example.org/one"]);
    const credit = '"One" by Ana. Released under CC BY-SA 3.0: https://creativecommons.org/licenses/by-sa/3.0/ Source: https://example.org/one';
    assert.deepEqual(trackDescription({ ...list.tracks[0]!, credit }, list.artists[0]!, null).split("\n").slice(0, 4), ['"One" by Ana.', "Released under CC BY-SA 3.0: https://creativecommons.org/licenses/by-sa/3.0/", "Source: https://example.org/one"]);
    assert.equal(artistBio(list.artists[0]!), "Openly licensed recordings by Ana Example.\n\nFind Ana Example at https://example.org/ana");
  });

  it("names licences and reads partial dates", () => {
    assert.equal(licenseName("CC_BY_NC_ND", "4.0"), "CC BY-NC-ND 4.0");
    assert.equal(licenseName("PUBLIC_DOMAIN"), "Public domain");
    assert.equal(appLicense("PUBLIC_DOMAIN"), "CC0");
    assert.equal(parseListDate("1927").toISOString(), "1927-01-01T00:00:00.000Z");
    assert.equal(parseListDate("2014-06-09").toISOString(), "2014-06-09T00:00:00.000Z");
  });
});

describe("stable ids", () => {
  it("are valid UUIDs for the app's routes, and never change", () => {
    assert.match(stableId("track:x"), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(stableId("track:x"), stableId("track:x"));
    assert.notEqual(stableId("track:x"), stableId("track:y"));
    assert.ok(chance("a") >= 0 && chance("a") < 1);
  });
});

describe("files", () => {
  it("tells audio from an error page", () => {
    assert.equal(looksLike("mp3", Buffer.from("ID3\u0004")), true);
    assert.equal(looksLike("mp3", Buffer.from([0xff, 0xfb, 0x90, 0])), true);
    assert.equal(looksLike("ogg", Buffer.from("OggS")), true);
    assert.equal(looksLike("mp3", Buffer.from("<!doctype html>")), false);
  });
  it("draws every kind of picture", async () => {
    for (const [purpose, width, height] of [["ARTWORK", 640, 640], ["AVATAR", 640, 640], ["BANNER", 2480, 520]] as const)
      for (let i = 0; i < 12; i++) {
        const meta = await sharp(Buffer.from(drawPicture(`test-${i}`, purpose))).png().toBuffer({ resolveWithObject: true });
        assert.deepEqual([meta.info.width, meta.info.height], [width, height]);
      }
  });
});

describe("made-up listeners", () => {
  it("have usable, unique names, and every playlist has an owner", () => {
    const keys = LISTENERS.map((l) => l.key);
    assert.equal(new Set(keys).size, keys.length);
    for (const key of keys) assert.match(key, USERNAME_PATTERN);
    for (const idea of PLAYLISTS) assert.ok(keys.includes(idea.owner), idea.key);
  });
});

const now = new Date("2030-05-10T12:00:00Z");
const DAY = 86_400_000;
const people = LISTENERS.map((l) => ({ ...l, id: stableId(l.key), createdAt: new Date(now.getTime() - 100 * DAY) }));
const song = (n: number): WorldTrack => ({
  id: stableId(`t${n}`), key: `t${n}`, artistId: stableId(`a${n % 6}`), artistKey: `a${n % 6}`, genre: ["rock", "ambient", "jazz-blues"][n % 3]!, tags: [], durationMs: 180_000,
  publishedAt: new Date(now.getTime() - (5 + n) * DAY), collectionId: null,
});
const songs = Array.from({ length: 30 }, (_, n) => song(n));
const artists = Array.from({ length: 6 }, (_, n) => ({ id: stableId(`a${n}`), key: `a${n}`, createdAt: new Date(now.getTime() - 60 * DAY) }));
const social = (tracks = songs) => buildSocial({ listeners: people, artists, tracks, collections: [], now });

describe("made-up activity", () => {
  it("never acts in an artist's name", () => {
    const ids = new Set(artists.map((a) => a.id));
    const { follows, trackLikes, trackReposts, comments, commentLikes } = social();
    assert.ok(trackLikes.length > 100 && comments.length > 20 && follows.length > 20);
    for (const id of [...follows.map((f) => f.followerId), ...[...trackLikes, ...trackReposts, ...commentLikes].map((r) => r.userId), ...comments.map((c) => c.authorId)]) assert.ok(!ids.has(id));
  });

  it("stays between the upload and now, and never follows oneself", () => {
    const published = new Map(songs.map((t) => [t.id, t.publishedAt]));
    const { trackLikes, comments, follows } = social();
    for (const row of [...trackLikes, ...comments]) assert.ok(row.createdAt >= published.get(row.trackId)! && row.createdAt <= now);
    for (const follow of follows) assert.notEqual(follow.followerId, follow.followingId);
  });

  it("gives a new upload fewer likes than plays, and more of both later", () => {
    const fresh = Array.from({ length: 40 }, (_, n) => ({ ...song(n), publishedAt: new Date(now.getTime() - 2 * DAY) }));
    const likes = (at: Date) => buildSocial({ listeners: people, artists, tracks: fresh, collections: [], now: at }).trackLikes.length;
    const plays = (at: Date) => fresh.reduce((sum, t) => sum + playsOf(t, people, at).length, 0);
    const later = new Date(now.getTime() + 40 * DAY);
    assert.ok(likes(now) < plays(now) / 2, `${likes(now)} likes, ${plays(now)} plays`);
    assert.ok(likes(later) > likes(now) * 3 && plays(later) > plays(now) * 3);
  });

  it("does not change for the other songs when one is added", () => {
    const key = (rows: { userId: string; trackId: string }[]) => rows.map((r) => `${r.userId}:${r.trackId}`);
    const bigger = new Set(key(social([...songs, song(99)]).trackLikes));
    for (const like of key(social().trackLikes)) assert.ok(bigger.has(like));
  });

  it("adds only the new days when it runs again later", () => {
    const before = playsOf(songs[0]!, people, now);
    const later = playsOf(songs[0]!, people, new Date(now.getTime() + 7 * DAY));
    const known = new Set(before.map((p) => p.id));
    assert.ok(before.length > 0);
    for (const play of later.filter((p) => !known.has(p.id))) assert.ok(play.createdAt > now);
    assert.ok(before.every((play) => later.some((p) => p.id === play.id)));
    assert.ok(before.every((play) => play.createdAt <= now && play.createdAt >= songs[0]!.publishedAt && now.getTime() - play.createdAt.getTime() <= PLAY_WINDOW_DAYS * DAY));
  });

  it("fills playlists with fitting songs, at most three by one artist, or not at all", () => {
    const idea = { key: "x", owner: "nightbus", title: "X", description: null, genres: ["rock"], tags: [], size: 8 };
    const chosen = choosePlaylistTracks(idea, songs);
    assert.ok(chosen.length >= MIN_PLAYLIST_TRACKS && chosen.every((t) => t.genre === "rock"));
    for (const key of new Set(chosen.map((t) => t.artistKey))) assert.ok(chosen.filter((t) => t.artistKey === key).length <= 3);
    assert.deepEqual(choosePlaylistTracks({ ...idea, genres: ["polka"] }, songs), []);
  });
});
