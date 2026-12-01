import assert from "node:assert/strict";
import { after, describe, it } from "node:test";

import { collectionEngagers, trackCollections, trackEngagers } from "@/server/modules/tracks/engagers";

import { cleanup, createCollection, createTrack, createUser, db } from "./helpers";

after(async () => {
  await cleanup();
  await db.$disconnect();
});

describe("collectionEngagers", () => {
  it("flags the people the viewer follows, like the track lists do", async () => {
    const owner = await createUser("ceng-owner");
    const viewer = await createUser("ceng-viewer");
    const friend = await createUser("ceng-friend");
    const stranger = await createUser("ceng-stranger");
    const set = await createCollection(owner, { title: "Followed fans" });
    await db.follow.create({ data: { followerId: viewer, followingId: friend } });
    for (const id of [friend, stranger]) await db.collectionLike.create({ data: { userId: id, collectionId: set.id } });
    const page = await collectionEngagers(db, { collectionId: set.id, kind: "likes", viewerId: viewer });
    assert.deepEqual(Object.fromEntries(page.items.map((u) => [u.id, u.followedByMe])), { [friend]: true, [stranger]: false });
    const visitor = await collectionEngagers(db, { collectionId: set.id, kind: "likes", viewerId: null });
    assert.ok(visitor.items.every((u) => !u.followedByMe));
  });
});

describe("trackEngagers (track page Likes / Reposts tabs)", () => {
  it("lists likers newest first, skips people who hide likes or are blocked, flags Pro, and respects private stats", async () => {
    const owner = await createUser("eng-owner");
    const viewer = await createUser("eng-viewer");
    const pro = await createUser("eng-pro", { plan: "PRO" });
    const plain = await createUser("eng-plain");
    const shy = await createUser("eng-shy");
    const blocked = await createUser("eng-blocked");
    await db.user.update({ where: { id: shy }, data: { showLikes: false } });
    await db.block.create({ data: { blockerId: viewer, blockedId: blocked } });
    const track = await createTrack(owner);
    const base = Date.now();
    for (const [i, id] of [plain, pro, shy, blocked].entries()) await db.trackLike.create({ data: { userId: id, trackId: track.id, createdAt: new Date(base + i * 1000) } });
    await db.trackRepost.create({ data: { userId: shy, trackId: track.id } });

    const likes = await trackEngagers(db, { trackId: track.id, kind: "likes", viewerId: viewer });
    assert.deepEqual(likes.items.map((u) => [u.id, u.pro]), [[pro, true], [plain, false]]);
    const anonymous = await trackEngagers(db, { trackId: track.id, kind: "likes", viewerId: null });
    assert.equal(anonymous.items.length, 3, "a visitor has no blocks, so only the person who hides likes is missing");
    const reposts = await trackEngagers(db, { trackId: track.id, kind: "reposts", viewerId: viewer });
    assert.deepEqual(reposts.items.map((u) => u.id), [shy], "hiding likes does not hide reposts");

    await db.track.update({ where: { id: track.id }, data: { statsPublic: false } });
    assert.equal((await trackEngagers(db, { trackId: track.id, kind: "likes", viewerId: viewer })).hidden, true);
    assert.equal((await trackEngagers(db, { trackId: track.id, kind: "likes", viewerId: owner })).items.length, 3);
    await db.track.update({ where: { id: track.id }, data: { visibility: "PRIVATE" } });
    assert.deepEqual((await trackEngagers(db, { trackId: track.id, kind: "likes", viewerId: owner })).items, []);
  });

  it("splits public albums from playlists and leaves out private ones", async () => {
    const owner = await createUser("eng-col-owner");
    const track = await createTrack(owner);
    await createCollection(owner, { type: "ALBUM", title: "a-public", trackIds: [track.id] });
    await createCollection(owner, { type: "PLAYLIST", title: "p-public", trackIds: [track.id] });
    await createCollection(owner, { type: "PLAYLIST", title: "p-private", visibility: "PRIVATE", trackIds: [track.id] });
    const result = await trackCollections(db, { trackId: track.id });
    assert.deepEqual([result.albums.map((c) => c.title), result.sets.map((c) => c.title)], [["a-public"], ["p-public"]]);
  });
});
