import assert from "node:assert/strict";
import { test } from "node:test";

import { localDateInput, toLocalInput } from "./datetime-local";

test("localDateInput uses the local calendar day, not the UTC day", () => {
  // Built from local components, so this holds in every time zone (and fails for toISOString() west of UTC at 20:00).
  const evening = new Date(2030, 4, 6, 20, 0, 0);
  assert.equal(localDateInput(evening), "2030-05-06");
  assert.equal(localDateInput(new Date(2030, 0, 1, 0, 5)), "2030-01-01");
});

test("toLocalInput formats local time and tolerates null", () => {
  assert.equal(toLocalInput(new Date(2030, 4, 6, 18, 30)), "2030-05-06T18:30");
  assert.equal(toLocalInput(null), "");
});
