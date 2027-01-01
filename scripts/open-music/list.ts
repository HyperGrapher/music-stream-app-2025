/**
 * The list of openly licensed music (`scripts/open-music/list.json`): its format, its checks and the texts that go
 * with every track (credit, source, licence). No database or network here, so it is easy to test.
 */
import { z } from "zod";

import { GENRES } from "../../src/lib/genres";

const key = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens").max(120);
const https = z.url().startsWith("https://", "Use an https:// link").max(1000);
/** YYYY, YYYY-MM or YYYY-MM-DD. */
const date = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/, "Use YYYY-MM-DD, YYYY-MM or YYYY");
const genre = z.enum(GENRES.map((g) => g.value));

/** `PUBLIC_DOMAIN` has no value of its own in the app: it is stored as CC0, whose label reads "CC0 (public domain)". */
export const LIST_LICENSES = ["CC0", "PUBLIC_DOMAIN", "CC_BY", "CC_BY_SA", "CC_BY_ND", "CC_BY_NC", "CC_BY_NC_SA", "CC_BY_NC_ND"] as const;
export type ListLicense = (typeof LIST_LICENSES)[number];
const license = z.enum(LIST_LICENSES);

/** A cover or a photo is only used when the source shows that the picture itself is openly licensed. */
const picture = z.object({ url: https, license, licenseUrl: https, credit: z.string().trim().min(1).max(300), sourceUrl: https });

const artistSchema = z.object({
  key,
  name: z.string().trim().min(1).max(100),
  url: https,
  image: picture.nullish(),
});
const releaseSchema = z.object({
  key,
  artist: key,
  title: z.string().trim().min(1).max(100),
  type: z.enum(["ALBUM", "EP", "SINGLE", "COMPILATION"]),
  complete: z.boolean().default(false),
  releaseDate: date,
  sourceUrl: https,
  cover: picture.nullish(),
});
const trackSchema = z
  .object({
    key,
    checked: z.literal(true),
    artist: key,
    title: z.string().trim().min(1).max(100),
    featuredArtists: z.string().trim().max(200).nullish(),
    release: key.nullish(),
    trackNumber: z.number().int().positive().nullish(),
    releaseDate: date.nullish(),
    genre,
    tags: z.array(z.string()).max(30).default([]),
    license,
    licenseVersion: z.string().max(10).nullish(),
    licenseUrl: https,
    credit: z.string().trim().min(1).max(500),
    sourceUrl: https,
    downloadUrl: https,
    format: z.enum(["mp3", "ogg"]),
    /** Compared with the downloaded file when the source gives it; the file itself decides. */
    durationSeconds: z.number().positive().nullish(),
    sha1: z.string().regex(/^[0-9a-f]{40}$/i).nullish(),
    explicit: z.boolean().default(false),
    cover: picture.nullish(),
  })
  .refine((t) => t.license === "CC0" || t.license === "PUBLIC_DOMAIN" || !!t.licenseVersion, {
    message: "A CC BY licence needs its version",
    path: ["licenseVersion"],
  })
  // A slip here would show visitors the wrong terms.
  .refine((t) => !t.license.startsWith("CC_") || t.licenseUrl.includes(`/licenses/${t.license.slice(3).toLowerCase().replace(/_/g, "-")}/${t.licenseVersion}/`), {
    message: "The link is not the one of this license and version",
    path: ["licenseUrl"],
  });

export type ListPicture = z.infer<typeof picture>;
export type ListArtist = z.infer<typeof artistSchema>;
export type ListRelease = z.infer<typeof releaseSchema>;
export type ListTrack = z.infer<typeof trackSchema>;
export interface MusicList {
  artists: ListArtist[];
  releases: ListRelease[];
  tracks: ListTrack[];
  /** Entries left out because nobody has confirmed their licence yet. */
  unchecked: number;
}

const fileSchema = z.object({ version: z.literal(1), artists: z.array(z.unknown()), releases: z.array(z.unknown()), tracks: z.array(z.unknown()) });

/**
 * Reads the list. Only tracks marked `checked: true` are kept, and only the artists and releases those tracks use.
 * Every problem is reported at once, with the key of the entry it is in.
 */
export function parseMusicList(json: unknown): MusicList {
  const file = fileSchema.parse(json);
  const problems: string[] = [];
  const parseAll = <T extends { key: string }>(kind: string, schema: z.ZodType<T>, rows: unknown[]) => {
    const byKey = new Map<string, T>();
    for (const [index, row] of rows.entries()) {
      const result = schema.safeParse(row);
      const name = `${kind} ${(row as { key?: string } | null)?.key ?? `#${index + 1}`}`;
      if (!result.success) {
        for (const issue of result.error.issues) problems.push(`${name}: ${issue.path.join(".") || "entry"}: ${issue.message}`);
      } else if (byKey.has(result.data.key)) problems.push(`${name}: this key is used twice`);
      else byKey.set(result.data.key, result.data);
    }
    return byKey;
  };

  const isChecked = (row: unknown) => (row as { checked?: unknown } | null)?.checked === true;
  const tracks = parseAll("track", trackSchema, file.tracks.filter(isChecked));
  const artists = parseAll("artist", artistSchema, file.artists);
  const releases = parseAll("release", releaseSchema, file.releases);

  for (const release of releases.values()) {
    if (!artists.has(release.artist)) problems.push(`release ${release.key}: unknown artist ${release.artist}`);
  }
  const positions = new Set<string>();
  for (const track of tracks.values()) {
    if (!artists.has(track.artist)) problems.push(`track ${track.key}: unknown artist ${track.artist}`);
    if (!track.release) continue;
    const release = releases.get(track.release);
    if (!release) problems.push(`track ${track.key}: unknown release ${track.release}`);
    else if (release.type !== "COMPILATION" && release.artist !== track.artist) problems.push(`track ${track.key}: release ${release.key} belongs to ${release.artist}`);
    if (!track.trackNumber) problems.push(`track ${track.key}: a track of a release needs a trackNumber`);
    const position = `${track.release}:${track.trackNumber}`;
    if (track.trackNumber && positions.has(position)) problems.push(`track ${track.key}: release ${track.release} has two tracks number ${track.trackNumber}`);
    positions.add(position);
  }
  if (problems.length > 0) throw new Error(`The music list has ${problems.length} problem(s):\n  ${problems.join("\n  ")}`);

  const usedReleases = new Set([...tracks.values()].map((t) => t.release));
  const usedArtists = new Set([...tracks.values()].map((t) => t.artist));
  const keptReleases = [...releases.values()].filter((r) => usedReleases.has(r.key));
  for (const release of keptReleases) usedArtists.add(release.artist);
  return {
    artists: [...artists.values()].filter((a) => usedArtists.has(a.key)),
    releases: keptReleases,
    tracks: [...tracks.values()],
    unchecked: file.tracks.length - tracks.size,
  };
}

/** The app's licence value. Nothing maps to "all rights reserved": such music does not belong in the list. */
export const appLicense = (value: ListLicense) => (value === "PUBLIC_DOMAIN" ? "CC0" : value);

/** "CC BY-SA 4.0", "CC0", "Public domain". */
export function licenseName(value: ListLicense, version?: string | null): string {
  if (value === "CC0") return "CC0";
  if (value === "PUBLIC_DOMAIN") return "Public domain";
  return `${value.replace("CC_", "CC ").replace(/_/g, "-")}${version ? ` ${version}` : ""}`;
}

/** First instant of a (possibly partial) date, in UTC. */
export function parseListDate(value: string): Date {
  const [year, month = "01", day = "01"] = value.split("-");
  return new Date(`${year}-${month}-${day}T00:00:00Z`);
}

const pictureCredit = (label: string, p: ListPicture) => `${label}: ${p.credit} (${p.sourceUrl}), ${licenseName(p.license)}: ${p.licenseUrl}`;

/**
 * The credit comes first: the track page shows the first three lines without a click. A credit that already names its
 * license and source is only broken into lines; otherwise the missing part is added.
 */
export function trackDescription(track: ListTrack, artist: ListArtist, cover: ListPicture | null): string {
  return [
    track.credit.replace(/\s+(?=Released under |Licen[sc]ed under |Source: )/g, "\n"),
    ...(track.credit.includes(track.licenseUrl) ? [] : [`License: ${licenseName(track.license, track.licenseVersion)}, ${track.licenseUrl}`]),
    ...(track.credit.includes("Source: https:") || track.credit.includes(track.sourceUrl) ? [] : [`Source: ${track.sourceUrl}`]),
    ...(cover ? ["", pictureCredit("Artwork", cover)] : []),
  ].join("\n");
}

export function releaseDescription(release: ListRelease, artist: ListArtist): string {
  return [`${release.complete ? "" : "Selected tracks from "}${release.title} by ${artist.name}.`, `Source: ${release.sourceUrl}`, ...(release.cover ? ["", pictureCredit("Artwork", release.cover)] : [])].join("\n");
}

/** A catalogue text, never the artist speaking: they did not sign up here. */
export function artistBio(artist: ListArtist): string {
  return [`Openly licensed recordings by ${artist.name}.`, `Find ${artist.name} at ${artist.url}`, ...(artist.image ? [pictureCredit("Photo", artist.image)] : [])].join("\n\n");
}
