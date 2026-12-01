/**
 * Website & legal editor in a real browser: edit beside a live preview,
 * publish, and bring an earlier version back. Needs the same running app as
 * booking.spec.ts. Leaves the Home page as it found it.
 */
import { expect, test, type Page } from "@playwright/test";

const EMAIL = process.env.E2E_ADMIN_EMAIL ?? "alex@rawplanetexperiences.com";
const PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "rawplanet";

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Password").press("Enter");
  await expect(page).toHaveURL(/\/admin$/);
}

async function openEditor(page: Page, doc: string) {
  await page.goto(`/admin/content/${doc}`);
  await expect(page.getByText("Loading preview…")).toBeHidden({ timeout: 90_000 });
  return page.frameLocator('iframe[title^="Preview"]');
}

const liveHeadline = async (page: Page) => {
  const pub = await page.context().newPage();
  await pub.goto("/");
  const text = (await pub.locator("#hero-title").innerText()).replace(/\s+/g, " ");
  await pub.close();
  return text;
};

test.describe("website & legal editor", () => {
  test.beforeEach(async ({ page }) => login(page));

  test("a change shows in the preview, stays private until published, and can be undone from history", async ({ page }) => {
    const preview = await openEditor(page, "home");
    const headline = page.getByLabel("Headline", { exact: true });
    const original = await headline.inputValue();
    const before = await liveHeadline(page);
    const draft = `Make music tonight ${Date.now() % 1000}`;

    // Typing updates the preview and saves a draft; visitors still see the old page.
    await headline.fill(draft);
    await expect(preview.locator("#hero-title")).toContainText(draft, { ignoreCase: true });
    await expect(page.getByText(/1 unpublished change/)).toBeVisible();
    expect(await liveHeadline(page)).toBe(before);

    // Even with the preview address, a visitor who isn't signed in gets the live page.
    const anon = await page.context().browser()!.newContext();
    const anonPage = await anon.newPage();
    await anonPage.goto("/?rp_preview=draft");
    await expect(anonPage.locator("#hero-title")).not.toContainText(draft, { ignoreCase: true });
    await anon.close();

    // Clicking a part of the page opens its fields.
    await preview.locator('[data-cms="home.community"] h2').click();
    await expect(page.getByRole("button", { name: /Community events section/ })).toHaveAttribute("aria-expanded", "true");

    // Review lists the change in plain words, then publishing puts it live.
    await page.getByRole("button", { name: /Review & publish/ }).click();
    const dialog = page.getByRole("dialog", { name: "Review your changes" });
    await expect(dialog.getByText(original)).toBeVisible();
    await expect(dialog.getByText(draft)).toBeVisible();
    await dialog.getByRole("button", { name: "Publish to website" }).click();
    await expect(page.getByText("Published. Your website is updated.")).toBeVisible();
    expect(await liveHeadline(page)).toContain(draft.toUpperCase());

    // History has the entry; the version before it can be looked at and restored.
    await page.getByRole("button", { name: "History" }).click();
    const history = page.getByRole("dialog", { name: "History" });
    await expect(history.getByText("Live now")).toBeVisible();
    await history.getByRole("listitem").nth(1).getByRole("button", { name: "Look at it" }).click();
    await expect(page.getByText(/You.re looking at/)).toBeVisible();
    await expect(preview.locator("#hero-title")).toContainText(original, { ignoreCase: true });
    await page.getByRole("button", { name: "Restore this version" }).click();
    await expect(page.getByText("Restored. Your website now shows that version.")).toBeVisible();
    expect(await liveHeadline(page)).toBe(before);
  });

  test("an empty required field blocks publishing and points at the problem", async ({ page }) => {
    await openEditor(page, "home");
    await page.getByLabel("Headline", { exact: true }).fill("");
    await expect(page.getByText("This can't be empty.")).toBeVisible();
    await page.getByRole("button", { name: /Review & publish/ }).click();
    const dialog = page.getByRole("dialog", { name: "Review your changes" });
    await expect(dialog.getByRole("button", { name: "Publish to website" })).toBeDisabled();
    await dialog.getByRole("button", { name: "Keep editing" }).click();
    await page.getByRole("button", { name: "Discard changes" }).click();
    await page.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(page.getByText(/Everything here is live/)).toBeVisible();
  });

  test("the waiver preview follows the language being edited", async ({ page }) => {
    const preview = await openEditor(page, "waiver");
    await expect(preview.getByRole("heading", { name: "Participation and recording release" })).toBeVisible();
    await page.getByRole("button", { name: "Español" }).click();
    await expect(preview.getByRole("heading", { name: "Autorización de participación y grabación" })).toBeVisible({ timeout: 60_000 });
  });
});
