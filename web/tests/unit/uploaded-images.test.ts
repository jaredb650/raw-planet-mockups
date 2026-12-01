import { describe, expect, it } from "vitest";
import { getUploadedImage, isUploadFileName, uploadedImagePath, withUploadedImagePaths } from "@/lib/uploaded-images";

const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const png = `data:image/png;base64,${PIXEL}`;
const jpeg = `data:image/jpeg;base64,${Buffer.from("not really a jpeg").toString("base64")}`;

describe("uploadedImagePath", () => {
  it("gives an inline photo a stable /uploads/ address named after its contents", () => {
    const path = uploadedImagePath(png);
    expect(path).toMatch(/^\/uploads\/[0-9a-f]{24}\.png$/);
    expect(uploadedImagePath(png)).toBe(path);
    expect(uploadedImagePath(jpeg)).toMatch(/^\/uploads\/[0-9a-f]{24}\.jpg$/);
    expect(uploadedImagePath(jpeg)).not.toBe(path);
  });

  it("can hand back the photo's bytes and type for that address", () => {
    const file = uploadedImagePath(png).replace("/uploads/", "");
    expect(isUploadFileName(file)).toBe(true);
    const image = getUploadedImage(file);
    expect(image?.contentType).toBe("image/png");
    expect(image?.bytes.equals(Buffer.from(PIXEL, "base64"))).toBe(true);
  });

  it("leaves every other kind of address alone", () => {
    for (const src of ["/media/dj/dj-01.jpg", "https://example.com/a.jpg", "", "data:text/html;base64,PGI+", "data:image/svg+xml;base64,PHN2Zz4="]) {
      expect(uploadedImagePath(src)).toBe(src);
    }
  });

  it("only accepts file names it could have produced", () => {
    for (const file of ["../../etc/passwd", "abc.jpg", `${"a".repeat(24)}.svg`, `${"A".repeat(24)}.jpg`, `${"a".repeat(24)}.jpg/x`]) {
      expect(isUploadFileName(file)).toBe(false);
    }
    expect(getUploadedImage(`${"0".repeat(24)}.jpg`)).toBeUndefined();
  });
});

describe("withUploadedImagePaths", () => {
  it("swaps inline photos at any depth and keeps everything else", () => {
    const record = { name: "DJ", media: [{ src: png, alt: "Decks" }, { src: "/media/dj/dj-01.jpg", alt: "Local" }], hero: { photo: { src: jpeg } }, n: 2, none: null };
    const out = withUploadedImagePaths(record);
    expect(out.media[0]).toEqual({ src: uploadedImagePath(png), alt: "Decks" });
    expect(out.hero.photo.src).toBe(uploadedImagePath(jpeg));
    expect(out).toMatchObject({ name: "DJ", n: 2, none: null });
    expect(JSON.stringify(out)).not.toContain("data:image");
  });

  it("never modifies the record it was given, and reuses parts with no inline photo", () => {
    const untouched = { src: "/media/dj/dj-01.jpg", alt: "Local" };
    const record = { media: [{ src: png, alt: "Decks" }, untouched], when: new Date(0) };
    const out = withUploadedImagePaths(record);
    expect(record.media[0].src).toBe(png);
    expect(out.media[1]).toBe(untouched);
    expect(out.when).toBe(record.when);
    const plain = { a: [1, 2, { b: "text" }] };
    expect(withUploadedImagePaths(plain)).toBe(plain);
  });
});
