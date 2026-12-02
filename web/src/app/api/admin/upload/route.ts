/**
 * POST /api/admin/upload — optimizes an uploaded admin photo with sharp (WebP, <= 1600px)
 * and stores it in Cloudflare R2, returning a permanent public https:// URL so Postgres
 * only ever stores URLs instead of binary/base64 image blobs.
 */
import { isAdmin } from "@/lib/auth";
import { isR2Configured, optimizeImage, uploadImageToR2 } from "@/lib/r2";
import { sameOrigin } from "@/components/site/server/api";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/heic",
  "image/heif",
]);

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, error: "Invalid request origin." }, 403);
  if (!(await isAdmin())) return json({ ok: false, error: "Admin sign-in required." }, 401);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ ok: false, error: "Expected multipart form data with a file." }, 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return json({ ok: false, error: "No image file provided." }, 400);
  }
  if (file.size === 0) {
    return json({ ok: false, error: "Image file is empty." }, 400);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return json({ ok: false, error: "Image is too large (max 12 MB)." }, 413);
  }
  const mime = (file.type || "").toLowerCase();
  if (mime && !ALLOWED_MIME.has(mime)) {
    return json({ ok: false, error: "Unsupported image format. Use JPEG, PNG, WebP, GIF, or AVIF." }, 415);
  }

  const input = Buffer.from(await file.arrayBuffer());

  if (isR2Configured()) {
    try {
      const uploaded = await uploadImageToR2(input, { folder: "uploads", maxDimension: 1600, quality: 82 });
      return json({
        ok: true,
        url: uploaded.url,
        width: uploaded.width,
        height: uploaded.height,
        bytes: uploaded.bytes,
        storage: "r2",
      });
    } catch (err) {
      console.error("[admin/upload] R2 upload failed", err);
      const message = err instanceof Error ? err.message : "Could not upload image.";
      return json({ ok: false, error: message }, 502);
    }
  }

  // Never allow production to silently fall back to storing base64 in Postgres.
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PGLITE_IN_PROD !== "1") {
    return json(
      {
        ok: false,
        error: "Cloudflare R2 is not configured on this server (set R2_ACCOUNT_ID, R2_BUCKET, R2_API_TOKEN, and R2_PUBLIC_URL).",
      },
      503,
    );
  }

  // Local dev / Playwright E2E fallback when R2 credentials are not present.
  try {
    const optimized = await optimizeImage(input, { maxDimension: 1400, quality: 78 });
    const dataUrl = `data:${optimized.contentType};base64,${optimized.bytes.toString("base64")}`;
    return json({
      ok: true,
      url: dataUrl,
      width: optimized.width,
      height: optimized.height,
      bytes: optimized.bytes.byteLength,
      storage: "inline-dev",
    });
  } catch (err) {
    console.error("[admin/upload] local optimize failed", err);
    return json({ ok: false, error: "Could not read image file." }, 400);
  }
}
