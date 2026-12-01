import { expect, test } from "@playwright/test";

import { ALBUM, CREATOR, TRACKS } from "./fixtures";
import { db, uniqueEmail } from "./helpers";

const TRACK = TRACKS.plays; // only this spec touches its likes and reposts
const ALBUM_TRACK = ALBUM.tracks[0];
const created: string[] = [];

test.afterAll(async () => {
  await db.trackLike.deleteMany({ where: { trackId: TRACK.id } });
  await db.trackRepost.deleteMany({ where: { trackId: TRACK.id } });
  await db.track.update({ where: { id: TRACK.id }, data: { likeCount: 0, repostCount: 0 } });
  await db.user.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

test("track page: owner box has Follow and Message with the stats under it; Likes and Reposts open their tabs", async ({ page }) => {
  await page.goto(TRACK.path);
  const owner = page.getByRole("link", { name: CREATOR.name, exact: true }).last();
  const stats = page.getByLabel("Track stats");
  await expect(page.getByRole("button", { name: "Follow" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Message" })).toBeVisible();
  const [ownerBox, statsBox] = await Promise.all([owner.boundingBox(), stats.boundingBox()]);
  expect(statsBox!.y, "stats sit below the owner box").toBeGreaterThan(ownerBox!.y);
  await expect(stats.getByRole("link", { name: /Likes/ })).toHaveAttribute("href", `${TRACK.path}/likes`);
  await expect(stats.getByRole("link", { name: /Reposts/ })).toHaveAttribute("href", `${TRACK.path}/reposts`);
  await expect(stats.getByRole("link", { name: /Plays/ })).toHaveCount(0);

  // the owner box buttons are centred in the card
  const card = await page.getByRole("button", { name: "Follow" }).locator("xpath=ancestor::section[1]").boundingBox();
  const [follow, message] = await Promise.all([page.getByRole("button", { name: "Follow" }).boundingBox(), page.getByRole("button", { name: "Message" }).boundingBox()]);
  const left = follow!.x - card!.x;
  const right = card!.x + card!.width - (message!.x + message!.width);
  expect(Math.abs(left - right)).toBeLessThan(3);

  // side panel: related tracks link to their tab
  await expect(page.getByRole("region", { name: "Related tracks" }).getByRole("link", { name: "See all" })).toHaveAttribute("href", `${TRACK.path}/related`);
});

test("track details: the description comes first, clamped to three lines, and Show more reveals the rest", async ({ page }) => {
  const long = Array.from({ length: 12 }, (_, i) => `Line ${i + 1} of the description.`).join("\n");
  await db.track.update({ where: { id: TRACK.id }, data: { description: long, bpm: 128 } });
  try {
    await page.goto(TRACK.path);
    const details = page.getByRole("region", { name: "Details" });
    const description = details.locator("#track-description");
    const collapsed = (await description.boundingBox())!.height;
    await expect(details.getByText("BPM")).toBeHidden();
    await details.getByRole("button", { name: "Show more" }).click();
    await expect(details.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
    await expect(details.getByText("BPM")).toBeVisible();
    expect((await description.boundingBox())!.height).toBeGreaterThan(collapsed * 2);
    const [d, m] = await Promise.all([description.boundingBox(), details.getByText("BPM").boundingBox()]);
    expect(m!.y, "metadata sits below the description").toBeGreaterThan(d!.y + d!.height - 1);
  } finally {
    await db.track.update({ where: { id: TRACK.id }, data: { description: null, bpm: null } });
  }
});

test("track tabs: likes and reposts list people with followers and a PRO badge; albums, playlists and related have their own URLs", async ({ page }) => {
  const people = await Promise.all(
    [["Pro Fan", "PRO"], ["Free Fan", "FREE"]].map(async ([name, plan]) => {
      const id = crypto.randomUUID();
      created.push(id);
      return db.user.create({ data: { id, name: `${name} ${id.slice(0, 4)}`, username: `fan-${id.slice(0, 8)}`, email: uniqueEmail(name!.toLowerCase().replace(" ", "")), emailVerified: true, plan: plan as "PRO" | "FREE", followerCount: plan === "PRO" ? 1234 : 1 } });
    }),
  );
  for (const person of people) await db.trackLike.create({ data: { userId: person.id, trackId: TRACK.id } });
  await db.trackRepost.create({ data: { userId: people[1]!.id, trackId: TRACK.id } });
  await db.track.update({ where: { id: TRACK.id }, data: { likeCount: 2, repostCount: 1 } }); // counters are maintained by the app; set them for rows written directly

  await page.goto(`${TRACK.path}/likes`);
  const nav = page.getByRole("navigation", { name: "Track tabs" });
  await expect(nav.getByRole("link", { name: /^Likes\s*2$/ })).toHaveAttribute("aria-current", "page");
  const list = page.getByRole("list", { name: "People who liked this" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  const pro = list.getByRole("listitem").filter({ hasText: people[0]!.name });
  await expect(pro.getByText("PRO", { exact: true })).toBeVisible();
  await expect(pro.getByText("1.2K followers").or(pro.getByText("1,234 followers"))).toBeVisible();
  await expect(list.getByRole("listitem").filter({ hasText: people[1]!.name }).getByText("PRO", { exact: true })).toHaveCount(0);
  // the same card as /you/following: avatar, name, counts and a Follow button
  await expect(pro.getByRole("link", { name: people[0]!.name }).first()).toHaveAttribute("href", `/${people[0]!.username}`);
  await expect(pro.getByRole("button", { name: "Follow" })).toBeVisible();

  await nav.getByRole("link", { name: /^Reposts/ }).click();
  await expect(page).toHaveURL(new RegExp(`${TRACK.path}/reposts$`));
  await expect(page.getByRole("list", { name: "People who reposted this" }).getByRole("listitem")).toHaveCount(1);

  // the way back to the normal track view
  await nav.getByRole("link", { name: /^Track/ }).click();
  await expect(page).toHaveURL(new RegExp(`${TRACK.path}$`));
  await expect(page.getByRole("region", { name: "Details" })).toBeVisible();
  await page.goto(`${TRACK.path}/reposts`);

  // albums: the album track lists its album; playlists and related have their own routes
  await page.goto(`/${CREATOR.username}/${ALBUM_TRACK.slug}/albums`);
  await expect(page.getByRole("link", { name: new RegExp(ALBUM.title) }).first()).toBeVisible();
  await expect(page.getByTestId("collection-item").first().getByTestId("collection-track").first()).toBeVisible();
  await page.goto(`/${CREATOR.username}/${ALBUM_TRACK.slug}/sets`);
  await expect(page.getByText("not in any public playlist")).toBeVisible();
  await page.goto(`${TRACK.path}/related`);
  await expect(page.getByRole("navigation", { name: "Track tabs" }).getByRole("link", { name: /Related tracks/ })).toHaveAttribute("aria-current", "page");
});

test("track tabs never exist for private tracks", async ({ page }) => {
  expect((await page.goto(`${TRACKS.private.path}/likes`))?.status()).toBe(404);
});
