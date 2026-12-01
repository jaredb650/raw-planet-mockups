import { isUploadFileName } from "@/lib/uploaded-images";
import { findUploadedImage } from "@/lib/uploaded-images-db";

/**
 * GET /uploads/<hash>.<ext> → a photo uploaded in the admin (see lib/uploaded-images.ts).
 *
 * The name is a hash of the photo, so a given address can only ever return the
 * same bytes: browsers and the CDN may keep it for a year. A replaced photo
 * gets a new address.
 */
export async function GET(_req: Request, ctx: RouteContext<"/uploads/[file]">) {
  const { file } = await ctx.params;
  const image = isUploadFileName(file) ? await findUploadedImage(file) : undefined;
  if (!image) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "content-type": image.contentType,
      "content-length": String(image.bytes.byteLength),
      "cache-control": "public, max-age=31536000, s-maxage=31536000, immutable",
    },
  });
}
