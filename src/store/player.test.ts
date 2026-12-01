import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { sameStreamSource } from "./player";

describe("sameStreamSource (BUG-01)", () => {
  const base = "http://localhost:3000/discover";
  it("matches the same URL, relative or absolute", () => {
    assert.equal(sameStreamSource("http://localhost:3000/api/tracks/1/stream?s=abc", "/api/tracks/1/stream?s=abc", base), true);
  });
  it("still matches after the retry added a cache-busting r parameter", () => {
    assert.equal(sameStreamSource("http://localhost:3000/api/tracks/1/stream?r=123", "/api/tracks/1/stream", base), true);
    assert.equal(sameStreamSource("http://localhost:3000/api/tracks/1/stream?s=abc&r=123", "/api/tracks/1/stream?s=abc", base), true);
  });
  it("does not match another track", () => {
    assert.equal(sameStreamSource("http://localhost:3000/api/tracks/2/stream?r=1", "/api/tracks/1/stream", base), false);
  });
});
