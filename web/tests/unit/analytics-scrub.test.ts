import { describe, expect, it } from "vitest";
import { scrubAnalyticsUrl } from "@/components/site/SiteAnalytics";

describe("analytics URL scrubbing", () => {
  it("never reports pages that carry a private access token", () => {
    for (const url of [
      "https://rawplanetexperiences.com/manage/RP-ABC123?t=secret",
      "https://rawplanetexperiences.com/booking/RP-ABC123?t=secret",
      "https://rawplanetexperiences.com/waiver/RP-ABC123?t=secret",
      "https://rawplanetexperiences.com/review/RP-ABC123?t=secret",
      "https://rawplanetexperiences.com/gift-cards/success?id=1&k=secret",
      "https://rawplanetexperiences.com/checkout/test/booking/1",
      "https://rawplanetexperiences.com/admin/login/reset?token=secret",
      "/manage/RP-ABC123?t=secret",
    ]) {
      expect(scrubAnalyticsUrl(url), url).toBeNull();
    }
  });

  it("drops query strings from public pages but keeps campaign tags", () => {
    expect(scrubAnalyticsUrl("https://rawplanetexperiences.com/book/music-production?cancelled=RP-1&t=secret")).toBe(
      "https://rawplanetexperiences.com/book/music-production",
    );
    expect(scrubAnalyticsUrl("https://rawplanetexperiences.com/?utm_source=instagram&utm_campaign=launch&fbclid=x")).toBe(
      "https://rawplanetexperiences.com/?utm_source=instagram&utm_campaign=launch",
    );
    expect(scrubAnalyticsUrl("/faq?q=refund")).toBe("/faq");
  });

  it("keeps ordinary public pages, including the manage lookup page itself", () => {
    expect(scrubAnalyticsUrl("https://rawplanetexperiences.com/experiences/dj-session")).toBe("https://rawplanetexperiences.com/experiences/dj-session");
    expect(scrubAnalyticsUrl("https://rawplanetexperiences.com/gift-cards")).toBe("https://rawplanetexperiences.com/gift-cards");
    expect(scrubAnalyticsUrl("https://rawplanetexperiences.com/reviews")).toBe("https://rawplanetexperiences.com/reviews");
    expect(scrubAnalyticsUrl("https://rawplanetexperiences.com/manage")).toBe("https://rawplanetexperiences.com/manage");
  });
});
