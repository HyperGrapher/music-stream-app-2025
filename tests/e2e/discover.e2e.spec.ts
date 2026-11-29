import { expect, test, type Page } from "@playwright/test";

import { PUBLIC_TITLES, TRACKS } from "./fixtures";
import { signUp } from "./helpers";

/** Titles of the track cards in the main content, in display order. */
const cardTitles = (page: Page) => page.locator("article a[title]").allTextContents();

test.describe("home", () => {
  test("shows trending and new releases with public tracks only", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Trending now" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "New releases" })).toBeVisible();
    await expect(page.getByText(TRACKS.public.title).first()).toBeVisible();
    await expect(page.getByText(TRACKS.private.title)).toHaveCount(0);
    await expect(page.getByText(TRACKS.scheduled.title)).toHaveCount(0);
  });

  test("a card opens its track page", async ({ page }) => {
    await page.goto("/");
    await page.locator(`article a[title="${TRACKS.public.title}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`${TRACKS.public.path}$`));
  });

  test("the navigation has no dead links", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation").first();
    await expect(nav.getByRole("link", { name: "Discover" })).toBeVisible();
    for (const dead of ["Feed", "Library", "For Artists"]) {
      await expect(nav.getByRole("link", { name: dead })).toHaveCount(0);
    }
  });

  test("playing a card queues the grid in the player", async ({ page }) => {
    await page.addInitScript(() => {
      const NativeAudio = window.Audio;
      const created: HTMLAudioElement[] = [];
      (window as unknown as { __audios: HTMLAudioElement[] }).__audios = created;
      window.Audio = function (...args: ConstructorParameters<typeof Audio>) {
        const audio = new NativeAudio(...args);
        created.push(audio);
        return audio;
      } as unknown as typeof Audio;
    });
    await page.goto("/", { waitUntil: "networkidle" }); // let React hydrate before clicking
    const card = page.locator("article", { hasText: TRACKS.public.title }).first();
    await card.hover(); // the play button is revealed on hover, like for a real user
    await card.getByRole("button", { name: `Play ${TRACKS.public.title}` }).click();
    // The seeded audio does not exist in storage; what matters is that the player was pointed at it.
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { __audios: HTMLAudioElement[] }).__audios[0]?.src ?? ""),
      )
      .toContain(`/api/tracks/${TRACKS.public.id}/stream`);
  });
});

test.describe("discover", () => {
  test("is the Home modules: trending, releases and fresh tracks, public tracks only", async ({ page }) => {
    await page.goto("/discover");
    await expect(page.getByRole("heading", { name: "Trending now" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fresh tracks" })).toBeVisible();
    const titles = await cardTitles(page);
    expect(titles).toContain(TRACKS.public.title);
    for (const hidden of [TRACKS.private.title, TRACKS.scheduled.title]) expect(titles).not.toContain(hidden);
    expect(new Set(titles).size).toBeLessThanOrEqual(PUBLIC_TITLES.length);
  });

  test("visitors see the landing hero at / and no hero at /discover", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Hear what's new from independent creators/ })).toBeVisible();
    await page.getByRole("link", { name: "Start listening" }).click();
    await expect(page).toHaveURL(/\/discover$/);
    await expect(page.getByRole("heading", { name: /Hear what's new/ })).toHaveCount(0);
  });

  test("a signed-in user opening / lands on /discover", async ({ browser, baseURL, playwright }) => {
    const request = await playwright.request.newContext({ baseURL });
    await signUp(request, baseURL!);
    const context = await browser.newContext({ baseURL, storageState: await request.storageState() });
    await request.dispose();
    const page = await context.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/discover$/);
    await expect(page.getByRole("heading", { name: "Discover", level: 1 })).toBeVisible();
    await expect(page.getByRole("navigation").first().getByRole("link", { name: "Home", exact: true })).toHaveAttribute("href", "/discover");
    await context.close();
  });

  test("sidebar: visitors get one sign-in box; signed-in users get their own boxes", async ({ page, browser, baseURL, playwright }) => {
    await page.goto("/discover", { waitUntil: "networkidle" });
    const aside = page.getByRole("complementary", { name: "Made for you" });
    await expect(aside.getByText("Sign in to see personalised content made for you.")).toBeVisible();
    await expect(aside.getByRole("link", { name: "Sign in" })).toBeVisible();

    const request = await playwright.request.newContext({ baseURL });
    await signUp(request, baseURL!);
    const context = await browser.newContext({ baseURL, storageState: await request.storageState() });
    await request.dispose();
    const me = await context.newPage();
    await me.goto("/discover", { waitUntil: "networkidle" });
    const mine = me.getByRole("complementary", { name: "Made for you" });
    await expect(mine.getByRole("region", { name: "Likes" }).getByRole("link", { name: "View all" })).toHaveAttribute("href", "/you/likes");
    await expect(mine.getByRole("region", { name: "Listening history" }).getByRole("link", { name: "View all" })).toHaveAttribute("href", "/you/history");
    const artists = mine.getByRole("region", { name: "Artists you should follow" });
    await expect(artists.getByRole("link", { name: "E2E Creator" }).first()).toBeVisible();
    await expect(artists.getByRole("link", { name: /followers/ }).first()).toHaveAttribute("href", /\/followers$/);
    await artists.getByRole("button", { name: "Refresh list" }).click();
    await expect(artists).toBeVisible();
    await context.close();
  });

  test("the navbar search box opens the search page", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("combobox", { name: "Search tracks and creators" }).fill("public");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=public$/);
    await expect(page.getByRole("heading", { name: "E2E Public Track" }).or(page.getByText(TRACKS.public.title).first())).toBeVisible();
  });
});
