/**
 * Strict validation for content the owner publishes from Admin → Website & legal.
 *
 * Pure (no DB), so the publish action, the autosaved draft path and unit tests
 * share one set of rules. `validateSection` throws a ZodError with a readable
 * message when something is missing; `sanitizeSection` never throws and is what
 * the autosaved draft uses while the owner is still typing.
 */
import { z } from "zod";
import { isSafePhotoSrc } from "@/lib/experience-meta";
import {
  defaultBusinessContent,
  defaultFaqContent,
  defaultHomeContent,
  defaultHostContent,
  defaultPagesContent,
  defaultPoliciesContent,
  defaultWaiverContent,
  resolveBusinessContent,
  resolveFaqContent,
  resolveHomeContent,
  resolveHostContent,
  resolvePagesContent,
  resolvePoliciesContent,
  resolveWaiverContent,
  slugifyAnchor,
  type AllSiteContent,
  type EditablePhoto,
} from "@/lib/site-content";

export type SiteContentSection = keyof AllSiteContent;

export const SITE_CONTENT_SECTIONS: SiteContentSection[] = ["host", "home", "pages", "business", "faq", "policies", "waiver"];

export function isSiteContentSection(v: unknown): v is SiteContentSection {
  return typeof v === "string" && (SITE_CONTENT_SECTIONS as string[]).includes(v);
}

const MAX_DATA_URL_LEN = 750_000;

const photoSchema = z
  .object({
    src: z.string().trim().min(1, "Choose or upload a photo."),
    alt: z.string().trim().max(240).optional().default(""),
    objectPosition: z.string().trim().max(40).optional(),
    mobileObjectPosition: z.string().trim().max(40).optional(),
  })
  .superRefine((val, ctx) => {
    if (!isSafePhotoSrc(val.src)) {
      ctx.addIssue({ code: "custom", message: "Photo must be an uploaded image, a studio library image, or an https:// URL." });
      return;
    }
    if (val.src.startsWith("data:") && val.src.length > MAX_DATA_URL_LEN) {
      ctx.addIssue({ code: "custom", message: "Uploaded image is too large. Please try a smaller photo." });
    }
  });

const optionalPhotoSchema = photoSchema.nullable().optional();

function cleanPhoto(p: z.infer<typeof photoSchema>): EditablePhoto {
  return {
    src: p.src,
    alt: p.alt || "Studio photo",
    ...(p.objectPosition ? { objectPosition: p.objectPosition } : {}),
    ...(p.mobileObjectPosition ? { mobileObjectPosition: p.mobileObjectPosition } : {}),
  };
}

/* ------------------------------ Host & about ------------------------------ */

const hostSchema = z.object({
  eyebrow: z.string().trim().min(1, "Small label is required.").max(60),
  name: z.string().trim().min(1, "Host short name is required.").max(80),
  fullName: z.string().trim().min(1, "Full name is required.").max(120),
  jobTitle: z.string().trim().min(1, "Role / title is required.").max(140),
  intro: z.string().trim().min(1, "Headline is required.").max(120),
  paragraphs: z.array(z.string().trim().min(1).max(2000)).min(1, "Add at least one bio paragraph.").max(12),
  credits: z
    .array(
      z.object({
        label: z.string().trim().min(1, "Each detail row needs a label.").max(80),
        value: z.string().trim().min(1, "Each detail row needs some details.").max(400),
      }),
    )
    .max(12),
  yearsLabel: z.string().trim().max(60),
  yearsValue: z.string().trim().max(30),
  moreLinkLabel: z.string().trim().min(1).max(80),
  bookCtaLabel: z.string().trim().min(1).max(80),
  photo: photoSchema,
  secondaryPhoto: optionalPhotoSchema,
  whyTitle: z.string().trim().min(1).max(120),
  whyLead: z.string().trim().max(1000),
  whyBody: z.array(z.string().trim().min(1).max(2000)).max(8),
  reviewsHeading: z.string().trim().min(1).max(120),
  followHeading: z.string().trim().min(1).max(120),
  coHostsIntro: z.string().trim().max(600).optional(),
  coHosts: z
    .array(
      z.object({
        id: z.string().trim().max(60).optional(),
        name: z.string().trim().min(1, "Each co-host needs a name.").max(100),
        role: z.string().trim().max(120).optional().default(""),
        experienceTheme: z.string().trim().min(1).max(40),
        experienceLabel: z.string().trim().max(80).optional(),
        paragraphs: z.array(z.string().trim().min(1).max(2000)).max(8),
        photo: optionalPhotoSchema,
      }),
    )
    .max(20),
  unlistedCoHosts: z.record(z.string(), z.number().int().min(0).max(20)).optional().default({}),
});

/* -------------------------------- Home page ------------------------------- */

const homeSchema = z.object({
  heroTitle: z.string().trim().min(1, "Hero headline is required.").max(120),
  heroTitleAccent: z.string().trim().max(120),
  heroPrimaryCta: z.string().trim().min(1).max(60),
  heroSecondaryCta: z.string().trim().max(60).optional().default(""),
  heroStatLengthValue: z.string().trim().min(1).max(40),
  heroStatLengthLabel: z.string().trim().min(1).max(60),
  heroStatLangValue: z.string().trim().min(1).max(40),
  heroStatLangLabel: z.string().trim().min(1).max(60),
  heroMainPhoto: photoSchema,
  heroSnapPhoto: photoSchema,
  experiencesTitle: z.string().trim().min(1).max(80),
  experiencesTitleAccent: z.string().trim().max(80),
  reviewsTitle: z.string().trim().min(1).max(80),
  reviewsTitleAccent: z.string().trim().max(80),
  reelEyebrow: z.string().trim().min(1).max(80),
  reelNote: z.string().trim().min(1).max(200),
  bookingTitle: z.string().trim().min(1).max(80),
  bookingTitleAccent: z.string().trim().max(80),
  bookingIntro: z.string().trim().min(1).max(500),
  giftTitle: z.string().trim().min(1).max(80),
  giftBody: z.string().trim().min(1).max(400),
  giftChips: z.array(z.string().trim().min(1).max(60)).max(8),
  giftCta: z.string().trim().min(1).max(60),
  groupsTitle: z.string().trim().min(1).max(80),
  groupsBody: z.string().trim().min(1).max(400),
  communityTitle: z.string().trim().min(1).max(80),
  communityTitleAccent: z.string().trim().max(80),
  communityBody: z.string().trim().min(1).max(500),
  communityEmptyTitle: z.string().trim().min(1).max(160),
  communityEmptyBody: z.string().trim().min(1).max(240),
  faqTitle: z.string().trim().min(1).max(80),
  faqTitleAccent: z.string().trim().max(80),
});

/* ------------------------------- Other pages ------------------------------ */

const titleDescSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(100),
  description: z.string().trim().min(1, "Description is required.").max(500),
});

const pagesSchema = z.object({
  experiences: z.object({
    eyebrow: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(100),
    lede: z.string().trim().min(1).max(600),
    ctaTitle: z.string().trim().min(1).max(120),
    ctaBody: z.string().trim().min(1).max(400),
    ctaButton: z.string().trim().min(1).max(60),
  }),
  groups: z.object({
    eyebrow: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(100),
    lede: z.string().trim().min(1).max(600),
    photo: photoSchema,
    ratesFootnote: z.string().trim().max(600).optional().default(""),
    occasionsTitle: z.string().trim().min(1).max(80),
    occasions: z
      .array(
        z.object({
          title: z.string().trim().min(1, "Each occasion needs a title.").max(100),
          description: z.string().trim().min(1, "Each occasion needs a description.").max(400),
          theme: z.enum(["production", "dj", "wellness"]),
        }),
      )
      .max(12),
    stepsTitle: z.string().trim().min(1).max(100),
    steps: z.array(titleDescSchema).max(8),
  }),
  events: z.object({
    eyebrow: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(100),
    lede: z.string().trim().min(1).max(600),
    photo: photoSchema,
    whatHappensTitle: z.string().trim().min(1).max(100),
    whatHappens: z.array(titleDescSchema).max(8),
    ctaTitle: z.string().trim().min(1).max(120),
    ctaBody: z.string().trim().min(1).max(400),
  }),
  contact: z.object({
    title: z.string().trim().min(1).max(100),
    lede: z.string().trim().min(1).max(600),
    alreadyBookedBody: z.string().trim().min(1).max(400),
    groupsBody: z.string().trim().min(1).max(400),
    studioNote: z.string().trim().min(1).max(400),
  }),
  giftCards: z.object({
    eyebrow: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(120),
    lede: z.string().trim().min(1).max(500),
    giftTimeTitle: z.string().trim().min(1).max(120),
    giftTimeBody: z.string().trim().min(1).max(500),
  }),
  reviews: z.object({
    title: z.string().trim().min(1).max(100),
    lede: z.string().trim().min(1).max(500),
    videoAskTitle: z.string().trim().min(1).max(120),
    videoAskBody: z.string().trim().min(1).max(500),
    ctaTitle: z.string().trim().min(1).max(120),
    ctaBody: z.string().trim().min(1).max(400),
  }),
  book: z.object({
    eyebrow: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(120),
    lede: z.string().trim().min(1).max(500),
  }),
  manage: z.object({
    eyebrow: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(120),
    lede: z.string().trim().min(1).max(500),
  }),
});

/* ---------------------------------- FAQs ---------------------------------- */

const faqSchema = z.object({
  title: z.string().trim().min(1).max(120),
  lede: z.string().trim().min(1).max(500),
  askTitle: z.string().trim().min(1).max(120),
  askBody: z.string().trim().min(1).max(500),
  entries: z
    .array(
      z.object({
        // Kept so an edited question keeps its identity and its "only when this experience is live" rule.
        id: z.string().trim().max(80).optional(),
        requiresSlug: z.string().trim().max(80).optional(),
        category: z.enum(["experiences", "booking", "payment", "changes", "groups", "visit"]),
        q: z.string().trim().min(1, "A question can't be blank.").max(300),
        a: z.string().trim().min(1, "An answer can't be blank.").max(3000),
        home: z.boolean().optional().default(false),
      }),
    )
    .max(80),
});

/* ----------------------------- Policies & legal --------------------------- */

const policiesSchema = z.object({
  title: z.string().trim().min(1).max(120),
  lede: z.string().trim().min(1).max(600),
  lastUpdated: z.string().trim().min(1).max(80),
  sections: z
    .array(
      z.object({
        id: z.string().trim().max(60).optional(),
        navLabel: z.string().trim().min(1, "Each section needs a menu label.").max(80),
        title: z.string().trim().min(1, "Each section needs a heading.").max(140),
        body: z.string().trim().max(25000),
        showCancellationTable: z.boolean().optional(),
        showCookiesTable: z.boolean().optional(),
        showContactBox: z.boolean().optional(),
      }),
    )
    .min(1, "Keep at least one policy section.")
    .max(25),
  cookiesTable: z
    .array(
      z.object({
        technology: z.string().trim().min(1, "Each cookie row needs a name.").max(120),
        purpose: z.string().trim().min(1, "Each cookie row needs a purpose.").max(500),
        type: z.string().trim().min(1, "Each cookie row needs a category.").max(120),
      }),
    )
    .max(25),
});

/** Gives every policy section a unique, URL-safe anchor (used by footer links like /policies#privacy). */
export function withUniquePolicyIds<T extends { id?: string; title: string }>(sections: T[]): (T & { id: string })[] {
  const used = new Set<string>();
  return sections.map((s, idx) => {
    const base = slugifyAnchor(s.id || s.title, `section-${idx + 1}`);
    let id = base;
    let n = 2;
    while (used.has(id)) id = `${base}-${n++}`;
    used.add(id);
    return { ...s, id };
  });
}

/* --------------------------------- Waiver --------------------------------- */

const clauseSchema = z.object({
  heading: z.string().trim().min(1, "Each clause needs a heading.").max(160),
  body: z.string().trim().min(1, "Each clause needs its wording.").max(6000),
});

const waiverLangSchema = z.object({
  title: z.string().trim().min(1, "Waiver title is required.").max(160),
  intro: z.string().trim().min(1, "Intro text is required.").max(1000),
  sections: z.array(clauseSchema).min(1, "Keep at least one clause.").max(20),
  recording: clauseSchema,
  minor: clauseSchema,
  agreeLabel: z.string().trim().min(1, "Agreement checkbox label is required.").max(400),
  recordingLabel: z.string().trim().min(1, "Recording consent label is required.").max(400),
  recordingHint: z.string().trim().min(1).max(300),
});

const waiverSchema = z.object({
  version: z.string().trim().min(1, "Version label is required.").max(40),
  en: waiverLangSchema,
  es: waiverLangSchema,
});

/* ----------------------------- Brand & links ------------------------------ */

const optionalHttpUrl = z
  .string()
  .trim()
  .max(300)
  .refine((v) => !v || /^https?:\/\/\S+$/i.test(v), "Must start with https:// or be left blank.");

const requiredHttpUrl = z
  .string()
  .trim()
  .min(1, "Link URL is required.")
  .max(300)
  .refine((v) => /^https?:\/\/\S+$/i.test(v), "Must be a full https:// link.");

const businessSchema = z.object({
  name: z.string().trim().min(1, "Business name is required.").max(120),
  shortName: z.string().trim().min(1, "Short name is required.").max(80),
  legalName: z.string().trim().min(1, "Legal entity name is required.").max(140),
  city: z.string().trim().min(1, "City is required.").max(100),
  contactEmail: z.string().trim().email("Enter a valid contact email."),
  footerTagline: z.string().trim().min(1).max(300),
  footerLangNote: z.string().trim().max(80),
  instagram: optionalHttpUrl,
  soundcloud: optionalHttpUrl,
  facebook: optionalHttpUrl,
  website: optionalHttpUrl,
  meetupGroupUrl: optionalHttpUrl,
  extraLinks: z
    .array(
      z.object({
        label: z.string().trim().min(1, "Each custom link needs a label.").max(60),
        url: requiredHttpUrl,
      }),
    )
    .max(12)
    .optional()
    .default([]),
  airbnbScore: z.number().min(1).max(5),
  airbnbCount: z.number().int().min(0).max(100000),
});

/* -------------------------------------------------------------------------- */

/**
 * Checks a section the owner is about to publish and returns it cleaned up.
 * Throws ZodError (first issue is shown to the owner) when something is wrong.
 */
export function validateSection<S extends SiteContentSection>(section: S, raw: unknown): AllSiteContent[S] {
  const out = ((): AllSiteContent[SiteContentSection] => {
    switch (section) {
      case "host": {
        const d = hostSchema.parse(raw);
        return resolveHostContent({
          ...d,
          photo: cleanPhoto(d.photo),
          secondaryPhoto: d.secondaryPhoto ? cleanPhoto(d.secondaryPhoto) : null,
          coHosts: d.coHosts.map((c, idx) => ({
            id: c.id || `cohost-${idx + 1}`,
            name: c.name,
            role: c.role,
            experienceTheme: c.experienceTheme,
            ...(c.experienceLabel ? { experienceLabel: c.experienceLabel } : {}),
            paragraphs: c.paragraphs,
            photo: c.photo ? cleanPhoto(c.photo) : null,
          })),
        });
      }
      case "home": {
        const d = homeSchema.parse(raw);
        return resolveHomeContent({ ...d, heroMainPhoto: cleanPhoto(d.heroMainPhoto), heroSnapPhoto: cleanPhoto(d.heroSnapPhoto) });
      }
      case "pages": {
        const d = pagesSchema.parse(raw);
        return resolvePagesContent({
          ...d,
          groups: { ...d.groups, photo: cleanPhoto(d.groups.photo) },
          events: { ...d.events, photo: cleanPhoto(d.events.photo) },
        });
      }
      case "faq":
        return resolveFaqContent(faqSchema.parse(raw));
      case "policies": {
        const d = policiesSchema.parse(raw);
        return resolvePoliciesContent({ ...d, sections: withUniquePolicyIds(d.sections) });
      }
      case "waiver":
        return resolveWaiverContent(waiverSchema.parse(raw));
      case "business":
        return resolveBusinessContent(businessSchema.parse(raw));
    }
  })();
  return out as AllSiteContent[S];
}

/**
 * Lenient clean-up for stored content and autosaved drafts: never throws, drops
 * anything unsafe, and falls back to the launch wording wherever a required
 * field is empty. With nothing stored it returns the launch content, run
 * through the same clean-up so "nothing saved yet" and "saved, unchanged"
 * compare as equal.
 */
export function sanitizeSection<S extends SiteContentSection>(section: S, raw: unknown): AllSiteContent[S] {
  const has = Boolean(raw) && typeof raw === "object";
  const r = (has ? raw : undefined) as Record<string, unknown> | undefined;
  const out = ((): AllSiteContent[SiteContentSection] => {
    switch (section) {
      case "host":
        return resolveHostContent(r ?? defaultHostContent());
      case "home":
        return resolveHomeContent(r ?? defaultHomeContent());
      case "pages":
        return resolvePagesContent(r ?? defaultPagesContent());
      case "faq":
        return resolveFaqContent(r ?? defaultFaqContent());
      case "policies":
        return resolvePoliciesContent(r ?? defaultPoliciesContent());
      case "waiver":
        return resolveWaiverContent(r ?? defaultWaiverContent());
      case "business":
        return resolveBusinessContent(r ?? defaultBusinessContent());
    }
  })();
  return out as AllSiteContent[S];
}

/** Built-in launch copy for one section (what "Original launch version" restores). */
export function defaultSection<S extends SiteContentSection>(section: S): AllSiteContent[S] {
  return sanitizeSection(section, null);
}
