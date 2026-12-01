import { describe, expect, it } from "vitest";
import { resolveFaq } from "@/components/site/faq";
import { EXPERIENCE_FAQ, FAQ } from "@/content/site";
import type { PublicExperience } from "@/lib/queries/public";

function makeExperience(overrides: Partial<PublicExperience> & Pick<PublicExperience, "slug" | "name" | "theme">): PublicExperience {
  return {
    id: overrides.slug,
    shortName: overrides.name,
    tagline: "",
    summary: "Two hours in a studio in NYC.",
    description: "",
    highlights: [],
    includes: [],
    goodToKnow: [],
    media: [],
    pricingMode: "per_person",
    durationOptions: [
      { minutes: 120, priceCents: 15000 },
      { minutes: 180, priceCents: 15000, flatCents: 15000 },
    ],
    includedGuests: 1,
    extraGuestCents: 0,
    minGuests: 1,
    maxGuests: 15,
    minAge: null,
    locationArea: "New York, NY",
    address: "New York, NY",
    cancellationHours: 24,
    waiverRequired: true,
    leadTimeHours: 12,
    maxAdvanceDays: 90,
    isPlaceholder: false,
    airbnbUrl: null,
    addons: [],
    ...overrides,
  };
}

const RENAMED_EXPERIENCES: PublicExperience[] = [
  makeExperience({
    slug: "music-production",
    name: "NYC Beatmaking Lab",
    shortName: "Beatmaking Lab",
    theme: "production",
    summary: "Build a beat from scratch and record vocals in an East Village studio.",
    minAge: 10,
    maxGuests: 15,
    locationArea: "East Village, Manhattan",
    cancellationHours: 24,
  }),
  makeExperience({
    slug: "dj-session",
    name: "Brooklyn DJ Workshop",
    shortName: "DJ Workshop",
    theme: "dj",
    summary: "Learn to mix on pro Pioneer decks in Bushwick.",
    maxGuests: 5,
    locationArea: "Bushwick, Brooklyn",
    cancellationHours: 24,
  }),
  makeExperience({
    slug: "sound-meditation",
    name: "Sound Bath Immersion",
    shortName: "Sound Bath",
    theme: "wellness",
    summary: "A guided sound meditation with crystal bowls and visuals.",
    durationOptions: [{ minutes: 120, priceCents: 8500 }],
    minGuests: 6,
    maxGuests: 15,
    locationArea: "Dumbo, Brooklyn",
    cancellationHours: 72,
  }),
];

describe("resolveFaq", () => {
  it("removes 'What do I take home?' from all FAQs and experience FAQ lists", () => {
    const resolved = resolveFaq(RENAMED_EXPERIENCES);
    expect(resolved.some((f) => /take home/i.test(f.q))).toBe(false);
    expect(FAQ.some((f) => /take home/i.test(f.q))).toBe(false);
    for (const ids of Object.values(EXPERIENCE_FAQ)) {
      for (const id of ids) {
        expect(resolved.some((f) => f.id === id)).toBe(true);
      }
    }
  });

  it("mentions 2-hour slots and calendar pricing without exact prices or saying prices change", () => {
    const resolved = resolveFaq(RENAMED_EXPERIENCES);
    for (const f of resolved) {
      expect(f.q).not.toMatch(/\{\{.*\}\}/);
      expect(f.a).not.toMatch(/\{\{.*\}\}/);
      expect(f.a).not.toMatch(/\$\d/);
      expect(f.a).not.toMatch(/subject to change|prices? change|pricing changes|varies/i);
    }

    const cost = resolved.find((f) => f.id === "cost");
    expect(cost?.a).toMatch(/2 hours/i);
    expect(cost?.a).toMatch(/calendar/i);
    expect(cost?.a).toMatch(/slot/i);

    const duration = resolved.find((f) => f.id === "duration");
    expect(duration?.a).toMatch(/2 hours/i);
    expect(duration?.a).toContain("NYC Beatmaking Lab");
    expect(duration?.a).toContain("Brooklyn DJ Workshop");
    expect(duration?.a).toContain("Sound Bath Immersion");
  });

  it("uses updated admin experience titles everywhere in FAQ questions and answers", () => {
    const resolved = resolveFaq(RENAMED_EXPERIENCES);
    const fullText = resolved.map((f) => `${f.q} ${f.a}`).join("\n");

    expect(fullText).not.toContain("Music Production Experience");
    expect(fullText).not.toContain("Learn to DJ Experience");
    expect(fullText).not.toContain("Meditation Experience");

    expect(resolved.find((f) => f.id === "difference")?.a).toContain("NYC Beatmaking Lab:");
    expect(resolved.find((f) => f.id === "hosts")?.a).toContain("NYC Beatmaking Lab");
    expect(resolved.find((f) => f.id === "hosts")?.a).toContain("Sound Bath Immersion");
    expect(resolved.find((f) => f.id === "dj-prepare")?.q).toContain("Brooklyn DJ Workshop");
    expect(resolved.find((f) => f.id === "locations")?.a).toContain("NYC Beatmaking Lab: East Village, Manhattan");
    expect(resolved.find((f) => f.id === "kids")?.a).toContain("NYC Beatmaking Lab is open to ages 10 and up");
    expect(resolved.find((f) => f.id === "bring")?.a).toContain("NYC Beatmaking Lab");
    expect(resolved.find((f) => f.id === "group-size")?.a).toContain("NYC Beatmaking Lab holds up to 15 guests");
    expect(resolved.find((f) => f.id === "plans-change")?.a).toContain("NYC Beatmaking Lab");
    expect(resolved.find((f) => f.id === "wellness-groups")?.q).toContain("Sound Bath Immersion");
    expect(resolved.find((f) => f.id === "wellness-groups")?.a).toContain("Sound Bath Immersion");
    expect(resolved.find((f) => f.id === "corporate")?.a).toContain("NYC Beatmaking Lab, Brooklyn DJ Workshop and Sound Bath Immersion");
  });

  it("omits experience-specific FAQs when that experience is hidden", () => {
    const onlyProd = RENAMED_EXPERIENCES.filter((e) => e.slug === "music-production");
    const resolved = resolveFaq(onlyProd);
    expect(resolved.some((f) => f.id === "dj-prepare")).toBe(false);
    expect(resolved.some((f) => f.id === "wellness-groups")).toBe(false);
    expect(resolved.find((f) => f.id === "corporate")?.a).toContain("NYC Beatmaking Lab works great for teams.");
  });
});
