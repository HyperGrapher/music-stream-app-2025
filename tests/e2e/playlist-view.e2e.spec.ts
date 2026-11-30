import { expect, test } from "@playwright/test";

import { createTrackFor, db, uniqueEmail } from "./helpers";

let ownerId: string;
let username: string;
let playlistPath: string;
const titles = ["Pl One", "Pl Two", "Pl Three", "Pl Four", "Pl Five", "Pl Six"];

test.beforeAll(async () => {
  ownerId = crypto.randomUUID();
  username = `pl-${ownerId.slice(0, 8)}`;
  await db.user.create({ data: { id: ownerId, name: "Playlist Owner", username, email: uniqueEmail("plowner"), emailVerified: true } });
  const tracks: Awaited<ReturnType<typeof createTrackFor>>[] = [];
  for (const title of titles) tracks.push(await createTrackFor(ownerId, "PUBLIC", title));
  await db.track.updateMany({ where: { id: { in: tracks.map((t) => t.id) } }, data: { playCount: 1234 } });
  const make = async (slug: string, type: "PLAYLIST" | "ALBUM", title: string, chosen: typeof tracks) => {
    const set = await db.collection.create({ data: { ownerId, slug, type, title, visibility: "PUBLIC", secretToken: crypto.randomUUID().replaceAll("-", "").slice(0, 22), publishedAt: new Date(), releaseDate: type === "ALBUM" ? new Date() : null, trackCount: chosen.length, durationMs: chosen.length * 30_000 } });
    for (const [position, t] of chosen.entries()) await db.collectionTrack.create({ data: { collectionId: set.id, trackId: t.id, position, addedById: ownerId } });
  };
  await make("six-pack", "PLAYLIST", "Six Pack", tracks);
  await make("side-album", "ALBUM", "Side Album", tracks.slice(0, 2));
  await make("side-list", "PLAYLIST", "Side List", tracks.slice(2, 4));
  playlistPath = `/${username}/sets/six-pack`;
});

test.afterAll(async () => {
  await db.user.delete({ where: { id: ownerId } });
  await db.$disconnect();
});

test("listing: a playlist shows its first five tracks, View N tracks, hover actions and whole-playlist buttons", async ({ page }) => {
  await page.goto(`/${username}/sets`);
  const item = page.getByTestId("collection-item").filter({ hasText: "Six Pack" });
  await expect(item.getByTestId("collection-track")).toHaveCount(5);
  await expect(item.getByRole("link", { name: "View 6 tracks" })).toHaveAttribute("href", playlistPath);
  await expect(item.getByRole("button", { name: "Add to Next up" })).toBeVisible();
  await expect(item.getByRole("button", { name: "Share" })).toBeVisible();

  const second = item.getByTestId("collection-track").nth(1);
  await expect(second.getByTitle("Plays")).toBeVisible(); // play count while idle
  await expect(second.getByTitle("Plays")).toContainText("1,234");
  await second.hover();
  await expect(second.getByRole("button", { name: "Share track" })).toBeVisible(); // same actions as the playing row
  await expect(second.getByRole("button", { name: "Copy track link" })).toBeVisible();
  // hover affects only the hovered row
  const first = item.getByTestId("collection-track").first();
  await expect(first.getByRole("button", { name: "Share track" })).toBeHidden();
  await expect(first.getByTitle("Plays")).toBeVisible();

  // playing from the artwork: the title turns orange and the row swaps its count for the actions
  await second.getByRole("button", { name: "Play Pl Two" }).click();
  await expect(page.locator("div.fixed.bottom-0").getByRole("link", { name: "Pl Two" })).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(second.getByRole("link", { name: "Pl Two" })).toHaveClass(/text-orange-500/);
  await expect(second.getByRole("button", { name: "Share track" })).toBeVisible();
  await expect(second.getByTitle("Plays")).toBeHidden();

  await item.getByRole("button", { name: "Add to Next up" }).click();
  await expect(page.getByText("Added 6 tracks to Next up")).toBeVisible();
});

test("playlist page: numbered tracks, no comments, side panel with the owner's other albums and playlists, likes tab", async ({ page }) => {
  await page.goto(playlistPath);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Six Pack");
  await expect(page.getByTestId("collection-track")).toHaveCount(6);
  await expect(page.getByRole("heading", { name: /comments/i })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Albums from this user" }).getByText("Side Album")).toBeVisible();
  await expect(page.getByRole("region", { name: "Playlists from this user" }).getByText("Side List")).toBeVisible();
  await expect(page.getByRole("region", { name: "Playlists from this user" }).getByText("Six Pack")).toHaveCount(0); // not itself
  await page.getByRole("link", { name: /Pl Three/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`/${username}/pl-three-`));

  await page.goto(playlistPath);
  await page.getByLabel("Stats").getByRole("link", { name: /Likes/ }).click();
  await expect(page).toHaveURL(new RegExp(`${playlistPath}/likes$`));
  await expect(page.getByRole("navigation", { name: "Track tabs" }).getByRole("link", { name: /^Likes/ })).toHaveAttribute("aria-current", "page");
  await page.getByRole("navigation", { name: "Track tabs" }).getByRole("link", { name: /^Playlist/ }).click();
  await expect(page).toHaveURL(new RegExp(`${playlistPath}$`));
});
