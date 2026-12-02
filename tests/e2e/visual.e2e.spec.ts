import { expect, test, type Page } from "@playwright/test";

import { CREATOR, TRACKS } from "./fixtures";

/**
 * Visual regression for the Ember design system (docs/styling-prd.md Stage 3.3).
 *
 * Opt-in: pixel baselines depend on the OS's font rasteriser, so they run only with E2E_VISUAL=1
 * (`pnpm test:visual`). Update baselines after an intended visual change with
 * `pnpm test:visual --update-snapshots` and review the PNG diff in the commit.
 *
 * Reduced motion keeps the pixel visualizer on one static frame, stops the ticker and shows reveals at once;
 * relative dates are masked so the shots do not age.
 */
test.skip(!process.env.E2E_VISUAL, "visual baselines run with E2E_VISUAL=1 (pnpm test:visual)");
test.use({ contextOptions: { reducedMotion: "reduce" } });

const WIDTHS = { phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1440, height: 900 } } as const;

async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot(`${name}.png`, OPTIONS(page));
}

const OPTIONS = (page: Page) => ({
  animations: "disabled" as const,
  caret: "hide" as const,
  mask: [page.locator("time"), page.getByText(/\b(ago|just now)$/)],
  maxDiffPixelRatio: 0.01,
});

/**
 * The landing page is shot section by section: Chromium's full-page capture drops composited image layers far
 * below the fold, so one tall screenshot would silently miss the photos.
 */
const LANDING_SECTIONS = ["hero-title", "trending-title", "how-title", "upload-title"] as const;

for (const [size, viewport] of Object.entries(WIDTHS)) {
  test.describe(`visual @ ${size}`, () => {
    test.use({ viewport });

    test("landing page", async ({ page }) => {
      await page.goto("/", { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      const parts = [...LANDING_SECTIONS.map((id) => page.locator(`section[aria-labelledby="${id}"]`)), page.locator("footer").last()];
      for (const [i, part] of parts.entries()) {
        await part.scrollIntoViewIfNeeded();
        await page.waitForLoadState("networkidle");
        await part.evaluate((el) => Promise.all([...el.querySelectorAll("img")].map((img) => img.decode().catch(() => undefined))));
        await expect(part).toHaveScreenshot(`landing-${size}-${i + 1}.png`, OPTIONS(page));
      }
    });

    test("sign in", async ({ page }) => {
      await page.goto("/signin", { waitUntil: "networkidle" });
      await shot(page, `signin-${size}`);
    });
  });
}

test.describe("visual @ desktop pages", () => {
  test.use({ viewport: WIDTHS.desktop });

  const pages: [string, string][] = [
    ["discover", "/discover"],
    ["charts", "/charts"],
    ["track", TRACKS.public.path],
    ["profile", `/${CREATOR.username}`],
  ];
  for (const [name, path] of pages) {
    test(name, async ({ page }) => {
      await page.goto(path, { waitUntil: "networkidle" });
      await shot(page, `${name}-desktop`);
    });
  }

  test("buttons and cards in their states", async ({ page }) => {
    await page.goto("/discover", { waitUntil: "networkidle" });
    const card = page.locator("article.group").first();
    await card.hover();
    await expect(card).toHaveScreenshot("track-card-hover.png", OPTIONS(page));
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav).toHaveScreenshot("navbar-logged-out.png", OPTIONS(page));
  });
});
