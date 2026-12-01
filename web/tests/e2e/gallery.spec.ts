/**
 * Photo gallery on an experience page: "Show all photos" opens a grid, a photo
 * opens large and zooms, and every way out (Close, Escape, the browser's back
 * button) returns to the page instead of trapping the guest or leaving the site.
 * Needs the same running app as booking.spec.ts. Changes nothing.
 */
import { expect, test } from "@playwright/test";

const PAGE = "/experiences/dj-session";

test.describe("experience photo gallery", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/experiences");
    await page.goto(PAGE);
  });

  test("show all photos opens a grid; a photo enlarges, zooms and closes back to the page", async ({ page }) => {
    const gallery = page.getByRole("dialog");
    await page.getByRole("button", { name: /^Show all \d+ photos$/ }).click();
    const thumbs = gallery.getByRole("button", { name: /^Enlarge photo/ });
    await expect(thumbs.first()).toBeVisible();
    expect(await thumbs.count()).toBeGreaterThan(5);

    await gallery.getByRole("button", { name: /^Enlarge photo 4 / }).click();
    const counter = gallery.locator("[aria-live]");
    await expect(counter).toHaveText(/^4 \/ \d+$/);
    // The controls once rendered dark on dark, which is what made the viewer feel like a trap.
    await expect(counter).toHaveCSS("color", "rgb(251, 238, 219)");
    await expect(gallery).toHaveCSS("background-color", "rgb(23, 20, 27)");

    await gallery.getByRole("button", { name: "Next photo" }).click();
    await expect(counter).toHaveText(/^5 \//);
    await page.keyboard.press("ArrowLeft");
    await expect(counter).toHaveText(/^4 \//);

    await gallery.getByRole("button", { name: "Zoom in" }).click();
    await expect(gallery.getByRole("button", { name: "Zoom out" })).toBeVisible();

    await gallery.getByRole("button", { name: "Close photo" }).click();
    await expect(counter).toBeHidden();
    await expect(gallery.getByRole("button", { name: /^Enlarge photo 4 / })).toBeFocused();

    await gallery.getByRole("button", { name: "Close", exact: true }).click();
    await expect(gallery).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
    // Closing must also undo the gallery's own history entries.
    await page.goBack();
    await expect(page).toHaveURL(/\/experiences$/);
  });

  test("the back button and Escape step out of the gallery without leaving the page", async ({ page }) => {
    const gallery = page.getByRole("dialog");
    await page.getByRole("button", { name: /^Open photo 2 / }).click({ force: true });
    await expect(gallery.locator("[aria-live]")).toHaveText(/^2 \//);
    await gallery.getByRole("button", { name: "All photos" }).click();
    await gallery.getByRole("button", { name: /^Enlarge photo 3 / }).click();
    await expect(gallery.locator("[aria-live]")).toHaveText(/^3 \//);

    await page.goBack();
    await expect(gallery.locator("[aria-live]")).toBeHidden();
    await expect(gallery.getByRole("button", { name: /^Enlarge photo 3 / })).toBeVisible();
    await page.goBack();
    await expect(gallery).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`${PAGE}$`));

    await page.getByRole("button", { name: /^Show all \d+ photos$/ }).click();
    await expect(gallery.getByRole("button", { name: "Close", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(gallery).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
    await page.goBack();
    await expect(page).toHaveURL(/\/experiences$/);
  });
});
