/**
 * Makes every icon size from the one master, src/app/icon.png (the logo mark on a white rounded tile):
 *
 *   src/app/favicon.ico             16, 32 and 48 px, for browser tabs, bookmarks and anything that asks for /favicon.ico
 *   src/app/apple-icon.png          180 px, square: iOS rounds the corners itself and turns transparency black
 *   public/icon-192.png, -512.png   Android home screen (public/site.webmanifest)
 *   public/icon-maskable-512.png    Android adaptive icon: the mark kept inside the middle 80% so any mask shape fits
 *   src/assets/share/logo-tile.png  the logo in the corner of share cards (src/lib/share-card.tsx)
 *
 * Run after replacing the master:  node scripts/brand-icons.mjs
 */
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const MASTER = "src/app/icon.png";
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };

const tile = (size) => sharp(MASTER).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
const square = (size) => sharp(MASTER).flatten({ background: WHITE }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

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

const sizes = [16, 32, 48];
await writeFile("src/app/favicon.ico", ico(await Promise.all(sizes.map(async (size) => ({ size, png: await tile(size) })))));
await writeFile("src/app/apple-icon.png", await square(180));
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
