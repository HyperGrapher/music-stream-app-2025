import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";

import { putWithStallWatchdog } from "./uploadBatch";

/** The few XMLHttpRequest members the upload uses. */
function fakeXhr() {
  const xhr = {
    status: 200,
    upload: { onprogress: null as ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null },
    onload: null as (() => void) | null,
    onerror: null as (() => void) | null,
    onabort: null as (() => void) | null,
    open: () => undefined,
    setRequestHeader: () => undefined,
    send: () => undefined,
    abort() { xhr.onabort?.(); },
  };
  return xhr;
}

describe("putWithStallWatchdog (BUG-09)", () => {
  it("does not time out an upload that keeps making progress", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const xhr = fakeXhr();
      const percents: number[] = [];
      const done = putWithStallWatchdog(xhr as never, "/u", new Blob(["x"]), "audio/mpeg", (p) => percents.push(p), 60_000);
      for (let i = 1; i <= 15; i++) {
        mock.timers.tick(59_000); // 15 simulated minutes in total
        xhr.upload.onprogress?.({ lengthComputable: true, loaded: i, total: 15 });
      }
      xhr.onload?.();
      await done;
      assert.equal(percents.at(-1), 100);
    } finally {
      mock.timers.reset();
    }
  });

  it("aborts and reports a stall after 60 s without progress", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const xhr = fakeXhr();
      const done = putWithStallWatchdog(xhr as never, "/u", new Blob(["x"]), "audio/mpeg", () => undefined, 60_000);
      mock.timers.tick(61_000);
      await assert.rejects(done, /stalled/);
    } finally {
      mock.timers.reset();
    }
  });
});
