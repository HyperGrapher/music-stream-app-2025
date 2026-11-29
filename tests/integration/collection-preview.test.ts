import assert from "node:assert/strict";
import { after, describe, it } from "node:test";

import { attachPreviews, playableTracks, PREVIEW_TRACKS } from "@/server/modules/collections/preview";
import { collectionEngagers } from "@/server/modules/tracks/engagers";

import { cleanup, createCollection, createTrack, createUser, db } from "./helpers";

after(async () => {
  await cleanup();
  await db.$disconnect();
});

describe("collection previews (playlist rows in listings)", () => {
  it("gives the first five visible tracks in order, skips private ones, and knows my like and repost", async () => {
    const owner = await createUser("cp-owner");
    const viewer = await createUser("cp-viewer");
    const tracks = [];
    for (let i = 1; i <= 7; i++) tracks.push(await createTrack(owner, { title: `t${i}` }));
    await db.track.update({ where: { id: tracks[1]!.id }, data: { visibility: "PRIVATE" } });
    const set = await createCollection(owner, { title: "preview", trackIds: tracks.map((t) => t.id) });
    await db.collectionLike.create({ data: { userId: viewer, collectionId: set.id } });

    const [item] = await attachPreviews(db, viewer, [{ id: set.id }]);
    assert.equal(PREVIEW_TRACKS, 5);
    assert.deepEqual(item!.previewTracks.map((t) => t.title), ["t1", "t3", "t4", "t5", "t6"]);
    assert.deepEqual([item!.likedByMe, item!.repostedByMe], [true, false]);
    assert.equal((await playableTracks(db, null, set.id)).length, 6, "everything a visitor may play, not just five");
    assert.equal((await playableTracks(db, owner, set.id)).length, 7, "the owner also gets their private track");
  });

  it("lists who liked or reposted a public collection and nothing for a private one", async () => {
    const owner = await createUser("ce-owner");
    const fan = await createUser("ce-fan", { plan: "PRO" });
    const shy = await createUser("ce-shy");
    await db.user.update({ where: { id: shy }, data: { showLikes: false } });
    const track = await createTrack(owner);
    const set = await createCollection(owner, { title: "engaged", trackIds: [track.id] });
    for (const userId of [fan, shy]) await db.collectionLike.create({ data: { userId, collectionId: set.id } });
    await db.collectionRepost.create({ data: { userId: shy, collectionId: set.id } });

    const likes = await collectionEngagers(db, { collectionId: set.id, kind: "likes", viewerId: null });
    assert.deepEqual(likes.items.map((u) => [u.id, u.pro]), [[fan, true]]);
    assert.deepEqual((await collectionEngagers(db, { collectionId: set.id, kind: "reposts", viewerId: null })).items.map((u) => u.id), [shy]);
    await db.collection.update({ where: { id: set.id }, data: { visibility: "PRIVATE" } });
    assert.deepEqual((await collectionEngagers(db, { collectionId: set.id, kind: "likes", viewerId: null })).items, []);
  });
});
