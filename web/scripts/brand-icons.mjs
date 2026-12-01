/**
 * Makes every icon from the one master, public/icon.png (the two-colour logo mark on a white rounded tile):
 *
 *   public/favicon.png             96 px. The mark alone, one colour, no background: the icon in browser tabs,
 *                                  search results, and beside the address in WhatsApp and iMessage link previews.
 *   public/favicon.ico             the same at 16, 32 and 48 px, for anything that asks for /favicon.ico
 *   public/apple-touch-icon.png    180 px tile, square: iOS rounds the corners itself and turns transparency black
 *   public/icon-192.png, -512.png  Android home screen (public/site.webmanifest)
 *   public/icon-maskable-512.png   Android adaptive icon: the mark kept inside the middle 80% so any mask shape fits
 *   src/assets/share/logo-tile.png the logo in the corner of share cards (src/lib/share-card.tsx)
 *
 * src/app/layout.tsx names these in the page head. Run after replacing the master:  node scripts/brand-icons.mjs
 */
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const MASTER = "public/icon.png";
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
/** The brand purple, a step lighter: it has to read on a white browser tab and on a dark chat bubble alike. */
const MARK_COLOUR = { r: 0x96, g: 0x67, b: 0xcf };

const tile = (size) => sharp(MASTER).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
const square = (size) => sharp(MASTER).flatten({ background: WHITE }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

/**
 * The mark on its own, in one colour, cut out of the master: everything that is not white tile is "ink".
 * Only the two big shapes are kept, which drops the tiny registered-trademark ball (a smudge at icon size).
 */
async function markCutout() {
  const { data, info } = await sharp(MASTER).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const ink = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const brightest = Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    ink[i] = Math.max(0, Math.min(1, (255 - brightest) / 80)) * (data[i * 4 + 3] / 255);
  }
  // Label each connected shape of solid ink.
  const shapeOf = new Int32Array(W * H);
  const shapes = [];
  for (let start = 0; start < W * H; start++) {
    if (ink[start] < 0.5 || shapeOf[start]) continue;
    const id = shapes.length + 1;
    const stack = [start];
    shapeOf[start] = id;
    let pixels = 0;
    while (stack.length) {
      const p = stack.pop();
      pixels++;
      for (const q of [p - 1, p + 1, p - W, p + W]) {
        if (q >= 0 && q < W * H && !shapeOf[q] && ink[q] >= 0.5 && Math.abs((q % W) - (p % W)) <= 1) {
          shapeOf[q] = id;
          stack.push(q);
        }
      }
    }
    shapes.push({ id, pixels });
  }
  const wanted = new Set(shapes.sort((a, b) => b.pixels - a.pixels).slice(0, 2).map((s) => s.id));
  // Keep those shapes plus a 3 px rim, so their soft edges survive.
  let keep = Uint8Array.from(shapeOf, (id) => (wanted.has(id) ? 1 : 0));
  for (let pass = 0; pass < 3; pass++) {
    const grown = keep.slice();
    for (let p = 0; p < W * H; p++) if (!keep[p] && (keep[p - 1] || keep[p + 1] || keep[p - W] || keep[p + W])) grown[p] = 1;
    keep = grown;
  }
  let left = W, right = 0, top = H, bottom = 0;
  for (let p = 0; p < W * H; p++) {
    if (!keep[p]) ink[p] = 0;
    if (ink[p] > 0.02) {
      left = Math.min(left, p % W);
      right = Math.max(right, p % W);
      top = Math.min(top, Math.floor(p / W));
      bottom = Math.max(bottom, Math.floor(p / W));
    }
  }
  const width = right - left + 1;
  const height = bottom - top + 1;
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      rgba[o] = MARK_COLOUR.r;
      rgba[o + 1] = MARK_COLOUR.g;
      rgba[o + 2] = MARK_COLOUR.b;
      rgba[o + 3] = Math.round(ink[(y + top) * W + (x + left)] * 255);
    }
  }
  return { rgba, width, height };
}

const cutout = await markCutout();
const mark = (size) =>
  sharp(cutout.rgba, { raw: { width: cutout.width, height: cutout.height, channels: 4 } })
    .resize({ width: size, height: size, fit: "contain", background: { ...MARK_COLOUR, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer();

/** An .ico is a small directory followed by the images; PNG entries are allowed and are what browsers expect today. */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size, 0);
    entry.writeUInt8(size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

await writeFile("public/favicon.png", await mark(96));
await writeFile("public/favicon.ico", ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await mark(size) })))));
await writeFile("public/apple-touch-icon.png", await square(180));
await writeFile("public/icon-192.png", await tile(192));
await writeFile("public/icon-512.png", await tile(512));
await writeFile(
  "public/icon-maskable-512.png",
  await sharp({ create: { width: 512, height: 512, channels: 4, background: WHITE } })
    .composite([{ input: await square(410) }])
    .png({ compressionLevel: 9 })
    .toBuffer(),
);
await writeFile("src/assets/share/logo-tile.png", await tile(264));
console.log("icons written");
