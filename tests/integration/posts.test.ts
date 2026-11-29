import assert from "node:assert/strict";
import { after, describe, it } from "node:test";

import { followedPosts } from "@/server/modules/feed/posts";

import { cleanup, createTrack, createUser, db } from "./helpers";

after(async () => {
  await cleanup();
  await db.$disconnect();
});

const DAY = 86_400_000;
const post = (actorId: string, trackId: string, daysAgo: number, type: "TRACK_POSTED" | "TRACK_REPOSTED" = "TRACK_POSTED") =>
  db.activity.create({ data: { actorId, trackId, type, createdAt: new Date(Date.now() - daysAgo * DAY) } });

describe("followedPosts (Discover sidebar New tracks)", () => {
  it("lists followed artists: recent ones first with all their week, the others with their latest 3", async () => {
    const me = await createUser("posts-me");
    const fresh = await createUser("posts-fresh");
    const stale = await createUser("posts-stale");
    const stranger = await createUser("posts-stranger");
    await db.follow.createMany({ data: [{ followerId: me, followingId: fresh }, { followerId: me, followingId: stale }] });

    const freshTracks = await Promise.all([1, 2, 3, 4].map((n) => createTrack(fresh, { title: `fresh ${n}` })));
    for (const [i, t] of freshTracks.entries()) await post(fresh, t.id, i === 3 ? 20 : i); // 3 inside the week, 1 outside
    const staleTracks = await Promise.all([1, 2, 3, 4, 5].map((n) => createTrack(stale, { title: `stale ${n}` })));
    for (const [i, t] of staleTracks.entries()) await post(stale, t.id, 10 + i);
    const other = await createTrack(stranger);
    await post(stranger, other.id, 0); // not followed

    const result = await followedPosts(db, me);
    assert.deepEqual(result.artists.map((a) => [a.id, a.recent, a.items.length]), [[fresh, true, 3], [stale, false, 3]]);
    assert.equal(result.nextOffset, null);
    assert.deepEqual(result.artists[1]!.items.map((i) => i.track.title), ["stale 1", "stale 2", "stale 3"], "newest first");
  });

  it("pages artists, counts a post and its repost once, and hides what is no longer public", async () => {
    const me = await createUser("posts-page-me");
    const artists = await Promise.all([1, 2, 3].map((n) => createUser(`posts-page-${n}`)));
    for (const [i, artist] of artists.entries()) {
      await db.follow.create({ data: { followerId: me, followingId: artist } });
      const track = await createTrack(artist, { title: `page ${i}` });
      await post(artist, track.id, i);
      if (i === 0) await post(artist, track.id, 0.5, "TRACK_REPOSTED");
      if (i === 2) await db.track.update({ where: { id: track.id }, data: { visibility: "PRIVATE" } });
    }
    const first = await followedPosts(db, me, { artistLimit: 1 });
    assert.equal(first.artists.length, 1);
    assert.equal(first.artists[0]!.items.length, 1, "post + repost of the same track is one item");
    assert.equal(first.nextOffset, 1);
    const all = await followedPosts(db, me);
    assert.equal(all.artists.length, 2, "the private track's artist has nothing to show");
  });
});
