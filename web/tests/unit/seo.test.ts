import { describe, expect, it } from "vitest";
import { descriptionWithFacts, metaDescription, pageTitle, withCity } from "@/lib/seo";

describe("pageTitle", () => {
  it("adds the full brand while the title still fits in a search result", () => {
    expect(pageTitle("Learn DJ Skills from a Brooklyn DJ").absolute).toBe("Learn DJ Skills from a Brooklyn DJ · Raw Planet Experiences");
  });

  it("falls back to the short brand, then to no brand, as the wording gets longer", () => {
    expect(pageTitle("Make Beats in New York with NYC Producer").absolute).toBe("Make Beats in New York with NYC Producer · Raw Planet");
    expect(pageTitle("Ambient DJ set & Sound healing meditation in NYC").absolute).toBe("Ambient DJ set & Sound healing meditation in NYC");
  });

  it("does not repeat a brand the wording already carries", () => {
    expect(pageTitle("Raw Planet Music Production · Fri, Dec 11").absolute).toBe("Raw Planet Music Production · Fri, Dec 11");
  });

  it("never returns more than 60 characters unless the wording alone is longer", () => {
    for (const text of ["FAQ", "Policies: terms, privacy, cookies & cancellations", "x".repeat(47), "x".repeat(48)]) {
      const { absolute } = pageTitle(text);
      expect(absolute.length <= 60 || absolute === text).toBe(true);
      expect(absolute.startsWith(text)).toBe(true);
    }
  });
});

describe("withCity", () => {
  it("adds NYC only when the name doesn't already place itself", () => {
    expect(withCity("Ambient DJ set & Sound healing meditation")).toBe("Ambient DJ set & Sound healing meditation in NYC");
    for (const name of ["Make Beats in New York with NYC Producer", "Learn DJ Skills from a Brooklyn DJ", "Make Beats in Korea Town NYC"]) {
      expect(withCity(name)).toBe(name);
    }
  });
});

describe("descriptionWithFacts", () => {
  const facts = ["From $150 per person", "2 hours"];

  it("appends every fact that fits", () => {
    expect(descriptionWithFacts("Build a beat from scratch in a real studio.", facts)).toBe(
      "Build a beat from scratch in a real studio. From $150 per person · 2 hours.",
    );
  });

  it("drops facts from the end rather than cutting the sentence short", () => {
    const lead = `${"word ".repeat(26)}words.`; // 136 characters: room for the price, not for the length too
    expect(descriptionWithFacts(lead, facts)).toBe(`${lead} From $150 per person.`);
    const longer = `${lead} And more.`; // 146 characters: no room for either
    expect(descriptionWithFacts(longer, facts)).toBe(longer);
  });

  it("stays within the limit when even the lead is too long", () => {
    const out = descriptionWithFacts("word ".repeat(60), facts);
    expect(out.length).toBeLessThanOrEqual(160);
    expect(out.endsWith("…")).toBe(true);
    expect(out).toBe(metaDescription("word ".repeat(60)));
  });
});
