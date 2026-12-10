import assert from "node:assert/strict";
import { test } from "node:test";
import { invalidatePublic, sharedCache } from "./cache";

// Outside a Next request there is no data cache: the computation runs and its value comes back unchanged.
test("sharedCache computes and returns the value without a Next runtime", async () => {
  let runs = 0;
  assert.equal(await sharedCache(["t1"], 60, async () => ++runs), 1);
});

test("a result that fails keep() is still returned", async () => {
  assert.deepEqual(await sharedCache(["t2"], 60, async () => [] as number[], (ids) => ids.length > 0), []);
});

test("errors from the computation are not swallowed", async () => {
  await assert.rejects(sharedCache(["t3"], 60, async () => { throw new Error("db down"); }), /db down/);
});

test("invalidation does nothing (and does not throw) outside Next", () => {
  assert.doesNotThrow(() => invalidatePublic(["House", "#x"], null, "house"));
});
