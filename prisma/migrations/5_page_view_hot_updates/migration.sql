-- DB-11: the heartbeat rewrites "lastSeenAt" every 20 s. While that column is indexed, no update can be HOT.
-- "onlineNow" now narrows by the indexed "startedAt" and filters "lastSeenAt" on the few rows left.
DROP INDEX IF EXISTS "page_view_lastSeenAt_idx";
-- Leave room on each page for the rewritten row version, so updates stay on the same page.
ALTER TABLE "page_view" SET (fillfactor = 80);
