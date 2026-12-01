import assert from "node:assert/strict";
import { after, describe, it } from "node:test";

import { listPostArtists, viewerPosts } from "@/server/modules/feed/posts";

import { cleanup, createTrack, createUser, db } from "./helpers";

after(async () => {
  await cleanup();
  await db.$disconnect();
});

const DAY = 86_400_000;
const post = (actorId: string, trackId: string, daysAgo: number, type: "TRACK_POSTED" | "TRACK_REPOSTED" = "TRACK_POSTED") =>
  db.activity.create({ data: { actorId, trackId, type, createdAt: new Date(Date.now() - daysAgo * DAY) } });

describe("New tracks: sidebar list and viewer", () => {
  it("the sidebar lists followed artists lightly (recent first, paged); the viewer loads everyone from the last 7 days", async () => {
    const me = await createUser("posts-me");
    const fresh = await createUser("posts-fresh");
    const fresh2 = await createUser("posts-fresh2");
    const stale = await createUser("posts-stale");
    const stranger = await createUser("posts-stranger");
    await db.follow.createMany({ data: [fresh, fresh2, stale].map((followingId) => ({ followerId: me, followingId })) });

    const freshTracks = await Promise.all([1, 2, 3, 4].map((n) => createTrack(fresh, { title: `fresh ${n}` })));
    for (const [i, t] of freshTracks.entries()) await post(fresh, t.id, i === 3 ? 20 : i + 0.1); // 3 inside the week, 1 outside
    const fresh2Track = await createTrack(fresh2, { title: "fresh2 1" });
    await post(fresh2, fresh2Track.id, 2);
    const staleTracks = await Promise.all([1, 2, 3, 4, 5].map((n) => createTrack(stale, { title: `stale ${n}` })));
    for (const [i, t] of staleTracks.entries()) await post(stale, t.id, 10 + i);
    const other = await createTrack(stranger);
    await post(stranger, other.id, 0); // not followed

    // Sidebar: avatar and name only, no posts; two per page.
    const first = await listPostArtists(db, me, { limit: 2 });
    assert.deepEqual(first.artists.map((a) => [a.id, a.recent]), [[fresh, true], [fresh2, true]]);
    assert.equal(first.nextOffset, 2);
    assert.ok(!("items" in first.artists[0]!), "the list carries no posts");
    const second = await listPostArtists(db, me, { limit: 2, offset: 2 });
    assert.deepEqual(second.artists.map((a) => [a.id, a.recent]), [[stale, false]]);
    assert.equal(second.nextOffset, null);

    // Viewer: every artist with something in the last 7 days, all of it; the stale one only when it was clicked.
    const viewer = await viewerPosts(db, me);
    assert.deepEqual(viewer.artists.map((a) => [a.id, a.items.length]), [[fresh, 3], [fresh2, 1]]);
    const fromStale = await viewerPosts(db, me, { startId: stale });
    assert.deepEqual(fromStale.artists.map((a) => [a.id, a.recent, a.items.length]), [[fresh, true, 3], [fresh2, true, 1], [stale, false, 3]]);
    assert.deepEqual(fromStale.artists[2]!.items.map((i) => i.track.title), ["stale 1", "stale 2", "stale 3"], "newest first");
  });

  it("counts a post and its repost once, and hides what is no longer public", async () => {
    const me = await createUser("posts-page-me");
    const artists = await Promise.all([1, 2, 3].map((n) => createUser(`posts-page-${n}`)));
    for (const [i, artist] of artists.entries()) {
      await db.follow.create({ data: { followerId: me, followingId: artist } });
      const track = await createTrack(artist, { title: `page ${i}` });
      await post(artist, track.id, i);
      if (i === 0) await post(artist, track.id, 0.5, "TRACK_REPOSTED");
      if (i === 2) await db.track.update({ where: { id: track.id }, data: { visibility: "PRIVATE" } });
    }
    const all = await viewerPosts(db, me);
    assert.equal(all.artists.length, 2, "the private track's artist has nothing to show");
    assert.equal(all.artists[0]!.items.length, 1, "post + repost of the same track is one item");
    assert.equal((await listPostArtists(db, me)).artists.length, 2);
  });
});
