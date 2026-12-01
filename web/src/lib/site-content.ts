/**
 * Editable public site content: host profile & co-hosts, home page copy & photos,
 * secondary page copy & photos, FAQs, policies & legal sections, participation
 * waiver (EN + ES), and business/brand details & links.
 *
 * Pure module (no DB / server-only imports) so resolvers, defaults, formatters
 * and validation can be shared across server components, client editors and tests.
 */
import { SITE_MEDIA } from "@/components/site/media";
import { COHOSTS, FAQ, FAQ_CATEGORIES, HOST, type FaqCategory, type FaqEntry } from "@/content/site";
import { BUSINESS } from "@/lib/config";
import { isSafePhotoSrc } from "@/lib/experience-meta";
import { WAIVER_COPY, WAIVER_VERSION, type WaiverLang } from "@/lib/waiver";

/* ------------------------------------------------------------------ */
/* Shared media & URL helpers                                          */
/* ------------------------------------------------------------------ */

export type EditablePhoto = {
  src: string;
  alt: string;
  objectPosition?: string;
  /** Phone-only crop focus; falls back to objectPosition when unset. */
  mobileObjectPosition?: string;
};

/** Keeps only characters valid in an object-position value, so it can't break out of a style attribute. */
export function cleanObjectPosition(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const s = raw.trim().slice(0, 40);
  return /^[0-9a-z%.\s-]+$/i.test(s) ? s : "";
}

/** Parses an "x% y%" object-position into 0–100 numbers; anything else reads as centered. */
export function parseFocalPoint(pos: string | undefined): { x: number; y: number } {
  const m = /^(-?\d+(?:\.\d+)?)%\s+(-?\d+(?:\.\d+)?)%$/.exec((pos ?? "").trim());
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  return m ? { x: clamp(Number(m[1])), y: clamp(Number(m[2])) } : { x: 50, y: 50 };
}

export function formatFocalPoint(x: number, y: number): string {
  const r = (n: number) => Math.round(Math.min(100, Math.max(0, n)));
  return `${r(x)}% ${r(y)}%`;
}

export function isSafeLinkUrl(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (s.startsWith("/") && !s.startsWith("//")) return true;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(s)) return true;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function sanitizePhoto(raw: unknown, fallback: EditablePhoto): EditablePhoto {
  if (!raw || typeof raw !== "object") return fallback;
  const r = raw as Record<string, unknown>;
  const src = typeof r.src === "string" ? r.src.trim() : "";
  if (!src || !isSafePhotoSrc(src)) return fallback;
  const alt = typeof r.alt === "string" ? r.alt.trim().slice(0, 240) : "";
  const pos = cleanObjectPosition(r.objectPosition);
  const mobilePos = cleanObjectPosition(r.mobileObjectPosition);
  return {
    src,
    alt: alt || fallback.alt,
    ...(pos ? { objectPosition: pos } : fallback.objectPosition && src === fallback.src ? { objectPosition: fallback.objectPosition } : {}),
    ...(mobilePos ? { mobileObjectPosition: mobilePos } : {}),
  };
}

export function sanitizeOptionalPhoto(raw: unknown): EditablePhoto | null {
  if (raw === null) return null;
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const src = typeof r.src === "string" ? r.src.trim() : "";
  if (!src || !isSafePhotoSrc(src)) return null;
  const alt = typeof r.alt === "string" ? r.alt.trim().slice(0, 240) : "";
  const pos = cleanObjectPosition(r.objectPosition);
  const mobilePos = cleanObjectPosition(r.mobileObjectPosition);
  return {
    src,
    alt: alt || "Studio photo",
    ...(pos ? { objectPosition: pos } : {}),
    ...(mobilePos ? { mobileObjectPosition: mobilePos } : {}),
  };
}

export function splitParagraphs(text: string): string[] {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* 1. Host & About                                                     */
/* ------------------------------------------------------------------ */

export type HostCredit = {
  label: string;
  value: string;
};

export type EditableCoHost = {
  id: string;
  name: string;
  role: string;
  /** Experience theme key ("production" | "dj" | "wellness") or custom label */
  experienceTheme: string;
  /** Optional custom experience badge text shown above the co-host name */
  experienceLabel?: string;
  paragraphs: string[];
  photo: EditablePhoto | null;
};

export type HostContent = {
  eyebrow: string;
  name: string;
  fullName: string;
  jobTitle: string;
  intro: string;
  paragraphs: string[];
  credits: HostCredit[];
  yearsLabel: string;
  yearsValue: string;
  moreLinkLabel: string;
  bookCtaLabel: string;
  photo: EditablePhoto;
  secondaryPhoto: EditablePhoto | null;
  whyTitle: string;
  whyLead: string;
  whyBody: string[];
  reviewsHeading: string;
  followHeading: string;
  /** Short paragraph beside the "Co-hosts" heading on the About page. */
  coHostsIntro: string;
  coHosts: EditableCoHost[];
  /** Extra co-host counts for themes without individual bios yet (e.g. wellness: 1). */
  unlistedCoHosts: Record<string, number>;
};

export function defaultHostContent(): HostContent {
  const coHosts: EditableCoHost[] = [];
  const unlistedCoHosts: Record<string, number> = {};
  for (const [theme, entry] of Object.entries(COHOSTS)) {
    entry.people.forEach((p, idx) => {
      coHosts.push({
        id: `${theme}-${idx + 1}`,
        name: p.name,
        role: p.role ?? "",
        experienceTheme: theme,
        paragraphs: p.paragraphs?.length ? [...p.paragraphs] : [p.bio],
        photo: p.photo
          ? {
              src: p.photo.src,
              alt: p.photo.alt,
              ...(p.photo.objectPosition ? { objectPosition: p.photo.objectPosition } : {}),
            }
          : null,
      });
    });
    const extra = Math.max(0, entry.count - entry.people.length);
    if (extra > 0) unlistedCoHosts[theme] = extra;
  }

  return {
    eyebrow: "Your host",
    name: HOST.name,
    fullName: HOST.fullName,
    jobTitle: "DJ, music producer and audio engineer",
    intro: HOST.intro,
    paragraphs: [...HOST.paragraphs],
    credits: HOST.credits.map((c) => ({ ...c })),
    yearsLabel: "Years in the studio",
    yearsValue: "10+",
    moreLinkLabel: "More about your host",
    bookCtaLabel: "Book a session with Alex",
    photo: {
      src: SITE_MEDIA.host.src,
      alt: SITE_MEDIA.host.alt,
      objectPosition: "28% 50%",
    },
    secondaryPhoto: SITE_MEDIA.hostAlt
      ? {
          src: SITE_MEDIA.hostAlt.src,
          alt: SITE_MEDIA.hostAlt.alt,
        }
      : null,
    whyTitle: "Why Raw Planet?",
    whyLead:
      "Most people never get to stand in a real studio and hear their own idea come out of the big speakers. Raw Planet exists to make that easy: no jargon, and a host who has spent a career making other people sound good.",
    whyBody: [
      "Sessions are open to individual and group bookings. You don't need to sing, play an instrument or know any software. Alex handles the technical side, so you can focus on the fun part.",
    ],
    reviewsHeading: "What guests say about Alex",
    followHeading: "Listen and follow",
    coHostsIntro:
      "Alex leads most sessions himself. On some dates a co-host joins him in the room or steps in to run the session, so here is who you might meet.",
    coHosts,
    unlistedCoHosts,
  };
}

export function resolveHostContent(stored?: Partial<HostContent> | null): HostContent {
  const base = defaultHostContent();
  if (!stored || typeof stored !== "object") return base;

  const paragraphs = Array.isArray(stored.paragraphs) ? stored.paragraphs.map((p) => String(p).trim()).filter(Boolean) : base.paragraphs;

  const credits = Array.isArray(stored.credits)
    ? stored.credits
        .filter((c): c is HostCredit => Boolean(c && typeof c === "object"))
        .map((c) => ({ label: String(c.label ?? "").trim(), value: String(c.value ?? "").trim() }))
        .filter((c) => c.label && c.value)
    : base.credits;

  const coHosts = Array.isArray(stored.coHosts)
    ? stored.coHosts
        .filter((c): c is EditableCoHost => Boolean(c && typeof c === "object" && String(c.name ?? "").trim()))
        .map((c, idx) => ({
          id: typeof c.id === "string" && c.id.trim() ? c.id.trim() : `cohost-${idx + 1}`,
          name: String(c.name).trim(),
          role: String(c.role ?? "").trim(),
          experienceTheme: String(c.experienceTheme ?? "production").trim() || "production",
          ...(typeof c.experienceLabel === "string" && c.experienceLabel.trim()
            ? { experienceLabel: c.experienceLabel.trim() }
            : {}),
          paragraphs: Array.isArray(c.paragraphs)
            ? c.paragraphs.map((p) => String(p).trim()).filter(Boolean)
            : [],
          photo: sanitizeOptionalPhoto(c.photo),
        }))
    : base.coHosts;

  const unlistedCoHosts =
    stored.unlistedCoHosts && typeof stored.unlistedCoHosts === "object"
      ? Object.fromEntries(
          Object.entries(stored.unlistedCoHosts)
            .map(([k, v]) => [k, Math.max(0, Math.min(20, Math.round(Number(v) || 0)))])
            .filter(([, v]) => (v as number) > 0),
        )
      : base.unlistedCoHosts;

  return {
    eyebrow: optStr(stored.eyebrow, base.eyebrow),
    name: strOr(stored.name, base.name),
    fullName: strOr(stored.fullName, base.fullName),
    jobTitle: strOr(stored.jobTitle, base.jobTitle),
    intro: optStr(stored.intro, base.intro),
    paragraphs,
    credits,
    yearsLabel: typeof stored.yearsLabel === "string" ? stored.yearsLabel.trim() : base.yearsLabel,
    yearsValue: typeof stored.yearsValue === "string" ? stored.yearsValue.trim() : base.yearsValue,
    // "More about Alex" was the label before the About page also introduced the co-hosts.
    moreLinkLabel: stored.moreLinkLabel?.trim() === "More about Alex" ? base.moreLinkLabel : optStr(stored.moreLinkLabel, base.moreLinkLabel),
    bookCtaLabel: optStr(stored.bookCtaLabel, base.bookCtaLabel),
    photo: sanitizePhoto(stored.photo, base.photo),
    secondaryPhoto: stored.secondaryPhoto === undefined ? base.secondaryPhoto : sanitizeOptionalPhoto(stored.secondaryPhoto),
    whyTitle: optStr(stored.whyTitle, base.whyTitle),
    whyLead: typeof stored.whyLead === "string" ? stored.whyLead.trim() : base.whyLead,
    whyBody: Array.isArray(stored.whyBody) ? stored.whyBody.map((p) => String(p).trim()).filter(Boolean) : base.whyBody,
    reviewsHeading: optStr(stored.reviewsHeading, base.reviewsHeading),
    followHeading: optStr(stored.followHeading, base.followHeading),
    coHostsIntro: typeof stored.coHostsIntro === "string" ? stored.coHostsIntro.trim() : base.coHostsIntro,
    coHosts,
    unlistedCoHosts,
  };
}

/* ------------------------------------------------------------------ */
/* 2. Home page copy & photos                                          */
/* ------------------------------------------------------------------ */

export type HomeContent = {
  heroTitle: string;
  heroTitleAccent: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroStatLengthValue: string;
  heroStatLengthLabel: string;
  heroStatLangValue: string;
  heroStatLangLabel: string;
  heroMainPhoto: EditablePhoto;
  heroSnapPhoto: EditablePhoto;
  experiencesTitle: string;
  experiencesTitleAccent: string;
  reviewsTitle: string;
  reviewsTitleAccent: string;
  bookingTitle: string;
  bookingTitleAccent: string;
  bookingIntro: string;
  giftTitle: string;
  giftBody: string;
  giftChips: string[];
  giftCta: string;
  groupsTitle: string;
  groupsBody: string;
  communityTitle: string;
  communityTitleAccent: string;
  communityBody: string;
  communityEmptyTitle: string;
  communityEmptyBody: string;
  faqTitle: string;
  faqTitleAccent: string;
};

export function defaultHomeContent(): HomeContent {
  return {
    heroTitle: "Music experiences",
    heroTitleAccent: "in New York City",
    heroPrimaryCta: "Book Now",
    heroSecondaryCta: "",
    heroStatLengthValue: "2 hours",
    heroStatLengthLabel: "every experience",
    heroStatLangValue: "EN / ES",
    heroStatLangLabel: "hablamos español",
    heroMainPhoto: {
      src: SITE_MEDIA.heroMain.src,
      alt: SITE_MEDIA.heroMain.alt,
      objectPosition: "50% 24%",
    },
    heroSnapPhoto: {
      src: SITE_MEDIA.heroSnap.src,
      alt: SITE_MEDIA.heroSnap.alt,
    },
    experiencesTitle: "Our",
    experiencesTitleAccent: "experiences",
    reviewsTitle: "Guest",
    reviewsTitleAccent: "reviews",
    bookingTitle: "Book an",
    bookingTitleAccent: "experience",
    bookingIntro:
      "Pick an experience, choose Shared or Private, and grab a time. You'll see the full total before you pay, and you can move or cancel yourself from your confirmation email.",
    giftTitle: "Gift cards",
    giftBody: "A gift card for any of the experiences, used whenever suits them.",
    giftChips: ["Any experience", "Sent by email", "Pick the delivery day"],
    giftCta: "Buy a gift card",
    groupsTitle: "Groups & custom inquiries",
    groupsBody:
      "Book any experience privately right on the calendar — or reach out for corporate events, larger groups, or custom studio setups.",
    communityTitle: "Community",
    communityTitleAccent: "events",
    communityBody:
      "Every three weeks we host a free meetup for electronic music producers, DJs and musicians at Mercy Sound Studios: production talk, live demos and track feedback. Beginners welcome.",
    communityEmptyTitle: "The next meetup is being scheduled.",
    communityEmptyBody: "Follow the group on Meetup to hear first.",
    faqTitle: "Questions",
    faqTitleAccent: "& answers",
  };
}

export function resolveHomeContent(stored?: Partial<HomeContent> | null): HomeContent {
  const base = defaultHomeContent();
  if (!stored || typeof stored !== "object") return base;
  return {
    heroTitle: optStr(stored.heroTitle, base.heroTitle),
    heroTitleAccent: typeof stored.heroTitleAccent === "string" ? stored.heroTitleAccent.trim() : base.heroTitleAccent,
    // The hero has one button now. A saved copy of the old two-button default counts as "not customised".
    heroPrimaryCta: stored.heroPrimaryCta === "See the experiences" ? base.heroPrimaryCta : optStr(stored.heroPrimaryCta, base.heroPrimaryCta),
    heroSecondaryCta: "",
    heroStatLengthValue: optStr(stored.heroStatLengthValue, base.heroStatLengthValue),
    heroStatLengthLabel: optStr(stored.heroStatLengthLabel, base.heroStatLengthLabel),
    heroStatLangValue: optStr(stored.heroStatLangValue, base.heroStatLangValue),
    heroStatLangLabel: optStr(stored.heroStatLangLabel, base.heroStatLangLabel),
    heroMainPhoto: sanitizePhoto(stored.heroMainPhoto, base.heroMainPhoto),
    heroSnapPhoto: sanitizePhoto(stored.heroSnapPhoto, base.heroSnapPhoto),
    experiencesTitle: optStr(stored.experiencesTitle, base.experiencesTitle),
    experiencesTitleAccent: typeof stored.experiencesTitleAccent === "string" ? stored.experiencesTitleAccent.trim() : base.experiencesTitleAccent,
    reviewsTitle: optStr(stored.reviewsTitle, base.reviewsTitle),
    reviewsTitleAccent: typeof stored.reviewsTitleAccent === "string" ? stored.reviewsTitleAccent.trim() : base.reviewsTitleAccent,
    bookingTitle: optStr(stored.bookingTitle, base.bookingTitle),
    bookingTitleAccent: typeof stored.bookingTitleAccent === "string" ? stored.bookingTitleAccent.trim() : base.bookingTitleAccent,
    bookingIntro: optStr(stored.bookingIntro, base.bookingIntro),
    giftTitle: optStr(stored.giftTitle, base.giftTitle),
    giftBody: optStr(stored.giftBody, base.giftBody),
    giftChips: Array.isArray(stored.giftChips) ? stored.giftChips.map((s) => String(s).trim()).filter(Boolean) : base.giftChips,
    giftCta: optStr(stored.giftCta, base.giftCta),
    groupsTitle: optStr(stored.groupsTitle, base.groupsTitle),
    groupsBody: optStr(stored.groupsBody, base.groupsBody),
    communityTitle: optStr(stored.communityTitle, base.communityTitle),
    communityTitleAccent: typeof stored.communityTitleAccent === "string" ? stored.communityTitleAccent.trim() : base.communityTitleAccent,
    communityBody: optStr(stored.communityBody, base.communityBody),
    communityEmptyTitle: optStr(stored.communityEmptyTitle, base.communityEmptyTitle),
    communityEmptyBody: optStr(stored.communityEmptyBody, base.communityEmptyBody),
    faqTitle: optStr(stored.faqTitle, base.faqTitle),
    faqTitleAccent: typeof stored.faqTitleAccent === "string" ? stored.faqTitleAccent.trim() : base.faqTitleAccent,
  };
}

/* ------------------------------------------------------------------ */
/* 3. Other public pages copy & photos                                 */
/* ------------------------------------------------------------------ */

export type OccasionItem = { title: string; description: string; theme: "production" | "dj" | "wellness" };
export type TitleDescItem = { title: string; description: string };

export type PagesContent = {
  experiences: {
    eyebrow: string;
    title: string;
    lede: string;
    ctaTitle: string;
    ctaBody: string;
    ctaButton: string;
  };
  groups: {
    eyebrow: string;
    title: string;
    lede: string;
    photo: EditablePhoto;
    ratesFootnote: string;
    occasionsTitle: string;
    occasions: OccasionItem[];
    /** Which set of default cards this copy was saved under (see OCCASIONS_VERSION). Not shown in the editor. */
    occasionsVersion?: number;
    stepsTitle: string;
    steps: TitleDescItem[];
  };
  events: {
    eyebrow: string;
    title: string;
    lede: string;
    photo: EditablePhoto;
    whatHappensTitle: string;
    whatHappens: TitleDescItem[];
    ctaTitle: string;
    ctaBody: string;
  };
  contact: {
    title: string;
    lede: string;
    alreadyBookedBody: string;
    groupsBody: string;
    studioNote: string;
  };
  giftCards: {
    eyebrow: string;
    title: string;
    lede: string;
    giftTimeTitle: string;
    giftTimeBody: string;
  };
  reviews: {
    title: string;
    lede: string;
    videoAskTitle: string;
    videoAskBody: string;
    ctaTitle: string;
    ctaBody: string;
  };
  book: {
    eyebrow: string;
    title: string;
    lede: string;
  };
  manage: {
    eyebrow: string;
    title: string;
    lede: string;
  };
};

/** The four "Made for" cards the site launched with. */
const LAUNCH_OCCASIONS: OccasionItem[] = [
  { title: "Birthdays", description: "Make a song for the birthday person, then play it back loud. Music production is open to ages 10 and up.", theme: "production" },
  { title: "Bachelorettes & nights out", description: "Learn to DJ together and record your own mix, or produce a song as a group.", theme: "dj" },
  { title: "Team building", description: "Nobody needs to be musical. Teams split into roles, build one track and leave with something they made together.", theme: "production" },
  { title: "Corporate wellness", description: "A guided sound meditation for your team: crystal bowls, live soundscapes and projected visuals.", theme: "wellness" },
];

/**
 * Goes up by one whenever a default "Made for" card is added. Saved content
 * records the number it was saved under: an untouched copy of the launch cards
 * from before version 2 picks up the visitors card, while a copy saved since
 * then is left exactly as the owner wrote it (so a card they remove stays removed).
 */
export const OCCASIONS_VERSION = 2;

const sameOccasions = (a: OccasionItem[], b: OccasionItem[]) =>
  a.length === b.length && a.every((o, i) => o.title === b[i].title && o.description === b[i].description && o.theme === b[i].theme);

export function defaultPagesContent(): PagesContent {
  return {
    experiences: {
      eyebrow: "New York City",
      title: "Experiences",
      lede: "Produce a track, learn to DJ or join a guided sound meditation. Every experience is 2 hours, open to individual and group bookings, and needs no experience.",
      ctaTitle: "Not sure which one?",
      ctaBody: "Tell us who's coming and what you're celebrating. Alex will suggest the session that fits, in English or Spanish.",
      ctaButton: "Ask Alex",
    },
    groups: {
      eyebrow: "Groups & custom inquiries",
      title: "Custom events & groups",
      lede: "Planning a corporate event, a very large group or something that doesn't fit the calendar? Tell us what you have in mind, or just ask a question, and Alex will put it together with you.",
      photo: { src: SITE_MEDIA.groups.src, alt: SITE_MEDIA.groups.alt },
      ratesFootnote:
        "Private bookings reserve the whole time slot exclusively for your group (if your group's standard per-person total is higher than the buyout minimum, standard per-person pricing applies). Need more guests, custom hours, or an off-site event? Use the inquiry form below.",
      occasionsTitle: "Made for",
      occasions: [
        ...LAUNCH_OCCASIONS,
        {
          title: "Visiting New York",
          description: "In town with friends or family? Spend two hours of the trip in a real New York studio, in English or Spanish, and take home a song you made here.",
          theme: "dj",
        },
      ],
      occasionsVersion: OCCASIONS_VERSION,
      stepsTitle: "Custom & corporate inquiries",
      steps: [
        { title: "Tell us what you have in mind", description: "Share your group size, occasion, rough dates and any custom requests." },
        { title: "We put together a plan", description: "Alex replies with availability, custom options and pricing — usually within a day." },
        { title: "Lock it in", description: "Once everything looks good, we reserve the studio for your event." },
      ],
    },
    events: {
      eyebrow: "Community events & meetups",
      title: "Community events",
      lede: "Every three weeks we host a free meetup at Mercy Sound Studios for electronic music producers, DJs and musicians in New York: production talk, live demos and track feedback. Beginners are welcome.",
      photo: { src: SITE_MEDIA.community.src, alt: SITE_MEDIA.community.alt },
      whatHappensTitle: "What happens at a meetup",
      whatHappens: [
        { title: "Bring a track", description: "Finished, half-finished or a voice memo. Play it on the big speakers if you want to." },
        { title: "Get real feedback", description: "Kind, specific notes from producers, DJs and curious listeners. You choose how deep it goes." },
        { title: "Meet your people", description: "Collaborators, vocalists, someone to go to shows with. The best part is often after the music stops." },
      ],
      ctaTitle: "Want more than a meetup?",
      ctaBody: "Book an experience and produce your own track, or learn to DJ with Alex.",
    },
    contact: {
      title: "Contact",
      lede: "A question before you book, a special request or an idea for a collab. Alex reads every message and replies personally, in English or Spanish.",
      alreadyBookedBody: "Reply to your confirmation email, or manage your booking yourself: move it to another time or cancel it.",
      groupsBody: "Book a private session online, or send a custom inquiry for corporate events, parties and larger groups.",
      studioNote: "The studio address is sent with your booking confirmation. We don't take walk-ins.",
    },
    giftCards: {
      eyebrow: "Gift cards",
      title: "Give them two hours to lose track",
      lede: "Good for any experience: music production, learning to DJ or meditation.",
      giftTimeTitle: "Rather gift a set time?",
      giftTimeBody:
        "Book the session yourself and tick “This session is a gift” at checkout. We'll send them a card with the date, and they can move it if it doesn't suit.",
    },
    reviews: {
      title: "Reviews",
      lede: "Real words from real guests: birthdays, first-timers, colleagues and couples who came in curious and left with a track.",
      videoAskTitle: "Been to a session?",
      videoAskBody:
        "We'd love a 30-second video about how it felt, especially after the Meditation Experience. Film it on your phone and send it with your review link, or reply to your thank-you email.",
      ctaTitle: "Book an experience",
      ctaBody: "No experience needed. Pick an experience and a time.",
    },
    book: {
      eyebrow: "Book a session",
      title: "Find your time",
      lede: "Sessions start every two hours from 10am. Book a shared session or toggle Private to reserve the entire studio exclusively for your group. You'll see the full price before you pay.",
    },
    manage: {
      eyebrow: "Your booking",
      title: "Manage it",
      lede: "Move your session, cancel, or grab your confirmation again. No account or password needed.",
    },
  };
}

export function resolvePagesContent(stored?: Partial<PagesContent> | null): PagesContent {
  const base = defaultPagesContent();
  if (!stored || typeof stored !== "object") return base;
  const ex = stored.experiences;
  const gr = stored.groups;
  const ev = stored.events;
  const co = stored.contact;
  const gc = stored.giftCards;
  const rv = stored.reviews;
  const bk = stored.book;
  const mg = stored.manage;

  const savedOccasions: OccasionItem[] | null = Array.isArray(gr?.occasions)
    ? gr.occasions
        .filter((o): o is OccasionItem => Boolean(o && typeof o === "object" && String(o.title ?? "").trim()))
        .map((o) => ({
          title: String(o.title).trim(),
          description: String(o.description ?? "").trim(),
          theme: o.theme === "dj" || o.theme === "wellness" ? o.theme : "production",
        }))
    : null;
  // Saved before the visitors card existed (see OCCASIONS_VERSION).
  const launchEra = !(typeof gr?.occasionsVersion === "number" && gr.occasionsVersion >= OCCASIONS_VERSION);

  return {
    experiences: {
      eyebrow: optStr(ex?.eyebrow, base.experiences.eyebrow),
      title: optStr(ex?.title, base.experiences.title),
      lede: optStr(ex?.lede, base.experiences.lede),
      ctaTitle: optStr(ex?.ctaTitle, base.experiences.ctaTitle),
      ctaBody: optStr(ex?.ctaBody, base.experiences.ctaBody),
      ctaButton: optStr(ex?.ctaButton, base.experiences.ctaButton),
    },
    groups: {
      eyebrow: optStr(gr?.eyebrow, base.groups.eyebrow),
      title: optStr(gr?.title, base.groups.title),
      // A saved copy of the old default (which pitched private sessions here) counts as "not customised".
      lede: typeof gr?.lede === "string" && gr.lede.startsWith("Need a private session for your group?") ? base.groups.lede : optStr(gr?.lede, base.groups.lede),
      photo: sanitizePhoto(gr?.photo, base.groups.photo),
      ratesFootnote: strOr(gr?.ratesFootnote, base.groups.ratesFootnote),
      occasionsTitle: optStr(gr?.occasionsTitle, base.groups.occasionsTitle),
      occasions: savedOccasions && !(launchEra && sameOccasions(savedOccasions, LAUNCH_OCCASIONS)) ? savedOccasions : base.groups.occasions,
      occasionsVersion: OCCASIONS_VERSION,
      stepsTitle: optStr(gr?.stepsTitle, base.groups.stepsTitle),
      steps: Array.isArray(gr?.steps)
        ? gr.steps
            .filter((s): s is TitleDescItem => Boolean(s && typeof s === "object" && String(s.title ?? "").trim()))
            .map((s) => ({ title: String(s.title).trim(), description: String(s.description ?? "").trim() }))
        : base.groups.steps,
    },
    events: {
      eyebrow: optStr(ev?.eyebrow, base.events.eyebrow),
      title: optStr(ev?.title, base.events.title),
      lede: optStr(ev?.lede, base.events.lede),
      photo: sanitizePhoto(ev?.photo, base.events.photo),
      whatHappensTitle: optStr(ev?.whatHappensTitle, base.events.whatHappensTitle),
      whatHappens: Array.isArray(ev?.whatHappens)
        ? ev.whatHappens
            .filter((s): s is TitleDescItem => Boolean(s && typeof s === "object" && String(s.title ?? "").trim()))
            .map((s) => ({ title: String(s.title).trim(), description: String(s.description ?? "").trim() }))
        : base.events.whatHappens,
      ctaTitle: optStr(ev?.ctaTitle, base.events.ctaTitle),
      ctaBody: optStr(ev?.ctaBody, base.events.ctaBody),
    },
    contact: {
      title: optStr(co?.title, base.contact.title),
      lede: optStr(co?.lede, base.contact.lede),
      alreadyBookedBody: optStr(co?.alreadyBookedBody, base.contact.alreadyBookedBody),
      groupsBody: optStr(co?.groupsBody, base.contact.groupsBody),
      studioNote: optStr(co?.studioNote, base.contact.studioNote),
    },
    giftCards: {
      eyebrow: optStr(gc?.eyebrow, base.giftCards.eyebrow),
      title: optStr(gc?.title, base.giftCards.title),
      lede: optStr(gc?.lede, base.giftCards.lede),
      giftTimeTitle: optStr(gc?.giftTimeTitle, base.giftCards.giftTimeTitle),
      giftTimeBody: optStr(gc?.giftTimeBody, base.giftCards.giftTimeBody),
    },
    reviews: {
      title: optStr(rv?.title, base.reviews.title),
      lede: optStr(rv?.lede, base.reviews.lede),
      videoAskTitle: optStr(rv?.videoAskTitle, base.reviews.videoAskTitle),
      videoAskBody: optStr(rv?.videoAskBody, base.reviews.videoAskBody),
      ctaTitle: optStr(rv?.ctaTitle, base.reviews.ctaTitle),
      ctaBody: optStr(rv?.ctaBody, base.reviews.ctaBody),
    },
    book: {
      eyebrow: optStr(bk?.eyebrow, base.book.eyebrow),
      title: optStr(bk?.title, base.book.title),
      lede: optStr(bk?.lede, base.book.lede),
    },
    manage: {
      eyebrow: optStr(mg?.eyebrow, base.manage.eyebrow),
      title: optStr(mg?.title, base.manage.title),
      lede: optStr(mg?.lede, base.manage.lede),
    },
  };
}

/* ------------------------------------------------------------------ */
/* 4. Brand, Business info & Social links                              */
/* ------------------------------------------------------------------ */

export type ExternalLink = {
  label: string;
  url: string;
};

export type BusinessContent = {
  name: string;
  shortName: string;
  legalName: string;
  city: string;
  contactEmail: string;
  footerTagline: string;
  footerLangNote: string;
  instagram: string;
  soundcloud: string;
  facebook: string;
  website: string;
  meetupGroupUrl: string;
  extraLinks: ExternalLink[];
  airbnbScore: number;
  airbnbCount: number;
};

export function instagramHandleFromUrl(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const seg = u.pathname.split("/").filter(Boolean)[0];
    if (!seg) return null;
    const clean = seg.replace(/^@+/, "");
    return clean ? `@${clean}` : null;
  } catch {
    return null;
  }
}

export function formatExternalHostLabel(raw: string): string {
  return raw.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

export function socialLinksFromBusiness(
  biz: Pick<BusinessContent, "instagram" | "soundcloud" | "facebook" | "website" | "meetupGroupUrl" | "extraLinks">,
  opts?: { includeWebsite?: boolean; includeMeetup?: boolean; soundcloudFirst?: boolean },
): ExternalLink[] {
  const includeWebsite = opts?.includeWebsite ?? false;
  const includeMeetup = opts?.includeMeetup ?? true;
  const out: ExternalLink[] = [];
  const push = (label: string, url: string) => {
    const clean = url.trim();
    if (!clean) return;
    if (out.some((x) => x.url === clean)) return;
    out.push({ label, url: clean });
  };
  if (opts?.soundcloudFirst) {
    if (biz.soundcloud) push("SoundCloud", biz.soundcloud);
    if (biz.instagram) push("Instagram", biz.instagram);
  } else {
    if (biz.instagram) push("Instagram", biz.instagram);
    if (biz.soundcloud) push("SoundCloud", biz.soundcloud);
  }
  if (biz.facebook) push("Facebook", biz.facebook);
  if (includeMeetup && biz.meetupGroupUrl) push("Meetup", biz.meetupGroupUrl);
  if (includeWebsite && biz.website) push(formatExternalHostLabel(biz.website), biz.website);
  for (const extra of biz.extraLinks ?? []) {
    if (extra.label && extra.url) push(extra.label, extra.url);
  }
  return out;
}

export function sameAsUrlsFromBusiness(biz?: Partial<BusinessContent>): string[] {
  const raw = [
    biz?.instagram ?? BUSINESS.instagram,
    biz?.soundcloud ?? BUSINESS.soundcloud,
    biz?.facebook ?? BUSINESS.facebook,
    biz?.website ?? BUSINESS.website,
    biz?.meetupGroupUrl ?? BUSINESS.meetupGroupUrl,
    ...(biz?.extraLinks ?? []).map((l) => l.url),
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const url of raw) {
    const clean = (url ?? "").trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export function defaultBusinessContent(): BusinessContent {
  return {
    name: BUSINESS.name,
    shortName: BUSINESS.shortName,
    legalName: BUSINESS.legalName,
    city: BUSINESS.city,
    contactEmail: BUSINESS.contactEmail,
    footerTagline: "Music production, DJ and meditation experiences in New York City. No experience needed.",
    footerLangNote: "English & Español",
    instagram: BUSINESS.instagram,
    soundcloud: BUSINESS.soundcloud,
    facebook: BUSINESS.facebook,
    website: BUSINESS.website,
    meetupGroupUrl: BUSINESS.meetupGroupUrl,
    extraLinks: [],
    airbnbScore: BUSINESS.airbnbRating.score,
    airbnbCount: BUSINESS.airbnbRating.count,
  };
}

export function resolveBusinessContent(stored?: Partial<BusinessContent> | null): BusinessContent {
  const base = defaultBusinessContent();
  if (!stored || typeof stored !== "object") return base;
  const optUrl = (v: unknown, fallback: string) => {
    if (v === undefined) return fallback;
    if (typeof v !== "string") return "";
    const trimmed = v.trim();
    if (!trimmed) return "";
    return /^https?:\/\/\S+$/i.test(trimmed) ? trimmed : fallback;
  };
  const extraLinks: ExternalLink[] = Array.isArray(stored.extraLinks)
    ? stored.extraLinks
        .filter((item): item is ExternalLink => Boolean(item && typeof item === "object"))
        .map((item) => ({
          label: String(item.label ?? "").trim().slice(0, 60),
          url: String(item.url ?? "").trim().slice(0, 300),
        }))
        .filter((item) => Boolean(item.label) && /^https?:\/\/\S+$/i.test(item.url))
        .slice(0, 12)
    : base.extraLinks;
  const scoreRaw = typeof stored.airbnbScore === "number" ? stored.airbnbScore : Number(stored.airbnbScore);
  const countRaw = typeof stored.airbnbCount === "number" ? stored.airbnbCount : Number(stored.airbnbCount);

  return {
    name: strOr(stored.name, base.name),
    shortName: strOr(stored.shortName, base.shortName),
    legalName: strOr(stored.legalName, base.legalName),
    city: strOr(stored.city, base.city),
    contactEmail:
      typeof stored.contactEmail === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(stored.contactEmail.trim())
        ? stored.contactEmail.trim()
        : base.contactEmail,
    footerTagline: optStr(stored.footerTagline, base.footerTagline),
    footerLangNote: typeof stored.footerLangNote === "string" ? stored.footerLangNote.trim() : base.footerLangNote,
    instagram: optUrl(stored.instagram, base.instagram),
    soundcloud: optUrl(stored.soundcloud, base.soundcloud),
    facebook: optUrl(stored.facebook, base.facebook),
    website: optUrl(stored.website, base.website),
    meetupGroupUrl: optUrl(stored.meetupGroupUrl, base.meetupGroupUrl),
    extraLinks,
    airbnbScore: Number.isFinite(scoreRaw) && scoreRaw >= 1 && scoreRaw <= 5 ? Math.round(scoreRaw * 100) / 100 : base.airbnbScore,
    airbnbCount: Number.isFinite(countRaw) && countRaw >= 0 ? Math.round(countRaw) : base.airbnbCount,
  };
}

/* ------------------------------------------------------------------ */
/* 5. FAQs                                                             */
/* ------------------------------------------------------------------ */

export type EditableFaqContent = {
  title: string;
  lede: string;
  askTitle: string;
  askBody: string;
  entries: FaqEntry[];
};

const VALID_FAQ_CATS = new Set<string>(FAQ_CATEGORIES.map((c) => c.id));

export function defaultFaqContent(): EditableFaqContent {
  return {
    title: "Questions & answers",
    lede: "Everything people usually ask before they come. Can't find yours? Ask us and Alex will answer personally.",
    askTitle: "Still wondering?",
    askBody: "Write to Alex and you'll hear back from a real person, usually within a day. ¿Prefieres español? Escríbenos en español.",
    entries: FAQ.map((f) => ({ ...f })),
  };
}

export function resolveFaqContent(stored?: Partial<EditableFaqContent> | null): EditableFaqContent {
  const base = defaultFaqContent();
  if (!stored || typeof stored !== "object") return base;
  const entries = Array.isArray(stored.entries)
    ? stored.entries
        .filter((e): e is FaqEntry => Boolean(e && typeof e === "object"))
        .map((e) => ({
          ...(typeof e.id === "string" && e.id.trim() ? { id: e.id.trim() } : {}),
          category: (VALID_FAQ_CATS.has(String(e.category)) ? String(e.category) : "experiences") as FaqCategory,
          q: String(e.q ?? "").trim(),
          a: String(e.a ?? "").trim(),
          home: Boolean(e.home),
          ...(typeof e.requiresSlug === "string" && e.requiresSlug.trim() ? { requiresSlug: e.requiresSlug.trim() } : {}),
        }))
        .filter((e) => e.q && e.a)
    : base.entries;

  return {
    title: optStr(stored.title, base.title),
    lede: optStr(stored.lede, base.lede),
    askTitle: optStr(stored.askTitle, base.askTitle),
    askBody: optStr(stored.askBody, base.askBody),
    entries,
  };
}

/* ------------------------------------------------------------------ */
/* 6. Policies & Legal                                                 */
/* ------------------------------------------------------------------ */

export type PolicySection = {
  id: string;
  navLabel: string;
  title: string;
  body: string;
  showCancellationTable?: boolean;
  showCookiesTable?: boolean;
  showContactBox?: boolean;
};

export type CookieRow = {
  technology: string;
  purpose: string;
  type: string;
};

export type PoliciesContent = {
  title: string;
  lede: string;
  lastUpdated: string;
  sections: PolicySection[];
  cookiesTable: CookieRow[];
};

/**
 * Launch wording for the Policies page.
 *
 * shortcut: a plain-language starting draft, not legal advice. A New York
 * lawyer must review it before it is relied on (Admin → Website & legal →
 * Policies & terms tracks whether that has happened).
 *
 * Rules this draft follows, so it stays safe to show while that review is
 * pending. Keep to them when editing:
 *  - Say only what the software really does (cutoffs, holds, refunds to gift
 *    cards, what data is stored). If behaviour changes, change this too.
 *  - No absolutes or guarantees ("never", "always", "100% secure").
 *  - No statute citations and no claims of legal compliance or certification.
 *  - Name a service provider only if it is wired into the code; describe the
 *    rest generically (hosting and database vary by deployment).
 *  - Numbers that the owner can change in admin (ages, cutoffs, limits) come
 *    from live data or a {{token}}, never typed into the text.
 */
export function defaultPoliciesContent(): PoliciesContent {
  return {
    title: "Policies & legal",
    lede: "How cancelling and moving a booking works, our gift card terms, the Terms of Service, and how we handle privacy, cookies and accessibility.",
    lastUpdated: "November 30, 2026",
    cookiesTable: [
      {
        technology: "Cloudflare Turnstile",
        purpose: "Checks that our forms (booking, inquiries, waitlist, gift cards and RSVPs) are being filled in by a person and not a bot.",
        type: "Necessary (security)",
      },
      {
        technology: "Stripe Checkout",
        purpose: "Takes payments on Stripe's own secure pages and helps prevent card fraud.",
        type: "Necessary (payment, set by Stripe)",
      },
      {
        technology: "Video players (YouTube, Vimeo)",
        purpose: "Some pages include videos hosted by YouTube or Vimeo. Those services may store data in your browser when a video loads or plays.",
        type: "Third party (video)",
      },
      {
        technology: "`rp_admin` cookie",
        purpose: "Keeps studio staff signed in to the private admin area. It is not set for visitors.",
        type: "Necessary (staff sign-in)",
      },
    ],
    sections: [
      {
        id: "cancellations",
        navLabel: "Cancelling & moving",
        title: "Cancelling & moving",
        showCancellationTable: true,
        body: [
          "- **Free cancellation before the cutoff.** Cancel from the “Manage your booking” link in your confirmation email before the cutoff shown above, and we refund what you paid to your original payment method. Any part paid with a gift card goes back onto that gift card.",
          "- **Moving your session.** You can move your booking to another open time yourself from the same link, up to the same cutoff. You can do this online {{rescheduleLimit}} per booking, to any open time at the same price or lower (times that cost more, such as peak or seasonal rates, aren't offered); after that, please contact us.",
          "- **After the cutoff.** After the cutoff, bookings can't be cancelled or moved online and are generally not refundable, because the studio and your host are reserved for you. If something comes up, reply to your confirmation email and we'll do what we reasonably can.",
          "- **No-shows.** If you don't arrive for your session and didn't cancel before the cutoff, the booking isn't refundable.",
          "- **If we have to cancel.** If we need to cancel or move a session (for example because of illness, a problem at the studio or severe weather), you can choose a new time or a full refund.",
          "- **Refund timing.** Card refunds usually show on your statement within 5 to 10 business days, depending on your bank.",
        ].join("\n"),
      },
      {
        id: "arrival",
        navLabel: "On the day & safety",
        title: "On the day & safety",
        body: [
          "- **Address and entry.** Sessions take place in working private studios, so the street address and entry instructions are sent with your booking confirmation. We don't take walk-ins.",
          "- **Arriving on time.** Please arrive on time. Sessions run back to back, so we usually can't extend a session that starts late.",
          "- **Ages and minors.** Minimum ages are listed on each experience page. Guests under 18 need a parent or legal guardian to make the booking and agree to the participation release for them.",
          "- **Equipment and conduct.** Instruments and studio equipment are provided. Please follow your host's instructions and treat the equipment with care. We may end a session without a refund if a guest appears intoxicated, behaves unsafely or abusively, or deliberately damages studio property.",
          "- **Sound levels.** Music production and DJ sessions can be loud. Tell your host if you're sensitive to sound or would like the volume lower.",
          "- **Sound meditation.** Sound meditation sessions are for relaxation and enjoyment. They are not medical, psychological or therapeutic treatment. If you have a health condition, check with your doctor before taking part.",
        ].join("\n"),
      },
      {
        id: "gift-cards",
        navLabel: "Gift cards",
        title: "Gift cards",
        body: [
          "- Gift cards are issued by {{legalName}} and can be used toward any experience booked on this website.",
          "- **No expiry, no fees.** Gift cards don't expire, and we don't charge fees on them.",
          "- Any unused balance stays on the card for a future booking.",
          "- Gift cards are sent by email, either right away or on the delivery date you choose. Please double-check the recipient's email address before you pay.",
          "- Gift cards can't be refunded or exchanged for cash, except where the law requires it. If a booking paid with a gift card is cancelled before the cutoff, the amount goes back onto the same gift card.",
        ].join("\n"),
      },
      {
        id: "terms",
        navLabel: "Terms of Service",
        title: "Terms of Service",
        body: [
          "These Terms of Service (“Terms”) apply when you use this website, buy a gift card, or book or attend a session or event run by **{{legalName}}** (“{{businessName}},” “we,” “us” or “our”) in {{city}}. By booking, buying a gift card or using the site, you agree to these Terms and to the policies on this page.",
          "",
          "### 1. Bookings, prices and payment",
          "Prices are in US dollars, and you see the full total before you pay. A booking is confirmed once payment goes through our payment processor, Stripe, or is covered by a valid gift card or promo code. While you're checking out, your time slot is held for about 30 minutes; if payment isn't completed in that time, the hold is released. Please only use a payment method you're authorized to use. If a charge ever looks wrong, contact us and we'll look into it promptly.",
          "",
          "### 2. Shared and private sessions",
          "Unless you book a private session, sessions are shared: other guests may book the same time slot, up to the group size shown for that experience. Private sessions can be booked online for open time slots. For larger groups, corporate events or custom requests, send us an inquiry on the [Groups & inquiries](/groups) page.",
          "",
          "### 3. Participation release",
          "When you book, you agree to our [participation release](/waiver) for yourself and your group (and, for anyone under 18, as or with the permission of their parent or legal guardian). It sets out what to expect and how we look after each other and the studio. Being in a working studio involves some ordinary risks, such as loud sound, cables and equipment. By attending, you accept those ordinary risks to the extent the law allows.",
          "",
          "### 4. Your music and our materials",
          "Recordings, mixes and files made during your session are yours to keep and share for personal, non-commercial use, such as with friends and family or on your own social media. If you'd like to release or sell something that uses the studio's instrumentals, samples or a host's compositions, please ask us first; that needs a separate written agreement. The text, logos, photos and other materials on this website belong to {{legalName}} or the people who licensed them to us.",
          "",
          "### 5. Photos and video",
          "We sometimes take photos and record audio or video during sessions and may use them on our website, on social media and in our marketing. Appearing in them is not a condition of taking part: tell your host at any point that you'd rather not be shown and we'll keep you out of anything we share. You can also change your mind later by emailing [{{contactEmail}}](mailto:{{contactEmail}}), and we'll take down or stop using anything that shows you.",
          "",
          "### 6. Limits on our liability",
          "To the extent the law allows, {{legalName}} and its owners, hosts, contractors and studio partners are not responsible for indirect or consequential losses, or for personal belongings brought to a session, and our total liability for any claim related to a booking is limited to the amount you paid for that booking. Nothing in these Terms limits liability that cannot be limited under New York law, including for gross negligence or intentional misconduct, or takes away rights you have as a consumer.",
          "",
          "### 7. Things outside our control",
          "Sometimes a session can't go ahead because of something outside our reasonable control, such as severe weather, a transit or power outage, a building emergency or a public health order. If that happens, we'll offer you a new time or a full refund.",
          "",
          "### 8. Governing law and changes",
          "These Terms are governed by the laws of the State of New York. If we can't resolve a disagreement with you directly, it will be handled by the state or federal courts located in New York County, New York. If part of these Terms is found to be unenforceable, the rest still applies. We may update these Terms from time to time; the date at the bottom of this page shows the latest version, and the version in place when you booked applies to that booking.",
        ].join("\n"),
      },
      {
        id: "privacy",
        navLabel: "Privacy Policy",
        title: "Privacy Policy",
        body: [
          "This Privacy Policy explains what personal information **{{legalName}}** collects when you use this website, send an inquiry, RSVP to an event, buy a gift card or book a session, and what we do with it.",
          "",
          "### 1. What we collect",
          "- **Booking and contact details:** your name, email address, phone number (if you give it), preferred language, the session you booked, group size, occasion, gift recipient details and any notes you add.",
          "- **Payment details:** payments are handled by **Stripe**. We receive confirmation that you paid, the amount and a Stripe reference. We don't receive or store your full card number or security code.",
          "- **Participation release and reviews:** when you agree to the release at checkout, sign it on a link we send, or leave a review, we keep your name, a minor's name if you signed for one, your consent choices and the time. For signed waivers we also keep your IP address and browser details as a record of the signature.",
          "- **Technical information:** like most websites, we process IP addresses and basic request details to keep the site running and to prevent spam and abuse. We also count page visits in aggregate with our hosting provider's analytics, which doesn't use cookies and doesn't identify you or follow you to other sites.",
          "",
          "### 2. How we use it",
          "- To take, confirm, change, refund and deliver your bookings and anything you make in a session.",
          "- To send emails about your booking, such as confirmations, calendar invites, reminders, your recordings and a request for a review.",
          "- To keep our calendars accurate and to prevent fraud, spam and misuse.",
          "- To send news, event updates or offers, **only if you ask to receive them**.",
          "",
          "### 3. Who we share it with",
          "**We don't sell your personal information.** We share it only with companies that help us run the business, and only as needed for that work. These include **Stripe** (payments and refunds), **Resend** (sending email), **Cloudflare** (protecting our forms from bots), and the providers we use for website hosting, our database and our calendars.",
          "",
          "We may also share information if the law requires it, or to protect the safety and rights of our guests, our team or our business.",
          "",
          "### 4. Marketing emails",
          "You don't have to sign up for marketing emails to book. If you do sign up, every marketing email has an unsubscribe link. Unsubscribing stops marketing emails; you'll still get emails about bookings you make.",
          "",
          "### 5. How long we keep it and how we protect it",
          "We keep booking, payment and waiver records for as long as we need them to run sessions, keep our tax and accounting records and meet our legal obligations. We take reasonable steps to protect your information, but no website or email system can be guaranteed completely secure.",
          "",
          "### 6. Your choices",
          "You can ask us to show you, correct or delete the personal information we hold about you, or to stop sending you marketing emails, by writing to [{{contactEmail}}](mailto:{{contactEmail}}). We aim to reply within 30 days. We may need to keep some records, such as payment records and signed waivers, where the law requires or allows it.",
          "",
          "### 7. Children",
          "Bookings are made by adults. Children may attend some sessions with a parent or guardian, and a parent or guardian may give us a child's name when signing a waiver for them. We don't knowingly collect personal information directly from children under 13. If you think a child has sent us their information, contact us and we'll delete it.",
          "",
          "### 8. Changes and questions",
          "We may update this policy as the business or the website changes; the date at the bottom of this page shows the latest version. Questions about your privacy can go to [{{contactEmail}}](mailto:{{contactEmail}}).",
        ].join("\n"),
      },
      {
        id: "cookies",
        navLabel: "Cookie Policy",
        title: "Cookie & storage policy",
        showCookiesTable: true,
        body: [
          "This website doesn't use advertising or analytics cookies. The cookies and similar tools on it are the ones listed here:",
          "",
          "{{cookiesTable}}",
          "",
          "You can block cookies in your browser settings. If you block the necessary ones, booking and payment may not work.",
        ].join("\n"),
      },
      {
        id: "accessibility",
        navLabel: "Accessibility",
        title: "Accessibility statement",
        body: [
          "We want everyone to be able to use this website and enjoy a session. We work toward the Web Content Accessibility Guidelines (WCAG) 2.1, Level AA, and we fix problems as we learn about them.",
          "",
          "Sessions take place in older New York City buildings, and access differs from studio to studio. If you have mobility, sensory or other access needs, please contact us before you book. We'll tell you plainly what each space is like and what we can arrange.",
          "",
          "If something on this website doesn't work for you, email [{{contactEmail}}](mailto:{{contactEmail}}). We'll help you book another way and work on fixing it.",
        ].join("\n"),
      },
      {
        id: "contact-legal",
        navLabel: "Business & legal contact",
        title: "Business & legal contact",
        showContactBox: true,
        body: "For questions about these policies, privacy requests, accessibility help or legal notices, contact:",
      },
    ],
  };
}

export function slugifyAnchor(raw: string, fallback = "section"): string {
  const s = raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 48);
  return s || fallback;
}

export function resolvePoliciesContent(stored?: Partial<PoliciesContent> | null): PoliciesContent {
  const base = defaultPoliciesContent();
  if (!stored || typeof stored !== "object") return base;

  const sections = Array.isArray(stored.sections)
    ? stored.sections
        .filter((s): s is PolicySection => Boolean(s && typeof s === "object" && String(s.title ?? "").trim()))
        .map((s, idx) => {
          const title = String(s.title).trim();
          const id = slugifyAnchor(String(s.id ?? title), `section-${idx + 1}`);
          return {
            id,
            navLabel: String(s.navLabel ?? title).trim() || title,
            title,
            body: String(s.body ?? "").trim(),
            ...(s.showCancellationTable ? { showCancellationTable: true } : {}),
            ...(s.showCookiesTable ? { showCookiesTable: true } : {}),
            ...(s.showContactBox ? { showContactBox: true } : {}),
          };
        })
    : base.sections;

  const cookiesTable = Array.isArray(stored.cookiesTable)
    ? stored.cookiesTable
        .filter((r): r is CookieRow => Boolean(r && typeof r === "object" && String(r.technology ?? "").trim()))
        .map((r) => ({
          technology: String(r.technology).trim(),
          purpose: String(r.purpose ?? "").trim(),
          type: String(r.type ?? "").trim(),
        }))
    : base.cookiesTable;

  return {
    title: optStr(stored.title, base.title),
    lede: optStr(stored.lede, base.lede),
    lastUpdated: strOr(stored.lastUpdated, base.lastUpdated),
    sections: sections.length ? sections : base.sections,
    cookiesTable,
  };
}

/* ------------------------------------------------------------------ */
/* 7. Participation Waiver & Recording Release (EN + ES)               */
/* ------------------------------------------------------------------ */

export type WaiverClause = {
  heading: string;
  body: string;
};

export type WaiverLangContent = {
  title: string;
  intro: string;
  sections: WaiverClause[];
  recording: WaiverClause;
  minor: WaiverClause;
  agreeLabel: string;
  recordingLabel: string;
  recordingHint: string;
};

export type EditableWaiverContent = {
  version: string;
  en: WaiverLangContent;
  es: WaiverLangContent;
};

export function defaultWaiverContent(): EditableWaiverContent {
  return {
    version: WAIVER_VERSION,
    en: {
      title: WAIVER_COPY.en.title,
      intro: WAIVER_COPY.en.intro,
      sections: WAIVER_COPY.en.sections.map((s) => ({ ...s })),
      recording: { ...WAIVER_COPY.en.recording },
      minor: { ...WAIVER_COPY.en.minor },
      agreeLabel: WAIVER_COPY.en.ui.agree,
      recordingLabel: WAIVER_COPY.en.ui.recording,
      recordingHint: WAIVER_COPY.en.ui.recordingHint,
    },
    es: {
      title: WAIVER_COPY.es.title,
      intro: WAIVER_COPY.es.intro,
      sections: WAIVER_COPY.es.sections.map((s) => ({ ...s })),
      recording: { ...WAIVER_COPY.es.recording },
      minor: { ...WAIVER_COPY.es.minor },
      agreeLabel: WAIVER_COPY.es.ui.agree,
      recordingLabel: WAIVER_COPY.es.ui.recording,
      recordingHint: WAIVER_COPY.es.ui.recordingHint,
    },
  };
}

function resolveWaiverLang(raw: Partial<WaiverLangContent> | undefined, base: WaiverLangContent): WaiverLangContent {
  if (!raw || typeof raw !== "object") return base;
  const sections = Array.isArray(raw.sections)
    ? raw.sections
        .filter((s): s is WaiverClause => Boolean(s && typeof s === "object"))
        .map((s) => ({ heading: String(s.heading ?? "").trim(), body: String(s.body ?? "").trim() }))
        .filter((s) => s.heading || s.body)
    : base.sections;
  return {
    title: strOr(raw.title, base.title),
    intro: strOr(raw.intro, base.intro),
    sections: sections.length ? sections : base.sections,
    recording: {
      heading: strOr(raw.recording?.heading, base.recording.heading),
      body: strOr(raw.recording?.body, base.recording.body),
    },
    minor: {
      heading: strOr(raw.minor?.heading, base.minor.heading),
      body: strOr(raw.minor?.body, base.minor.body),
    },
    agreeLabel: strOr(raw.agreeLabel, base.agreeLabel),
    recordingLabel: strOr(raw.recordingLabel, base.recordingLabel),
    recordingHint: strOr(raw.recordingHint, base.recordingHint),
  };
}

export function resolveWaiverContent(stored?: Partial<EditableWaiverContent> | null): EditableWaiverContent {
  const base = defaultWaiverContent();
  if (!stored || typeof stored !== "object") return base;
  return {
    version: strOr(stored.version, base.version),
    en: resolveWaiverLang(stored.en, base.en),
    es: resolveWaiverLang(stored.es, base.es),
  };
}

/** Exact text snapshot stored with a guest's waiver signature. */
export function waiverSnapshotFromContent(waiver: EditableWaiverContent, lang: WaiverLang): string {
  const c = waiver[lang];
  return [c.title, c.intro, ...[...c.sections, c.recording, c.minor].map((s) => `${s.heading}\n${s.body}`)].join("\n\n");
}

/** Version string stored with a signature: `<version>-<lang>`. */
export function waiverVersionFromContent(waiver: EditableWaiverContent, lang: WaiverLang): string {
  return `${waiver.version}-${lang}`;
}

/** Auto-increment version suffix (e.g. "2026-11-v2" -> "2026-11-v3") when wording changes. */
export function bumpWaiverVersion(current: string, todayIso = new Date().toISOString().slice(0, 10)): string {
  const m = current.trim().match(/^(.+?)-v(\d+)$/i);
  if (m) return `${m[1]}-v${Number(m[2]) + 1}`;
  return `${todayIso}-v2`;
}

/* ------------------------------------------------------------------ */
/* Aggregate type                                                      */
/* ------------------------------------------------------------------ */

export type AllSiteContent = {
  host: HostContent;
  home: HomeContent;
  pages: PagesContent;
  business: BusinessContent;
  faq: EditableFaqContent;
  policies: PoliciesContent;
  waiver: EditableWaiverContent;
};

/* ------------------------------------------------------------------ */
/* Policy markdown block parser (pure, safe, zero raw HTML)            */
/* ------------------------------------------------------------------ */

export type PolicyBlock =
  | { kind: "h3"; text: string }
  | { kind: "p"; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "cookiesTable" };

export function parsePolicyBlocks(body: string, tokens: Record<string, string>): PolicyBlock[] {
  const expanded = body.replace(/\{\{(\w+)\}\}/g, (match, k: string) => {
    if (k === "cookiesTable") return match;
    return tokens[k] ?? "";
  });
  const lines = expanded.split(/\r?\n/);
  const blocks: PolicyBlock[] = [];
  let para: string[] = [];
  let list: string[] = [];

  const flushPara = () => {
    if (para.length) {
      blocks.push({ kind: "p", text: para.join(" ").trim() });
      para = [];
    }
  };
  const flushList = () => {
    if (list.length) {
      blocks.push({ kind: "ul", items: list });
      list = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushPara();
      flushList();
      continue;
    }
    if (line === "{{cookiesTable}}") {
      flushPara();
      flushList();
      blocks.push({ kind: "cookiesTable" });
      continue;
    }
    if (line.startsWith("### ")) {
      flushPara();
      flushList();
      blocks.push({ kind: "h3", text: line.slice(4).trim() });
      continue;
    }
    // "- item", "* item", or a "• item" pasted from Word / Google Docs.
    if (line.startsWith("- ") || line.startsWith("* ") || line.startsWith("• ")) {
      flushPara();
      list.push(line.slice(2).trim());
      continue;
    }
    flushList();
    para.push(line);
  }
  flushPara();
  flushList();
  return blocks;
}

export type InlineToken =
  | { kind: "text"; text: string }
  | { kind: "strong"; text: string }
  | { kind: "code"; text: string }
  | { kind: "link"; label: string; href: string };

export function parseInlineTokens(text: string): InlineToken[] {
  const out: InlineToken[] = [];
  const re = /(\*\*[^*]+?\*\*|`[^`]+?`|\[[^\]]+?\]\([^)]+?\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push({ kind: "text", text: text.slice(last, m.index) });
    const tok = m[0];
    if (tok.startsWith("**") && tok.endsWith("**")) {
      out.push({ kind: "strong", text: tok.slice(2, -2) });
    } else if (tok.startsWith("`") && tok.endsWith("`")) {
      out.push({ kind: "code", text: tok.slice(1, -1) });
    } else if (tok.startsWith("[")) {
      const sep = tok.indexOf("](");
      const label = tok.slice(1, sep);
      const href = tok.slice(sep + 2, -1).trim();
      if (isSafeLinkUrl(href)) out.push({ kind: "link", label, href });
      else out.push({ kind: "text", text: label });
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

/** Public URL helper for JSON-LD / OG metadata (skips data: URIs). */
export function publicImageForMeta(src: string | null | undefined, siteUrlFn: (p: string) => string): string | undefined {
  if (!src) return undefined;
  const s = src.trim();
  if (!s || s.startsWith("data:")) return undefined;
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith("/")) return siteUrlFn(s);
  return undefined;
}

/** Text the site can't do without (names, legal wording): an empty value falls back to the launch wording. */
function strOr(v: unknown, fallback: string): string {
  return typeof v === "string" && v.trim() ? v.trim() : fallback;
}

/**
 * Text the owner may leave empty. A saved empty value stays empty (the page
 * hides that piece); only a value that was never saved gets the launch wording.
 */
function optStr(v: unknown, fallback: string): string {
  return typeof v === "string" ? v.trim() : fallback;
}
