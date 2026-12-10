import { revalidateTag, unstable_cache } from "next/cache";

/** CACHE-02: every cache tag in one place, so the strings used to store and to invalidate cannot drift apart. */
export const cacheTag = {
  discover: "discover:public",
  charts: "charts",
  tag: (tag: string) => `tag:${tag}`,
} as const;

/** Mark tagged entries stale (served once more while they refresh). A no-op outside a Next request, e.g. in tests. */
export function invalidate(...tags: string[]) {
  for (const tag of tags) {
    try {
      revalidateTag(tag, "max");
    } catch {
      // No Next runtime (tests, scripts): nothing is cached, so nothing to invalidate.
    }
  }
}

/** Thrown inside a cached computation to say "do not store this result" (for example an empty chart). */
class NotCacheable<T> extends Error {
  constructor(readonly value: T) {
    super("not cacheable");
  }
}

/**
 * CACHE-02: viewer-independent data shared by every instance through Next's data cache (an in-memory `Map` is per
 * lambda). Only call it for results that do not depend on who is asking. Outside a Next request (integration tests,
 * scripts) there is no cache and the computation just runs. A result for which `keep` is false is returned but not stored. `tags` let `invalidate()` drop the entry early.
 */
export async function sharedCache<T>(key: string[], ttlSeconds: number, compute: () => Promise<T>, keep: (value: T) => boolean = () => true, tags: string[] = []): Promise<T> {
  try {
    return await unstable_cache(
      async () => {
        const value = await compute();
        if (!keep(value)) throw new NotCacheable(value);
        return value;
      },
      key,
      { revalidate: ttlSeconds, tags },
    )();
  } catch (error) {
    if (error instanceof NotCacheable) return error.value as T;
    // No incremental cache outside a Next request: compute directly.
    if (error instanceof Error && /incrementalCache|static generation store|outside a request scope/i.test(error.message)) return compute();
    throw error;
  }
}

/** A tag or genre on a public track or collection changed: refresh the shared landing data and every affected /tags page. */
export function invalidatePublic(...labels: (string | string[] | null | undefined)[]) {
  const names = labels.flatMap((label) => (Array.isArray(label) ? label : label ? [label] : []));
  invalidate(cacheTag.discover, ...new Set(names.map((name) => cacheTag.tag(name.trim().toLowerCase().replace(/^#/, "").slice(0, 40)))));
}
