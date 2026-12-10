import assert from "node:assert/strict";
import { test } from "node:test";

import { plausibleDuration } from "./analysis";

test("duration must fit the file size (SEC-07)", () => {
  assert.equal(plausibleDuration(10_000_000, 1_000), false, "10 MB in one second");
  assert.equal(plausibleDuration(5_000_000, 200_000), true, "5 MB, 3 min 20 s: 200 kbps");
  assert.equal(plausibleDuration(1_000_000, 36_000_000), false, "1 MB claiming ten hours");
  assert.equal(plausibleDuration(0, 1000), false);
});
