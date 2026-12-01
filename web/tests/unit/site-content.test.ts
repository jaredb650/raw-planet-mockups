import { describe, expect, it } from "vitest";
import {
  bumpWaiverVersion,
  cleanObjectPosition,
  formatFocalPoint,
  parseFocalPoint,
  defaultBusinessContent,
  defaultFaqContent,
  defaultHomeContent,
  defaultHostContent,
  defaultPagesContent,
  defaultPoliciesContent,
  defaultWaiverContent,
  instagramHandleFromUrl,
  isSafeLinkUrl,
  parseInlineTokens,
  parsePolicyBlocks,
  publicImageForMeta,
  resolveBusinessContent,
  resolveFaqContent,
  resolveHomeContent,
  resolveHostContent,
  resolvePagesContent,
  resolvePoliciesContent,
  resolveWaiverContent,
  sameAsUrlsFromBusiness,
  sanitizeOptionalPhoto,
  sanitizePhoto,
  slugifyAnchor,
  socialLinksFromBusiness,
  splitParagraphs,
  waiverSnapshotFromContent,
  waiverVersionFromContent,
} from "@/lib/site-content";
import { renderEmail } from "@/emails/render";
import { TEMPLATES } from "@/emails/samples";
import { waiverSnapshot, waiverVersion } from "@/lib/waiver";

describe("site-content resolvers and defaults", () => {
  it("preserves host defaults and applies partial overrides safely", () => {
    const base = defaultHostContent();
    expect(base.intro).toBe("Hi, I'm Alex.");
    expect(base.credits.length).toBe(3);
    expect(base.coHosts.length).toBeGreaterThanOrEqual(2);

    const updated = resolveHostContent({
      eyebrow: "Studio founder",
      intro: "Hi, I'm Cristian.",
      paragraphs: ["Paragraph one.", "Paragraph two."],
      credits: [
        { label: "Worked with", value: "New Artist" },
        { label: "", value: "Ignored empty label" },
      ],
      photo: { src: "https://cdn.example.com/alex.jpg", alt: "New headshot", objectPosition: "50% 20%" },
      secondaryPhoto: null,
    });
    expect(updated.eyebrow).toBe("Studio founder");
    expect(updated.intro).toBe("Hi, I'm Cristian.");
    expect(updated.paragraphs).toEqual(["Paragraph one.", "Paragraph two."]);
    expect(updated.credits).toEqual([{ label: "Worked with", value: "New Artist" }]);
    expect(updated.photo).toEqual({
      src: "https://cdn.example.com/alex.jpg",
      alt: "New headshot",
      objectPosition: "50% 20%",
    });
    expect(updated.secondaryPhoto).toBeNull();
  });

  it("rejects unsafe photo sources and falls back safely", () => {
    const fallback = { src: "/media/host/alex.jpg", alt: "Alex", objectPosition: "28% 50%" };
    expect(sanitizePhoto({ src: "javascript:alert(1)", alt: "x" }, fallback)).toEqual(fallback);
    expect(sanitizePhoto({ src: "data:text/html;base64,AAAA", alt: "x" }, fallback)).toEqual(fallback);
    expect(sanitizePhoto({ src: "data:image/jpeg;base64,/9j/4AAQ", alt: "Uploaded" }, fallback)).toEqual({
      src: "data:image/jpeg;base64,/9j/4AAQ",
      alt: "Uploaded",
    });
    expect(sanitizeOptionalPhoto(null)).toBeNull();
    expect(sanitizeOptionalPhoto({ src: "javascript:void(0)" })).toBeNull();
  });

  it("resolves home, pages, business, and FAQ overrides", () => {
    const home = resolveHomeContent({
      heroTitle: "NYC Studio",
      giftChips: ["Instant email", "Never expires"],
    });
    expect(home.heroTitle).toBe("NYC Studio");
    expect(home.giftChips).toEqual(["Instant email", "Never expires"]);
    expect(home.heroMainPhoto.src).toBe(defaultHomeContent().heroMainPhoto.src);

    const pages = resolvePagesContent({
      groups: {
        ...defaultPagesContent().groups,
        title: "Private Parties",
        occasions: [{ title: "Team Offsite", description: "Make a hit.", theme: "dj" }],
      },
    });
    expect(pages.groups.title).toBe("Private Parties");
    expect(pages.groups.occasions).toEqual([{ title: "Team Offsite", description: "Make a hit.", theme: "dj" }]);

    // The visitors card reaches a site whose saved cards are still the untouched launch four...
    const launchFour = defaultPagesContent().groups.occasions.slice(0, 4);
    const { occasionsVersion, ...savedBefore } = { ...defaultPagesContent().groups, occasions: launchFour };
    expect(resolvePagesContent({ groups: savedBefore }).groups.occasions.map((o) => o.title)).toEqual([
      "Birthdays",
      "Bachelorettes & nights out",
      "Team building",
      "Corporate wellness",
      "Visiting New York",
    ]);
    // ...but once the owner removes it and saves, it stays removed.
    expect(resolvePagesContent({ groups: { ...savedBefore, occasionsVersion } }).groups.occasions).toEqual(launchFour);

    const biz = resolveBusinessContent({
      contactEmail: "studio@example.com",
      instagram: "",
      airbnbScore: 4.95,
      airbnbCount: 150,
    });
    expect(biz.contactEmail).toBe("studio@example.com");
    expect(biz.instagram).toBe("");
    expect(biz.airbnbScore).toBe(4.95);
    expect(biz.airbnbCount).toBe(150);

    // Invalid email falls back to default
    const badBiz = resolveBusinessContent({ contactEmail: "not-an-email" });
    expect(badBiz.contactEmail).toBe(defaultBusinessContent().contactEmail);

    const faq = resolveFaqContent({
      entries: [{ category: "booking", q: "Can I bring drinks?", a: "Water is provided.", home: true }],
    });
    expect(faq.entries).toEqual([{ category: "booking", q: "Can I bring drinks?", a: "Water is provided.", home: true }]);
    expect(faq.title).toBe(defaultFaqContent().title);
  });

  it("matches built-in waiver snapshot exactly by default and bumps version cleanly", () => {
    const def = defaultWaiverContent();
    expect(waiverSnapshotFromContent(def, "en")).toBe(waiverSnapshot("en"));
    expect(waiverSnapshotFromContent(def, "es")).toBe(waiverSnapshot("es"));
    expect(waiverVersionFromContent(def, "en")).toBe(waiverVersion("en"));
    expect(waiverVersionFromContent(def, "es")).toBe(waiverVersion("es"));

    expect(bumpWaiverVersion("2026-11-v2")).toBe("2026-11-v3");
    expect(bumpWaiverVersion("2026-11-v12")).toBe("2026-11-v13");
    expect(bumpWaiverVersion("custom-release", "2026-12-01")).toBe("2026-12-01-v2");

    const edited = resolveWaiverContent({
      version: "2026-12-v1",
      en: {
        ...def.en,
        title: "Updated Studio Waiver",
      },
    });
    expect(edited.version).toBe("2026-12-v1");
    expect(waiverSnapshotFromContent(edited, "en")).toContain("Updated Studio Waiver");
  });

  it("parses policy blocks, dynamic tokens, and safe inline formatting without raw HTML", () => {
    const blocks = parsePolicyBlocks(
      [
        "Welcome to **{{legalName}}** in {{city}}.",
        "",
        "### 1. Rules",
        "- First rule with [link](/groups) and `code`.",
        "- Unsafe [click](javascript:alert(1)) stripped to text.",
        "",
        "{{cookiesTable}}",
        "",
        "Contact [{{contactEmail}}](mailto:{{contactEmail}}).",
      ].join("\n"),
      {
        legalName: "Raw Planet LLC",
        city: "New York, NY",
        contactEmail: "hello@rawplanet.test",
      },
    );

    expect(blocks).toEqual([
      { kind: "p", text: "Welcome to **Raw Planet LLC** in New York, NY." },
      { kind: "h3", text: "1. Rules" },
      {
        kind: "ul",
        items: ["First rule with [link](/groups) and `code`.", "Unsafe [click](javascript:alert(1)) stripped to text."],
      },
      { kind: "cookiesTable" },
      { kind: "p", text: "Contact [hello@rawplanet.test](mailto:hello@rawplanet.test)." },
    ]);

    expect(parseInlineTokens("See **bold**, `rp_admin`, [safe](/faq) and [bad](javascript:void0)")).toEqual([
      { kind: "text", text: "See " },
      { kind: "strong", text: "bold" },
      { kind: "text", text: ", " },
      { kind: "code", text: "rp_admin" },
      { kind: "text", text: ", " },
      { kind: "link", label: "safe", href: "/faq" },
      { kind: "text", text: " and " },
      { kind: "text", text: "bad" },
    ]);
    // Nested parentheses in javascript: URI also never emit a link token
    expect(parseInlineTokens("[xss](javascript:alert(1))").some((t) => t.kind === "link")).toBe(false);
  });

  it("validates links, anchors, paragraphs, and OG/JSON-LD image helpers", () => {
    expect(isSafeLinkUrl("/policies")).toBe(true);
    expect(isSafeLinkUrl("https://rawplanet.com")).toBe(true);
    expect(isSafeLinkUrl("mailto:test@example.com")).toBe(true);
    expect(isSafeLinkUrl("//evil.com")).toBe(false);
    expect(isSafeLinkUrl("javascript:alert(1)")).toBe(false);

    expect(slugifyAnchor("Terms of Service & Use!")).toBe("terms-of-service-use");
    expect(splitParagraphs("First para.\n\nSecond para.\r\n\r\n  Third para.  ")).toEqual([
      "First para.",
      "Second para.",
      "Third para.",
    ]);

    const siteUrl = (p: string) => `https://rawplanet.example${p}`;
    expect(publicImageForMeta("/media/host/alex.jpg", siteUrl)).toBe("https://rawplanet.example/media/host/alex.jpg");
    expect(publicImageForMeta("https://cdn.example.com/p.jpg", siteUrl)).toBe("https://cdn.example.com/p.jpg");
    expect(publicImageForMeta("data:image/jpeg;base64,AAAA", siteUrl)).toBeUndefined();

    const policies = defaultPoliciesContent();
    expect(resolvePoliciesContent(policies).sections.map((s) => s.id)).toContain("terms");
    expect(resolvePoliciesContent(policies).sections.map((s) => s.id)).toContain("privacy");
  });

  it("defaults Instagram to raw_planetofc and resolves custom extra social/external links safely", () => {
    const def = defaultBusinessContent();
    expect(def.instagram).toBe("https://www.instagram.com/raw_planetofc");
    expect(instagramHandleFromUrl(def.instagram)).toBe("@raw_planetofc");
    expect(instagramHandleFromUrl("https://www.instagram.com/raw_planetofc/?hl=en")).toBe("@raw_planetofc");
    expect(instagramHandleFromUrl("")).toBeNull();
    expect(instagramHandleFromUrl("javascript:alert(1)")).toBeNull();

    const updated = resolveBusinessContent({
      instagram: "https://www.instagram.com/custom_studio/",
      facebook: "https://www.facebook.com/rawplanet",
      extraLinks: [
        { label: "TikTok", url: "https://www.tiktok.com/@rawplanet" },
        { label: "Bad", url: "javascript:alert(1)" },
        { label: "", url: "https://example.com" },
      ],
    });
    expect(updated.extraLinks).toEqual([{ label: "TikTok", url: "https://www.tiktok.com/@rawplanet" }]);

    const footerLinks = socialLinksFromBusiness(updated, { includeMeetup: true, includeWebsite: false });
    expect(footerLinks.map((l) => l.label)).toEqual(["Instagram", "SoundCloud", "Facebook", "Meetup", "TikTok"]);

    const aboutLinks = socialLinksFromBusiness(updated, { includeMeetup: true, includeWebsite: true, soundcloudFirst: true });
    expect(aboutLinks.map((l) => l.label)).toContain("Facebook");
    expect(aboutLinks.map((l) => l.label)).toContain("TikTok");
    expect(aboutLinks.map((l) => l.label)).toContain("alexandergentil.net");

    const sameAs = sameAsUrlsFromBusiness(updated);
    expect(sameAs).toContain("https://www.instagram.com/custom_studio/");
    expect(sameAs).toContain("https://www.tiktok.com/@rawplanet");
    expect(sameAs).toContain(updated.meetupGroupUrl);
  });

  it("renders live editable Instagram and contact links in emails", async () => {
    const defaultRendered = await renderEmail(TEMPLATES.followup_review.render({ lang: "en", theme: "production" }));
    expect(defaultRendered.html).toContain("https://www.instagram.com/raw_planetofc");
    expect(defaultRendered.html).toContain("@raw_planetofc");

    const customBiz = resolveBusinessContent({
      instagram: "https://www.instagram.com/new_raw_handle",
      contactEmail: "desk@rawplanet.test",
    });
    const customRendered = await renderEmail(TEMPLATES.followup_review.render({ lang: "en", theme: "production" }), customBiz);
    expect(customRendered.html).toContain("https://www.instagram.com/new_raw_handle");
    expect(customRendered.html).toContain("@new_raw_handle");
    expect(customRendered.html).toContain("desk@rawplanet.test");
    expect(customRendered.html).not.toContain("@raw_planetofc");

    const deliverableRendered = await renderEmail(TEMPLATES.deliverable_ready.render({ lang: "en", theme: "production" }), customBiz);
    expect(deliverableRendered.html).toContain("https://www.instagram.com/new_raw_handle");
    expect(deliverableRendered.html).toContain("@new_raw_handle");

    const hiddenIgBiz = resolveBusinessContent({ instagram: "" });
    const hiddenIgRendered = await renderEmail(TEMPLATES.followup_review.render({ lang: "en", theme: "production" }), hiddenIgBiz);
    expect(hiddenIgRendered.html).not.toContain("Instagram");
    expect(hiddenIgRendered.html).not.toContain("@raw_planetofc");
  });
});

describe("hero focal points", () => {
  const fallback = { src: "/media/a.jpg", alt: "A", objectPosition: "50% 24%" };

  it("keeps a phone focus separately from the desktop one", () => {
    const p = sanitizePhoto({ src: "/media/b.jpg", alt: "B", objectPosition: "60% 30%", mobileObjectPosition: "12% 40%" }, fallback);
    expect(p).toEqual({ src: "/media/b.jpg", alt: "B", objectPosition: "60% 30%", mobileObjectPosition: "12% 40%" });
  });

  it("drops positions that could break out of a style attribute", () => {
    const p = sanitizePhoto({ src: "/media/b.jpg", alt: "B", objectPosition: "1%; background:url(x)", mobileObjectPosition: "2% 3%}" }, fallback);
    expect(p.objectPosition).toBeUndefined();
    expect(p.mobileObjectPosition).toBeUndefined();
    expect(cleanObjectPosition("left top")).toBe("left top");
  });

  it("parses and formats click positions, clamped to the photo", () => {
    expect(parseFocalPoint("12.5% 80%")).toEqual({ x: 12.5, y: 80 });
    expect(parseFocalPoint("left top")).toEqual({ x: 50, y: 50 });
    expect(parseFocalPoint(undefined)).toEqual({ x: 50, y: 50 });
    expect(formatFocalPoint(-4, 103.6)).toBe("0% 100%");
    expect(formatFocalPoint(33.4, 66.6)).toBe("33% 67%");
  });
});
