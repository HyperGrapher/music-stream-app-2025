/**
 * Stable ids and stable "chance". Everything the loader creates gets its id from a key, and every made-up like, play
 * or comment is decided by hashing its own key. So running the loader again finds the same rows instead of adding
 * copies, and adding a song to the list does not reshuffle what the other songs already have.
 */
import { createHash } from "node:crypto";

/** Accounts the loader owns, and nothing else. `.invalid` never resolves, so no mail can reach (or reset) them. */
export const ACCOUNT_DOMAIN = "open-music.invalid";
export const artistEmail = (artistKey: string) => `${artistKey}@artists.${ACCOUNT_DOMAIN}`;
export const listenerEmail = (listenerKey: string) => `${listenerKey}@listeners.${ACCOUNT_DOMAIN}`;

/** Every object the loader stores lives under this prefix. */
export const STORAGE_PREFIX = "open-music/";

const hash = (key: string) => createHash("sha256").update(`open-music:${key}`).digest();

/** A UUID (version 5 layout) that is always the same for the same key. */
export function stableId(key: string): string {
  const bytes = Buffer.from(hash(key).subarray(0, 16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

/** A number in [0, 1) that is always the same for the same key. */
export const chance = (key: string) => hash(key).readUIntBE(0, 6) / 2 ** 48;

/** A whole number from `min` to `max` (both included). */
export const stableInt = (key: string, min: number, max: number) => min + Math.floor(chance(key) * (max - min + 1));

export const stablePick = <T>(key: string, items: readonly T[]): T => items[stableInt(key, 0, items.length - 1)]!;

/** 64 hex characters, for the keyed listener hash of anonymous plays. */
export const stableHex = (key: string) => hash(key).toString("hex");
