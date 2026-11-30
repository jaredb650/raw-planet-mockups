"use server";

import { z } from "zod";
import type { ActionResult } from "@/components/admin/types";
import { adminAction, str } from "@/lib/admin/action";
import { isSafePhotoSrc } from "@/lib/experience-meta";
import {
  bumpWaiverVersion,
  resolveBusinessContent,
  resolveFaqContent,
  resolveHomeContent,
  resolveHostContent,
  resolvePagesContent,
  resolvePoliciesContent,
  resolveWaiverContent,
  slugifyAnchor,
  waiverSnapshotFromContent,
  type EditablePhoto,
} from "@/lib/site-content";
import {
  getWaiverContent,
  resetSiteContentSection,
  saveBusinessContent,
  saveFaqContent,
  saveHomeContent,
  saveHostContent,
  savePagesContent,
  savePoliciesContent,
  saveWaiverContent,
  type SiteContentSection,
} from "@/lib/site-content-db";

const MAX_DATA_URL_LEN = 750_000;
const REVALIDATE = ["/", "/admin/content"];

const photoSchema = z
  .object({
    src: z.string().trim().min(1, "Choose or upload a photo."),
    alt: z.string().trim().max(240).optional().default(""),
    objectPosition: z.string().trim().max(40).optional(),
    mobileObjectPosition: z.string().trim().max(40).optional(),
  })
  .superRefine((val, ctx) => {
    if (!isSafePhotoSrc(val.src)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Photo must be an uploaded image, a studio library image, or an https:// URL." });
      return;
    }
    if (val.src.startsWith("data:") && val.src.length > MAX_DATA_URL_LEN) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Uploaded image is too large. Please try a smaller photo." });
    }
  });

const optionalPhotoSchema = photoSchema.nullable().optional();

function parsePayload<T>(fd: FormData, schema: z.ZodType<T>): T {
  const raw = str(fd, "payload");
  if (!raw) throw new Error("Missing form data. Please refresh and try again.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Could not read form data. Please try again.");
  }
  return schema.parse(parsed);
}

function cleanPhoto(p: z.infer<typeof photoSchema>): EditablePhoto {
  return {
    src: p.src,
    alt: p.alt || "Studio photo",
    ...(p.objectPosition ? { objectPosition: p.objectPosition } : {}),
    ...(p.mobileObjectPosition ? { mobileObjectPosition: p.mobileObjectPosition } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* 1. Host & About                                                     */
/* ------------------------------------------------------------------ */

const hostPayloadSchema = z.object({
  eyebrow: z.string().trim().min(1, "Eyebrow is required.").max(60),
  name: z.string().trim().min(1, "Host short name is required.").max(80),
  fullName: z.string().trim().min(1, "Full name is required.").max(120),
  jobTitle: z.string().trim().min(1, "Role / title is required.").max(140),
  intro: z.string().trim().min(1, "Intro heading is required.").max(120),
  paragraphs: z.array(z.string().trim().min(1).max(2000)).min(1, "Add at least one bio paragraph.").max(12),
  credits: z
    .array(
      z.object({
        label: z.string().trim().min(1, "Credit label is required.").max(80),
        value: z.string().trim().min(1, "Credit value is required.").max(400),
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
  coHosts: z
    .array(
      z.object({
        id: z.string().trim().max(60).optional(),
        name: z.string().trim().min(1, "Co-host name is required.").max(100),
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

export async function saveHostContentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return adminAction(
    async () => {
      const data = parsePayload(fd, hostPayloadSchema);
      const resolved = resolveHostContent({
        ...data,
        photo: cleanPhoto(data.photo),
        secondaryPhoto: data.secondaryPhoto ? cleanPhoto(data.secondaryPhoto) : null,
        coHosts: data.coHosts.map((c, idx) => ({
          id: c.id || `cohost-${idx + 1}`,
          name: c.name,
          role: c.role,
          experienceTheme: c.experienceTheme,
          ...(c.experienceLabel ? { experienceLabel: c.experienceLabel } : {}),
          paragraphs: c.paragraphs,
          photo: c.photo ? cleanPhoto(c.photo) : null,
        })),
      });
      await saveHostContent(resolved);
      return "Host profile, bio & co-hosts saved.";
    },
    { revalidate: REVALIDATE },
  );
}

/* ------------------------------------------------------------------ */
/* 2. Home page                                                        */
/* ------------------------------------------------------------------ */

const homePayloadSchema = z.object({
  heroTitle: z.string().trim().min(1, "Hero headline is required.").max(120),
  heroTitleAccent: z.string().trim().max(120),
  heroPrimaryCta: z.string().trim().min(1).max(60),
  heroSecondaryCta: z.string().trim().min(1).max(60),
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

export async function saveHomeContentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return adminAction(
    async () => {
      const data = parsePayload(fd, homePayloadSchema);
      const resolved = resolveHomeContent({
        ...data,
        heroMainPhoto: cleanPhoto(data.heroMainPhoto),
        heroSnapPhoto: cleanPhoto(data.heroSnapPhoto),
      });
      await saveHomeContent(resolved);
      return "Home page copy & photos saved.";
    },
    { revalidate: REVALIDATE },
  );
}

/* ------------------------------------------------------------------ */
/* 3. Public pages                                                     */
/* ------------------------------------------------------------------ */

const titleDescSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(100),
  description: z.string().trim().min(1, "Description is required.").max(500),
});

const pagesPayloadSchema = z.object({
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
    ratesFootnote: z.string().trim().min(1).max(600),
    occasionsTitle: z.string().trim().min(1).max(80),
    occasions: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(100),
          description: z.string().trim().min(1).max(400),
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

export async function savePagesContentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return adminAction(
    async () => {
      const data = parsePayload(fd, pagesPayloadSchema);
      const resolved = resolvePagesContent({
        ...data,
        groups: { ...data.groups, photo: cleanPhoto(data.groups.photo) },
        events: { ...data.events, photo: cleanPhoto(data.events.photo) },
      });
      await savePagesContent(resolved);
      return "Page copy & photos saved.";
    },
    { revalidate: REVALIDATE },
  );
}

/* ------------------------------------------------------------------ */
/* 4. FAQs                                                             */
/* ------------------------------------------------------------------ */

const faqPayloadSchema = z.object({
  title: z.string().trim().min(1).max(120),
  lede: z.string().trim().min(1).max(500),
  askTitle: z.string().trim().min(1).max(120),
  askBody: z.string().trim().min(1).max(500),
  entries: z
    .array(
      z.object({
        category: z.enum(["experiences", "booking", "payment", "changes", "groups", "visit"]),
        q: z.string().trim().min(1, "Question cannot be blank.").max(300),
        a: z.string().trim().min(1, "Answer cannot be blank.").max(3000),
        home: z.boolean().optional().default(false),
      }),
    )
    .max(80),
});

export async function saveFaqContentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return adminAction(
    async () => {
      const data = parsePayload(fd, faqPayloadSchema);
      const resolved = resolveFaqContent(data);
      await saveFaqContent(resolved);
      return `Saved ${resolved.entries.length} FAQs.`;
    },
    { revalidate: REVALIDATE },
  );
}

/* ------------------------------------------------------------------ */
/* 5. Policies & Legal                                                 */
/* ------------------------------------------------------------------ */

const policiesPayloadSchema = z.object({
  title: z.string().trim().min(1).max(120),
  lede: z.string().trim().min(1).max(600),
  lastUpdated: z.string().trim().min(1).max(80),
  sections: z
    .array(
      z.object({
        id: z.string().trim().max(60).optional(),
        navLabel: z.string().trim().min(1, "Navigation label is required.").max(80),
        title: z.string().trim().min(1, "Section heading is required.").max(140),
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
        technology: z.string().trim().min(1, "Technology name is required.").max(120),
        purpose: z.string().trim().min(1, "Purpose is required.").max(500),
        type: z.string().trim().min(1, "Category / type is required.").max(120),
      }),
    )
    .max(25),
});

export async function savePoliciesContentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return adminAction(
    async () => {
      const data = parsePayload(fd, policiesPayloadSchema);
      const usedIds = new Set<string>();
      const sections = data.sections.map((s, idx) => {
        const base = slugifyAnchor(s.id || s.title, `section-${idx + 1}`);
        let id = base;
        let n = 2;
        while (usedIds.has(id)) {
          id = `${base}-${n++}`;
        }
        usedIds.add(id);
        return { ...s, id };
      });
      const resolved = resolvePoliciesContent({ ...data, sections });
      await savePoliciesContent(resolved);
      return "Policies & legal text saved.";
    },
    { revalidate: REVALIDATE },
  );
}

/* ------------------------------------------------------------------ */
/* 6. Participation Waiver & Recording Release                         */
/* ------------------------------------------------------------------ */

const clauseSchema = z.object({
  heading: z.string().trim().min(1, "Clause heading is required.").max(160),
  body: z.string().trim().min(1, "Clause wording is required.").max(6000),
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

const waiverPayloadSchema = z.object({
  version: z.string().trim().min(1, "Version label is required.").max(40),
  en: waiverLangSchema,
  es: waiverLangSchema,
});

export async function saveWaiverContentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return adminAction(
    async () => {
      const data = parsePayload(fd, waiverPayloadSchema);
      const current = await getWaiverContent();
      const candidate = resolveWaiverContent(data);

      const textChanged =
        waiverSnapshotFromContent(current, "en") !== waiverSnapshotFromContent(candidate, "en") ||
        waiverSnapshotFromContent(current, "es") !== waiverSnapshotFromContent(candidate, "es");

      let finalWaiver = candidate;
      let autoBumped = false;
      if (textChanged && candidate.version === current.version) {
        finalWaiver = { ...candidate, version: bumpWaiverVersion(current.version) };
        autoBumped = true;
      }

      await saveWaiverContent(finalWaiver);
      return autoBumped
        ? `Waiver saved. Version automatically updated to ${finalWaiver.version} for future signatures (past signed waivers stay unchanged).`
        : `Waiver saved (version ${finalWaiver.version}).`;
    },
    { revalidate: REVALIDATE },
  );
}

/* ------------------------------------------------------------------ */
/* 7. Business, Brand & Links                                          */
/* ------------------------------------------------------------------ */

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

const businessPayloadSchema = z.object({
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
        label: z.string().trim().min(1, "Link label is required.").max(60),
        url: requiredHttpUrl,
      }),
    )
    .max(12)
    .optional()
    .default([]),
  airbnbScore: z.number().min(1).max(5),
  airbnbCount: z.number().int().min(0).max(100000),
});

export async function saveBusinessContentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return adminAction(
    async () => {
      const data = parsePayload(fd, businessPayloadSchema);
      const resolved = resolveBusinessContent(data);
      await saveBusinessContent(resolved);
      return "Brand, contact & social links saved.";
    },
    { revalidate: REVALIDATE },
  );
}

/* ------------------------------------------------------------------ */
/* Reset a section back to built-in defaults                           */
/* ------------------------------------------------------------------ */

const VALID_SECTIONS = new Set<SiteContentSection>(["host", "home", "pages", "business", "faq", "policies", "waiver"]);

export async function resetSiteContentSectionAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return adminAction(
    async () => {
      const section = str(fd, "section") as SiteContentSection;
      if (!VALID_SECTIONS.has(section)) throw new Error("Unknown section.");
      await resetSiteContentSection(section);
      return "Restored this section to its original default text and photos.";
    },
    { revalidate: REVALIDATE },
  );
}
