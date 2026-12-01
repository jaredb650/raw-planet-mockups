/**
 * Photos uploaded in the admin are stored inline, as `data:` URLs inside the
 * experience and website-content records. Printing those straight into a page
 * put every photo's bytes in the HTML (1.5 to 3 MB per page), twice, where no
 * browser or CDN could cache or resize them.
 *
 * Public pages swap each one for an address under `/uploads/`, named after a
 * hash of the photo, and `app/uploads/[file]/route.ts` serves the bytes from
 * here. The stored records are never changed: the admin keeps reading and
 * saving the original `data:` URLs, so nothing can be lost by this mapping.
 */
import { createHash } from "node:crypto";

export const UPLOADS_PREFIX = "/uploads/";

const DATA_URL = /^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/i;
const FILE_NAME = /^[0-9a-f]{24}\.(jpg|png|webp|gif)$/;
const EXTENSION: Record<string, string> = { jpeg: "jpg", jpg: "jpg", png: "png", webp: "webp", gif: "gif" };
const CONTENT_TYPE: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

export type UploadedImage = { contentType: string; bytes: Buffer };

/** One store per server process, shared by every route bundle that loads this module. */
const store: Map<string, UploadedImage> = ((globalThis as { __rpUploadedImages?: Map<string, UploadedImage> }).__rpUploadedImages ??=
  new Map());

export function isUploadFileName(file: string): boolean {
  return FILE_NAME.test(file);
}

/**
 * The public address for an uploaded photo. Anything that is not an inline
 * `data:` image (a `/media/…` file, an `https://` link, an empty value) comes
 * back unchanged.
 */
export function uploadedImagePath(src: string): string {
  if (!src.startsWith("data:")) return src;
  const match = DATA_URL.exec(src);
  if (!match) return src;
  const extension = EXTENSION[match[1].toLowerCase()];
  const file = `${createHash("sha256").update(src).digest("hex").slice(0, 24)}.${extension}`;
  if (!store.has(file)) store.set(file, { contentType: CONTENT_TYPE[extension], bytes: Buffer.from(match[2], "base64") });
  return `${UPLOADS_PREFIX}${file}`;
}

/** The photo behind an `/uploads/<file>` address, if this process has seen it. */
export function getUploadedImage(file: string): UploadedImage | undefined {
  return store.get(file);
}

/**
 * A copy of `value` with every inline photo, at any depth, replaced by its
 * `/uploads/` address. Parts with no inline photo are returned as they are
 * (same object), so shared or cached records are never modified.
 */
export function withUploadedImagePaths<T>(value: T): T {
  if (typeof value === "string") return uploadedImagePath(value) as T;
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const mapped = withUploadedImagePaths(item);
      if (mapped !== item) changed = true;
      return mapped;
    });
    return (changed ? next : value) as T;
  }
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    let next: Record<string, unknown> | null = null;
    for (const [key, item] of Object.entries(value)) {
      const mapped = withUploadedImagePaths(item);
      if (mapped !== item) (next ??= { ...(value as Record<string, unknown>) })[key] = mapped;
    }
    return (next ?? value) as T;
  }
  return value;
}
