import "server-only";
import { eq, like } from "drizzle-orm";
import { isSafeHttpUrl } from "@/app/api/_lib/http";
import { setSetting } from "@/lib/automation/settings";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";

const PREFIX = "reviewSourceUrl:";
const keyFor = (reviewId: string) => `${PREFIX}${reviewId}`;

/** Fetches all stored original-review links as Map<reviewId, url>. */
export async function getAllReviewSourceUrls(): Promise<Map<string, string>> {
  const db = await getDb();
  const rows = await db.select().from(settings).where(like(settings.key, `${PREFIX}%`));
  const out = new Map<string, string>();
  for (const r of rows) {
    const id = r.key.slice(PREFIX.length);
    if (typeof r.value === "string" && isSafeHttpUrl(r.value)) {
      out.set(id, r.value);
    }
  }
  return out;
}

/** Saves or clears the original-review URL for a review. */
export async function saveReviewSourceUrl(reviewId: string, url: string | null): Promise<void> {
  const trimmed = url?.trim() ?? "";
  if (!trimmed) {
    const db = await getDb();
    await db.delete(settings).where(eq(settings.key, keyFor(reviewId)));
    return;
  }
  if (!isSafeHttpUrl(trimmed)) {
    throw new Error("Original review link must be a full https:// link.");
  }
  await setSetting(keyFor(reviewId), trimmed);
}
