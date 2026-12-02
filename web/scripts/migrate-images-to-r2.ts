/**
 * One-time migration: moves any inline `data:image/…` base64 photos stored in
 * Postgres (`experiences.media`, `events.image_url`, and `settings` CMS/meta rows)
 * into Cloudflare R2 as compressed WebP files and replaces them with `https://…` URLs.
 *
 * Usage:
 *   DATABASE_URL=postgres://... \
 *   R2_ACCOUNT_ID=... R2_BUCKET=raw-planet-media R2_API_TOKEN=... R2_PUBLIC_URL=https://... \
 *   npx tsx scripts/migrate-images-to-r2.ts [--dry-run]
 */
import { eq, like, or } from "drizzle-orm";
import { createDb, schema } from "../src/lib/db";
import { externalizeInlineImages, getR2Config, isInlineDataImage } from "../src/lib/r2";

const dryRun = process.argv.includes("--dry-run");

function countInlineBytes(node: unknown): { count: number; bytes: number } {
  let count = 0;
  let bytes = 0;
  function walk(v: unknown) {
    if (typeof v === "string") {
      if (isInlineDataImage(v)) {
        count += 1;
        bytes += v.length;
      }
      return;
    }
    if (Array.isArray(v)) {
      for (const item of v) walk(item);
      return;
    }
    if (v && typeof v === "object") {
      for (const item of Object.values(v as Record<string, unknown>)) walk(item);
    }
  }
  walk(node);
  return { count, bytes };
}

async function main() {
  const r2 = getR2Config();
  if (!r2 && !dryRun) {
    throw new Error("Set R2_ACCOUNT_ID, R2_BUCKET, R2_API_TOKEN, and R2_PUBLIC_URL before running.");
  }

  const db = await createDb();
  const memo = new Map<string, string>();
  let totalFound = 0;
  let totalBytesBefore = 0;
  let rowsUpdated = 0;

  // 1. experiences.media
  const expRows = await db.select({ id: schema.experiences.id, slug: schema.experiences.slug, media: schema.experiences.media }).from(schema.experiences);
  for (const row of expRows) {
    const stats = countInlineBytes(row.media);
    if (!stats.count) continue;
    totalFound += stats.count;
    totalBytesBefore += stats.bytes;
    console.log(`experiences/${row.slug}: ${stats.count} inline image(s) (${(stats.bytes / 1024).toFixed(1)} KB)`);
    if (!dryRun) {
      const nextMedia = await externalizeInlineImages(row.media, { folder: "uploads", memo });
      await db.update(schema.experiences).set({ media: nextMedia, updatedAt: new Date() }).where(eq(schema.experiences.id, row.id));
      rowsUpdated += 1;
    }
  }

  // 2. events.image_url
  const eventRows = await db.select({ id: schema.events.id, slug: schema.events.slug, imageUrl: schema.events.imageUrl }).from(schema.events);
  for (const row of eventRows) {
    if (!row.imageUrl || !isInlineDataImage(row.imageUrl)) continue;
    totalFound += 1;
    totalBytesBefore += row.imageUrl.length;
    console.log(`events/${row.slug}: 1 inline image (${(row.imageUrl.length / 1024).toFixed(1)} KB)`);
    if (!dryRun) {
      const nextUrl = await externalizeInlineImages(row.imageUrl, { folder: "uploads", memo });
      await db.update(schema.events).set({ imageUrl: nextUrl, updatedAt: new Date() }).where(eq(schema.events.id, row.id));
      rowsUpdated += 1;
    }
  }

  // 3. settings (published siteContent, drafts, version history, and expMeta)
  const settingRows = await db
    .select({ key: schema.settings.key, value: schema.settings.value })
    .from(schema.settings)
    .where(
      or(
        like(schema.settings.key, "siteContent:%"),
        like(schema.settings.key, "siteContentDraft:%"),
        like(schema.settings.key, "siteContentRev:%"),
        like(schema.settings.key, "expMeta:%"),
      ),
    );
  for (const row of settingRows) {
    const stats = countInlineBytes(row.value);
    if (!stats.count) continue;
    totalFound += stats.count;
    totalBytesBefore += stats.bytes;
    console.log(`settings/${row.key}: ${stats.count} inline image(s) (${(stats.bytes / 1024).toFixed(1)} KB)`);
    if (!dryRun) {
      const nextValue = await externalizeInlineImages(row.value, { folder: "uploads", memo });
      await db.update(schema.settings).set({ value: nextValue, updatedAt: new Date() }).where(eq(schema.settings.key, row.key));
      rowsUpdated += 1;
    }
  }

  console.log(
    dryRun
      ? `\n[dry-run] Found ${totalFound} inline image references (~${(totalBytesBefore / 1024 / 1024).toFixed(2)} MB in Postgres).`
      : `\nMigrated ${memo.size} unique image(s) across ${totalFound} reference(s) in ${rowsUpdated} row(s), removing ~${(totalBytesBefore / 1024 / 1024).toFixed(2)} MB from Postgres.`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
