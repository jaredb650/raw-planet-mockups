/**
 * Tag-based data caching for public Postgres reads.
 *
 * Cuts database egress by orders of magnitude on Vercel while still updating
 * immediately whenever the host saves a change in Admin (or a guest RSVPs).
 * Falls back cleanly to direct execution in unit tests / CLI scripts where
 * Next.js's incremental cache is not mounted.
 */
import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";

export const PUBLIC_CACHE_TAGS = {
  experiences: "public:experiences",
  siteContent: "public:site-content",
  events: "public:events",
  reviews: "public:reviews",
} as const;

export type PublicCacheKey = keyof typeof PUBLIC_CACHE_TAGS;

/**
 * Wraps a read-only DB loader in `unstable_cache`.
 * Defaults to a 5-minute TTL plus instant on-demand invalidation via `revalidatePublicCache`.
 */
export function cachedPublicQuery<TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
  keyParts: string[],
  opts: { tags: PublicCacheKey[]; revalidate?: number },
): (...args: TArgs) => Promise<TResult> {
  const tags = opts.tags.map((k) => PUBLIC_CACHE_TAGS[k]);
  const revalidate = opts.revalidate ?? 300;
  const wrapped = unstable_cache(fn, keyParts, { tags, revalidate });

  return async (...args: TArgs): Promise<TResult> => {
    if (process.env.VITEST === "true" || process.env.NODE_ENV === "test") {
      return fn(...args);
    }
    try {
      return await wrapped(...args);
    } catch (err) {
      // Outside a Next.js request/cache context (e.g. scripts or standalone tests), run directly.
      if (err instanceof Error && /incrementalCache|staticGenerationAsyncStorage|outside a request/i.test(err.message)) {
        return fn(...args);
      }
      throw err;
    }
  };
}

/** Immediately expires one or more public data-cache tags after a write. */
export function revalidatePublicCache(...keys: PublicCacheKey[]): void {
  for (const key of keys) {
    try {
      revalidateTag(PUBLIC_CACHE_TAGS[key], { expire: 0 });
    } catch {
      // Ignore when called outside Next.js (scripts, unit tests).
    }
  }
}
