/**
 * The picture a link to the site shows in WhatsApp, iMessage, Instagram, Slack and friends:
 * a full-width photo, the wording on a dark-to-purple wash, and the logo in the corner.
 *
 * One template makes every card. `scripts/share-card.tsx` renders the site-wide one into
 * `app/opengraph-image.jpg`; `app/og/*` renders one per experience and per event on request,
 * so a card always carries the current name, price and photo.
 *
 * Output is a JPEG of roughly 100 to 200 KB. WhatsApp silently drops preview images much
 * larger than that, which rules out the PNG that `ImageResponse` produces on its own.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";

export const SHARE_CARD = { width: 1200, height: 630, type: "image/jpeg" } as const;

/** Where the photo starts. Left of this the card is solid colour under the wording. */
const PHOTO_LEFT = 400;

const CREAM = "#fbeedb";
const COCOA = "#1f1c24";
const PEACH = "#ffd2b8";

/** The accent for each kind of experience (the same three colours the site uses). */
export const SHARE_ACCENT = { production: "#b592dc", dj: "#f0935f", wellness: "#a9d463", brand: "#d9784a" } as const;
export type ShareAccent = keyof typeof SHARE_ACCENT;

export type ShareCard = {
  /** The photo behind the wording. Without one the card is a plain brand-purple panel. */
  photo: Buffer | null;
  /** Small line above the title, after the brand name. */
  eyebrow?: string;
  title: string;
  /** A second part of the title, set in the accent colour ("in New York City"). */
  titleAccent?: string;
  /** One line of short facts under the title: place, length, price. */
  facts?: string[];
  /** Pills along the bottom. `star` puts a rating star in front. */
  pills?: { text: string; star?: boolean }[];
  accent?: ShareAccent;
};

const asset = (name: string) => readFile(join(process.cwd(), "src/assets/share", name));

let assets: Promise<{ fonts: { name: string; data: Buffer; weight: 500 | 700 | 800; style: "normal" }[]; logo: string }> | null = null;
function loadAssets() {
  assets ??= (async () => {
    const [display, body, bodyBold, logo] = await Promise.all([
      asset("unbounded-800.ttf"),
      asset("dm-sans-500.ttf"),
      asset("dm-sans-700.ttf"),
      asset("logo-tile.png"),
    ]);
    return {
      fonts: [
        { name: "Unbounded", data: display, weight: 800 as const, style: "normal" as const },
        { name: "DM Sans", data: body, weight: 500 as const, style: "normal" as const },
        { name: "DM Sans", data: bodyBold, weight: 700 as const, style: "normal" as const },
      ],
      logo: `data:image/png;base64,${logo.toString("base64")}`,
    };
  })();
  return assets;
}

/** Wide capitals: the longer the title, the smaller it is set, so four lines always fit. */
function titleSize(length: number): number {
  if (length <= 18) return 78;
  if (length <= 30) return 66;
  if (length <= 42) return 56;
  return 48;
}

/** Facts sit on one line: a long set is set smaller rather than left to wrap with a stray dot at the start of line two. */
function factsSize(facts: string[]): number {
  const characters = facts.join("").length + (facts.length - 1) * 3;
  return Math.round(Math.max(22, Math.min(29, 790 / (characters * 0.56))));
}

function Star() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" style={{ marginRight: 10 }}>
      <path d="M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.1L12 17.9l-6.3 3.5 1.3-7.1-5.2-5 7.1-.9z" fill="#d9784a" />
    </svg>
  );
}

function Overlay({ card, logo, hasPhoto }: { card: ShareCard; logo: string; hasPhoto: boolean }) {
  const accent = SHARE_ACCENT[card.accent ?? "brand"];
  const wording = `${card.title} ${card.titleAccent ?? ""}`.trim();
  const size = titleSize(wording.length);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "DM Sans", color: CREAM }}>
      {/* The wash: solid behind the wording, clear over the right of the photo. */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundImage: hasPhoto
            ? "linear-gradient(96deg, #241d2d 0%, #3a2654 30%, rgba(74,48,104,0.9) 44%, rgba(104,70,138,0.5) 60%, rgba(126,86,164,0.1) 76%, rgba(126,86,164,0) 100%)"
            : "linear-gradient(120deg, #2a2233 0%, #5d3f7d 55%, #7e56a4 100%)",
        }}
      />
      {/* A soft shadow along the bottom keeps the logo and pills readable on a bright photo. */}
      <div
        style={{
          position: "absolute",
          left: 0,
          bottom: 0,
          width: "100%",
          height: 220,
          display: "flex",
          backgroundImage: "linear-gradient(180deg, rgba(31,28,36,0) 0%, rgba(31,28,36,0.55) 100%)",
        }}
      />
      <div style={{ position: "absolute", top: 0, left: 0, width: 14, height: "100%", display: "flex", backgroundColor: accent }} />

      <div style={{ position: "absolute", top: 54, left: 70, bottom: 54, width: 790, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", fontFamily: "Unbounded", fontWeight: 800, fontSize: 21, letterSpacing: 1.6 }}>
          <div style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: accent, marginRight: 14, display: "flex" }} />
          <span>RAW PLANET EXPERIENCES</span>
          {card.eyebrow ? <span style={{ color: accent, marginLeft: 14 }}>{`· ${card.eyebrow.toUpperCase()}`}</span> : null}
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              fontFamily: "Unbounded",
              fontWeight: 800,
              fontSize: size,
              lineHeight: 1.06,
              letterSpacing: -size * 0.02,
              textTransform: "uppercase",
            }}
          >
            {/* One span per word: a wrapped flex row is how this renderer breaks lines, and it lets the accent words change colour mid-title. */}
            {card.title.split(/\s+/).map((word, i) => (
              <span key={`t${i}`} style={{ marginRight: size * 0.28 }}>
                {word}
              </span>
            ))}
            {(card.titleAccent ?? "")
              .split(/\s+/)
              .filter(Boolean)
              .map((word, i) => (
                <span key={`a${i}`} style={{ marginRight: size * 0.28, color: PEACH }}>
                  {word}
                </span>
              ))}
          </div>
          {card.facts?.length ? (
            <div style={{ display: "flex", flexWrap: "wrap", marginTop: 22, fontSize: factsSize(card.facts), fontWeight: 500, lineHeight: 1.3, color: "rgba(251,238,219,0.95)" }}>
              {card.facts.map((fact, i) => (
                <span key={i} style={{ display: "flex", alignItems: "center", marginRight: 16 }}>
                  {i > 0 ? <span style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: accent, marginRight: 16, display: "flex" }} /> : null}
                  {fact}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div style={{ display: "flex", alignItems: "center" }}>
          {(card.pills ?? []).map((pill, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                height: 52,
                padding: "0 24px",
                marginRight: 12,
                borderRadius: 26,
                backgroundColor: CREAM,
                color: COCOA,
                fontSize: 23,
                fontWeight: 700,
              }}
            >
              {pill.star ? <Star /> : null}
              {pill.text}
            </div>
          ))}
        </div>
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={logo} width={132} height={132} style={{ position: "absolute", right: 46, bottom: 46, borderRadius: 30, boxShadow: "0 10px 34px rgba(0,0,0,0.42)" }} />
    </div>
  );
}

/** Renders a card to JPEG bytes. Never throws for a bad photo: the card falls back to the plain brand panel. */
export async function renderShareCard(card: ShareCard): Promise<Buffer> {
  const { fonts, logo } = await loadAssets();
  let base: Buffer | null = null;
  if (card.photo) {
    try {
      // The photo fills the right two thirds, where the wash is clear, so its subject is never
      // hidden behind the wording. "attention" keeps faces and hands in the crop.
      const photo = await sharp(card.photo)
        .rotate()
        .resize(SHARE_CARD.width - PHOTO_LEFT, SHARE_CARD.height, { fit: "cover", position: "attention" })
        .toBuffer();
      base = await sharp({ create: { width: SHARE_CARD.width, height: SHARE_CARD.height, channels: 3, background: "#241d2d" } })
        .composite([{ input: photo, left: PHOTO_LEFT, top: 0 }])
        .png()
        .toBuffer();
    } catch (err) {
      console.error("[share-card] could not read the photo", err);
    }
  }
  const overlay = Buffer.from(
    await new ImageResponse(<Overlay card={card} logo={logo} hasPhoto={Boolean(base)} />, {
      width: SHARE_CARD.width,
      height: SHARE_CARD.height,
      fonts,
    }).arrayBuffer(),
  );
  const canvas = base
    ? sharp(base).composite([{ input: overlay }])
    : sharp(overlay).flatten({ background: "#2a2233" });
  return canvas.jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer();
}
