import { expect, test, type Page } from "@playwright/test";

import { CREATOR, PUBLIC_TITLES, TRACKS } from "./fixtures";
import { db, signUp, sineWav, uniqueEmail } from "./helpers";

/** Titles of the track cards in the main content, in display order. */
const cardTitles = (page: Page) => page.locator("article a[title]").allTextContents();

test.describe("home", () => {
  // Visitors now get the landing page at `/` (docs/styling-prd.md section 4); the browse feed lives at /discover.
  test("shows trending and new releases with public tracks only", async ({ page }) => {
    await page.goto("/discover");
    await expect(page.getByRole("heading", { name: "Trending now" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "New releases" })).toBeVisible();
    await expect(page.getByText(TRACKS.public.title).first()).toBeVisible();
    await expect(page.getByText(TRACKS.private.title)).toHaveCount(0);
    await expect(page.getByText(TRACKS.scheduled.title)).toHaveCount(0);
  });

  test("a card opens its track page", async ({ page }) => {
    await page.goto("/discover");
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
    await expect(page.getByRole("heading", { level: 1, name: /Hear it/ })).toBeVisible();
    await page.getByRole("link", { name: "Start listening" }).click();
    await expect(page).toHaveURL(/\/discover$/);
    await expect(page.getByRole("heading", { name: /Hear it/ })).toHaveCount(0);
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

  test("New tracks: followed artists open a full-screen viewer with their posts", async ({ browser, baseURL, playwright }) => {
    const request = await playwright.request.newContext({ baseURL });
    const email = uniqueEmail("posts");
    await signUp(request, baseURL!, email);
    const context = await browser.newContext({ baseURL, storageState: await request.storageState() });
    await request.dispose();
    const me = await db.user.findUniqueOrThrow({ where: { email } });
    await db.follow.create({ data: { followerId: me.id, followingId: CREATOR.id } });
    const activity = await db.activity.create({ data: { actorId: CREATOR.id, type: "TRACK_POSTED", trackId: TRACKS.public.id } });
    const second = await db.activity.create({ data: { actorId: CREATOR.id, type: "TRACK_POSTED", trackId: TRACKS.likes.id } });
    try {
      const page = await context.newPage();
      // The seeded tracks have no audio in storage and the viewer skips a track that cannot play, which in a fast
      // run walks through every post and closes it. Serve real (silent-ish) audio so the test controls navigation.
      await page.route("**/api/tracks/*/stream*", (route) => route.fulfill({ status: 200, contentType: "audio/wav", body: sineWav(20) }));
      // Hold the request back to measure the box while it shows its skeleton, then compare with the loaded box.
      await page.route("**/api/trpc/feed.postArtists*", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await route.continue();
      });
      await page.goto("/discover");
      const box = page.getByRole("region", { name: "New tracks" });
      await expect(box.getByRole("status")).toBeVisible();
      const loadingHeight = (await box.boundingBox())!.height;
      await expect(box.getByRole("status")).toHaveCount(0, { timeout: 10_000 });
      expect((await box.boundingBox())!.height, "no layout shift when the artists arrive").toBe(loadingHeight);
      await page.waitForLoadState("networkidle");
      await box.getByRole("button", { name: /E2E Creator: new posts/ }).click();

      const viewer = page.getByRole("dialog", { name: "New tracks from people you follow" });
      await expect(viewer.getByText(/posted a track/)).toBeVisible();
      await expect(viewer.getByRole("group", { name: /Post 1 of \d+/ })).toBeVisible();
      await expect(viewer.getByRole("button", { name: "Add to playlist" })).toBeVisible();
      // Moving between posts swaps the buttons; they never pile up.
      for (let i = 0; i < 2; i++) {
        await viewer.getByRole("button", { name: "Next" }).click();
        await viewer.getByRole("button", { name: "Previous" }).click();
      }
      await expect(viewer.getByRole("button", { name: /^(Like|Unlike)$/ })).toHaveCount(1);
      await expect(viewer.getByRole("button", { name: "Add to playlist" })).toHaveCount(1);
      await expect(viewer.getByRole("button", { name: /^Open / })).toBeAttached();
      await expect(page.getByRole("button", { name: "Open player" })).toHaveCount(0); // the player bar is hidden meanwhile
      await page.keyboard.press("Escape");
      await expect(viewer).toHaveCount(0);
    } finally {
      await db.activity.deleteMany({ where: { id: { in: [activity.id, second.id] } } });
      await db.follow.deleteMany({ where: { followerId: me.id } }); // inserted without touching the counters, so remove it again
      await context.close();
    }
  });

  // The navbar search is hidden on `/`, where the landing hero has its own search (decision D8).
  test("the navbar search box opens the search page", async ({ page }) => {
    await page.goto("/discover", { waitUntil: "networkidle" });
    await page.getByRole("combobox", { name: "Search tracks and creators" }).fill("public");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=public$/);
    await expect(page.getByRole("heading", { name: "E2E Public Track" }).or(page.getByText(TRACKS.public.title).first())).toBeVisible();
  });
});
