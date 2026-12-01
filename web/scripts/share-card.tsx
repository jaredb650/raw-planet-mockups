/**
 * Renders the site-wide share card (the picture a link to the site shows in WhatsApp, iMessage,
 * Slack…) into src/app/opengraph-image.jpg. Experience and event pages make their own on request
 * (src/app/og). Run after changing the wording here, the photo, or src/lib/share-card.tsx:
 *
 *   npx tsx scripts/share-card.tsx
 */
import { readFile, writeFile } from "node:fs/promises";
import { renderShareCard } from "../src/lib/share-card";

async function main() {
  const out = process.argv[2] ?? "src/app/opengraph-image.jpg";
  const jpeg = await renderShareCard({
    photo: await readFile("public/media/production/prod-02.jpg"),
    title: "Music experiences",
    titleAccent: "in New York City",
    facts: ["Make a track", "Learn to DJ", "Sound meditation"],
    pills: [{ text: "4.98 on Airbnb", star: true }, { text: "No experience needed" }],
  });
  await writeFile(out, jpeg);
  console.log(`${out}: ${(jpeg.length / 1024).toFixed(0)} KB`);
}

main();
