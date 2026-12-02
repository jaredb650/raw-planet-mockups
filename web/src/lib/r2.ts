/**
 * Cloudflare R2 image storage (via the Cloudflare R2 REST API — no AWS SDK needed).
 *
 * Photos uploaded through the admin are auto-oriented, resized (<= 1600px) and
 * encoded to WebP with `sharp`, named by content hash (`uploads/<sha256>.webp`),
 * and stored in R2 with immutable 1-year caching. Postgres only ever stores the
 * resulting `https://…` URL.
 */
import { createHash } from "node:crypto";
import sharp from "sharp";

const DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp|gif|avif);base64,([A-Za-z0-9+/=]+)$/i;

export type R2Config = {
  accountId: string;
  bucket: string;
  apiToken: string;
  publicUrl: string;
};

export function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const bucket = process.env.R2_BUCKET?.trim();
  const apiToken = process.env.R2_API_TOKEN?.trim();
  const publicUrl = process.env.R2_PUBLIC_URL?.trim()?.replace(/\/+$/, "");
  if (!accountId || !bucket || !apiToken || !publicUrl) return null;
  return { accountId, bucket, apiToken, publicUrl };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

export type OptimizedImage = {
  bytes: Buffer;
  width: number;
  height: number;
  contentType: "image/webp";
  extension: "webp";
  hash: string;
};

/** Auto-orient, resize to fit inside `maxDimension`, and encode to WebP. */
export async function optimizeImage(
  input: Buffer | Uint8Array,
  opts: { maxDimension?: number; quality?: number } = {},
): Promise<OptimizedImage> {
  const maxDimension = opts.maxDimension ?? 1600;
  const quality = opts.quality ?? 82;
  const { data, info } = await sharp(input, { failOn: "none" })
    .rotate()
    .resize({ width: maxDimension, height: maxDimension, fit: "inside", withoutEnlargement: true })
    .webp({ quality })
    .toBuffer({ resolveWithObject: true });

  const hash = createHash("sha256").update(data).digest("hex").slice(0, 24);
  return {
    bytes: data,
    width: info.width,
    height: info.height,
    contentType: "image/webp",
    extension: "webp",
    hash,
  };
}

/** Upload raw bytes to an R2 object key and return its public URL. */
export async function uploadBytesToR2(
  key: string,
  bytes: Buffer | Uint8Array,
  contentType: string,
  configOverride?: R2Config,
): Promise<string> {
  const cfg = configOverride ?? getR2Config();
  if (!cfg) {
    throw new Error("Cloudflare R2 is not configured (missing R2_ACCOUNT_ID, R2_BUCKET, R2_API_TOKEN, or R2_PUBLIC_URL).");
  }
  const cleanKey = key.replace(/^\/+/, "");
  // Cloudflare R2 REST API expects literal `/` path separators, with individual segments URL-encoded.
  const encodedKey = cleanKey
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.accountId)}/r2/buckets/${encodeURIComponent(cfg.bucket)}/objects/${encodedKey}`;

  const res = await fetch(endpoint, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${cfg.apiToken}`,
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
    body: new Uint8Array(bytes),
    signal: AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Cloudflare R2 upload failed (HTTP ${res.status}): ${body.slice(0, 200)}`);
  }

  return `${cfg.publicUrl}/${cleanKey}`;
}

export type UploadedR2Image = {
  url: string;
  key: string;
  width: number;
  height: number;
  bytes: number;
};

/** Optimize an image buffer and upload it to Cloudflare R2 under `<folder>/<hash>.webp`. */
export async function uploadImageToR2(
  input: Buffer | Uint8Array,
  opts: { folder?: string; maxDimension?: number; quality?: number; config?: R2Config } = {},
): Promise<UploadedR2Image> {
  const optimized = await optimizeImage(input, opts);
  const folder = (opts.folder ?? "uploads").replace(/^\/+|\/+$/g, "");
  const key = folder ? `${folder}/${optimized.hash}.${optimized.extension}` : `${optimized.hash}.${optimized.extension}`;
  const url = await uploadBytesToR2(key, optimized.bytes, optimized.contentType, opts.config);
  return { url, key, width: optimized.width, height: optimized.height, bytes: optimized.bytes.byteLength };
}

export function isInlineDataImage(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("data:image/") && DATA_IMAGE_RE.test(value);
}

/** Decode an inline `data:image/…;base64,…` string, optimize to WebP, and upload to R2. */
export async function uploadDataUrlToR2(
  dataUrl: string,
  opts: { folder?: string; maxDimension?: number; quality?: number; config?: R2Config } = {},
): Promise<UploadedR2Image | null> {
  const match = DATA_IMAGE_RE.exec(dataUrl);
  if (!match) return null;
  const raw = Buffer.from(match[2], "base64");
  return uploadImageToR2(raw, opts);
}

/**
 * Recursively walks any plain JSON value and replaces inline `data:image/…`
 * strings with permanent Cloudflare R2 URLs.
 *
 * When R2 is not configured (e.g. local PGlite dev / unit tests), returns
 * `value` unchanged so non-production workflows keep working.
 */
export async function externalizeInlineImages<T>(
  value: T,
  opts: { folder?: string; memo?: Map<string, string>; config?: R2Config } = {},
): Promise<T> {
  const cfg = opts.config ?? getR2Config();
  if (!cfg) return value;
  const resolvedConfig: R2Config = cfg;
  const memo = opts.memo ?? new Map<string, string>();

  async function walk(node: unknown): Promise<unknown> {
    if (typeof node === "string") {
      if (!isInlineDataImage(node)) return node;
      const key = createHash("sha256").update(node).digest("hex");
      const cached = memo.get(key);
      if (cached) return cached;
      const uploaded = await uploadDataUrlToR2(node, { folder: opts.folder, config: resolvedConfig });
      if (!uploaded) return node;
      memo.set(key, uploaded.url);
      return uploaded.url;
    }
    if (Array.isArray(node)) {
      let changed = false;
      const next = await Promise.all(
        node.map(async (item) => {
          const mapped = await walk(item);
          if (mapped !== item) changed = true;
          return mapped;
        }),
      );
      return changed ? next : node;
    }
    if (node && typeof node === "object" && Object.getPrototypeOf(node) === Object.prototype) {
      let next: Record<string, unknown> | null = null;
      for (const [k, v] of Object.entries(node)) {
        const mapped = await walk(v);
        if (mapped !== v) {
          (next ??= { ...(node as Record<string, unknown>) })[k] = mapped;
        }
      }
      return next ?? node;
    }
    return node;
  }

  return (await walk(value)) as T;
}
