/** Files: fetches the music and pictures, and stores them in the bucket. */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { DeleteObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

import { analyse } from "../../prisma/seed/demo-media";
import type { ComputedWaveform } from "../../src/lib/waveform-compute";
import { buildPublicObjectUrl } from "../../src/server/api/routers/upload-lifecycle";
import type { ListTrack } from "./list";

export interface Storage {
  bucket: string;
  put(key: string, body: Buffer | string, contentType: string, cacheControl?: string): Promise<void>;
  remove(key: string): Promise<void>;
  /** Everything in the bucket. */
  list(): Promise<{ key: string; size: number }[]>;
  /** Address of a public object, or null when the bucket has no public address (the app then signs links). */
  publicUrl(key: string): string | null;
}

/** The app's own bucket, from the same R2_* variables the app uses. */
export function r2Storage(env: NodeJS.ProcessEnv = process.env): Storage {
  const missing = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"].filter((name) => !env[name]);
  if (missing.length > 0) throw new Error(`Set ${missing.join(", ")} (see .env.example)`);
  const bucket = env.R2_BUCKET_NAME!;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID!, secretAccessKey: env.R2_SECRET_ACCESS_KEY! },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return {
    bucket,
    async put(key, body, contentType, cacheControl) {
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, CacheControl: cacheControl }));
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
    async list() {
      const files: { key: string; size: number }[] = [];
      let token: string | undefined;
      do {
        const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }));
        for (const object of page.Contents ?? []) files.push({ key: object.Key!, size: object.Size ?? 0 });
        token = page.NextContinuationToken;
      } while (token);
      return files;
    },
    publicUrl: (key) => (env.R2_PUBLIC_BASE_URL ? buildPublicObjectUrl(env.R2_PUBLIC_BASE_URL, key) : null),
  };
}

/** Runs `work` over the items, `width` at a time. */
export async function inParallel<T>(items: readonly T[], width: number, work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: width }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
}

export const removeFiles = (storage: Storage, keys: string[]) => inParallel(keys, 8, (key) => storage.remove(key));

const ATTEMPTS = 3;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchBytes(url: string, { timeoutMs = 180_000 } = {}): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    let problem: string;
    let retry = true;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { "User-Agent": "music-stream-demo-loader" } });
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      problem = `the source answered ${response.status}`;
      retry = response.status === 429 || response.status >= 500;
    } catch (error) {
      const cause = error instanceof Error && error.cause instanceof Error ? ` (${error.cause.message})` : "";
      problem = `${error instanceof Error ? error.message : String(error)}${cause}`;
    }
    if (!retry || attempt === ATTEMPTS) throw new Error(`Could not download ${url}: ${problem}`);
    await wait(attempt * 3000);
  }
}

/** True when the bytes really are the format the list says (an error page saved as .mp3 is not). */
export function looksLike(format: ListTrack["format"], bytes: Buffer): boolean {
  if (format === "ogg") return bytes.subarray(0, 4).toString("latin1") === "OggS";
  return bytes.subarray(0, 3).toString("latin1") === "ID3" || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0);
}

export interface PreparedAudio {
  bytes: Buffer;
  waveform: ComputedWaveform;
}

/** Downloads once into `cacheDir`, checks the file, and measures it with ffmpeg. */
export function audioSource(cacheDir: string) {
  mkdirSync(cacheDir, { recursive: true });
  return async (track: ListTrack): Promise<PreparedAudio> => {
    const name = `${track.key}-${createHash("sha256").update(track.downloadUrl).digest("hex").slice(0, 8)}.${track.format}`;
    const file = join(cacheDir, name);
    let bytes: Buffer;
    try {
      bytes = readFileSync(file);
    } catch {
      bytes = await fetchBytes(track.downloadUrl);
      if (track.sha1 && createHash("sha1").update(bytes).digest("hex") !== track.sha1.toLowerCase()) throw new Error("the file is not the one that was checked (its checksum differs)");
      if (!looksLike(track.format, bytes)) throw new Error(`the source did not return an ${track.format} file`);
      writeFileSync(`${file}.part`, bytes);
      renameSync(`${file}.part`, file);
    }
    return { bytes, waveform: analyse(file) };
  };
}
