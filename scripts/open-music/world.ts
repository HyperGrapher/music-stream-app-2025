/**
 * Everything the made-up listeners do: who follows, likes, reposts, comments on and plays what, and what goes into
 * their playlists. Pure functions of the keys and dates (see identity.ts), so the result never depends on the order of
 * the list or on earlier runs. Artists never act: no likes, follows, comments or reposts in their name.
 */
import type { PlaySource } from "../../src/generated/prisma/enums";
import { chance, stableHex, stableId, stableInt, stablePick } from "./identity";
import { commentLinesFor, type Listener, MIN_PLAYLIST_TRACKS, type PlaylistIdea, REPLY_LINES, TALK_GENRES } from "./people";

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** Plays are only ever made for this many days back (charts look at 7, insights at 90). */
export const PLAY_WINDOW_DAYS = 120;

export interface WorldTrack {
  id: string;
  key: string;
  artistId: string;
  artistKey: string;
  genre: string;
  tags: string[];
  durationMs: number;
  publishedAt: Date;
  /** The album, EP or single it is on. */
  collectionId: string | null;
}
export interface WorldListener extends Listener {
  id: string;
  createdAt: Date;
}
export interface WorldCollection {
  id: string;
  key: string;
  ownerId: string;
  genres: string[];
  publishedAt: Date;
}

/** How popular something is, 0.08 to 1: a few hits and a long tail. */
export const heat = (key: string) => 0.08 + 0.92 * chance(`heat:${key}`) ** 2.4;

/** A song does better when its artist is popular, and talk reaches fewer people than music. */
export const trackHeat = (track: Pick<WorldTrack, "key" | "artistKey" | "genre">) =>
  Math.min(1, heat(track.key) * (0.5 + 0.8 * chance(`fame:${track.artistKey}`))) * (TALK_GENRES.has(track.genre) ? 0.35 : 1);

/** A new upload collects its likes and comments over its first weeks, like its plays. Grows with every later run. */
const settled = (publishedAt: Date, now: Date) => Math.min(1, Math.max(0, now.getTime() - publishedAt.getTime()) / (45 * DAY));

const suits = (listener: Listener, genre: string) => listener.genres.includes(genre);
/** A moment between the later of two dates and `until`, stable for the key. */
const between = (key: string, a: Date, b: Date, until: Date) => {
  const start = Math.max(a.getTime(), b.getTime());
  return new Date(start + Math.max(0, until.getTime() - start) * chance(`${key}:at`));
};

/** Songs for a playlist idea: the genres and tags it asks for, at most three by one artist. Empty when too few fit. */
export function choosePlaylistTracks<T extends Pick<WorldTrack, "key" | "artistKey" | "genre" | "tags">>(idea: PlaylistIdea, tracks: readonly T[]): T[] {
  const fitting = tracks
    .filter((t) => (idea.genres.length === 0 ? !TALK_GENRES.has(t.genre) : idea.genres.includes(t.genre)))
    .map((track) => ({
      track,
      score: chance(`playlist:${idea.key}:${track.key}`) + heat(track.key) * 0.5 + (track.tags.some((tag) => idea.tags.includes(tag)) ? 0.5 : 0),
    }))
    .sort((a, b) => b.score - a.score || a.track.key.localeCompare(b.track.key));
  const perArtist = new Map<string, number>();
  const chosen: T[] = [];
  for (const { track } of fitting) {
    const used = perArtist.get(track.artistKey) ?? 0;
    if (used >= 3 || chosen.length >= idea.size) continue;
    perArtist.set(track.artistKey, used + 1);
    chosen.push(track);
  }
  return chosen.length >= MIN_PLAYLIST_TRACKS ? chosen : [];
}

export interface Social {
  follows: { followerId: string; followingId: string; createdAt: Date }[];
  trackLikes: { userId: string; trackId: string; createdAt: Date }[];
  trackReposts: { userId: string; trackId: string; createdAt: Date }[];
  collectionLikes: { userId: string; collectionId: string; createdAt: Date }[];
  collectionReposts: { userId: string; collectionId: string; createdAt: Date }[];
  comments: { id: string; authorId: string; trackId: string; parentId: string | null; content: string; timestampSeconds: number | null; createdAt: Date }[];
  commentLikes: { userId: string; commentId: string; createdAt: Date }[];
}

export function buildSocial(input: {
  listeners: readonly WorldListener[];
  artists: readonly { id: string; key: string; createdAt: Date }[];
  tracks: readonly WorldTrack[];
  collections: readonly WorldCollection[];
  now: Date;
}): Social {
  const { listeners, artists, tracks, collections, now } = input;
  const out: Social = { follows: [], trackLikes: [], trackReposts: [], collectionLikes: [], collectionReposts: [], comments: [], commentLikes: [] };
  const genresOf = new Map<string, Set<string>>();
  for (const track of tracks) genresOf.set(track.artistId, (genresOf.get(track.artistId) ?? new Set()).add(track.genre));

  for (const listener of listeners) {
    for (const artist of artists) {
      const key = `follow:${listener.key}:${artist.key}`;
      const match = [...(genresOf.get(artist.id) ?? [])].some((genre) => suits(listener, genre));
      if (chance(key) < (match ? 0.5 : 0.1) * (0.3 + chance(`fame:${artist.key}`)) * listener.energy)
        out.follows.push({ followerId: listener.id, followingId: artist.id, createdAt: between(key, listener.createdAt, artist.createdAt, now) });
    }
    for (const other of listeners) {
      const key = `friend:${listener.key}:${other.key}`;
      if (other.key === listener.key) continue;
      const shared = other.genres.filter((genre) => suits(listener, genre)).length;
      if (chance(key) < (0.008 + 0.018 * shared) * other.energy)
        out.follows.push({ followerId: listener.id, followingId: other.id, createdAt: between(key, listener.createdAt, other.createdAt, now) });
    }
    for (const track of tracks) {
      const likely = trackHeat(track) * (suits(listener, track.genre) ? 0.85 : 0.14) * listener.energy * settled(track.publishedAt, now);
      const like = `like:${listener.key}:${track.key}`;
      if (chance(like) < likely) out.trackLikes.push({ userId: listener.id, trackId: track.id, createdAt: between(like, listener.createdAt, track.publishedAt, now) });
      const repost = `repost:${listener.key}:${track.key}`;
      if (chance(repost) < likely * 0.14) out.trackReposts.push({ userId: listener.id, trackId: track.id, createdAt: between(repost, listener.createdAt, track.publishedAt, now) });
    }
    for (const collection of collections) {
      if (collection.ownerId === listener.id) continue;
      const likely = heat(collection.key) * (collection.genres.some((genre) => suits(listener, genre)) ? 0.6 : 0.15) * listener.energy * settled(collection.publishedAt, now);
      const like = `like-set:${listener.key}:${collection.key}`;
      if (chance(like) < likely) out.collectionLikes.push({ userId: listener.id, collectionId: collection.id, createdAt: between(like, listener.createdAt, collection.publishedAt, now) });
      const repost = `repost-set:${listener.key}:${collection.key}`;
      if (chance(repost) < likely * 0.12) out.collectionReposts.push({ userId: listener.id, collectionId: collection.id, createdAt: between(repost, listener.createdAt, collection.publishedAt, now) });
    }
  }

  for (const track of tracks) {
    const fans = listeners.filter((l) => suits(l, track.genre));
    const pool = fans.length > 4 ? fans : listeners;
    const count = Math.floor(trackHeat(track) * 10 * (0.3 + 0.7 * chance(`comments:${track.key}`)) * settled(track.publishedAt, now) + 0.25);
    // Each line at most once per track.
    const lines = [...commentLinesFor(track.genre)].sort((a, b) => chance(`line:${track.key}:${a}`) - chance(`line:${track.key}:${b}`));
    for (let i = 0; i < count; i++) {
      const key = `comment:${track.key}:${i}`;
      const author = stablePick(`${key}:author`, pool);
      const id = stableId(key);
      const createdAt = between(key, author.createdAt, track.publishedAt, now);
      const timed = chance(`${key}:timed`) < 0.7;
      out.comments.push({
        id, authorId: author.id, trackId: track.id, parentId: null, content: lines[i % lines.length]!,
        timestampSeconds: timed ? stableInt(`${key}:second`, 2, Math.max(2, Math.floor((track.durationMs / 1000) * 0.92))) : null,
        createdAt,
      });
      const replier = stablePick(`${key}:replier`, listeners);
      const repliedAt = new Date(createdAt.getTime() + HOUR * (0.3 + 40 * chance(`${key}:delay`)));
      if (chance(`${key}:reply`) < 0.28 && replier.id !== author.id && repliedAt <= now && repliedAt >= replier.createdAt)
        out.comments.push({ id: stableId(`${key}:reply`), authorId: replier.id, trackId: track.id, parentId: id, content: stablePick(`${key}:reply-line`, REPLY_LINES), timestampSeconds: null, createdAt: repliedAt });
      for (const listener of listeners) {
        const like = `comment-like:${listener.key}:${id}`;
        if (listener.id !== author.id && chance(like) < 0.03 * listener.energy)
          out.commentLikes.push({ userId: listener.id, commentId: id, createdAt: between(like, createdAt, listener.createdAt, now) });
      }
    }
  }
  return out;
}

const COUNTRIES = ["US", "US", "US", "GB", "GB", "DE", "DE", "TR", "TR", "FR", "BR", "NL", "SE", "JP", "ES", "IT", "CA", null] as const;
const SOURCES: readonly PlaySource[] = [
  "TRACK_PAGE", "TRACK_PAGE", "TRACK_PAGE", "TRACK_PAGE", "PROFILE", "PROFILE", "PROFILE", "HOME", "HOME", "HOME",
  "DISCOVER", "DISCOVER", "DISCOVER", "FEED", "FEED", "SEARCH", "SEARCH", "COLLECTION", "COLLECTION", "COLLECTION", "LIBRARY", "CHARTS", "EMBED",
];

export interface WorldPlay {
  id: string;
  trackId: string;
  listenerId: string | null;
  clientHash: string | null;
  collectionId: string | null;
  source: PlaySource;
  countryCode: string | null;
  counted: true;
  listenedMs: number;
  completed: boolean;
  createdAt: Date;
}

/**
 * Plays of one track, one day at a time: a track's plays on a given day are always the same. Running the loader again
 * later therefore fills in only the days since, which is also how the demo's weekly charts stay alive.
 */
export function playsOf(track: WorldTrack, listeners: readonly WorldListener[], now: Date, collections: readonly { id: string; publishedAt: Date }[] = []): WorldPlay[] {
  const today = Math.floor(now.getTime() / DAY);
  const first = Math.max(Math.floor(track.publishedAt.getTime() / DAY), today - PLAY_WINDOW_DAYS + 1);
  // Busy listeners play more: they stand in the draw several times.
  const byEnergy = listeners.flatMap((l) => Array.from({ length: Math.ceil(l.energy * 3) }, () => l));
  const fans = byEnergy.filter((l) => suits(l, track.genre));
  const plays: WorldPlay[] = [];
  for (let day = first; day <= today; day++) {
    const dayKey = `plays:${track.key}:${day}`;
    const age = day - track.publishedAt.getTime() / DAY;
    const weekend = new Date(day * DAY).getUTCDay() % 6 === 0 ? 1.3 : 1;
    const mean = trackHeat(track) * 5.5 * (1 + 0.9 * Math.exp(-Math.max(0, age) / 10)) * weekend * (0.5 + chance(`${dayKey}:mood`));
    const count = Math.floor(mean + chance(`${dayKey}:rest`));
    for (let i = 0; i < count; i++) {
      const key = `${dayKey}:${i}`;
      const createdAt = new Date(day * DAY + Math.floor(chance(`${key}:time`) * DAY));
      if (createdAt < track.publishedAt || createdAt > now) continue;
      const signedIn = chance(`${key}:signed-in`) < 0.55;
      const candidate = stablePick(`${key}:who`, fans.length > 0 && chance(`${key}:fan`) < 0.75 ? fans : byEnergy);
      const listener = signedIn && candidate.createdAt <= createdAt ? candidate : null;
      const completed = chance(`${key}:completed`) < 0.62;
      const picked = stablePick(`${key}:source`, SOURCES);
      // From an album or one of the playlists it is on, once that exists.
      const sets = picked === "COLLECTION" ? collections.filter((c) => c.publishedAt <= createdAt) : [];
      const source = picked === "COLLECTION" && sets.length === 0 ? "TRACK_PAGE" : picked;
      plays.push({
        id: stableId(key),
        trackId: track.id,
        listenerId: listener?.id ?? null,
        clientHash: listener ? null : stableHex(`${key}:client`),
        collectionId: sets.length > 0 ? stablePick(`${key}:set`, sets).id : null,
        source,
        countryCode: listener?.countryCode ?? stablePick(`${key}:country`, COUNTRIES),
        counted: true,
        listenedMs: Math.round(track.durationMs * (completed ? 0.95 : 0.1 + 0.6 * chance(`${key}:listened`))),
        completed,
        createdAt,
      });
    }
  }
  return plays;
}
