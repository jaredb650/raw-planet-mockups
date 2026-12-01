/**
 * Finds the photo behind an `/uploads/<file>` address.
 *
 * The page that printed the address usually ran in this same process and has
 * already put the photo in the in-memory store. When it did not (a cold start,
 * another server instance), every place a public page can show an uploaded
 * photo is read once and the store is filled from that.
 */
import "server-only";
import { like, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { events, experiences, settings } from "@/lib/db/schema";
import { getUploadedImage, withUploadedImagePaths, type UploadedImage } from "./uploaded-images";

/** A made-up file name must not make every request re-read the database. */
const RELOAD_COOLDOWN_MS = 5_000;
let lastReloadMs = 0;
let reloading: Promise<void> | null = null;

async function reload(): Promise<void> {
  const db = await getDb();
  const [experienceRows, eventRows, contentRows] = await Promise.all([
    db.select({ media: experiences.media }).from(experiences),
    db.select({ imageUrl: events.imageUrl }).from(events),
    // Published website wording and per-experience details. Drafts and old versions use other key prefixes.
    db
      .select({ value: settings.value })
      .from(settings)
      .where(or(like(settings.key, "siteContent:%"), like(settings.key, "expMeta:%"))),
  ]);
  // Walking the records registers every inline photo it meets.
  withUploadedImagePaths([experienceRows, eventRows, contentRows]);
}

export async function findUploadedImage(file: string): Promise<UploadedImage | undefined> {
  const known = getUploadedImage(file);
  if (known) return known;
  if (!reloading) {
    if (Date.now() - lastReloadMs < RELOAD_COOLDOWN_MS) return undefined;
    lastReloadMs = Date.now();
    reloading = reload()
      .catch((err) => console.error("[uploads] could not read uploaded photos", err))
      .finally(() => {
        reloading = null;
      });
  }
  await reloading;
  return getUploadedImage(file);
}
