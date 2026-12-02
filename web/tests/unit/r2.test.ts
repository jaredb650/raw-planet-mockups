import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { externalizeInlineImages, isInlineDataImage, optimizeImage, type R2Config } from "@/lib/r2";

const TEST_R2: R2Config = {
  accountId: "acc123",
  bucket: "raw-planet-media",
  apiToken: "tok_test",
  publicUrl: "https://pub-test.r2.dev",
};

async function makePngDataUrl(width = 40, height = 20): Promise<string> {
  const buf = await sharp({
    create: { width, height, channels: 3, background: { r: 120, g: 40, b: 200 } },
  })
    .png()
    .toBuffer();
  return `data:image/png;base64,${buf.toString("base64")}`;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("r2 image helpers", () => {
  it("optimizes images to WebP and respects maxDimension", async () => {
    const big = await sharp({
      create: { width: 2400, height: 1200, channels: 3, background: { r: 20, g: 30, b: 40 } },
    })
      .png()
      .toBuffer();
    const out = await optimizeImage(big, { maxDimension: 1200 });
    expect(out.contentType).toBe("image/webp");
    expect(out.width).toBe(1200);
    expect(out.height).toBe(600);
    expect(out.hash).toMatch(/^[0-9a-f]{24}$/);
  });

  it("recognizes only inline base64 data:image URLs", () => {
    expect(isInlineDataImage("data:image/png;base64,AAAA")).toBe(true);
    expect(isInlineDataImage("https://pub-test.r2.dev/uploads/abc.webp")).toBe(false);
    expect(isInlineDataImage("/media/dj/dj-01.jpg")).toBe(false);
    expect(isInlineDataImage("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
  });

  it("replaces nested inline images with deduplicated R2 URLs and leaves regular URLs untouched", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const png = await makePngDataUrl();
    const input = {
      hero: { src: png, alt: "Hero" },
      duplicate: png,
      keepLocal: "/media/dj/dj-01.jpg",
      keepRemote: "https://pub-test.r2.dev/uploads/existing.webp",
      media: [{ src: png, alt: "Card" }],
    };

    const out = await externalizeInlineImages(input, { config: TEST_R2 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(calledUrl).toMatch(/^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/acc123\/r2\/buckets\/raw-planet-media\/objects\/uploads\/[0-9a-f]{24}\.webp$/);
    expect(init.method).toBe("PUT");

    expect(out.hero.src).toMatch(/^https:\/\/pub-test\.r2\.dev\/uploads\/[0-9a-f]{24}\.webp$/);
    expect(out.duplicate).toBe(out.hero.src);
    expect(out.media[0].src).toBe(out.hero.src);
    expect(out.keepLocal).toBe("/media/dj/dj-01.jpg");
    expect(out.keepRemote).toBe("https://pub-test.r2.dev/uploads/existing.webp");
    expect(JSON.stringify(out)).not.toContain("data:image");
  });
});
