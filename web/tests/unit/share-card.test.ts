import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { renderShareCard, SHARE_CARD } from "@/lib/share-card";
import { eventShareCard, experienceShareCard, shareCardImage } from "@/lib/share-cards";
import type { PublicEvent, PublicExperience } from "@/lib/queries/public";

const card = {
  title: "Make Beats in Korea Town NYC with NYC producer",
  facts: ["Korea Town", "2 hours", "From $150 per person"],
  pills: [{ text: "4.98 · 107 Airbnb reviews", star: true }, { text: "Up to 6 guests" }],
  accent: "production" as const,
};

/** WhatsApp drops preview images much over this; the cards aim well under it. */
const MAX_BYTES = 300 * 1024;

async function expectCard(jpeg: Buffer) {
  const meta = await sharp(jpeg).metadata();
  expect(meta.format).toBe("jpeg");
  expect([meta.width, meta.height]).toEqual([SHARE_CARD.width, SHARE_CARD.height]);
  expect(jpeg.byteLength).toBeLessThan(MAX_BYTES);
}

describe("renderShareCard", () => {
  it("draws a 1200x630 JPEG small enough for WhatsApp, over a photo", async () => {
    const photo = await sharp({ create: { width: 2400, height: 1600, channels: 3, background: "#c8872f", noise: { type: "gaussian", mean: 128, sigma: 40 } } })
      .jpeg()
      .toBuffer();
    await expectCard(await renderShareCard({ ...card, photo }));
  }, 30_000);

  it("still draws the card with no photo, or with one it cannot read", async () => {
    const plain = await renderShareCard({ ...card, photo: null });
    await expectCard(plain);
    await expectCard(await renderShareCard({ ...card, photo: Buffer.from("not an image") }));
  }, 30_000);
});

const experience = {
  slug: "dj-session", name: "Learn DJ Skills from a Brooklyn DJ", theme: "dj", media: [{ src: "/media/dj/dj-04.jpg", alt: "A guest mixes on the decks" }],
  locationArea: "Bushwick, Brooklyn", pricingMode: "per_person", durationOptions: [{ minutes: 120, priceCents: 13500 }],
  minGuests: 1, maxGuests: 6, meta: { inquiryOnly: false },
} as unknown as PublicExperience;

describe("share card wording", () => {
  it("puts the experience's place, length and price on the card", () => {
    const spec = experienceShareCard(experience);
    expect(spec).toMatchObject({ title: experience.name, accent: "dj", photoSrc: "/media/dj/dj-04.jpg", facts: ["Bushwick, Brooklyn", "2 hours", "From $135 per person"], pills: [{ text: "Up to 6 guests" }] });
    expect(experienceShareCard({ ...experience, meta: { inquiryOnly: true } } as unknown as PublicExperience).pills).toEqual([{ text: "Ask about dates" }]);
  });

  it("gives the card a new address when anything on it changes, and the same one when nothing does", () => {
    const image = shareCardImage("/og/experience/dj-session", experienceShareCard(experience));
    expect(image).toMatchObject({ width: 1200, height: 630, type: "image/jpeg" });
    expect(image.url).toMatch(/^\/og\/experience\/dj-session\?v=[0-9a-f]{10}$/);
    expect(shareCardImage("/og/experience/dj-session", experienceShareCard(experience)).url).toBe(image.url);
    const dearer = { ...experience, durationOptions: [{ minutes: 120, priceCents: 15000 }] } as unknown as PublicExperience;
    expect(shareCardImage("/og/experience/dj-session", experienceShareCard(dearer)).url).not.toBe(image.url);
  });

  it("puts the date, time, venue and price on an event card", () => {
    const ev = { slug: "meetup", title: "Producers Meetup", startAt: "2026-12-11T23:30:00.000Z", endAt: "2026-12-12T02:00:00.000Z", venue: "Mercy Sound Studios", imageUrl: null, priceCents: 0, status: "published" } as unknown as PublicEvent;
    const spec = eventShareCard(ev);
    expect(spec.facts).toEqual(["Fri, Dec 11", "6:30pm – 9pm", "Mercy Sound Studios"]);
    expect(spec.pills).toEqual([{ text: "Free" }]);
    expect(spec.photoSrc).toMatch(/^\/media\//);
    expect(eventShareCard({ ...ev, status: "cancelled" }).pills).toEqual([{ text: "Cancelled" }]);
    expect(eventShareCard({ ...ev, priceCents: 2500 }).pills).toEqual([{ text: "$25" }]);
  });
});
