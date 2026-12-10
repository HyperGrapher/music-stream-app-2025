# Code review: music-stream-app-2025

Date: 2026-11-30. Commit: `7223fd3` (master, after the merge of `dev` #15). This was a read-only audit: no source file was changed.

**How to use this file.** Every finding has an ID, evidence and acceptance criteria. Section 6 groups the findings into work packages, in waves. Within one wave no two packages own the same file, so agents can work in parallel. Read `AGENTS.md`, `docs/REFACTOR.md` and `docs/adr/*` before you start.

**Already-known items are not repeated here.** That covers the documented deviations in `docs/REFACTOR.md`: per-instance chart and taste caches, offset paging in search, bulk edit not being one transaction, sorting comments in the browser, the player-bar Follow button that does not know the relationship, `plans.setPlan` as a demo, and no `loading.tsx` so that 404s stay real. A finding only touches one of these when the real impact is worse than the documentation says, and then it says so.

## Progress (updated 2026-12-01)

**Done on branch `dev`: all Critical and High findings** (DB-01, BUG-01, BUG-02, BUG-03, CACHE-01, OPS-01, SEC-01, DB-02, DB-03, DB-04, DB-05, OPS-02, A11Y-01). Each one is marked `✅` and has a "Status: DONE" line with what was done and what was not. **Medium done (2026-12-09): SEC-02, SEC-03, SEC-04, SEC-08, SEC-09, ERR-01, A11Y-02, BUG-10, BUG-08, BUG-09, OPS-03, OPS-04, SEC-05, SEC-06, SEC-07 (partly), PERF-03, PERF-04, PERF-05, DB-06 (partly), DB-07, DB-09, DB-10, DB-11, DB-12, BUG-04, BUG-05, BUG-06, BUG-07.** **Not started: the other Medium findings and every Low finding** (sections 2.3 and 2.4) and Waves 2 to 4 of section 6 apart from the items above.

Before you deploy: run `prisma migrate deploy` on Neon (migration `4_fk_and_hot_indexes`; the notification FK and `play_event` indexes are created without `CONCURRENTLY`). Reset and re-seed is also fine. Left for a later session: a query-count test for DB-05, `EXPLAIN` on 50k seeded tracks for DB-04, the e2e retry test for BUG-01.


---

## 1. Summary

### Stack (installed versions)

| | Version |
|---|---|
| Next.js | 16.4.6 (Turbopack). `cacheComponents` is off, so the older caching model applies. |
| React | 19.3 |
| TypeScript | 5.9 (`strict`, `noUncheckedIndexedAccess`) |
| tRPC | 11.35.1 |
| TanStack Query | 5.108 |
| Prisma | 7.10.1, with `@prisma/adapter-pg` (pg pool) and no preview features |
| Database | Neon Postgres: pooled URL at runtime, direct URL for migrations |
| Better Auth | 1.7.29 (email/password and Google, `cookieCache` 5 min) |
| Storage | Cloudflare R2 with presigned GET/PUT; sharp produces WebP renditions |
| Other | zod 4.6, zustand 5.1, Tailwind 4.3, shadcn/ui, Resend through `fetch` |
| Tests | node:test (unit and integration) and Playwright with axe |
| Hosting | Vercel, one daily cron |
| Size | ~36k LOC of TS/TSX/SQL. Biggest files: `src/store/player.tsx` 891, `routers/upload.ts` 541, `settings/SettingsForms.tsx` 508, `GlobalPlaybackControls.tsx` 432, `upload/EditorFields.tsx` 424, `CommentsSection.tsx` 392. |

### Command results (run in the cloud sandbox)

| Command | Result |
|---|---|
| `pnpm install --frozen-lockfile` | ✅ 729 packages |
| `pnpm check-types` | ✅ 0 errors (15.8 s) |
| `pnpm lint` (`--max-warnings 0`) | ✅ clean |
| `pnpm test` (unit) | ✅ 103/103 pass |
| `pnpm db:migrate` (local throwaway Postgres 16) | ✅ all migrations apply |
| `prisma migrate diff --from-config-datasource --to-schema … --exit-code` | ✅ "No difference detected" |
| `pnpm test:integration` (local Postgres) | ✅ 210/210 pass (97 s) |
| `SKIP_ENV_VALIDATION=1 pnpm build`, as README/REFACTOR document it | ❌ **fails**. First failure: `TypeError: Invalid URL` at `src/app/layout.tsx:19` (`new URL(env.NEXT_PUBLIC_APP_URL ?? env.BETTER_AUTH_URL)`). With a dummy `BETTER_AUTH_URL` it fails again: `/sitemap.xml` is prerendered at build time and needs a reachable database. See OPS-05. |
| `pnpm build` with a dummy `BETTER_AUTH_URL`/`BETTER_AUTH_SECRET` and the local DB | ✅ All app routes are `ƒ` (dynamic). Only `/sitemap.xml` (ISR 1 h), `/robots.txt` and `/manifest.webmanifest` are static. |
| `pnpm test:e2e` | ⏭️ Not run. It wipes a DB, builds and drives Chromium for about 20 minutes. Integration tests already cover the server rules; CI runs e2e. |

The ambient `DATABASE_URL` in the sandbox points at production Neon. Every DB command above used `postgresql://streamer:streamer@localhost:5432/...` explicitly. Production was never contacted.

### Top 5 risks

1. **DB-01: deleting any account silently resets play counts site-wide and locks every row of four tables.** A full `recountCounters` runs after each purge. It recomputes `playCount` from `play_event`, which the daily cron prunes after 396 days.
2. **BUG-01: after one stream retry the player stops tracking the audio element.** The progress bar freezes, the queue never advances and no play is reported. The retry handles exactly the case it exists for: the presigned URL expiring after an hour.
3. **BUG-02 / BUG-03: the feed and notifications pagination permanently skip items.** The cursor is taken from the wrong raw row after grouping.
4. **OPS-01: the daily cron has one 40 s deadline for one step.** Later steps (digests, then the IP-retention prune promised in the privacy notes) are starved or killed by the 60 s `maxDuration`. One throwing step skips everything after it.
5. **SEC-01: tRPC errors are never logged in production, and raw internal error text reaches users.** Prisma or driver messages land in toasts, and outages are invisible in the logs.

### Health per area (1 = poor, 5 = excellent)

| Area | Score | Why |
|---|---|---|
| A. Bugs and correctness | 3 | The domain rules are carefully tested, but the player engine and two cursor paginations have real user-visible bugs. |
| B. Security and authorization | 4 | The visibility model and ownership checks hold everywhere I checked. The gaps are at the edges: the Better Auth `update-user` endpoint, rate limits, one unscoped procedure, and upload size not being signed. |
| C. Database and performance | 2 | A destructive global recount, many unindexed foreign keys, in-memory `distinct`/nested `take`, search queries that cannot use their indexes, and N+1 previews. |
| D. Caching and data fetching | 3 | Media cache headers are mostly right and polling pauses when the tab is hidden. But the waveform is cached as immutable without a real version, no public data is shared across instances, and metadata and page run their queries twice. |
| E. Component and architecture health | 3 | Clean module layering overall, but an 891-line player god module, business logic in some routers, and duplicated optimistic toggles. |
| F. Quality, accessibility and DX | 3 | Excellent TypeScript hygiene and broad tests. The weak spots: no production error logging, unattended major-version upgrades to production, and player sliders that do not work from the keyboard. |

---

## 2. Findings

Severity: 🔴 critical (security, data loss, broken) · 🟠 high · 🟡 medium · 🟢 low.
Effort: S ≤ 1 h · M ≤ ½ day · L > ½ day.

### 🔴 Critical

### ✅ [DB-01] Account purge runs a full-database counter recount, which shrinks play counts and blocks writes
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. Targeted recount inside the purge transaction (`recountRows`); `recountCounters` never lowers play counts. Test: `accounts.test.ts` "never lowers play counts".
- **Severity / Area / Effort:** Critical / C (data integrity) / M
- **Evidence:**
  - `src/server/modules/accounts/deletion.ts:83`: `await recountCounters(db);`. This runs after every `purgeAccountContent`. Callers:
    - `src/server/api/routers/account.ts:148-151` (`deleteAccount`, inside `runAfter`)
    - `purgeDeletedAccounts` (`deletion.ts:87-110`), up to 50 times per cron run
  - `src/server/modules/recount.ts:22-41` rewrites every row of `track`, `collection`, `comment` and `user`:
    ```sql
    UPDATE "track" t SET … "playCount" = (SELECT count(*) FROM "play_event" x WHERE x."trackId" = t."id" AND x."counted")
    ```
  - `src/server/modules/housekeeping.ts:99-103` deletes `play_event` rows older than 396 days.
- **Problem:**
  1. **Data loss.** Once any play events have been pruned, each account deletion recomputes `playCount` on every track and collection from the last 13 months only. All-time play counts drop site-wide and "popular" sorts change.
  2. **Locking and cost.** Every row of four tables is updated in autocommit statements. That holds row locks on all tracks and users while it runs, blocking likes, plays and follows, and causes WAL and bloat. `recount.ts:31` also correlates `play_event.collectionId`, which has no index (DB-02), so it runs one sequential scan of `play_event` per collection.
  3. **Lost updates.** Increments committed during the statement are overwritten.
- **Fix:**
  1. Remove `recountCounters(db)` from `purgeAccountContent`. Keep the full recount for `pnpm db:recount` only.
  2. Inside the purge transaction, collect the affected ids before deleting:
     - tracks liked, reposted or commented by the user
     - collections liked or reposted
     - comments liked
     - users followed or following
  3. After deleting, recount only those rows, for example:
     ```ts
     await tx.$executeRaw`UPDATE "track" t SET "likeCount" = (SELECT count(*) FROM "track_like" x WHERE x."trackId" = t.id),
       "repostCount" = (SELECT count(*) FROM "track_repost" x WHERE x."trackId" = t.id),
       "commentCount" = (SELECT count(*) FROM "comment" x WHERE x."trackId" = t.id)
       WHERE t.id = ANY(${affectedTrackIds})`;
     ```
  4. **Never** recompute `playCount` from `play_event` in this path. If the user's own counted plays must be removed, decrement by the number of counted events deleted per track.
  5. Make `recountCounters` itself compute `playCount` as `max(existing, counted events)`, or skip `playCount` once pruning has happened. Document this in `recount.ts`.
- **Acceptance criteria:**
  - New integration test in `tests/integration/accounts.test.ts`:
    1. Seed a track with `playCount = 10` and 2 recent counted events (8 were pruned).
    2. Delete another user, who liked the track, and run the purge.
    3. Assert `playCount === 10` and `likeCount` dropped by 1.
  - A query log of `purgeAccountContent` shows no statement without a `WHERE … = ANY(...)` on `track`, `collection`, `comment` or `user`.
- **Depends on / conflicts with:** DB-02 (the `play_event.collectionId` index). Same package as OPS-01's `purgeDeletedAccounts` part.
- **Files likely touched:**
  - `src/server/modules/accounts/deletion.ts`
  - `src/server/modules/recount.ts`
  - `tests/integration/accounts.test.ts`

### 🟠 High

### ✅ [BUG-01] After a stream retry the player ignores every audio event (frozen bar, queue stops, no skip)
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. `sameStreamSource` ignores the retry's `r` parameter. Test: `src/store/player.test.ts` (unit, the pure helper). Not done: the e2e that routes the first `/stream` request to a 500.
- **Severity / Area / Effort:** High / A / S
- **Evidence:**
  - `src/store/player.tsx:191-197`:
    ```ts
    const expectedSource = new URL(getTrackStreamUrl(currentTrack), window.location.href).href;
    return audio.src === expectedSource;
    ```
  - The retry at `player.tsx:627-634` sets ``audio.src = `${getTrackStreamUrl(track)}…r=${Date.now()}` ``.
  - Every handler starts with `if (!isCurrentAudioSource(audio)) return;` (`:551`, `:569`, `:621`).
- **Problem:** After the cache-busting retry, `audio.src` carries `?r=…`, so `isCurrentAudioSource` is false for the rest of the track. As a result:
  - `timeupdate`, `durationchange` and `ended` are ignored.
  - `pendingSeekTime` (the resume point) is never applied.
  - Status stays `loading`.
  - `nextTrack()` is never called at the end of the track.
  - No play is reported.
  - A second error is also ignored, so the documented "toast, then skip after 2 s" (PL-P10, `:636-645`) can never run.
  - **Trigger:** pausing for more than an hour (the presigned URL TTL is 1 h), or any transient 4xx/5xx on the first load.
- **Fix:** Track the source the store set. Keep a module variable `currentSrc`, assign it wherever `audio.src` is set (the controller effect at ~`:869` and the retry), and compare `audio.src === new URL(currentSrc, location.href).href`. Alternatively, compare after deleting the `r` search parameter.
- **Acceptance criteria:**
  - New unit test `src/store/player.test.ts` (jsdom-free: stub `getAudioElement` with an `EventTarget` that has `src`, `currentTime` and `paused`):
    1. Start a track and dispatch `error`. The retry sets `src`.
    2. Dispatch `durationchange`: `pendingSeekTime` is applied.
    3. Dispatch `ended`: `nextTrack` is called.
    4. A second `error` sets status `error`, and a skip follows after 2 s.
  - E2E: route the first `/stream` request to a 500 and assert that playback proceeds.
- **Depends on / conflicts with:** ARCH-01 (the player split). Do BUG-01 first.
- **Files likely touched:** `src/store/player.tsx`, new `src/store/player.test.ts`

### ✅ [BUG-02] Feed "Load more" skips activity
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. The page ends at the first row of target `limit + 1`; the cursor is the last used row. Test: `social.test.ts` "feed paging".
- **Severity / Area / Effort:** High / A / M
- **Evidence:** `src/server/modules/feed/index.ts`:
  - `RAW_PAGE = 60` (`:16`)
  - `const page = [...byTarget.values()].slice(0, limit);` (`:68`)
  - `const lastRaw = rows.at(-1); … nextCursor: { createdAt: lastRaw.createdAt, id: lastRaw.id }` (`:95-97`)
- **Problem:** The function reads 60 raw activity rows, groups them by target and returns the first `limit` (20) targets. The cursor is still the 60th raw row, so targets 21 and later from those 60 rows are never served. Example: 60 rows from 45 distinct targets means 25 posts are lost on every page.
- **Fix:** Walk `rows` in order while building `byTarget`. When the `(limit+1)`-th distinct target first appears, stop: the cursor is the row just before it. Set `exhausted` only when that cut is not reached and `rows.length < RAW_PAGE`. Keep the "A, B and N others" grouping; it then only covers rows up to the cursor, which is correct.
- **Acceptance criteria:**
  - New test in `tests/integration/social.test.ts`, "feed pages cover every target":
    1. The viewer follows 3 creators who post 30 distinct tracks.
    2. Page with `limit` 20.
    3. The union of the two pages is exactly 30 distinct ids, with no duplicates.
- **Depends on / conflicts with:** DB-06 (the feed query rewrite, Wave 2).
- **Files likely touched:** `src/server/modules/feed/index.ts`, `tests/integration/social.test.ts`

### ✅ [BUG-03] Notifications pagination skips whole groups and drops rows that share a timestamp
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. Compound `(createdAt, id)` cursor, page cut at group `limit + 1`. `notifications.list` input is now `before: { createdAt, id }`. The older members of a group that continues past the cut are not shown again (the page de-duplicates by group key). Tests: `social.test.ts` "notification paging".
- **Severity / Area / Effort:** High / A / M
- **Evidence:** `src/server/modules/notifications/read.ts:80-92`:
  ```ts
  ...(before ? { createdAt: { lt: before } } : {}) …
  const items = groupNotifications(rows).slice(0, limit);
  const oldest = lastKept ? rows.filter((r) => items.some((i) => i.ids.includes(r.id))).at(-1)?.createdAt : undefined;
  ```
- **Problem:** `nextBefore` is the oldest raw row that belongs to *any* kept group.
  - A long-lived kept group, such as "likes on Blue Hour" collecting a like every day, can have a member near row 120. The cursor then jumps past every group from 21 on whose rows are newer than that member, and those groups are never shown.
  - The cursor is `createdAt` with strict `lt` and no id tie-break, so rows created in the same millisecond (for example, fan-out inside one transaction) are lost.
- **Fix:**
  - Use the same "cut at the first raw row of group `limit+1`" approach as BUG-02.
  - Change the cursor to `(createdAt, id)` with `OR: [{createdAt: {lt}}, {createdAt: before, id: {gt}}]`. This matches `orderBy [{createdAt: desc}, {id: asc}]`.
  - Update `notifications.list` input and `NotificationsPage`/`NotificationBell` to pass the compound cursor.
- **Acceptance criteria:**
  - Integration test:
    1. Create 25 single-row groups at t1…t25.
    2. Add one more like to group 1 at t0 (the oldest).
    3. Page 1 plus page 2 return all 25 groups.
  - A second test: 3 notifications with the same `createdAt` across a page boundary are all returned.
- **Depends on / conflicts with:** SEC-11 (read-side visibility, Wave 4) touches the same file later.
- **Files likely touched:**
  - `src/server/modules/notifications/read.ts`
  - `src/server/api/routers/notifications.ts`
  - `src/components/notifications/*` (the cursor's type)
  - `tests/integration/social.test.ts`

### ✅ [CACHE-01] Waveform is cached for a year as immutable, but its URL does not change when the audio is replaced
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. The waveform URL carries `v=<audioAssetId>` (`trackUrls({ waveformKey })`). Tests: `access.test.ts`, `editing.test.ts`. The unused `waveformVersion` column is still in the schema (Wave 4 cleanup).
- **Severity / Area / Effort:** High / D / S
- **Evidence:**
  - `src/app/api/tracks/[trackId]/waveform/route.ts:76`: `"Cache-Control": cacheControlFor(access, 31536000)`. That becomes `public, max-age=31536000, immutable` for public tracks (`visibility/index.ts:258-262`).
  - The URL version is `src/server/modules/tracks/access.ts:41` (`v=${waveformVersion}`). `waveformVersion` is a column of `AudioAnalysis` that defaults to 1 and is never written. A replaced file gets a new `AudioAnalysis` row that also has version 1.
  - `src/server/modules/publishing/edit.ts:197-207` (`replaceTrackAudio`) swaps `audioAssetId`.
  - `src/server/api/routers/tracks.ts:213` (`forEdit`) uses the bare `/api/tracks/${id}/waveform` with no version.
- **Problem:** After a Pro user replaces the audio (ED-3), browsers and any shared cache keep showing the old waveform for up to a year. Comment markers and seeking are then drawn against the wrong shape.
- **Fix:**
  - Version by content identity: make `trackUrls(trackId, { waveformKey })` emit `v=${audioAssetId}`, or the analysis id.
  - Select `audioAssetId` in `trackDtoSelect` (`dto.ts:69`), and use the same helper in `tracks.forEdit`.
  - Drop the unused `waveformVersion` column later (Wave 4 cleanup).
- **Acceptance criteria:**
  - Integration test in `editing.test.ts`: `replaceAudio`, then `tracks.byPermalink(...).waveformUrl` differs from the value before.
  - A unit test in `access.test.ts` for the new parameter.
- **Depends on / conflicts with:** none.
- **Files likely touched:**
  - `src/server/modules/tracks/access.ts` (+ `.test.ts`)
  - `src/server/modules/tracks/dto.ts`
  - `src/server/api/routers/tracks.ts` (the `forEdit` line only)
  - `tests/integration/editing.test.ts`

### ✅ [OPS-01] Daily cron: only one step respects the deadline, the order starves retention, and one throw skips the rest
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. Retention steps first, every step isolated (`-1` in the report on failure), one shared deadline (50 s), batched `play_event` delete, `purgeDeletedAccounts` split into "has content" and "past retention" (oldest first). Tests: `infrastructure.test.ts`, `accounts.test.ts`.
- **Severity / Area / Effort:** High / D / M
- **Evidence:**
  - `src/app/api/cron/daily/route.ts:11`: `maxDuration = 60`.
  - `src/server/modules/housekeeping.ts:88`: `const deadline = Date.now() + 40_000;`. Only `drainStorageDeletions` gets it (`:92`).
  - The steps that follow run sequentially and unguarded:
    - `sendDailyDigests` (`:94`): up to 500 recipients, one Resend `fetch` each (`notifications/email.ts:83-99`)
    - `pruneEmailBodies`
    - an unbounded `playEvent.deleteMany` (`:99-103`, which has no index on `createdAt`, see DB-02)
    - `usernameRedirect.deleteMany`
    - `pruneAnalytics` (`:107`), which clears IPs after 30 days as documented in REFACTOR "Privacy of analytics"
  - Only digests has a `.catch`.
  - `purgeDeletedAccounts` (`accounts/deletion.ts:87-92`) runs `take: 50` with no `orderBy` and no filter. Purged accounts inside the 30-day window keep qualifying, so accounts past retention, or with a failed inline purge, may never be picked once more than 50 exist.
- **Problem:** The drain can use 40 s, and a few hundred sequential email calls then exceed 60 s. Vercel kills the function, and the same order repeats every day. The retention steps (IP clearing, rate-limit buckets, redirects) may never run, which breaks a stated privacy promise. Any exception in an early step also prevents every later step.
- **Fix:**
  - Run the cheap retention steps first: `pruneAnalytics`, `pruneRateLimitBuckets`, `usernameRedirect`, `pruneEmailBodies`.
  - Wrap each step in `step(name, fn)` with its own `try/catch`, recording `-1`/error in the report.
  - Pass one shared `deadline` to every step. `sendDailyDigests` checks it between recipients.
  - Batch `playEvent.deleteMany` (`DELETE … WHERE id IN (SELECT id … LIMIT 5000)` in a loop until the deadline).
  - `purgeDeletedAccounts`:
    - `orderBy: { updatedAt: "asc" }`
    - Split into "still has content" (`OR: [{tracks:{some:{}}},{mediaAssets:{some:{}}},{collections:{some:{}}}]`) and "past retention" (`updatedAt < cutoff`).
- **Acceptance criteria:**
  - In `tests/integration/infrastructure.test.ts`:
    1. With `sendDailyDigests` throwing, the report still has `analytics.ipsCleared >= 0`.
    2. With a fake email sender that sleeps 200 ms per recipient and a 1 s deadline, the run returns before the deadline with later steps done.
    3. With 60 recently purged deleted accounts plus 1 past retention, one run removes that one.
- **Depends on / conflicts with:** DB-01 (same `deletion.ts`; both are in package W1-P1).
- **Files likely touched:**
  - `src/server/modules/housekeeping.ts`
  - `src/server/modules/notifications/email.ts`
  - `src/server/modules/accounts/deletion.ts` (`purgeDeletedAccounts` only)
  - `tests/integration/infrastructure.test.ts`

### ✅ [SEC-01] tRPC failures are not logged in production, and raw internal error messages are shown to users
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. tRPC failures are always logged (no inputs); internal error messages are replaced in production; `friendlyError` never shows them. Test: `error-messages.test.ts`. Not done: an integration test through the fetch adapter (`createCaller` bypasses `errorFormatter`).
- **Severity / Area / Effort:** High / B+F / S
- **Evidence:**
  - `src/app/api/trpc/[trpc]/route.ts:24-31`: `onError: env.NODE_ENV === "development" ? (...) => console.error(...) : undefined`.
  - `src/server/api/trpc.ts:54-67`: the `errorFormatter` passes `shape.message` through. tRPC 11 wraps non-TRPC errors as `INTERNAL_SERVER_ERROR` and keeps the cause's message.
  - `src/lib/error-messages.ts:72`: `return validationMessage(error.message) ?? (error.message || fallback);`
- **Problem:**
  - Any Prisma, pg or R2 exception reaches the toast verbatim (for example "Invalid `prisma.track.update()` invocation … column …"). That leaks schema details.
  - In production nothing is logged, so outages and bugs are invisible in Vercel logs.
- **Fix:**
  - `onError`: always log `{path, code: error.code, userId: ctx?.session?.user.id, cause: error.cause}` for `INTERNAL_SERVER_ERROR`, and log a one-line warning for the rest. Do not log input bodies.
  - `errorFormatter`: `if (error.code === "INTERNAL_SERVER_ERROR" && process.env.NODE_ENV === "production") shape.message = "Internal error";`
  - `friendlyError`: return `fallback` when `error.data?.code === "INTERNAL_SERVER_ERROR"`.
- **Acceptance criteria:**
  - Unit test in `src/lib/error-messages.test.ts`: `friendlyError({message:"x", data:{code:"INTERNAL_SERVER_ERROR"}})` returns the fallback.
  - Integration test: a caller that hits an internal error under `NODE_ENV=production` gets a message without the original text, and `console.error` was called with the path.
- **Depends on / conflicts with:** ERR-01 (same package). PERF-05 changes `trpc.ts` middlewares in Wave 2.
- **Files likely touched:**
  - `src/app/api/trpc/[trpc]/route.ts`
  - `src/server/api/trpc.ts` (the `errorFormatter` only)
  - `src/lib/error-messages.ts` (+ test)

### ✅ [DB-02] Foreign keys without indexes: every delete runs sequential scans of child tables
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. Migration `4_fk_and_hot_indexes` (plain `CREATE INDEX`, not `CONCURRENTLY`: the tables are small and the owner can reset the database). Also added the four other unindexed FKs the catalog query found (`spotlight_item` x2, `report.resolvedById`, `moderation_action.adminId`) and `notification (recipientId, actorId, type)` (DB-10). The catalog query now returns no rows; `migrate diff` shows no drift. `page_view (lastSeenAt)` is NOT dropped (DB-11 is Medium).
- **Severity / Area / Effort:** High / C / M
- **Evidence:**
  - FK constraints in `prisma/migrations/0_init/migration.sql`:
    - `play_event.collectionId` (`:904`)
    - `notification.trackId` (`:919`), `.collectionId` (`:922`), `.commentId` (`:925`), `.actorId` (`:916`)
    - `message.senderId` (`:940`)
    - `collection_track.addedById` (`:826`)
    - `track.audioAssetId` (`:808`), `track.artworkAssetId` (`:811`)
    - `collection.artworkAssetId` (`:817`)
    - `user.avatarAssetId`/`bannerAssetId` (`:778/:781`)
  - Plus `page_view.userId` (`3_admin_tools/migration.sql:37`).
  - `schema.prisma` declares no index on any of these. The `Notification` model has only `(recipientId, createdAt|readAt|groupKey)`, at `schema.prisma:810-812`.
  - Hot paths that hit them:
    - comment deletes under the track advisory lock (`tracks/comments.ts:285,303`)
    - `purgeAccountContent` (`deletion.ts:53-79`, inside a 60 s transaction)
    - `housekeeping.ts:61` (`mediaAsset.deleteMany`)
    - `recommendations/index.ts:37` (`collectionTrack where addedById`)
    - the `play_event` and `media_asset` cron queries
- **Problem:** Postgres runs a referential-integrity lookup on each child table for every deleted parent row. Without an index each lookup is a full scan. For example, a user with 1,000 comments causes 1,000 scans of `notification` inside one transaction.
- **Fix:** add the indexes in a new migration (see section 5). Create them with `CREATE INDEX CONCURRENTLY` in a hand-written migration, as `1_search` did. Also add `@@index` lines in `schema.prisma` so the drift check stays green.
- **Acceptance criteria:**
  - `prisma migrate diff … --exit-code` passes.
  - The standard "unindexed FK" catalog query (in section 5) returns no rows.
  - `EXPLAIN (ANALYZE) DELETE FROM comment WHERE id=…` inside `BEGIN … ROLLBACK` on seeded data shows no RI trigger time dominated by seq scans.
- **Depends on / conflicts with:** owns `prisma/schema.prisma` in Wave 2. DB-10, DB-11 and DB-13 go into the same migration.
- **Files likely touched:** `prisma/schema.prisma`, `prisma/migrations/4_fk_and_hot_indexes/migration.sql`

### ✅ [DB-03] `distinct` with `take` is applied in memory: history, digests and suggestions load every matching row
- **Status: DONE (2026-12-01, branch `dev`).** Fixed with Prisma `groupBy` (SQL `GROUP BY` + `LIMIT`) for history, digest recipients and suggestions. Test: `social.test.ts` "history keeps one newest-first row per track".
- **Severity / Area / Effort:** High / C / M
- **Evidence:**
  - Prisma 7.10 without `nativeDistinct` applies `distinct` in the client runtime. In `node_modules/@prisma/client/runtime/client.js`: `function Cd(e,t){if(t.distinct!==null){… e=Id(e,r)}`.
  - Call sites:
    - `src/server/modules/library/index.ts:49-55`: listening history, `distinct: ["trackId"], take: 200`, with the full `trackDtoSelect` plus nested likes for every event
    - `src/server/modules/notifications/email.ts:83-88`: `distinct: ["recipientId"], take: 500` over 24 h of unread notifications, with no `createdAt` index
    - `src/server/modules/accounts/suggestions.ts:45`: `distinct: ["creatorId"], take: 200`
- **Problem:** The SQL cannot carry the `LIMIT`. A heavy listener's `/you/history` loads up to 13 months of play events and their nested track DTOs, just to keep 200. The digest cron reads every recent notification.
- **Fix:** raw SQL with `DISTINCT ON`, then load the DTOs by id:
  ```sql
  SELECT "trackId", "createdAt" FROM (
    SELECT DISTINCT ON ("trackId") "trackId", "createdAt" FROM play_event
    WHERE "listenerId" = $1 AND "createdAt" > $2 ORDER BY "trackId", "createdAt" DESC) d
  ORDER BY "createdAt" DESC LIMIT 200;
  ```
  Then `track.findMany({ where: { id: { in }, ...publicTrackWhere(now) }, select: … })`, re-sorted by the SQL order. Do the same for the digest recipients (`SELECT DISTINCT "recipientId" … LIMIT 500`, with the partial index in section 5) and for suggestions.
- **Acceptance criteria:**
  - With `log: ["query"]`, the history SQL has a `LIMIT`.
  - Integration test: a user with 2,000 events on 50 tracks still gets 50 distinct, newest-first items.
  - The existing history and suggestion tests still pass.
- **Depends on / conflicts with:** DB-08 (same package, owns `library/index.ts`).
- **Files likely touched:**
  - `src/server/modules/library/index.ts`
  - `src/server/modules/notifications/email.ts`
  - `src/server/modules/accounts/suggestions.ts`
  - `tests/integration/social.test.ts` or `discover.test.ts`

### ✅ [DB-04] Track search cannot use its indexes: the whole `track` and `user` tables are scanned on every keystroke
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. Candidates from a `UNION` of index-driven arms. `EXPLAIN` (empty table, seq scans disabled) shows bitmap scans on `track_search_tsv_idx` and `track_title_trgm_idx`. Not verified on a seeded database with 50k tracks. `search.test.ts` and `discover.test.ts` pass unchanged.
- **Severity / Area / Effort:** High / C / M
- **Evidence:** `src/server/modules/search/index.ts:51-62`:
  ```sql
  matched_creators AS (SELECT u.id FROM "user" u WHERE u.status='ACTIVE' AND (u."username" ILIKE $like OR similarity(u."name",$q) > 0.45 OR u."name" ILIKE $like) LIMIT 20)
  … AND (ms_track_tsv(...) @@ query.tsq OR t."title" % $q OR t."title" ILIKE $like OR t."creatorId" IN (SELECT id FROM matched_creators))
  ```
  `suggest()` (`:162-167`) runs four such searches in parallel per keystroke (debounced to 150 ms).
- **Problem:**
  1. `similarity(...) > 0.45` is a function call, not the indexable `%` operator, so `user_name_trgm_idx` is unusable. `LIMIT 20` with no `ORDER BY` also picks arbitrary creators.
  2. A subquery arm inside `OR` blocks a `BitmapOr`, so `track_search_tsv_idx` and `track_title_trgm_idx` cannot be combined. The result is a sequential scan of `track` that grows linearly with the catalogue.
- **Fix:** take candidates from a `UNION` of index-driven arms, then rank:
  ```sql
  WITH q AS (SELECT websearch_to_tsquery('simple',$q) tsq),
  mc AS (SELECT id FROM "user" WHERE status='ACTIVE' AND ("name" % $q OR "username" ILIKE $like OR "name" ILIKE $like)
         ORDER BY similarity("name",$q) DESC LIMIT 20),
  cand AS (SELECT t.id FROM track t, q WHERE ms_track_tsv(t."title",t."artistName",t."genre",t."tags",t."description") @@ q.tsq
           UNION SELECT id FROM track WHERE title % $q OR title ILIKE $like
           UNION SELECT t.id FROM track t JOIN mc ON t."creatorId" = mc.id)
  SELECT t.id FROM track t JOIN cand USING (id) … /* same visibility, filters, score, LIMIT 400 */
  ```
  Use `SET LOCAL pg_trgm.similarity_threshold = 0.45` (inside `$transaction`) if 0.45 is the intended threshold. Compute `blockedEitherWay` once in `suggest` and pass it down (DB-14).
- **Acceptance criteria:**
  - On a seeded database with ≥ 50k tracks, `EXPLAIN ANALYZE` shows `Bitmap Index Scan` on `track_search_tsv_idx` and `track_title_trgm_idx`, and no `Seq Scan on track`.
  - The existing `tests/integration/search.test.ts` and `discover.test.ts` pass unchanged.
- **Depends on / conflicts with:** DB-09 (typo tolerance), same package.
- **Files likely touched:** `src/server/modules/search/index.ts`, `tests/integration/search.test.ts`

### ✅ [DB-05] Collection previews are N+1: about 8 queries per collection, all at once, against a 10-connection pool
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. `attachPreviews` = 1 ranked window query + 1 track query + 2 like/repost queries. New `accessibleTrackSql` in `modules/visibility`. The query count was not measured with a query log.
- **Severity / Area / Effort:** High / C / M
- **Evidence:**
  - `src/server/modules/collections/preview.ts:16-21`:
    ```ts
    Promise.all(ids.map((collectionId) => db.collectionTrack.findMany({ where: { collectionId, track: accessibleTrackWhere(viewerId, now) }, take: PREVIEW_TRACKS, select: { track: { select: { ...trackDtoSelect, ...likedByMeSelect(viewerId) } } } })))
    ```
  - Callers: search collections, the feed (`feed/index.ts:84`), profile lists (`profiles/lists.ts:60,111,139`), tags and the library.
  - `src/server/prisma-client.ts:15-19` creates `PrismaPg` with no `max`, so the pg default of 10 connections applies.
- **Problem:** A page of 20 collections runs about 20 × (collection_track, track and its nested relations) queries in parallel. They queue on 10 connections per instance and can hit the 10 s `connectionTimeoutMillis` under load. The nested `take` per parent is also applied in memory (see DB-07).
- **Fix:**
  1. One ranked query for the ids:
     ```sql
     SELECT "collectionId","trackId" FROM (
       SELECT ct."collectionId", ct."trackId", row_number() OVER (PARTITION BY ct."collectionId" ORDER BY ct.position) rn
       FROM collection_track ct JOIN track t ON t.id = ct."trackId" JOIN "user" u ON u.id = t."creatorId"
       WHERE ct."collectionId" = ANY($1) AND <accessible predicate>) x WHERE rn <= 5;
     ```
  2. Then one `track.findMany({ where: { id: { in } } })` and group in JavaScript.
  3. Export a SQL fragment for the accessible predicate from `modules/visibility` (see QUAL-01), so no visibility SQL is written by hand.
- **Acceptance criteria:**
  - Query log for `search.collections` with 20 results: ≤ 12 queries (≈ 160 today).
  - The existing profile, feed and search tests pass.
- **Depends on / conflicts with:** QUAL-01 (visibility SQL fragment). DB-14 (pool `max`).
- **Files likely touched:**
  - `src/server/modules/collections/preview.ts`
  - `src/server/modules/visibility/index.ts` (add `publicTrackSql(now)` / `accessibleTrackSql(viewerId, now)`)

### ✅ [OPS-02] The scheduled dependency bot can push major upgrades straight to master, which deploys and migrates production
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. Scheduled runs pass `--no-major`; a manual run with "majors" ticked only opens a PR without auto-merge; `next`, `react`, `prisma`, `@prisma/client`, `@trpc/server`, `better-auth`, `zod`, `@tanstack/react-query` are in `ignoreMajor`.
- **Severity / Area / Effort:** High / F / S
- **Evidence:**
  - `.github/workflows/dependency-updates.yml`:
    - cron `23 4 * * *` (`:17`)
    - `NO_MAJOR` is only set for manual runs with `majors=false` (`:65`)
    - `git push origin HEAD:master` (`:265`); on refusal it opens a PR with auto-merge (`:277-288`)
  - `scripts/deps/config.json`: `ignoreMajor` covers only `@types/node` and `typescript`.
  - `package.json:28`: `vercel-build` runs `prisma migrate deploy` in production.
- **Problem:** A daily unattended job can ship Next, Prisma, Better Auth, tRPC or zod majors to production. A Prisma major also runs `migrate deploy` against Neon with a new engine. CI covers only Postgres and e2e with dummy R2/Google/Resend, so the auth, R2 and email paths are not exercised.
- **Fix:**
  - Scheduled runs pass `--no-major`.
  - Majors only through `workflow_dispatch`, and they always open a PR without auto-merge.
  - Add `next`, `prisma`, `@prisma/*`, `better-auth`, `@trpc/*`, `zod`, `react` and `@tanstack/react-query` to `ignoreMajor`, and document how to upgrade them by hand.
- **Acceptance criteria:** with a scheduled event, `scripts/deps/plan.mjs` produces no entry whose major differs from `package.json`. The workflow file contains no direct push for plans that include majors.
- **Depends on / conflicts with:** OPS-03 (same package).
- **Files likely touched:** `.github/workflows/dependency-updates.yml`, `scripts/deps/config.json`

### ✅ [A11Y-01] Player-bar seek and volume cannot be used from the keyboard or a screen reader
- **Status: DONE (2026-12-01, branch `dev`).** Fixed. Seek and volume are focusable `role="slider"` elements with `aria-valuetext` and arrow/Page/Home/End keys; mute has `aria-label` and `aria-pressed`. E2E: `a11y.e2e.spec.ts` "seek and volume work from the keyboard" (volume keys; seek is checked for focus and value text only, because the seeded audio has no real duration).
- **Severity / Area / Effort:** High / F / M
- **Evidence:** `src/app/_components/GlobalPlaybackControls.tsx`:
  - `:226-247`: the clickable seek track is a `div onClick` with only `title="Seek"`. `role="slider"` sits on the *inner fill* div, whose width is `progressPercentage%`. It has no `tabIndex`, no `onKeyDown` and no `aria-valuetext`.
  - `:301-313`: volume is a `div onClick` with no role, value or keyboard handling.
  - `:290`: the mute button has only `title`, and no `aria-pressed`.
- **Problem:** Keyboard and screen-reader users cannot seek or change the volume from the bar. Axe passes because the slider has a name and values, but axe cannot detect that it is not focusable. This affects the primary control of the app.
- **Fix:**
  - Use native `<input type="range">`, as `src/app/embed/EmbedPlayer.tsx:47` does, styled with Tailwind.
  - Or put `role="slider" tabIndex={0}` on the outer track, with:
    - `aria-valuetext={`${formatDuration(currentTime)} of ${formatDuration(duration)}`}`
    - Arrow keys ±5 s, PageUp/PageDown ±10 %, Home/End
  - Volume: `aria-valuenow={Math.round(volume*100)}` and `aria-valuetext="70%"`.
  - Mute: `aria-label` and `aria-pressed={isMuted}`.
  - `useKeyboardControls` already ignores sliders (`player.tsx:778`).
- **Acceptance criteria:** new e2e test in `tests/e2e/a11y.e2e.spec.ts`:
  - Tab to "Seek" and press End: `currentTime` is about the duration.
  - Tab to "Volume" and press ArrowLeft: the volume drops.
  - Axe still reports 0 violations.
- **Depends on / conflicts with:** ARCH-01 / PERF-01 (same files, package W3-P1).
- **Files likely touched:** `src/app/_components/GlobalPlaybackControls.tsx`, or its split files from ARCH-01

### 🟡 Medium

### ✅ [SEC-02] Better Auth's `/api/auth/update-user` bypasses profile rules: any avatar URL and an unlimited name
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. `disabledPaths: ["/update-user"]`, sign-up name limited to 1-50 characters, `userAvatarUrl` returns a remote URL only for Google avatars. Test: `auth.test.ts`.
- **Severity / Area / Effort:** Medium / B / S
- **Evidence:**
  - `src/lib/auth.ts:43-147` sets no `disabledPaths` and has no hook for `/update-user`.
  - `node_modules/better-auth/dist/api/routes/update-user.mjs:13` accepts `z.record(z.string(), z.any())`, and `:54-62` writes `name` and `image`.
  - `src/server/modules/tracks/dto.ts:21-23` uses `if (!asset) return user.image;`. Avatars render as plain `<img>`.
  - The app's own `account.updateProfile` limits `name` to 50 characters (`routers/account.ts:84`).
- **Problem:** A signed-in user can run `POST /api/auth/update-user {"image":"https://attacker.tld/p.gif","name":"A"*200000}`.
  - Every viewer of their comments, DMs, notifications and search results then requests an attacker-controlled URL. This leaks IPs and bypasses the image pipeline and moderation.
  - The oversized name flows into emails and notifications.
- **Fix:**
  - Set `disabledPaths: ["/update-user"]` in `betterAuth({...})`; the app has its own `account.updateProfile`. Check that the settings UI never calls `authClient.updateUser`, and switch it to tRPC if it does.
  - Also add a `hooks.before` rule for `/sign-up/email` that limits `name` to 1–50 characters.
  - Make `userAvatarUrl` return `user.image` only for `https://lh3.googleusercontent.com/` URLs.
- **Acceptance criteria:**
  - Integration test: `auth.handler(new Request(".../api/auth/update-user", {method:"POST", body: JSON.stringify({image:"https://evil/x"})}))` with a session cookie returns 404, and `user.image` is unchanged.
  - A sign-up with a 51-character name returns 400.
- **Depends on / conflicts with:** SEC-05 (same `auth.ts`, same package).
- **Files likely touched:** `src/lib/auth.ts`, `src/server/modules/tracks/dto.ts` (`userAvatarUrl` only), `tests/integration/accounts.test.ts`

### ✅ [SEC-03] `collections.tracksOf` lists a collection's tracks without checking access to the collection
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. `playableTracks` checks `collectionAccess` (hidden = `[]`); `tracksOf` accepts `secret` and secret holders also get the owner's hidden tracks. Test: `visibility.test.ts`. Not done: the listing UI does not pass a secret (listings only show public collections).
- **Severity / Area / Effort:** Medium / B / S
- **Evidence:**
  - `src/server/api/routers/collections.ts:37-39`: `tracksOf: publicProcedure … playableTracks(ctx.db, viewerId, input.collectionId)`.
  - `src/server/modules/collections/preview.ts:42-50` filters tracks with `accessibleTrackWhere` but never applies `collectionAccess` to the collection itself.
- **Problem:** Anyone who knows the id of a PRIVATE playlist, a REMOVED collection, or one owned by a SUSPENDED or DELETED user gets its ordered contents. Ids leak through earlier embeds, share links and notifications. This breaks the "hidden = 404" rule (ADR 0002). Secret-link viewers also cannot play the hidden tracks of a collection they legitimately reached.
- **Fix:**
  - Load the collection with `collectionAccessSelect`.
  - Return `[]` (or NOT_FOUND) unless `collectionAccess(row, {viewerId, secret})` allows it.
  - Accept `secret?: z.string().max(64)`. When access is `"secret"`, include the owner's hidden tracks through `viaCollection`, matching `collections.byPermalink`.
- **Acceptance criteria:** integration tests in `tests/integration/visibility.test.ts`:
  - A public track in a playlist made PRIVATE: a stranger gets `[]`.
  - The same for `moderationState=REMOVED` and an owner with `status=SUSPENDED`.
  - The owner and a holder of the secret get the tracks.
- **Depends on / conflicts with:** DB-05 (same file in Wave 2).
- **Files likely touched:**
  - `src/server/api/routers/collections.ts` (`tracksOf` only)
  - `src/server/modules/collections/preview.ts` (`playableTracks` only)
  - `src/hooks/useCollectionQueue.ts` (pass the secret)
  - `tests/integration/visibility.test.ts`

### ✅ [SEC-04] Comments by suspended users stay visible
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. `visibleAuthor` requires `status: "ACTIVE"`. Test: `trust.test.ts`. `commentCount` may still exceed the visible list.
- **Severity / Area / Effort:** Medium / B / S
- **Evidence:** `src/server/modules/tracks/comments.ts:142`: `const visibleAuthor = { author: { blockedBy: { none: … } } };` is used for threads and replies (`:144`, `:150`) and has no `status: "ACTIVE"`.
- **Problem:** REFACTOR (M7 "Suspension") says that a suspended user's content disappears through the visibility rules. Tracks, feed, search, related and engagers all filter on `status: "ACTIVE"`; comments do not. The abusive comments of a user suspended for harassment stay on victims' tracks and waveforms.
- **Fix:**
  - `visibleAuthor = { author: { status: "ACTIVE", blockedBy: … } }`.
  - Apply the same filter to `CommentMarkers`' data source if it is separate.
  - The displayed `total` (`commentCount`) may then exceed the list. Accept that, or compute the visible count.
- **Acceptance criteria:** in `tests/integration/trust.test.ts`, B comments on A's track. After `suspendUser(B)`, `comments.list` excludes it. After unsuspend, it is back.
- **Depends on / conflicts with:** ARCH-03 (UI file `CommentsSection.tsx` only; no overlap).
- **Files likely touched:** `src/server/modules/tracks/comments.ts`, `tests/integration/trust.test.ts`

### ✅ [SEC-05] Sign-in, sign-up and reset brute-force limits live in memory only, per serverless instance
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. `hooks.before` counts sign-in, sign-up and password-reset attempts in Postgres (10 per 15 min per email, 30 per 15 min per IP). Test: `auth.test.ts` (one auth instance; the two-instance case is implied by the shared table, not tested).
- **Severity / Area / Effort:** Medium / B / M
- **Evidence:**
  - `src/lib/auth.ts` has no `rateLimit` option.
  - `node_modules/better-auth/dist/context/create-context.mjs:171-176`: `enabled: … ?? isProduction`, `storage: options.rateLimit?.storage || (secondaryStorage ? … : "memory")`.
  - The app's Postgres limiter (`server/modules/rate-limit`) only wraps outgoing emails (`auth.ts:58-61`).
- **Problem:** On Vercel each function instance keeps its own counters, so password spraying or credential stuffing against `/api/auth/sign-in/email` from many connections is effectively unlimited.
- **Fix:**
  - Preferred, since the app already has a DB limiter: add a `hooks.before` for `/sign-in/email`, `/sign-up/email`, `/request-password-reset` and `/reset-password` that calls `consumeRateLimit(db, \`auth:${ctx.path}:ip:${ip}\`, …)` and `…:email:${email.toLowerCase()}`. Throw `APIError("TOO_MANY_REQUESTS")` when over the limit.
  - Add rules to `RATE_LIMITS`, for example sign-in 10 per 15 minutes per email and 30 per 15 minutes per IP.
  - Alternative: Better Auth's `rateLimit: { storage: "database" }` with its `rateLimit` model.
- **Acceptance criteria:** integration test: 11 wrong-password sign-ins for one email give 429 on the 11th, even through two separately constructed `auth` instances. A correct password still works for another email.
- **Depends on / conflicts with:** SEC-02 (same file).
- **Files likely touched:**
  - `src/lib/auth.ts`
  - `src/server/modules/rate-limit/index.ts` (`RATE_LIMITS` only)
  - `tests/integration/accounts.test.ts`

### ✅ [SEC-06] Presigned PUTs do not sign the size, and rejected objects are left in R2
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. Presigned PUTs sign `ContentLength` (URL valid 900 s); a rejected audio or image object is deleted at once; the daily sweep loops until the deadline. Test: `presign.test.ts` (signed header). Not done: the integration test for a rejected HEAD size and the real-R2 e2e.
- **Severity / Area / Effort:** Medium / A+B / S
- **Evidence:**
  - `src/server/api/routers/upload.ts:162-173` and `:222-234` build `new PutObjectCommand({ Bucket, Key, ContentType, Metadata })` with `expiresIn: 3600` and no `ContentLength`.
  - Size is checked only afterwards, by HEAD (`:84-92`).
  - When verification throws (`:313-318`, `:431`), the asset stays PENDING until the daily expiry sweep (`housekeeping.ts:21-35`, 200 per day).
  - Image URLs only need `protectedProcedure` (unverified accounts) and share the `upload-url` bucket.
- **Problem:** A Free user (10 MB limit) can PUT up to 5 GB to each URL, at 300 URLs a day per account. The objects stay for at least a day, and the sweep processes at most 200 a day, so the backlog can only grow.
- **Fix:**
  - Add `ContentLength: input.fileSize` to both commands. The SDK presigner then signs `content-length`, and R2 rejects a different size.
  - Lower `expiresIn` to 900 s. Uploads up to 100 MB finish well within that, and BUG-09 adds stall detection.
  - On a failed `verifyUploadedObject` or `processImageObject`, call `claimAndDeleteMediaAsset` right away.
  - Make the expiry sweep loop until the deadline (OPS-01) instead of a fixed 200.
- **Acceptance criteria:**
  - A unit test asserts that the presigned URL's `X-Amz-SignedHeaders` contains `content-length`.
  - An integration test (mocked `r2Client.send` for HEAD returning `maxFileBytes+1`) asserts BAD_REQUEST and a `storageDeletion` row for the key.
  - The opt-in real-R2 e2e (`E2E_R2=1`): a PUT of `fileSize+1` bytes returns 403.
- **Depends on / conflicts with:** SEC-07, BUG-14 (same package). BUG-09 (client timeout vs TTL).
- **Files likely touched:** `src/server/api/routers/upload.ts`, `tests/integration/upload-lifecycle.test.ts`

### ✅ [SEC-07] The upload-time quota and the stored duration trust a client-supplied `durationMs`
- **Status: DONE (2026-12-09, branch `dev`).** Partly fixed. A bitrate plausibility bound (8 kbps to 4.7 Mbps) rejects and deletes the upload. Test: `duration.test.ts`. Not done: reading the real duration from the container header, so a plausible but false duration still passes.
- **Severity / Area / Effort:** Medium / A+B / M
- **Evidence:**
  - `src/server/modules/tracks/analysis.ts:12-27`: `durationMs` comes from the client. The only cross-check is that the peak count matches the *claimed* duration, and both values come from the client.
  - `src/server/api/routers/upload.ts:320-323` uses `analysis.durationMs` for `assertUploadQuota`, and it is stored in `AudioAnalysis`.
- **Problem:** A modified client sends `durationMs: 1000` with 40 peaks for a 60-minute file. That bypasses the Free 60-minute quota (owner request "N1"), and the track shows a wrong duration and waveform.
- **Fix:**
  - Cheap bound: reject when `byteSize*8 / (durationMs/1000)` is outside 8 kbps–3.3 Mbps (lossless 96 kHz/24-bit stereo ≈ 4.6 Mbps; adjust to the allowed formats).
  - Better: read the container duration from the first and last KB with a ranged `GetObject`. That means the MP3 Xing/VBRI header, WAV `data` size ÷ byte rate, the FLAC STREAMINFO total samples, or the OGG last granule. Reject if it differs from the client value by more than 2 %.
  - A small dependency such as `music-metadata` can parse these (owner rule: add libraries when they remove code).
- **Acceptance criteria:** an integration test with HEAD mocked to `ContentLength = 10 MB` and `durationMs = 1000` gets BAD_REQUEST, and `upload.quota` is unchanged.
- **Depends on / conflicts with:** SEC-06 (same package).
- **Files likely touched:**
  - `src/server/api/routers/upload.ts`
  - `src/server/modules/tracks/analysis.ts` (+ a new `duration-probe.ts` if parsing)
  - `tests/integration/upload-lifecycle.test.ts`

### ✅ [SEC-08] Unverified accounts can repost and post captions (PRD AU-4)
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. Both repost procedures use `verifiedProcedure`. Test: `social.test.ts`.
- **Severity / Area / Effort:** Medium / B / S
- **Evidence:**
  - `src/server/api/routers/engagement.ts:44-50`: `setTrackRepost: protectedProcedure` and `setCollectionRepost: protectedProcedure`, with `caption: z.string().max(140)`.
  - REFACTOR M1: "add it [verifiedProcedure] to repost/message later". Messages got it; reposts did not.
- **Problem:** Throwaway accounts with unverified emails can push captioned reposts into followers' feeds and send repost notifications, up to 30 per minute.
- **Fix:** switch both procedures to `verifiedProcedure`. The UI already maps `EMAIL_NOT_VERIFIED` in `friendlyError`.
- **Acceptance criteria:** `callerFor(unverified).engagement.setTrackRepost(...)` rejects with `appCode EMAIL_NOT_VERIFIED`, and the existing social tests pass.
- **Depends on / conflicts with:** none.
- **Files likely touched:** `src/server/api/routers/engagement.ts`, `tests/integration/social.test.ts`

### ✅ [SEC-09] Anonymous plays can be inflated from one IP by changing the User-Agent
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. Anonymous plays are limited per IP (120/h) and to one per IP per track per 30 min (`anonymousPlayAllowed`); the refused play answers `{ eventId: null }`. Test: `plays.test.ts`.
- **Severity / Area / Effort:** Medium / B / S
- **Evidence:**
  - `src/app/api/tracks/[trackId]/play/route.ts:58-62`: `computeClientHash(clientIp, userAgent, secret)` is the only anonymous identity.
  - The handler calls no `enforceRateLimit`.
  - Dedupe is per `clientHash` (`tracks/plays.ts:82-89`).
- **Problem:** `for i in 1..N: curl -X POST -H "User-Agent: bot-$i" /api/tracks/X/play` from one IP counts N plays. These feed `TrackDailyStat`, and through it Top 50 and New & Hot. REFACTOR's note assumed IP rotation would be needed; it is not.
- **Fix:**
  - `enforceRateLimit(db, "play-ip", ip, { max: 120, windowSeconds: 3600 })` before recording.
  - For anonymous listeners, also dedupe on `HMAC(ip)` per track per 30 minutes (store the IP-only hash in a second column, or check both hashes).
- **Acceptance criteria:** integration test: 20 anonymous plays of one track from one IP with different user agents give `playCount === 1`.
- **Depends on / conflicts with:** none.
- **Files likely touched:**
  - `src/app/api/tracks/[trackId]/play/route.ts`
  - `src/server/modules/tracks/plays.ts`
  - `src/server/modules/rate-limit/index.ts` (owned by W1-P6)
  - `tests/integration/plays.test.ts`

### ✅ [BUG-04] With shuffle on, starting a list from a track plays only part of the list
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. `setPlaylist(tracks, meta, startId)`; `playContext` pins the clicked track first. Test: `player-queue.test.ts` (pure helper).
- **Severity / Area / Effort:** Medium / A / S
- **Evidence:**
  - `src/store/player.tsx:278-292`: `playContext` calls `setPlaylist`, then `playTrack`.
  - `setPlaylist` shuffles with `currentId: currentTrack?.id ?? null`, the *previous* track.
  - `startTrack` sets `cursorId = track.id` (`:229`).
  - `pickNext` continues after the cursor index (`src/lib/player-queue.ts:68-73`).
- **Problem:** The clicked track lands at a random index k in the shuffled order, so only the n−k−1 tracks after it play. This affects "Play all" or "Shuffle" on Likes (`you/LikesActions.tsx`) and collections (`CollectionHero.tsx`) when shuffle is already on, and any row click.
- **Fix:** add `startId` to `setPlaylist(tracks, meta, startId?)`. `playContext` passes `track.id`, and `toggleShuffleOrder` pins it first.
- **Acceptance criteria:** unit test in `src/lib/player-queue.test.ts` (and the store test from BUG-01): with shuffle on, `playContext(20 tracks, tracks[5])`, then `nextTrack()` × 19, visits 20 distinct ids.
- **Depends on / conflicts with:** BUG-01 (same package).
- **Files likely touched:** `src/store/player.tsx`, `src/lib/player-queue.ts` (+ test)

### ✅ [BUG-05] The autoplay fetch can override a track the user chose in the meantime
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. Module token `autoplayFor` plus a current-track check after the await. Not done: the store test with a mocked `related` query.
- **Severity / Area / Effort:** Medium / A / S
- **Evidence:** `src/store/player.tsx:200-211` (`continueWithRelated`): after `await vanillaApi.tracks.related.query(...)` it unconditionally runs `setState({ playlist: [seed, ...fresh], … })` and `startTrack(first, "context")`. There is no in-flight guard.
- **Problem:** If the user starts another track while `related` loads, the response replaces their context and starts a related track of the old seed. Pressing Next twice, or a media key, runs two fetches.
- **Fix:** keep a module token `autoplayFor = seed.id`. After the await, return unless `autoplayFor === seed.id && getState().currentTrack?.id === seed.id`, and clear the token whenever `startTrack` runs from another path.
- **Acceptance criteria:** store test: a delayed `related` mock, trigger autoplay, call `playContext([other], other)`, then resolve. `currentTrack` stays `other`.
- **Depends on / conflicts with:** BUG-01 (same package).
- **Files likely touched:** `src/store/player.tsx`

### ✅ [BUG-06] The hover preview keeps playing over the main player
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. The preview timer starts only when idle/paused/error, and a store subscription stops any preview once the player is loading or playing. Not done: the Playwright test.
- **Severity / Area / Effort:** Medium / A / S
- **Evidence:**
  - `src/hooks/useHoverPreview.ts:43-44`: the guard `if (usePlayerStore.getState().status === "playing") return;` only runs when the 600 ms timer fires.
  - `src/app/_components/TrackCard.tsx:36-41`: `handlePlay` does not stop the preview, and the button sits inside the hover area.
- **Problem:**
  - Hover for more than 600 ms, then click Play: two streams play at once for up to 30 s.
  - Click within 600 ms: status is `loading`, not `playing`, so the timer starts a preview anyway.
- **Fix:**
  - The timer only starts when status is `idle`, `paused` or `error`.
  - The hook subscribes to `usePlayerStore` and calls `stopPreview()` when status becomes `loading` or `playing`.
  - `handlePlay` calls `preview.stop()`.
- **Acceptance criteria:** Playwright test: hover a card for 700 ms, click Play, and within 300 ms only one `<audio>` element is unpaused.
- **Depends on / conflicts with:** none.
- **Files likely touched:** `src/hooks/useHoverPreview.ts`, `src/app/_components/TrackCard.tsx`

### ✅ [BUG-07] `publicTrackCount` stays stale after a scheduled track goes live
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. Daily cron recounts creators whose scheduled track went live in the last 2 days (`scheduledRecounts` in the report). Test: `infrastructure.test.ts`. Not done: computing the count at read time on the profile header.
- **Severity / Area / Effort:** Medium / A / S
- **Evidence:**
  - `src/server/modules/publishing/fields.ts:106-118` (`recountPublicTracks`) evaluates `publishAt <= now` only at write time.
  - The daily housekeeping (`housekeeping.ts:83-108`) never recounts.
  - Readers:
    - `ProfileShell.tsx:39` (`robots: publicTrackCount === 0 ? {index:false}`)
    - `accounts/suggestions.ts:55`
    - `sitemap.ts:17`
- **Problem:** ADR 0002 decides scheduling at read time, but this stored counter is not updated. A creator whose only track is scheduled stays at 0 tracks: the profile shows 0, is not indexed, and is missing from the sitemap, Who-to-follow and Popular creators until they edit something.
- **Fix:** in the daily cron, recount users who have `SCHEDULED` tracks with `publishAt` in `(lastRun − 1 day, now]` (`publishAt > now − 2 days` is fine because recounting is idempotent). On the profile header, compute the count at read time, since it is only one `count` query.
- **Acceptance criteria:** in `tests/integration/editing.test.ts`: publish a scheduled track, `freezeClock(publishAt + 1 min)`, run `runDailyHousekeeping`, then `publicTrackCount === 1`.
- **Depends on / conflicts with:** OPS-01 (`housekeeping.ts` is in Wave 1; this is Wave 2).
- **Files likely touched:**
  - `src/server/modules/housekeeping.ts`
  - `src/server/modules/publishing/fields.ts`
  - `tests/integration/editing.test.ts`

### ✅ [BUG-08] A removed or reset upload keeps uploading and completing in the background
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. `run` checks after the URL request, the analysis and before verifying whether the item was removed; it cancels the asset and stops. Not done: a unit test of the mocked `getUploadUrl` race.
- **Severity / Area / Effort:** Medium / A / S
- **Evidence:**
  - `src/store/uploadBatch.ts:102-113`: the xhr is registered (`xhrs.set`) only after `getUploadUrl` resolves.
  - `remove`/`reset` (`:176-198`) can only abort a registered xhr.
  - `UploadApp.tsx:43` resets on unmount.
- **Problem:** If the user removes or resets while `getUploadUrl` is in flight, `run()` continues: it PUTs the whole file, decodes it and calls `markUploadComplete`. That leaves a READY asset nobody publishes, plus wasted bandwidth and CPU. The store is module-level, so this survives client navigation.
- **Fix:** keep one `AbortController` per item. After every `await` in `run`, `if (!get().items.some(i => i.id === id)) { if (mediaAssetId) void api.upload.cancelUpload.mutate({ mediaAssetId }); return; }`.
- **Acceptance criteria:** unit test with mocked `vanillaApi`: delay `getUploadUrl`, call `remove(id)`, resolve. No XHR is created and `cancelUpload` is called with the returned id.
- **Depends on / conflicts with:** BUG-09, PERF-02 (same package).
- **Files likely touched:** `src/store/uploadBatch.ts` (+ new `uploadBatch.test.ts`)

### ✅ [BUG-09] The 10-minute total XHR timeout fails large uploads on slow links every time
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. No total timeout; `putWithStallWatchdog` aborts only after 60 s without progress. Test: `uploadBatch.test.ts`. The presigned-URL TTL (SEC-06) is still not checked against long uploads.
- **Severity / Area / Effort:** Medium / A / S
- **Evidence:** `src/store/uploadBatch.ts:121`: `xhr.timeout = 10 * 60_000`. Pro files may be 100 MB (`:34`).
- **Problem:** `timeout` covers the whole request. 100 MB needs more than ~1.4 Mbps of upload to finish in 10 minutes. Slower mobile or Wi-Fi uploads always fail, and Retry restarts from 0.
- **Fix:** remove the total timeout. Detect a stall instead: `xhr.upload.onprogress` resets a 60 s watchdog that calls `xhr.abort()` with a "stalled" error. Keep the presign TTL (SEC-06) above the realistic upload time, or request a fresh URL on retry, which `run` already does.
- **Acceptance criteria:** unit test with a fake XHR that reports steady progress for a simulated 15 minutes: it does not reject. With no progress for 61 s, it rejects with "stalled".
- **Depends on / conflicts with:** SEC-06 (TTL), BUG-08.
- **Files likely touched:** `src/store/uploadBatch.ts`

### ✅ [BUG-10] The taste-profile cache ignores blocks and likes, and its Map never shrinks
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. Blocks and likes/reposts since the cache entry are read fresh on every call; the cache is capped at 1,000 profiles (expired, then oldest, dropped). Tests: `recommendations.test.ts`.
- **Severity / Area / Effort:** Medium / A+D / S
- **Evidence:**
  - `src/server/modules/recommendations/index.ts:10`: `const profileCache = new Map()`.
  - `:26-27`: a 10-minute hit returns the cached profile, which includes `blocked`, used later in `creatorId: { notIn: [...profile.blocked, userId] }`.
  - `clearTasteCache` (`:62`) is only used by tests.
  - `setBlock` and the like/repost paths never clear it.
- **Problem:**
  - For up to 10 minutes after blocking a creator (longer on other instances), "For you" and "Your mixes" can still show that creator's tracks.
  - A track that was just liked stays in "More of what you like".
  - The map grows by one profile per signed-in user per instance, each holding Sets of up to about 2,000 ids.
  - The per-instance cache is already documented. The block leak and unbounded growth are not.
- **Fix:**
  - Do not cache `blocked`: read `blockedEitherWay(db, userId)` fresh in `recommendForUser`/`yourMixes`. It is one indexed query.
  - Add `excludeFresh`: union the cached `exclude` with likes and reposts from the last 10 minutes.
  - Evict expired entries on read and cap the map at 1,000 entries (drop the oldest).
- **Acceptance criteria:**
  - Integration test in `tests/integration/recommendations.test.ts`: warm `discover.forYou`, call `trust.setBlock(creator)`, and the next `forYou` contains no tracks by that creator.
  - A unit test asserts the map size stays at or below the cap.
- **Depends on / conflicts with:** CACHE-02 (same package).
- **Files likely touched:** `src/server/modules/recommendations/index.ts`, `tests/integration/recommendations.test.ts`

### ✅ [OPS-03] `vercel-build` migrates before it builds, and nothing guards against destructive migrations
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. `vercel-build` builds first, migrates after; `scripts/check-migrations.mjs` (CI step in the verify action, unit-tested) fails risky new migrations unless `-- destructive-ok: <reason>`; expand/contract documented in `docs/RELEASE.md`. Not verified: the CI step on a real PR.
- **Severity / Area / Effort:** Medium / F / S
- **Evidence:**
  - `package.json:28`: `if [ "$VERCEL_ENV" = "production" ]; then prisma migrate deploy; fi && next build`.
  - `prisma/migrations/2_messages/migration.sql:2`: `DELETE FROM "conversation";` (this cascades to `message`), followed by `ADD COLUMN "pairKey" TEXT NOT NULL` with no backfill. It is already applied, but nothing prevents another one.
- **Problem:** A failed `next build` after `migrate deploy` leaves production running the old code against the new schema. A careless `DELETE`/`DROP` would reach production through the dependency bot or a normal merge.
- **Fix:**
  - Order: `next build && (prisma migrate deploy if production)`. Builds do not need the new schema; the sitemap at build time reads the old schema, so it is safe.
  - Add a CI step (in `.github/actions/verify`) that fails when a migration added in the PR matches `DROP TABLE|DROP COLUMN|DELETE FROM|TRUNCATE|SET NOT NULL|ADD COLUMN .* NOT NULL(?!.*DEFAULT)`, unless the file contains `-- destructive-ok: <reason>`.
  - Document expand/contract in `docs/RELEASE.md`.
- **Acceptance criteria:** a test PR adding `DELETE FROM x;` fails CI. `vercel-build` with `next build` forced to fail never invokes `prisma`.
- **Depends on / conflicts with:** OPS-02.
- **Files likely touched:**
  - `package.json` (scripts only)
  - `.github/actions/verify/action.yml`
  - new `scripts/check-migrations.mjs`
  - `docs/RELEASE.md`

### ✅ [OPS-04] Env validation misses production requirements, and email misconfiguration logs reset links
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. `BETTER_AUTH_SECRET` min 32; `CRON_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM` required when `VERCEL_ENV=production`; email bodies are not logged in production; FAILED sends are logged. Not done: reading keys through `env` (tests set `process.env` at run time) and the two acceptance tests. **Check your Vercel production variables before the next deploy.**
- **Severity / Area / Effort:** Medium / B+F / S
- **Evidence:**
  - `src/env.js`:
    - `BETTER_AUTH_SECRET: z.string()` has no minimum length (`:13`).
    - `CRON_SECRET` is optional (`:46`). The cron route then answers 401 forever (`cron/daily/route.ts:15`), and the purge, deletion queue and retention stop silently.
    - `RESEND_API_KEY` and `EMAIL_FROM` are optional in production.
  - `src/server/modules/email/index.ts:26-28`: without a key it runs `console.log(...\n${email.text})`, and that text contains verification and password-reset links.
  - `:44-52`: FAILED sends are never logged.
  - `process.env` is read directly in `email/index.ts:23,36` and `accounts/admin-role.ts:4`.
- **Problem:** A production deploy missing these variables silently stops emails and cron jobs, and writes account-takeover links (reset tokens) into Vercel logs.
- **Fix:**
  - In `env.js`, make `BETTER_AUTH_SECRET` `.min(32)`.
  - Require `CRON_SECRET`, `RESEND_API_KEY` and `EMAIL_FROM` when `NODE_ENV === "production"` (a `.refine` on `process.env.VERCEL_ENV === "production"` or similar, so e2e production builds still work).
  - Print email bodies only when `NODE_ENV !== "production"`.
  - `console.error("[email] failed", template, status)` on FAILED.
  - Read keys through `env`, keeping a seam for tests.
- **Acceptance criteria:**
  - `VERCEL_ENV=production` validation fails without `CRON_SECRET` or with a 10-character secret.
  - Integration test: a LOGGED email in `NODE_ENV=production` does not write the body to `console.log`.
- **Depends on / conflicts with:** SEC-01 (logging conventions).
- **Files likely touched:**
  - `src/env.js`
  - `src/server/modules/email/index.ts`
  - `src/server/modules/accounts/admin-role.ts`
  - `.env.example`
  - `docs/RELEASE.md`

### ✅ [ERR-01] The only error boundary is at the root, so a page error unmounts the player
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. `(player)/error.tsx` (inside the layout, so the player survives) and `global-error.tsx`; the edit pages 404 only on `NOT_FOUND`/`FORBIDDEN` (`missingOrRethrow`). Not done: the e2e with a throwing test route.
- **Severity / Area / Effort:** Medium / A+F / S
- **Evidence:**
  - Boundaries exist only at `src/app/error.tsx` and `not-found.tsx`. There is no `src/app/(player)/error.tsx` and no `global-error.tsx`.
  - The player and navbar live in `src/app/(player)/layout.tsx`.
  - `src/app/(player)/studio/tracks/[id]/edit/page.tsx:16` (and `sets/[id]/edit/page.tsx:16`) do `api.tracks.forEdit({id}).catch(() => null); if (!track) notFound();`.
- **Problem:**
  - A render error in any `(player)` page bubbles to the root boundary, which replaces the `(player)` layout, so audio stops and navigation disappears.
  - A database outage on the edit pages shows a 404 instead of an error.
- **Fix:**
  - Add `src/app/(player)/error.tsx` (client component, `reset()` button). It renders inside the layout, so the player survives.
  - Add `src/app/global-error.tsx` with its own `<html><body>`.
  - In the edit pages, catch only `TRPCError` codes `NOT_FOUND`/`FORBIDDEN` and rethrow the rest.
- **Acceptance criteria:**
  - E2E: a test-only route under `(player)` that throws keeps the player bar mounted and `audio.paused === false`.
  - With `forEdit` throwing INTERNAL_SERVER_ERROR, the error page appears, not 404.
  - The existing hidden-track 404 tests still pass.
- **Depends on / conflicts with:** SEC-01 (same package).
- **Files likely touched:**
  - new `src/app/(player)/error.tsx`
  - new `src/app/global-error.tsx`
  - `src/app/(player)/studio/{tracks,sets}/[id]/edit/page.tsx`

### ✅ [A11Y-02] Global shortcuts fire inside tabs, radio groups and open dialogs
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. The shortcut handler ignores `defaultPrevented` events and keys inside tablists, radiogroups, menus, listboxes, grids and dialogs. Not done: the Share dialog e2e.
- **Severity / Area / Effort:** Medium / F / S
- **Evidence:** `src/store/player.tsx:774-778` (`isTyping`, `isSlider`) and `:792-849`:
  - ArrowLeft/Right `preventDefault` and seek ±5 s unless the target is a slider.
  - `l`, `m`, `s` and `q` fire anywhere except inputs.
  - `e.defaultPrevented` is never checked.
- **Problem:**
  - With focus on a Radix tab (ShareDialog tabs) or a radio group, an arrow key changes the tab *and* seeks the music.
  - Pressing `l` with focus on a button inside the Share dialog likes the track.
- **Fix:** at the start of the handler, `if (e.defaultPrevented) return;`. Also return when `e.target.closest('[role="tablist"],[role="radiogroup"],[role="menu"],[role="listbox"],[role="grid"],[role="dialog"],[role="alertdialog"]')`, or when a modal is open. `PostsViewer.tsx:186` already uses a similar check.
- **Acceptance criteria:** e2e test: open Share, focus a tab and press ArrowRight. The next tab is selected and the audio `currentTime` is unchanged. `l` inside the dialog does not toggle the like.
- **Depends on / conflicts with:** ARCH-01 (same package W3-P1).
- **Files likely touched:** `src/store/player.tsx` (later `features/player/shortcuts.ts`)

### ✅ [A11Y-03] The phone player sheet is a dialog without focus management
- **Status: PARTLY DONE (2026-12-09, branch `dev`).** Partly fixed. The phone player sheet is a Radix Dialog (modal, initial focus, focus trap, Escape, focus returns to the mini player). E2E: `a11y.e2e.spec.ts` phone layout. Not done: `PostsViewer` still has its own dialog markup.
- **Severity / Area / Effort:** Medium / F / M
- **Evidence:** `src/app/_components/GlobalPlaybackControls.tsx:356-359`: `<div role="dialog" aria-label="Player" …>`, rendered conditionally. It has no `aria-modal`, no initial focus, no focus trap, no Escape handling and no focus return. `src/components/posts/PostsViewer.tsx:208` has the same gaps.
- **Problem:** On phones, keyboard and switch users land behind the sheet, and the background content stays in the tab order.
- **Fix:** build both on the existing Radix `Dialog` (`src/components/ui/dialog.tsx`) as a full-screen variant with a visually hidden `DialogTitle`.
- **Acceptance criteria:** at 390 px wide, an e2e test opens the sheet: `document.activeElement` is inside it, Tab cycles inside it, and Escape closes it with focus returning to "Open player". Axe stays at 0 violations.
- **Depends on / conflicts with:** ARCH-01 (W3-P1 owns `GlobalPlaybackControls`). PostsViewer belongs to W3-P3.
- **Files likely touched:** `GlobalPlaybackControls.tsx` (or the split `PlayerSheet.tsx`), `src/components/posts/PostsViewer.tsx`

### ✅ [PERF-01] `currentTime` updates re-render large components on every `timeupdate`
- **Status: PARTLY DONE (2026-12-09, branch `dev`).** Partly fixed. The comment composer, onboarding form and media-session hook no longer re-render on each `timeupdate`. Not done: `MiniPlayer`, `WaveformTrackItem` and `TrackDetailHero` still subscribe to `currentTime`; the embed player needs it; no Profiler measurement.
- **Severity / Area / Effort:** Medium / E / M
- **Evidence:** `player.tsx:552` writes `currentTime` on every `timeupdate` (about 4 per second). These subscribers re-render far more than they need to:
  - `src/app/_components/CommentsSection.tsx:99-104`: the Composer selects `currentTime` unconditionally. Every composer re-renders while *any* track plays, but it only needs `isCurrent`; `submit` already reads `getState()`.
  - `src/components/auth/OnboardingForm.tsx:47`: `usePlayerStore()` subscribes to the whole store, but only `playContext` is used (`:178`).
  - `src/app/embed/EmbedPlayer.tsx:13`: `usePlayerStore()` with no selector.
  - `player.tsx:711-723` (`useMediaSession`): selects `currentTime`, which re-renders `PlayerController`. The effect only needs `Math.floor(currentTime/5)`.
  - `GlobalPlaybackControls.tsx:330-334` (`MiniPlayer`): `currentTime` re-renders the whole mini player, which stays mounted on desktop (`sm:hidden`).
  - `WaveformTrackItem.tsx:60-62` and `TrackDetailHero.tsx:40-42`: a row- or hero-level subscription re-renders LikeButton, RepostButton, TrackMenu and markers.
- **Fix:**
  - Composer: `usePlayerStore(s => s.currentTrack?.id === track.id)`.
  - Onboarding: `usePlayerStore.getState().playContext(...)` in the handler.
  - Embed: `useShallow`.
  - MediaSession: `usePlayerStore(s => Math.floor(s.currentTime / 5))`.
  - MiniPlayer: a `<MiniProgress>` child that owns the subscription.
  - Rows and hero: a `<TrackWaveform trackId>` wrapper that owns the `currentTime` subscription and renders `WaveformVisualizer`.
- **Acceptance criteria:** React Profiler (dev) during 10 s of playback on a track page with comments: `CommentsSection`, `TrackDetailHero` (outside the waveform) and `PlayerController` commit ≤ 2 times, versus about 40 now.
- **Depends on / conflicts with:** ARCH-01 (same package W3-P1). `CommentsSection` is owned by W3-P3, so the Composer change is in W3-P3's prompt.
- **Files likely touched:**
  - `player.tsx`
  - `GlobalPlaybackControls.tsx`
  - `OnboardingForm.tsx`
  - `EmbedPlayer.tsx`
  - `WaveformTrackItem.tsx`
  - `TrackDetailHero.tsx`
  - `CommentsSection.tsx` (W3-P3)

### ✅ [PERF-02] Whole-store `useUploadBatch()` subscriptions re-render every row on every progress percent
- **Status: PARTLY DONE (2026-12-09, branch `dev`).** Partly fixed. Rows (`ItemStatus`, release and single-track stages) select single actions instead of the whole store. Not done: the list-level components (`ReleaseStage` list, `UploadApp`, `TrackEditor`) still read `items`, and no Profiler measurement.
- **Severity / Area / Effort:** Medium / E / S
- **Evidence:**
  - `src/store/uploadBatch.ts:114-115` patches `items` on each XHR progress event (a new array each time, `:85`).
  - Destructuring the whole store at: `ReleaseStage.tsx:33,81`, `ItemStatus.tsx:21`, `SingleTrackStage.tsx:44`, `UploadApp.tsx:24` and `editor/TrackEditor.tsx:30`.
- **Problem:** Each upload causes about 100 re-renders of every row, including the full `TrackFieldsEditor`. Typing lags while files upload.
- **Fix:**
  - Select actions individually (`useUploadBatch(s => s.remove)`).
  - Per-item components select `s.items.find(i => i.id === id)`.
  - Lists select ids with `useShallow`.
- **Acceptance criteria:** Profiler while uploading 3 files: `TrackFieldsEditor` does not commit on progress ticks.
- **Depends on / conflicts with:** BUG-08, BUG-09 (same package).
- **Files likely touched:**
  - `src/store/uploadBatch.ts`
  - `src/components/upload/{ReleaseStage,ItemStatus,SingleTrackStage,UploadApp}.tsx`
  - `src/components/editor/TrackEditor.tsx`

### ✅ [PERF-03] `generateMetadata` and the page run the same tRPC procedures twice
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. `loadTrack` and the profile lookup are wrapped in React `cache()` with primitive arguments. Not measured with a Prisma query log.
- **Severity / Area / Effort:** Medium / D / S
- **Evidence:**
  - `src/app/(player)/[username]/[trackSlug]/TrackPage.tsx:32-37`: `loadTrack` calls `api.tracks.byPermalink`. It is called from `trackMetadata` and again from `TrackPage` (`:106`).
  - `ProfileShell.tsx:31` and `:45` both call `api.profiles.byUsername`.
  - The RSC caller does not memoise: `node_modules/@trpc/react-query/dist/rsc.mjs:40` runs the procedure on every call.
- **Problem:** Every track route (9 routes) and profile route (10 routes) runs its main query set twice: username resolution, the large track select, the follow lookup and the creator query.
- **Fix:** wrap the loaders in React `cache()`, for example `const loadTrack = cache(async (u: string, s: string, secret?: string) => api.tracks.byPermalink({...}))`, with primitive arguments so the cache key matches. Do the same for `byUsername`. The pattern is in `node_modules/next/dist/docs/01-app/02-guides/caching-without-cache-components.md` § "Deduplicating requests".
- **Acceptance criteria:** with Prisma `log: ["query"]`, one render of a track permalink logs the `byPermalink` query set once.
- **Depends on / conflicts with:** PERF-05 (same package).
- **Files likely touched:** `TrackPage.tsx`, `ProfileShell.tsx`

### ✅ [PERF-04] Home and landing fetch in sequential stages that could run in parallel
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. The public, personal and visitor-only groups of `HomeFeed` start together; only the per-genre trending rows run in a second stage. Not measured with the timing middleware.
- **Severity / Area / Effort:** Medium / D / S
- **Evidence:** `src/app/_components/HomeFeed.tsx:26-47`. The page awaits, one after another:
  1. `getSessionUser()`
  2. 4 public queries
  3. 5 personal queries
  4. genre rows
  5. (visitors) `discover.genres()`
  6. (visitors) `profiles.suggestions()`
- **Problem:** Signed-in users wait 3–4 round-trip stages and visitors 4, when the independent groups could run together.
- **Fix:**
  - Start the public and personal groups in one `Promise.all`.
  - Chain only the trending-by-genre calls after `firstGenres()`.
  - Run `genres` and `suggestions` together.
- **Acceptance criteria:** with the timing middleware, a visitor render shows 1 DB stage after the session, and a signed-in render at most 2.
- **Depends on / conflicts with:** PERF-05.
- **Files likely touched:** `src/app/_components/HomeFeed.tsx`

### ✅ [PERF-05] Every request repeats user-row and session lookups; one is never used
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. The layout no longer calls `getSession` (and the `initialUserId` prop chain is gone); `enforceUserIsAuthed` reads status, plan and emailVerified once and `accountProcedure`/`adminProcedure` reuse that row. Not done: `ensureAdminRole` still does its own read.
- **Severity / Area / Effort:** Medium / D+E / S
- **Evidence:**
  - `src/app/(player)/layout.tsx:16-20` calls `auth.api.getSession` only to pass `initialUserId` to `PlayerControllerWrapper`. `PlayerController` ignores it (`player.tsx:854`, `userId: _userId`).
  - `src/server/session-user.ts:30` runs `findUnique`, then `ensureAdminRole` runs another `findUnique` on the same row (`accounts/admin-role.ts:15`).
  - `src/server/api/trpc.ts:127` (`enforceUserIsAuthed`) reads `status` on every protected call. `accountProcedure` (`:169`) and `adminProcedure` (`:176`) read it again.
  - The signed-in Home makes about 5 protected calls, so about 5–10 `user` reads per render.
- **Fix:**
  - Delete the `getSession` call and the `userId` prop chain.
  - Pass the loaded `{email, emailVerified, role}` into `ensureAdminRole`.
  - In `createTRPCContext`, memoise `accountRow = lazy(() => db.user.findUnique({select:{status,plan,emailVerified}}))`, and use it in all three middlewares.
- **Acceptance criteria:** a signed-in `/discover` render logs ≤ 1 `SELECT … FROM "user"` for status, plus `getSessionUser`'s.
- **Depends on / conflicts with:** SEC-01 (`trpc.ts`, Wave 1).
- **Files likely touched:**
  - `src/app/(player)/layout.tsx`
  - `src/components/PlayerControllerWrapper.tsx`
  - `src/server/session-user.ts`
  - `src/server/modules/accounts/admin-role.ts`
  - `src/server/api/trpc.ts`

### ✅ [DB-06] The feed and the "posts" sidebar read every activity of every followed account
- **Status: DONE (2026-12-09, branch `dev`).** Partly fixed. The feed and the posts `groupBy` only look back 90 days (`FEED_WINDOW_DAYS`), so older activity is no longer listed. Not done: the per-followed-account lateral top-N and the `DISTINCT ON` for `collectionTrack` in `posts.ts`; no `EXPLAIN ANALYZE` with 1,000 followings.
- **Severity / Area / Effort:** Medium / C / M
- **Evidence:**
  - `src/server/modules/feed/index.ts:41-53` runs `activity.findMany` where `actor.followers.some(...)`, `orderBy createdAt desc`, `take 60`. `newFeedCount` (`:101-108`) is polled every 60 s.
  - `src/server/modules/feed/posts.ts:39`: `activity.groupBy({ by: ["actorId"] })` with no time bound, then a per-artist `findMany` (`:44-58`).
  - `posts.ts:73-77`: `collectionTrack.findMany({ where: { collectionId: { in } } })` with no `take`.
- **Problem:** `activity` only has an `(actorId, createdAt)` index. The plan semi-joins all followed accounts, fetches all their activities and sorts them. For 2,000 followings at 50 posts each, that is about 100k rows per feed page and per poll.
- **Fix:**
  - Bound the window (`createdAt >= now − 90 days`) in the feed, `newFeedCount` and the `groupBy`.
  - Better: a lateral top-N per followed account (SQL in section 5).
  - For `posts.ts:73`, use `DISTINCT ON ("collectionId") … ORDER BY "collectionId", position`.
- **Acceptance criteria:** `EXPLAIN ANALYZE` of the feed for a seeded user following 1,000 accounts reads ≤ 60 × followings rows, with no full sort of all activities. The feed tests pass.
- **Depends on / conflicts with:** BUG-02 (Wave 1 fixes the cursor first).
- **Files likely touched:** `src/server/modules/feed/index.ts`, `src/server/modules/feed/posts.ts`

### ✅ [DB-07] The conversation list loads every message of up to 200 conversations every 30 s
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. The list reads the newest message per conversation with a lateral query on the `(conversationId, createdAt)` index. Test: `messages.test.ts` passes unchanged; the row count was not measured.
- **Severity / Area / Effort:** Medium / C / M
- **Evidence:**
  - `src/server/modules/messages/index.ts:139-153`: `conversationMember.findMany({ take: LIST_LIMIT*2, select: { conversation: { select: { messages: { orderBy: …, take: 1 } } } } })`.
  - Prisma applies a nested per-parent `take` in memory (same runtime path as DB-03).
  - `ConversationList.tsx:15` polls it every 30 s.
- **Problem:** Each poll reads the full message history, bodies included, of every listed conversation.
- **Fix:** a lateral query on `message_conversationId_createdAt_idx`:
  ```sql
  SELECT c.id AS "conversationId", m.* FROM unnest($1::text[]) c(id)
  CROSS JOIN LATERAL (SELECT id,"senderId",left(body,140) body,"createdAt","removedAt" FROM message
    WHERE "conversationId" = c.id ORDER BY "createdAt" DESC, id DESC LIMIT 1) m;
  ```
  Alternatively, denormalise `lastMessageId` on `conversation`, written in `sendMessage`.
- **Acceptance criteria:** with 2 conversations of 1,000 messages each, the query log shows ≤ 2 message rows read for the list. `tests/integration/messages.test.ts` passes.
- **Depends on / conflicts with:** none.
- **Files likely touched:** `src/server/modules/messages/index.ts`

### ✅ [DB-08] Likes pages and the library re-read everything before the offset (quadratic)
- **Status: PARTLY DONE (2026-12-09, branch `dev`).** Partly fixed. `likesPage` reads only ids and times for the rows up to the offset and loads full rows for the page itself (offset cursor format unchanged). Not done: `libraryCollections` still loads full rows up to the offset; no keyset cursor; query counts not measured.
- **Severity / Area / Effort:** Medium / C / M
- **Evidence:**
  - `src/server/modules/profiles/lists.ts:117-132`: `const take = offset + PROFILE_PAGE_SIZE + 1` on both `trackLike.findMany` and `collectionLike.findMany` with full DTO selects, merged and sliced in memory.
  - `src/server/modules/library/index.ts:21-28` does the same.
- **Problem:** Page 25 loads about 520 tracks and 520 collections, with all nested relations, to show 20.
- **Fix:** a keyset cursor on `(createdAt, id)` across both like tables that fetches only ids and kinds (SQL in section 5), then hydrates 20. Keep the opaque string cursor format the UI already uses.
- **Acceptance criteria:** query log for page 10: ≤ 21 + 21 like rows and ≤ 20 hydrated items. Existing profile and library tests pass.
- **Depends on / conflicts with:** DB-03 (same package, `library/index.ts`).
- **Files likely touched:** `src/server/modules/profiles/lists.ts`, `src/server/modules/library/index.ts`

### ✅ [DB-09] Search tolerates typos only in short titles
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. Word similarity (`q <% title`, threshold 0.4 per query) for tracks, collections and usernames. Test: `search.test.ts`. Not checked: `EXPLAIN` still using the trigram index.
- **Severity / Area / Effort:** Medium / C / S
- **Evidence:** `src/server/modules/search/index.ts:61` (`t."title" % ${q}`), `:103` (collections) and `:86` (`u."name" % ${q}`). Usernames are only prefix-matched with `ILIKE`.
- **Problem:** `%` compares the trigrams of the whole title. "midnigth" against "Midnight City (Extended Mix)" falls below 0.3, so typos only match short titles, and usernames get no typo tolerance even though `user_username_trgm_idx` exists.
- **Fix:**
  - Use word similarity (supported by `gin_trgm_ops`): filter with `${q} <% t."title"` and rank with `word_similarity(${q}, t."title")`.
  - Add `OR ${q} <% u."username"` for people.
- **Acceptance criteria:** new cases in `search.test.ts`: "midnigth" finds "Midnight City (Extended Mix)", and "demmo" finds `@demo`. `EXPLAIN` still shows the trigram index.
- **Depends on / conflicts with:** DB-04 (same package).
- **Files likely touched:** `src/server/modules/search/index.ts`, `tests/integration/search.test.ts`

### ✅ [DB-10] `notify`/`unnotify` scan all of a recipient's notifications inside the engagement transaction
- **Status: DONE (2026-12-09, branch `dev`).** Already done with DB-02: `notification (recipientId, actorId, type)` index in migration `4_fk_and_hot_indexes`. Not verified with `EXPLAIN ANALYZE` on 50k rows.
- **Severity / Area / Effort:** Medium / C / S
- **Evidence:**
  - `src/server/modules/notifications/index.ts:54-55`: `tx.notification.findFirst({ where: { recipientId, actorId, type, ...targetWhere } })`.
  - `:81-82`: `deleteMany` with the same shape.
  - Both run inside the like, repost and follow transactions. Only the `(recipientId, …)` indexes exist (`schema.prisma:810-812`).
- **Problem:** For a popular creator with 100k notifications, every like or unlike reads all of them by recipient while holding the engagement transaction's locks.
- **Fix:** `@@index([recipientId, actorId, type])` (in the DB-02 migration).
- **Acceptance criteria:** `EXPLAIN ANALYZE` of the `findFirst` for a recipient with 50k rows shows an Index Scan on the new index.
- **Depends on / conflicts with:** DB-02 (same migration).
- **Files likely touched:** `prisma/schema.prisma`, the migration

### ✅ [DB-11] The page-view heartbeat updates an indexed column every 20 s, so the updates are never HOT
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. Migration `5_page_view_hot_updates` drops `page_view (lastSeenAt)` and sets `fillfactor = 80`; `onlineNow` narrows by `startedAt` first (views older than 32 min no longer count as online). Not measured: the HOT-update ratio under load.
- **Severity / Area / Effort:** Medium / C / S
- **Evidence:**
  - `src/server/modules/analytics/index.ts:45-47` updates `lastSeenAt` on each heartbeat (`components/VisitTracker.tsx`, 20 s).
  - `schema.prisma:965` has `@@index([lastSeenAt])`.
- **Problem:** Changing an indexed column rules out HOT updates. Each heartbeat writes a new tuple and an entry in all four `page_view` indexes, which adds bloat and autovacuum work on Neon.
- **Fix:**
  - Drop `@@index([lastSeenAt])`.
  - `onlineNow` filters `startedAt >= now() - interval '35 min'` (uses `(startedAt)`), then `lastSeenAt` in memory or in the WHERE clause.
  - Optionally set `fillfactor = 80` on `page_view`.
- **Acceptance criteria:** `pg_stat_user_tables.n_tup_hot_upd / n_tup_upd` for `page_view` is above 0.9 after a load test. `admin-tools.test.ts` "online now" passes.
- **Depends on / conflicts with:** DB-02 (same migration).
- **Files likely touched:** `prisma/schema.prisma`, the migration, `src/server/modules/analytics/index.ts`

### ✅ [DB-12] New & Hot ranks an arbitrary 500 tracks
- **Status: DONE (2026-12-09, branch `dev`).** Fixed. New & Hot is scored and limited in SQL (same formula as before). Test: `p2.test.ts` (601 tracks, best one has the lowest sort position).
- **Severity / Area / Effort:** Medium / C / S
- **Evidence:** `src/server/modules/charts/index.ts:60-64`: `track.findMany({ where: {…publishedAt >= 30d}, select: {...}, take: 500 })` with **no `orderBy`**. Scoring then happens in JavaScript.
- **Problem:** With more than 500 tracks published in 30 days, the chart is computed from whichever 500 rows the plan returns, so genuinely hot tracks can be missing. The result is cached for 10 minutes.
- **Fix:** score and limit in SQL:
  ```sql
  ORDER BY "playCount" / GREATEST(1, EXTRACT(EPOCH FROM ($now - "publishedAt"))/86400) * (1 + (30 - LEAST(30, EXTRACT(EPOCH FROM ($now - "publishedAt"))/86400))/30) DESC LIMIT 100
  ```
  This keeps the same formula as the JavaScript code; copy it exactly from `:65-75`.
- **Acceptance criteria:** integration test with 600 seeded tracks where the best scorer has the highest id: it ranks first.
- **Depends on / conflicts with:** CACHE-02 (same package, `charts/index.ts`).
- **Files likely touched:** `src/server/modules/charts/index.ts`, `tests/integration/discover.test.ts`

### ✅ [CACHE-02] Viewer-independent public data is recomputed on every request or cached per instance
- **Status: PARTLY DONE (2026-12-09, branch `dev`).** New `src/server/cache.ts`: `sharedCache` (`unstable_cache` with tags, a `keep` predicate so empty charts are not stored, and a plain-compute fallback outside Next), `cacheTag`, `invalidate`, `invalidatePublic`. Cached: chart ranked ids (600 s), `discover.genres` (300 s) and the `/tags/[tag]` match ids (300 s; rows are re-read with visibility re-checked, and `likedByMe` is added outside the cache). Tag and discover entries are invalidated from `publishTrack`, `publishCollection`, `updateTrack`, `deleteTrack`, `updateCollection` and `deleteCollection` (old and new tags and genre). Not done: caching `discover.tracks`/`newReleases`/`profiles.suggestions` for visitors, embed rows, profile and track permalink cores, taste profile, invalidation from moderation (`removeContent`/`suspendUser`; tag pages re-check visibility on every read, so only the genre counts stay up to 5 minutes stale). Not measured: the acceptance criterion "two `/charts` requests produce one aggregate query across instances" was not checked against a query log or on Vercel; only the fallback path is covered by tests (`src/server/cache.test.ts`, the integration suite and the discovery e2e).
- **Severity / Area / Effort:** Medium / D / M
- **Evidence:**
  - Charts: an in-memory `Map` (`charts/index.ts:8-18`, documented as a per-instance limitation).
  - `/tags/[tag]` runs `discover.byTag` per request (`tags/[tag]/page.tsx:25`).
  - The landing page's `discover.genres` is a `groupBy` over all public tracks (`routers/discover.ts:41-47`), plus `tracks` and `newReleases`.
  - Embeds query per request.
  - The whole app is dynamic because of `getSessionUser()` in `app/layout.tsx` (expected).
- **Problem:** Crawler, embed and visitor traffic hits Postgres on every request, and each lambda warms its own chart cache.
- **Fix:** with `cacheComponents` off, use `unstable_cache` (documented in `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/unstable_cache.md`) **only for the `viewerId === null` paths**:
  - Return ids or plain DTOs and hydrate `likedByMe` outside the cache, as `charts.hydrate` already does.
  - Invalidate with `revalidateTag(tag, "max")` (`revalidateTag.md`). It works in Route Handlers, which is where tRPC mutations run.
  - Do **not** use `updateTag` (Server Actions only, `updateTag.md:12`).
  - `unstable_cache` stores empty results too: throw on an empty result inside and catch outside to keep "empty charts are not cached".
  - Tags and TTLs are in section 4.
- **Acceptance criteria:**
  - Two requests to `/charts` within the TTL produce one aggregate query (query log), even across instances on Vercel.
  - After `tracks.update` changes the tags, `/tags/<tag>` reflects it on the next request.
  - Signed-in responses still show `likedByMe` correctly.
- **Depends on / conflicts with:** DB-12, BUG-10 (same package). Invalidation calls go into mutation modules owned by other Wave 2 packages, so put them in one helper, `src/server/cache-tags.ts`, and add the calls at the end of this package or in Wave 3 (see the W2-P6 prompt).
- **Files likely touched:**
  - `src/server/modules/charts/index.ts`
  - `src/server/api/routers/discover.ts`
  - `src/server/modules/tracks/tags.ts`
  - new `src/server/cache-tags.ts`
  - the invalidation call sites listed in section 4

### ✅ [ARCH-01] `src/store/player.tsx` (891 LOC) is a god module
- **Status: PARTLY DONE (2026-12-09, branch `dev`).** Partly done. MediaSession and the keyboard shortcuts moved to `src/features/player/{mediaSession,shortcuts}.ts` (re-exported from `store/player.tsx`, which is now 771 lines). Not done: persistence, audio events, play reporting and autoplay still live in `player.tsx`, because they share module-level mutable state; no store tests against the new files.
- **Severity / Area / Effort:** Medium / E / L
- **Evidence:** one file holds:
  - state types (`:22-87`)
  - the audio singleton and MIME checks (`:89-136`)
  - play reporting and beacons with module-level mutable state (`:138-189`)
  - autoplay (`:199-216`)
  - the zustand store (`:241-467`)
  - persistence (`:472-530`)
  - audio events and the BroadcastChannel (`:536-707`)
  - MediaSession (`:710-771`)
  - shortcuts (`:773-851`)
  - `PlayerController` (`:854-891`)
- **Problem:** The most bug-prone client code (BUG-01/04/05/11) cannot be unit-tested piece by piece. Its module-level variables are shared across concerns.
- **Fix:** split as in section 3. Keep `src/store/player.tsx` as a re-export barrel so the ~25 importers do not change.
- **Acceptance criteria:**
  - No new file over 250 LOC.
  - `pnpm check-types`, lint, unit and e2e (`listening.e2e.spec.ts`) pass.
  - Store tests from BUG-01/04/05 run against `features/player/*` directly.
- **Depends on / conflicts with:** BUG-01, 04, 05 and 11 first (Wave 1). A11Y-01/02/03 and PERF-01 in the same package.
- **Files likely touched:** `src/store/player.tsx`, new `src/features/player/*`, `GlobalPlaybackControls.tsx` (split)

### ✅ [ARCH-02] Routers contain business logic, and one profile update is not atomic
- **Status: PARTLY DONE (2026-12-09, branch `dev`).** Fixed the bug: `account.updateProfile` now changes the username inside its transaction (`changeUsernameIn`), so a later failure rolls it back. Test: `accounts.test.ts`. Not done: moving router logic into modules, the shared `resolvePermalink`, `upload.ts` still imports `db`, and `plans`/`admin` still create notifications directly.
- **Severity / Area / Effort:** Medium / E / L
- **Evidence:**
  - Prisma calls per router: upload 16, account 9, profiles 7, tracks 6, plans 5, discover 4, collections 4. All others have 0, as REFACTOR decision #8 intends.
  - `routers/upload.ts` imports the `db` singleton (`:12`) instead of `ctx.db`, and runs S3 commands and a 3-write transaction.
  - `routers/tracks.ts:38-188` (`byPermalink`): slug and redirect resolution, follow lookup, creator query and a ~45-field mapping.
  - `routers/collections.ts:97-108` repeats the redirect block.
  - `routers/profiles.ts:128-129` re-implements `isBlockedEitherWay`.
  - **Bug:** `routers/account.ts:96-97`. `updateProfile` calls `changeUsername` *before and outside* the `$transaction`, so a later failure leaves the username changed (with its redirect row) but the other fields not.
  - `plans.ts:22-35` and `trust/admin.ts:97,148` create `notification` rows directly, bypassing `modules/notifications` (preferences, blocks).
- **Fix:**
  - Move the logic to `modules/media/uploads.ts`, `modules/tracks/page.ts`, `modules/collections/page.ts`, `modules/profiles/relationship.ts`, `modules/accounts/profile.ts` (username change inside the transaction; `changeUsername` must accept a `tx`) and `modules/plans/change.ts`.
  - Add a shared `resolvePermalink(kind)`.
  - Routers keep zod input, rate limiting and one module call.
- **Acceptance criteria:**
  - Grep: routers contain no `ctx.db.<model>.` calls except trivial reads, and no `import { db }`.
  - New integration test: `updateProfile` with a valid new username and an invalid second field (for example, a link that fails validation inside the transaction) leaves the username unchanged.
  - All integration tests pass.
- **Depends on / conflicts with:** Wave 1 packages touching `upload.ts`/`tracks.ts` (SEC-06/07, CACHE-01) must merge first.
- **Files likely touched:**
  - `src/server/api/routers/{upload,tracks,collections,profiles,account,plans}.ts`
  - new modules as listed

### ✅ [ARCH-03] The optimistic like/repost toggle is copied five times and the copies disagree (stale player-bar heart)
- **Status: PARTLY DONE (2026-12-09, branch `dev`).** Track likes share one store (`store/engagement.ts`): the player bar, the sheet and the track page agree. E2E: `likes.e2e.spec.ts`. Not done: a generic `useOptimisticToggle`, and the repost, collection-like, comment-like and `PostsViewer` copies (including their missing no-op guard).
- **Severity / Area / Effort:** Medium / E+A / M
- **Evidence:**
  - Copies:
    - `hooks/useTrackLike.ts:16-55`
    - `RepostButton.tsx:27-55`
    - `collection/CollectionLikeButton.tsx:15-27`
    - `posts/PostsViewer.tsx:36-55`
    - `CommentsSection.tsx:58-81`
  - `PostsViewer.tsx:44` and `CommentsSection.tsx:69` use `count + (liked ? 1 : -1)` without the no-op guard (`useTrackLike.ts:33`).
  - `RepostButton` and `CollectionLikeButton` do not re-sync when props change.
  - State is per instance: `GlobalPlaybackControls.tsx:35-44` seeds from the `PlayerTrack` snapshot taken when the track was queued. After a like in the bar, skipping away and back shows the heart as unliked, and the page's `LikeButton` disagrees.
- **Fix:**
  - One `src/hooks/useOptimisticToggle.ts` that takes initial, mutate and authReason, with rollback, the no-op guard and `isPending`.
  - A small zustand `engagementStore` keyed by `"track:<id>"`, holding `{liked, count}` and seeded by DTOs, that every button reads. The player bar then stays in sync.
- **Acceptance criteria:** e2e: like in the bar, `nextTrack()`, `previousTrack()`: `aria-pressed=true`. The track-page heart flips at the same time. Existing like tests pass.
- **Depends on / conflicts with:** owns `CommentsSection.tsx` (the CommentsSection split from section 3 is in this package) and `PostsViewer.tsx`.
- **Files likely touched:**
  - `src/hooks/useTrackLike.ts`
  - new `src/hooks/useOptimisticToggle.ts` and `src/store/engagement.ts`
  - `src/app/_components/{RepostButton,LikeButton,CommentsSection}.tsx`
  - `collection/CollectionLikeButton.tsx`
  - `src/components/posts/PostsViewer.tsx`
  - new `src/components/comments/*`

### ✅ [ARCH-04] Code that every page ships but rarely uses is not lazy-loaded
- **Status: DONE (2026-12-09, branch `dev`).** `PostsViewer` and `AuthDialog` load through `next/dynamic` (in `LazyDialogs`); `ReleaseStage` (dnd-kit) loads dynamically in `UploadApp`. Not verified: chunk analysis of `next build`, Lighthouse.
- **Severity / Area / Effort:** Medium / E / S
- **Evidence:**
  - `next/dynamic` is used only in `components/player/LazyDialogs.tsx:6`.
  - `(player)/layout.tsx:7` statically imports `PostsViewer` (270 LOC, date-fns, its own audio engine). It renders `null` unless opened.
  - `AuthDialog` pulls in `AuthForm` eagerly.
  - `upload/UploadApp.tsx:16` imports `ReleaseStage` (dnd-kit) statically but renders it only with more than one file (`:106`).
- **Fix:**
  - Use `dynamic(() => import(...), { ssr: false })` for `PostsViewer` and `AuthDialog`, in `LazyDialogs` or a sibling.
  - Load `ReleaseStage` with `dynamic` inside UploadApp (owned by W3-P4).
- **Acceptance criteria:** `next build` output and `.next/static` chunk analysis show `@dnd-kit/sortable` absent from the `/upload` first-load JS and `PostsViewer` absent from shared chunks. Lighthouse TBT on the track page does not regress.
- **Depends on / conflicts with:** PERF-05 also edits `(player)/layout.tsx` (Wave 2, earlier).
- **Files likely touched:** `src/app/(player)/layout.tsx`, `src/components/player/LazyDialogs.tsx`

### 🟢 Low / nice-to-have

### ✅ [SEC-10] Playlist edits are not rate-limited (`playlistEditPerMinute` is defined but unused)
- **Status: DONE. `playlistEditPerMinute` (120/min) guards createPlaylist, addTracks, removeTrack and reorder; a user holds at most 1,000 playlists. Test: `editing.test.ts` (121st edit is RATE_LIMITED). (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / B / S
- **Evidence:**
  - `src/server/modules/rate-limit/index.ts:21` defines it.
  - Grep finds no other use.
  - `collections.createPlaylist/addTracks/removeTrack/reorder` (`routers/collections.ts:185-199`) are unlimited.
  - Each new public playlist sends `PLAYLIST_ADD` (`collections/edit.ts:133-137`).
- **Problem:** A script can create unlimited playlists and a notification row for the creator per playlist.
- **Fix:** call `enforceRateLimit(db, "playlist-edit", userId, RATE_LIMITS.playlistEditPerMinute)` in all four procedures, and cap playlists per user at 1,000.
- **Acceptance criteria:** the 121st `addTracks` call in a minute fails with `appCode RATE_LIMITED`.
- **Files likely touched:** `src/server/api/routers/collections.ts` (or the module after ARCH-02), `tests/integration/editing.test.ts`

### ✅ [SEC-11] Notifications keep the titles and links of content that later became hidden, and of suspended actors
- **Status: DONE. `shownTo(recipientId)` in `notifications/read.ts` drops notifications whose actor is not ACTIVE or whose track/collection is no longer accessible to the recipient; used by the list, the unread count, the digest and instant emails. Test: `social.test.ts`. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / B / S
- **Evidence:** `src/server/modules/notifications/read.ts:18-28` (select), `:47-51` (`targetOf`) and `:80-85` re-check neither the target's visibility nor `actor.status`. The digest email (`notifications/email.ts`) does the same.
- **Problem:** A NEW_RELEASE notification for an album later REMOVED by moderation, or a mention on a track later made private, keeps showing the title and permalink in the bell, on the page and in digests.
- **Fix:** at read time, blank the target when `accessibleTrackWhere(recipientId)` / `accessibleCollectionWhere(recipientId)` fails, and drop the notification when the actor is not ACTIVE.
- **Acceptance criteria:** integration test: an admin removes an album and the follower's `notifications.list` no longer contains its title.
- **Files likely touched:** `src/server/modules/notifications/read.ts`, `src/server/modules/notifications/email.ts`

### ✅ [SEC-12] The moderation audit trail is incomplete and can be deleted
- **Status: DONE. Migration `6_audit_trail_keeps_rows` (`adminId` nullable, `SET NULL`). Suspend/unsuspend/verify/plan write their audit row in the same transaction; reserved-name add/block/allow/remove are audited (`RESERVED_*`, target id `reserved:<name>`). Not done: audit rows for dismiss/remove/restore are still written right after the action, not inside one transaction. Tests: `admin-tools.test.ts`. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / B / M
- **Evidence:**
  - `prisma/schema.prisma:891-892`: `adminId String`, `admin User @relation(…, onDelete: Cascade)`. Deleting an admin's account (purge after 30 days) cascades away their `ModerationAction` rows.
  - `src/server/modules/trust/admin.ts` writes `audit()` after the action and outside its transaction (`:106-150`, `:177-196`, `:222-232`).
  - `routers/admin.ts:39-44`: `setReservedBlocked` and `removeReservedName` write no audit row (PRD AD-4).
- **Fix:**
  - Make `adminId` nullable with `onDelete: SetNull`.
  - Write `audit` inside the same `$transaction`.
  - Pass `ctx.adminId` to the reserved-name actions and audit them.
- **Acceptance criteria:** integration test: a deleted admin's actions remain after `purgeDeletedAccounts` + 31 days, with `adminId = null`. Reserved-name changes create audit rows.
- **Files likely touched:**
  - `prisma/schema.prisma` + migration
  - `src/server/modules/trust/admin.ts`
  - `src/server/modules/reserved/*`
  - `src/server/api/routers/admin.ts`

### ✅ [SEC-13] Deleting an account needs no recent authentication; hardening headers are missing
- **Status: DONE. `deleteAccount` needs a session younger than 24 h (`REAUTH_REQUIRED`, mapped in `error-messages.ts`); `next.config.js` sends `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy` on every route (embeds included). Not tested: a session older than 24 h, and `curl -I`. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / B / S
- **Evidence:**
  - `src/server/api/routers/account.ts:140-155`: only the typed username is checked. `freshAge` is set (`auth.ts:134`) but never enforced.
  - `next.config.js:13-18` sets only `frame-ancestors` and `X-Frame-Options`. There is no `X-Content-Type-Options`, `Referrer-Policy` or `Permissions-Policy`.
  - Secret links (`/…/s-TOKEN`) rely on the browser's default referrer policy.
- **Fix:**
  - Require `ctx.session.session.createdAt > now − freshAge`, or a password check through `auth.api.verifyPassword` (Google-only users re-authenticate). Otherwise return `FORBIDDEN` with `appCode REAUTH_REQUIRED`.
  - Add `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `Permissions-Policy: camera=(), microphone=(), geolocation=()` to every route.
- **Acceptance criteria:**
  - A session older than 24 h gets FORBIDDEN on `deleteAccount`.
  - `curl -I /` shows the three headers. Embeds still work (the e2e embed test).
- **Files likely touched:** `src/server/api/routers/account.ts` (or `modules/accounts`), `next.config.js`, the settings Delete UI

### ✅ [BUG-11] A play is reported once the playhead passes 5 s, not after 5 s of actual listening
- **Status: DONE. A play is reported after `listenedMs >= 5 s` (real listening), not when the playhead passes 5 s. No store test. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / A / S
- **Evidence:** `src/store/player.tsx:563-566`: `audio.currentTime >= PLAY_REPORT_AFTER_SECONDS`. The intent, in the comment at `:138-140`, is that the listener "actually heard a few seconds". `listenedMs` is computed just above.
- **Problem:** Starting from a timed comment, a seek or a restored position counts a play after about 0 s of listening.
- **Fix:** `listenedMs >= PLAY_REPORT_AFTER_SECONDS * 1000`.
- **Acceptance criteria:** store test: a pending seek to 60 s and one `timeupdate` produce no `/play` fetch. After 5 s of ticks there is one.
- **Files likely touched:** `src/store/player.tsx` (W1-P2)

### ✅ [BUG-12] The default release date is the UTC day, not the user's local day
- **Status: DONE. `src/lib/datetime-local.ts` (`localDateInput`, `toLocalInput`) with a unit test; `ReleaseStage` uses the local day. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / A / S
- **Evidence:** `src/components/upload/ReleaseStage.tsx:86`: `useState(new Date().toISOString().slice(0, 10))`.
- **Fix:** build `YYYY-MM-DD` from `getFullYear/getMonth/getDate`, and put it in `src/lib/datetime-local.ts` (it also exists in `EditorFields.tsx:128`).
- **Acceptance criteria:** unit test with `TZ=America/Los_Angeles` at 20:00 local returns the local date.
- **Files likely touched:** `ReleaseStage.tsx`, new `src/lib/datetime-local.ts` (W3-P4)

### ✅ [BUG-13] Object URLs are never revoked
- **Status: DONE. `useObjectUrl` revokes object URLs for the upload stages; `ImageUploader` revokes the replaced preview. No spy test. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / A / S
- **Evidence:** `ReleaseStage.tsx:35` and `SingleTrackStage.tsx:46` call `useMemo(() => URL.createObjectURL(item.file), …)`. `ImageUploader.tsx:46` does the same.
- **Fix:** create the URL in a `useEffect` and revoke it in the cleanup. Revoke the previous image preview when it is replaced.
- **Acceptance criteria:** unit or e2e check: removing an item calls `URL.revokeObjectURL` (spy).
- **Files likely touched:** the three files (W3-P4; `ImageUploader` also in W3-P4)

### ✅ [BUG-14] Two concurrent `markUploadComplete` calls: the loser deletes the winner's waveform object
- **Status: DONE. On CONFLICT `markUploadComplete` no longer deletes the waveform object. No two-parallel-calls test (R2 is not mocked). (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / A / S
- **Evidence:**
  - `src/server/modules/tracks/analysis.ts:31-32`: the waveform key is deterministic (`waveforms/${userId}/${assetId}/v1/overview.json`).
  - `routers/upload.ts:332-339` PUTs it before the transaction, and the loser's `catch` (`:388-391`) deletes the same key.
- **Problem:** A double submit, for example a client retry after a network glitch, leaves the READY asset with a missing waveform (the waveform route returns an error).
- **Fix:** on conflict (`updated.count !== 1`), do not delete the object. Alternatively, put a random suffix in the waveform key.
- **Acceptance criteria:** integration test with two parallel `markUploadComplete` calls (mocked R2): one succeeds, one gets CONFLICT, and the mocked R2 got no Delete for the key.
- **Files likely touched:** `src/server/api/routers/upload.ts` (W1-P5)

### ✅ [CACHE-03] Client queries retry 3 times on 4xx tRPC errors
- **Status: DONE. The query client does not retry 400/401/403/404/429 and retries at most twice otherwise. No Playwright request-count check. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / D / S
- **Evidence:**
  - `src/trpc/query-client.ts:7-14` sets only `staleTime: 30_000`. The TanStack default is 3 retries on the client.
  - Call sites work around it one by one (`ThreadView.tsx:36`, `ComposeView.tsx:19`).
- **Fix:** default `retry: (n, e) => !(e instanceof TRPCClientError && [400,401,403,404,429].includes(e.data?.httpStatus ?? 0)) && n < 2`.
- **Acceptance criteria:** a NOT_FOUND query fires exactly 1 request (Playwright request count).
- **Files likely touched:** `src/trpc/query-client.ts`

### ✅ [CACHE-04] Some mutations leave dependent client queries stale
- **Status: DONE. The collection editor and the add-to-playlist dialog invalidate `collections.tracksOf`; a like invalidates `library.recentLikes`. No e2e for reorder-then-play. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / D / S
- **Evidence:**
  - `CollectionEditor` add, remove and reorder invalidate only `forEdit` (`editor/CollectionEditor.tsx:95-96,120`). `collections.tracksOf` (`useCollectionQueue.ts:15`, `staleTime 60s`) then plays the old order.
  - Likes do not invalidate `library.recentLikes` (`discover-sidebar/boxes.tsx:114`).
- **Fix:** add `utils.collections.tracksOf.invalidate({ collectionId })` in the editor's `onSuccess`, and `utils.library.recentLikes.invalidate()` in like success (inside the ARCH-03 hook).
- **Acceptance criteria:** e2e: reorder, then play the set: the queue order matches.
- **Files likely touched:** `src/components/editor/CollectionEditor.tsx`, `src/hooks/useTrackLike.ts` (via ARCH-03)

### ✅ [DB-13] Genre "popular" lists sort the whole genre on each call
- **Status: DONE (already in the earlier index migration): `@@index([genre, playCount(sort: Desc), id])`. No `EXPLAIN` was run. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / C / S
- **Evidence:** these filter by `genre` and `orderBy playCount desc`:
  - `tracks/related.ts:41-53` (every track page and autoplay)
  - `recommendations/index.ts:134-138`
  - `tracks/tags.ts:14-19`
  - `trendingTracks` (`recommendations/index.ts:66-71`)

  Only `@@index([genre])` exists.
- **Fix:** `@@index([genre, playCount(sort: Desc), id])` (in the DB-02 migration).
- **Acceptance criteria:** `EXPLAIN` of the related "similar" query shows an Index Scan + Limit and no Sort.
- **Files likely touched:** `prisma/schema.prisma`, the migration

### ✅ [DB-14] No pool size is set, and `suggest` repeats the block lookup 4 times
- **Status: DONE. Pool `max: 5`, `idleTimeoutMillis: 5000`; `suggest` computes the blocked set once and passes it to the four searches. Query log not inspected. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / C / S
- **Evidence:**
  - `src/server/prisma-client.ts:15-19`: `new PrismaPg({ connectionString, connectionTimeoutMillis: 10_000 })` with no `max` and no `idleTimeoutMillis`.
  - `search/index.ts:162-167` runs 4 searches, each calling `blockedEitherWay`.
- **Fix:**
  - Set `max: 5` and `idleTimeoutMillis: 5_000`, so connections against the Neon pooler are predictable under Vercel Fluid concurrency.
  - Compute the blocked set once in `suggest`.
- **Acceptance criteria:** the query log of `search.suggest` shows 1 `block` query.
- **Files likely touched:** `src/server/prisma-client.ts` (W2-P1), `src/server/modules/search/index.ts` (W2-P3)

### ✅ [A11Y-04] Waveform slider gaps, and animations that ignore reduced motion
- **Status: DONE. The waveform slider has `aria-valuetext`, integer `aria-valuenow`, Arrow/Page/Home/End keys and `preventDefault`; `globals.css` has a global `prefers-reduced-motion` rule and the pulses have `motion-reduce:animate-none`. No Playwright reduced-motion test. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / F / S
- **Evidence:**
  - `src/app/_components/WaveformVisualizer.tsx:174-189`: a fractional `aria-valuenow`, no `aria-valuetext`, only ArrowLeft/Right, no `preventDefault`.
  - `WaveformTrackItem.tsx:42`, `RelatedTracks.tsx:16` and `WaveformVisualizer.tsx:204` use `animate-pulse` without `motion-reduce:`.
  - `globals.css` has no `prefers-reduced-motion` rule; only `ui/skeleton.tsx:10` handles it.
- **Fix:**
  - `aria-valuetext` (mm:ss of mm:ss), Home/End/PageUp/PageDown, and `preventDefault`.
  - `motion-reduce:animate-none` on the animated elements, or a global reduced-motion rule in `globals.css`.
- **Acceptance criteria:** with Playwright `emulateMedia({ reducedMotion: "reduce" })`, the equaliser bars report `animation-name: none`. The keyboard test passes.
- **Files likely touched:** `WaveformVisualizer.tsx`, `src/styles/globals.css`, `WaveformTrackItem.tsx`, `RelatedTracks.tsx`

### ✅ [QUAL-01] Visibility SQL is hand-written in several places, against ADR 0002, and one filter has no exhaustive check
- **Status: DONE. `publishedTrackSql` / `publishedTrackCondition` in `modules/visibility`; search and `recount.ts` use them (recount now uses the application clock); the studio filter switch is exhaustive; `visibility.test.ts` fails when `'SCHEDULED'` appears in raw SQL outside `modules/visibility`. `publishing/fields.ts:115` is a Prisma filter and stays. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / F / S
- **Evidence:**
  - `src/server/modules/recount.ts:39` (uses DB `now()`, not the app clock)
  - `search/index.ts:58,102`
  - `studio/index.ts:26`
  - `publishing/fields.ts:115`
  - `studio/index.ts:29` has `default: return {}`, so an unknown filter returns all tracks.
- **Fix:**
  - Export `publicTrackSql(now)` and `accessibleTrackSql(viewerId, now)` (`Prisma.Sql`) from `modules/visibility`, and use them in search, previews (DB-05) and recount.
  - Replace the `default` with `const _exhaustive: never = filter`.
  - Add a unit test like `names.test.ts` that fails when `'SCHEDULED'` appears in `src/server/**` outside `modules/visibility`.
- **Acceptance criteria:** the new grep test passes. Search and studio tests pass.
- **Files likely touched:** `visibility/index.ts` (W2-P4 adds the fragment for DB-05), then `recount.ts`, `studio/index.ts` and `publishing/fields.ts` (W4-P2)

### ✅ [QUAL-02] CI gaps
- **Status: PARTLY DONE. New e2e: the cron endpoint runs with `CRON_SECRET` and is idempotent (the e2e server sets `CRON_SECRET=e2e-cron-secret`). Not done: `pnpm format:check` in CI (441 files are not Prettier-formatted, so enabling it needs one big formatting commit) and pinning `dependency-updates.yml` actions to SHAs (the SHAs could not be looked up from this session). (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / F / S
- **Evidence:** `.github/actions/verify/action.yml`:
  - Never runs `pnpm format:check`.
  - Nothing exercises `/api/cron/daily` with the right secret (only the 401 case, `tests/e2e/public.e2e.spec.ts:98-99`).
  - All actions are pinned to mutable tags (`actions/checkout@v7`, …), including in the job with `contents: write`.
- **Fix:**
  - Add `pnpm format:check`.
  - Add an e2e test that runs the cron with `CRON_SECRET=e2e` and checks it is idempotent.
  - Pin actions to commit SHAs in `dependency-updates.yml`.
- **Acceptance criteria:** CI runs `format:check`, and every `uses:` in `dependency-updates.yml` is a 40-character SHA.
- **Files likely touched:** `.github/actions/verify/action.yml`, `.github/workflows/dependency-updates.yml`, `tests/e2e/public.e2e.spec.ts`

### ✅ [OPS-05] The documented env-free build does not work
- **Status: DONE. `metadataBase` falls back to `http://localhost:3000`, the sitemap is `force-dynamic` with a CDN `Cache-Control`, and `SKIP_ENV_VALIDATION=1 DATABASE_URL=postgresql://x@127.0.0.1:1/x pnpm build` succeeds (checked). REFACTOR.md has the new command. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / F / S
- **Evidence:**
  - README and REFACTOR document `SKIP_ENV_VALIDATION=1 pnpm build # no real env needed to build`.
  - It fails at `src/app/layout.tsx:19` (`new URL(undefined)`).
  - With a URL it fails again at `/sitemap.xml`, which `revalidate = 3600` prerenders at build time and which needs a reachable DB (`src/app/sitemap.ts:14`).
- **Fix:**
  - `metadataBase: new URL(env.NEXT_PUBLIC_APP_URL ?? env.BETTER_AUTH_URL ?? "http://localhost:3000")`.
  - Make the sitemap dynamic at build: `export const dynamic = "force-dynamic"` plus a CDN `Cache-Control` header. Or catch DB errors at build and return `[]` with a short revalidate.
  - Update the README line.
- **Acceptance criteria:** `SKIP_ENV_VALIDATION=1 DATABASE_URL=postgresql://x@127.0.0.1:1/x pnpm build` succeeds.
- **Files likely touched:** `src/app/layout.tsx`, `src/app/sitemap.ts`, `README.md`

### ✅ [CLEAN-01] Unused dependencies, components and exports
- **Status: DONE. Removed the 12 unused `ui/*` files, 11 dependencies (`@neon/env`, `@hookform/resolvers`, `react-hook-form` and the unused Radix packages), the unreferenced exports listed and the dead `useUser` code. `visibility/accessibleCollectionWhere` stays (SEC-11 uses it). `AudioAnalysis.waveformVersion` was not dropped. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / E / S
- **Evidence:** grep for imports in `src`, `prisma`, `scripts` and `tests`.
  - **Dependencies with no import:**
    - `@neon/env`
    - `@hookform/resolvers`
  - **Dependencies used only by dead files:**
    - `react-hook-form`: only `ui/form.tsx`, which has 0 importers
    - `@radix-ui/react-checkbox`, `-radio-group`, `-scroll-area`, `-select`, `-separator`, `-toggle`, `-tooltip`: only their unused `ui/*` wrapper
    - `@radix-ui/react-label`: only `ui/label` and `ui/form`
  - **Unused shadcn files:** `ui/{alert,badge,card,checkbox,form,label,radio-group,scroll-area,select,separator,toggle,tooltip}.tsx`
  - **Unreferenced exports:**
    - `search/index.ts:35` `tagOfQuery`
    - `media/artwork-processing.ts:119,122`
    - `visibility/index.ts:54` `accessibleCollectionWhere` (keep it if SEC-11 uses it)
    - `tracks/dto.ts:12` `artworkAssetSelect`
    - `trust/reports.ts:8` `REPORT_REASONS` (`ReportDialog.tsx:14` keeps a copy: import it instead)
    - `trpc.ts:153` `optionalProcedure`
    - `lib/genres.ts:39`, `lib/artwork.ts:12`, `lib/track-fields.ts:34`
  - **Dead hook code:** `hooks/useUser.ts` `signIn`/`signUp`/`authError`/`clearError` have 0 callers.
  - **Unused column:** `AudioAnalysis.waveformVersion` (after CACHE-01).
  - **Do not delete:** `src/app/track/[id]`, `src/app/u/[id]` and `src/app/profile` are intentional redirect shims (REFACTOR M0).
- **Fix:** remove them. Keep `pg`/`@types/pg` only if you want to pin the adapter's pg version, and say so in a comment in `package.json`'s neighbouring docs.
- **Acceptance criteria:** `pnpm install`, `check-types`, `lint`, `build` and the tests pass. `grep -r "@radix-ui/react-tooltip" src` finds nothing.
- **Files likely touched:** `package.json`, `pnpm-lock.yaml`, `src/components/ui/*`, the listed modules

### ✅ [CLEAN-02] `.cursor/rules` describes a different project and contradicts the repo
- **Status: MOOT. `.cursor/` was already removed from the repo (commit "Remove old unused .cursor folder"). (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / F / S
- **Evidence:**
  - `.cursor/rules/project-structure.mdc:19-60` describes an `apps/web` email app (reply-zero, gmail, redis), and `:17` says server actions are in `src/server/actions` (which does not exist).
  - `prisma.mdc:18` says `@/utils/prisma`.
  - `app-info.mdc:7` says Next 15.
  - `page-structure.mdc:16` says "use swr" (not installed).
  - Two files have duplicated front matter.
- **Problem:** Coding agents that read these rules will follow wrong conventions.
- **Fix:** replace them with one `project.mdc` that points to `AGENTS.md`, `docs/REFACTOR.md`, `docs/CONTEXT.md` and this review. Delete the rest.
- **Acceptance criteria:** `grep -ri "reply-zero\|swr\|@/utils/prisma" .cursor` finds nothing.
- **Files likely touched:** `.cursor/rules/*`

### ✅ [CLEAN-03] Duplicated constants, styles, the relative-time display and user-summary mapping
- **Status: PARTLY DONE. One `LICENSES` list (`lib/track-fields.ts`), one `field` class (`components/ui/form-styles.ts`), and `<RelativeTime>` (`components/ui/relative-time.tsx`: absolute UTC date on the server and first render, relative text after mount) used in the track hero, track and collection list items, comments, feed and notifications. `formatCount` already had a single definition. Not done: the remaining about 20 `formatDistanceToNow` call sites (admin and studio tables, history, messages) and the shared user-summary mapper. (2026-12-09, branch `dev`).**
- **Severity / Area / Effort:** Low / E / M
- **Evidence:**
  - Licenses appear 3 times: `lib/track-fields.ts:14`, `SettingsForms.tsx:434-437` and `routers/account.ts:127`.
  - `formatCount` appears twice: `lib/utils.ts:21` and `ProfileShell.tsx:27`.
  - The input class string is copied 5 times (OnboardingForm, AuthForm, PasswordForms, EditorFields, SettingsForms).
  - 15 `formatDistanceToNow` call sites mix strict and non-strict forms. They run in SSR'd client components, so hydration mismatches are possible at minute boundaries.
  - The user summary `{id,name,username,image: userAvatarUrl(u)}` is hand-written about 14 times (`blocks.ts:42`, `profiles/lists.ts:182`, `search/index.ts:143,183`, `notifications/read.ts:69`, …).
- **Fix:**
  - `src/lib/licenses.ts`
  - `components/ui/form-styles.ts`
  - `<RelativeTime date>` (renders the absolute date on the server and the relative date after mount, with `suppressHydrationWarning` on a `<time>`)
  - `modules/profiles/dto.ts` with `userSummarySelect`/`toUserSummary`
  - `useUser = () => useUserStore(s => s.user)` (`hooks/useUser.ts`)
- **Acceptance criteria:** grep finds one license list and one `formatCount`. Tests and lint pass.
- **Files likely touched:** as listed (Wave 4, after the Wave 3 splits)

---

## 3. Component split plan

| File (LOC) | What it mixes | Target structure (new files → what each does) | Stays shared | Package |
|---|---|---|---|---|
| `src/store/player.tsx` (891) | state and actions, audio singleton, play analytics, autoplay, persistence, audio events, BroadcastChannel, MediaSession, shortcuts, controller | `src/features/player/store.ts` (state and actions) · `engine.ts` (audio element, `canPlayTrack`, stream URL, `currentSrc` from BUG-01) · `analytics.ts` (`recordPlay`, `flushProgress`, `sourceFromPath`) · `autoplay.ts` (`continueWithRelated` with the BUG-05 guard) · `persistence.ts` · `useAudioEvents.ts` (+ BroadcastChannel) · `useMediaSession.ts` · `shortcuts.ts` (A11Y-02) · `PlayerController.tsx` | `src/lib/player-queue.ts` (pure); `src/store/player.tsx` stays as a re-export barrel | W3-P1 |
| `src/app/_components/GlobalPlaybackControls.tsx` (432) | 10 components plus keyboard wiring | `src/components/player/bar/{TrackInfo,BarLike,PlaybackButtons,ProgressBar,Volume,QueueButton,ShuffleRepeat}.tsx` · `MiniPlayer.tsx` (+ `MiniProgress`) · `PlayerSheet.tsx` (Radix Dialog, A11Y-03) · `PlaybackControls.tsx` (layout and route gating) | `formatDuration` (`lib/utils`) | W3-P1 |
| `src/server/api/routers/upload.ts` (541) | presign, S3 verification, claim and transaction, quota, image processing | `src/server/modules/media/uploads.ts` (`createAudioUpload`, `completeAudioUpload`, `completeImageUpload`, `cancelUpload`, `verifyUploadedObject`, `claimAndDeleteMediaAsset`) · `modules/media/policy.ts` (allowed types, sizes, `createStorageKey`). The router keeps zod input, rate limit and the call. | `upload-lifecycle.ts` helpers | W3-P2 |
| `src/app/(player)/settings/SettingsForms.tsx` (508) | 5 settings pages: profile, account (email, password, OAuth, sessions), privacy, content, notifications | `settings/_forms/{ProfileForm,EmailSection,PasswordSection,ConnectedAccounts,SessionsSection,DeleteSection,PrivacySettings,ContentSettings,NotificationSettings}.tsx` · `useAuthSessions.ts` (react-query wrapper around `authClient.listSessions`) · `_forms/ui.tsx` (Section, Label, Toggle) | `lib/licenses.ts`, `ui/form-styles.ts` (CLEAN-03) | W3-P5 |
| `src/components/upload/EditorFields.tsx` (424) | style tokens, generic inputs, upsell, date util, privacy, artwork, its own preview `<audio>`, `TrackFieldsEditor` | `upload/fields/{TagInput,GenreField,PrivacyField,ArtworkField,PreviewPicker}.tsx` · `components/plans/Upsell.tsx` (ProTag, UpsellDialog; used by studio too) · `lib/datetime-local.ts` (BUG-12) · `TrackFieldsEditor.tsx` | `lib/track-fields.ts` | W3-P4 |
| `src/app/_components/CommentsSection.tsx` (392) | time chip, text, like toggle, composer with player subscription, row, thread and delete, list query, sort and paging | `src/components/comments/{Composer,CommentRow,CommentThread,CommentText,CommentLike}.tsx` · `useComments(trackId, sort)` · `<RelativeTime>` | `useOptimisticToggle` (ARCH-03) | W3-P3 |
| `src/server/modules/tracks/comments.ts` (307) | mentions, DTO, validation and lock, access, list, create and notify, delete and moderate | `src/server/modules/comments/{mentions,dto,service}.ts` (lower priority: it is cohesive) | `tracks/authorize.ts` | W4 (optional) |
| `src/server/modules/messages/index.ts` (277) | policy, send and rate limit, unread and list, link cards, thread, read and hide | `messages/{policy,send,conversations,cards}.ts` | `toPerson` → `profiles/dto.ts` (CLEAN-03) | W2-P5 (with DB-07) |
| `src/server/api/routers/tracks.ts` (276) | `byPermalink` resolution and mapping, `forEdit` mapping | `modules/tracks/page.ts` (`getTrackPage`, `getTrackForEdit`) · shared `resolvePermalink` | `tracks/dto.ts` | W3-P2 |
| `src/components/posts/PostsViewer.tsx` (270) | like and repost logic, its own audio engine, 10 Hz timer, keyboard, view | `posts/{Viewer,PostActions,PostProgress,usePostsPlayback}.tsx`. Loaded lazily (ARCH-04). | `useOptimisticToggle` | W3-P3 |
| `src/components/upload/ReleaseStage.tsx` (258) | sortable rows, about 12 `useState`, bulk edit, validation, submit and mapping | `ReleaseRow.tsx` (selects its own item, PERF-02) · `useReleaseForm.ts` (state, validity, `toCreateCollectionInput`) · `ReleaseBulkBar.tsx`. Loaded with `dynamic` from UploadApp. | `uploadBatch` store | W3-P4 |
| `src/app/_components/WaveformVisualizer.tsx` (250) | canvas drawing and the slider | `lib/waveform-canvas.ts` (`drawWaveform`) · the component (A11Y-04) | none | W4-P3 |
| `WaveformTrackItem.tsx` (226) / `TrackDetailHero.tsx` (222) | duplicated play wiring and `currentTime` subscriptions | `src/hooks/useTrackPlayback.ts` (`{isCurrent,isPlaying,toggle,seekTo}`) · `<TrackWaveform trackId>` wrapper (PERF-01) | `TrackCard`, `ChartList`, `MixesCarousel` adopt the hook | W3-P1 |

---

## 4. Caching plan

Context: Next 16.4 with `cacheComponents` **off**. The root layout reads the session (`getSessionUser` → `headers()`), so every page renders dynamically, and that is fine. Turning on `cacheComponents` would require Suspense boundaries around request data, which conflicts with the deliberate "no `loading.tsx`, so 404s stay real" rule (see section 7). The plan below therefore caches **data**, not pages, with `unstable_cache` and `revalidateTag(tag, "max")`, and only for viewer-independent results. `likedByMe` is always hydrated outside the cache.

| Route / data | Strategy | Tag(s) | TTL | Invalidated by (file:function) |
|---|---|---|---|---|
| Chart ranked ids (`charts/index.ts` `ranked`) | `unstable_cache`, key `[kind, genre]`. Ids only; `hydrate` re-checks visibility. | `charts`, `charts:${kind}:${genre‖all}` | 600 s | TTL. Optionally `trust/admin.ts:removeContent`. |
| Visitor landing: `discover.tracks` (popular/latest), `newReleases`, `profiles.suggestions` for `viewerId=null` | `unstable_cache` | `discover:public` | 300 s | `publishing/index.ts:publishTrack/publishCollection`, `publishing/edit.ts:updateTrack/deleteTrack`, `collections/edit.ts:updateCollection/deleteCollection`, `trust/admin.ts:removeContent/restoreContent/suspendUser` |
| `discover.genres` (genre counts) | `unstable_cache` | `discover:public` | 3600 s | Same as above |
| `/tags/[tag]` for visitors (`tracks/tags.ts:byTag`, viewerId null) | `unstable_cache`, key `[tag, sort]` | `tag:${tag}`, `discover:public` | 300 s | `publishing/edit.ts:updateTrack` (old and new tags and genre), `publishTrack`, `deleteTrack`, `collections/edit.ts:updateCollection`, `removeContent`. Scheduled go-lives are covered by the TTL. |
| Profile header (`profiles.byUsername`, viewer-independent fields) | React `cache()` per request (PERF-03) now; later `unstable_cache` with the relationship loaded separately | `user:${userId}`, `username:${username}` | 300 s | `account.updateProfile` (→ `accounts/profile.ts`), `accounts/index.ts:setUserImage/changeUsername` (old and new username tags), `completeOnboarding`, `publishing/fields.ts:recountPublicTracks`, `trust/admin.ts:suspendUser/unsuspendUser/setVerifiedBadge`, `deletion.ts:markAccountDeleted` |
| Track permalink core (`byPermalink`) | React `cache()` now (PERF-03). Later, `unstable_cache` only for anonymous public reads. | `track:${trackId}`, `user:${creatorId}` | 3600 s | `publishing/edit.ts:updateTrack/renameSlug/replaceTrackAudio/resetTrackSecret/deleteTrack`, `removeContent/restoreContent`, `changeUsername` |
| Taste profile (`recommendations/index.ts:tasteProfile`) | Keep in memory, bounded, without `blocked` (BUG-10). Optionally `unstable_cache` keyed by userId (arrays, not Sets). | `taste:${userId}` | 600 s | `tracks/likes.ts:setTrackLike`, `social/engagement.ts:setTrackRepost`, `social/follow.ts:setFollow`, `social/blocks.ts:setBlock` (`{ expire: 0 }`, both users), `completeOnboarding`, `collections/edit.ts:addTracksToCollection` |
| Embed track/set page | Dynamic. Optionally `unstable_cache` the public row. | `track:${id}` / `collection:${id}` | 300 s | Same as the track and collection rows |
| `sitemap.ts` | Already `revalidate = 3600` (see OPS-05 about build time) | – | 3600 s | – |
| `GET /api/tracks/:id/waveform` | HTTP `public, max-age=31536000, immutable` **only with `?v=<audioAssetId>`** (CACHE-01); private tracks stay `private, max-age≤3600` | – | 1 year (versioned) | URL changes on `replaceTrackAudio` |
| `GET /api/tracks/:id/stream` (307) | Keep `private, max-age=300` (below the 3600 s presign TTL) | – | 300 s | – |
| `GET /api/tracks/:id/artwork`, `/api/images/:id` (307) | Keep `private, max-age=300`. R2 renditions are immutable under keys that include the asset id. | – | 300 s | A new asset id on upload |
| `GET /api/tracks/:id/download` (307) | Keep `private, no-store` | – | 0 | – |
| Client react-query defaults | `staleTime 30 s` (keep); `retry` skips 4xx (CACHE-03) | – | – | Mutation `onSuccess` invalidations (CACHE-04) |
| Client polling (bell 60 s, messages 30 s/10 s, feed 60 s) | Keep. All pause when the tab is hidden (verified). | – | – | – |

Put all tag names and helpers in one file, `src/server/cache-tags.ts` (`tags.track(id)`, `invalidateTrack(id, creatorId, tags)`). Mutation modules then call one function and the strings stay consistent.

---

## 5. Suggested indexes and schema changes

All of these go in **one** new migration, `prisma/migrations/4_fk_and_hot_indexes/migration.sql` (package W2-P1), with matching `@@index` lines in `schema.prisma`.
- Use `CREATE INDEX CONCURRENTLY IF NOT EXISTS …`.
- Prisma runs each migration in a transaction unless the file contains only statements that cannot run in one. Split the concurrent statements into their own migration folder, or create them by hand on Neon first and then let the migration use `IF NOT EXISTS`. Check how `1_search` handled this.

```prisma
// Notification: FK lookups (DB-02) + notify/unnotify (DB-10) + digest (DB-03)
model Notification {
  // …
  @@index([recipientId, actorId, type])
  @@index([actorId])
  @@index([trackId])
  @@index([collectionId])
  @@index([commentId])
}
model PlayEvent      { @@index([collectionId]) /* + BRIN on createdAt via SQL below */ }
model Message        { @@index([senderId]) }
model CollectionTrack{ @@index([addedById, addedAt]) }
model Track          { @@index([audioAssetId]) @@index([artworkAssetId]) @@index([genre, playCount(sort: Desc), id]) }
model Collection     { @@index([artworkAssetId]) }
model User           { @@index([avatarAssetId]) @@index([bannerAssetId]) }
model MediaAsset     { @@index([status, expiresAt]) }          // housekeeping expireUnattachedAssets
model PageView       { @@index([userId]) /* and REMOVE @@index([lastSeenAt]) (DB-11) */ }
model ModerationAction { adminId String? ; admin User? @relation(fields: [adminId], references: [id], onDelete: SetNull) } // SEC-12 (W4 migration)
```

Raw SQL for indexes Prisma cannot express:

```sql
-- Retention prune of play events (OPS-01 / DB-02): cheap on append-only data
CREATE INDEX CONCURRENTLY IF NOT EXISTS play_event_created_brin ON play_event USING brin ("createdAt");
-- Daily digest candidates (DB-03)
CREATE INDEX CONCURRENTLY IF NOT EXISTS notification_digest_idx ON notification ("createdAt")
  WHERE "readAt" IS NULL AND "emailedAt" IS NULL;
```

Queries these serve:

| Index | Query (file:line) |
|---|---|
| `notification (recipientId, actorId, type)` | `notifications/index.ts:54-55, 81-82` (`notify`/`unnotify` inside engagement transactions) |
| `notification (trackId/collectionId/commentId/actorId)` | FK cascades on deleting tracks, collections, comments and users: `tracks/comments.ts:285,303`, `accounts/deletion.ts:53-79` |
| `play_event (collectionId)` | FK SET NULL on collection delete; `recount.ts:31` |
| `play_event brin(createdAt)` | `housekeeping.ts:99-103` |
| `message (senderId)` | `accounts/deletion.ts:67`, FK cascade |
| `collection_track (addedById, addedAt)` | `recommendations/index.ts:37` (taste profile), FK SET NULL |
| `track (audioAssetId)`, `(artworkAssetId)`, `collection (artworkAssetId)`, `user (avatarAssetId/bannerAssetId)` | FK checks on `mediaAsset.deleteMany` (`housekeeping.ts:61`, purge) |
| `media_asset (status, expiresAt)` | `housekeeping.ts:21-25` (`expireUnattachedAssets`) |
| `track (genre, playCount DESC, id)` | `tracks/related.ts:41-53`, `recommendations/index.ts:66-71,134-138`, `tracks/tags.ts:14-19` |
| `notification_digest_idx` | `notifications/email.ts:83-88` rewritten as `SELECT DISTINCT "recipientId" … LIMIT 500` |
| drop `page_view (lastSeenAt)` | `analytics/index.ts:45-47` heartbeat becomes HOT. `onlineNow` uses `(startedAt)`. |

Rewritten queries (no schema change) referenced above:

```sql
-- DB-06 feed: top-N per followed account through activity(actorId, createdAt)
SELECT a.* FROM follow f CROSS JOIN LATERAL (
  SELECT * FROM activity a WHERE a."actorId" = f."followingId" AND a."createdAt" <= $now
    AND ($cAt IS NULL OR (a."createdAt", a.id) < ($cAt, $cId))
  ORDER BY a."createdAt" DESC, a.id DESC LIMIT 60) a
WHERE f."followerId" = $viewer ORDER BY a."createdAt" DESC, a.id DESC LIMIT 60;

-- DB-08 likes page: keyset over two like tables, ids only
(SELECT 'track' k, "trackId" id, "createdAt" FROM track_like WHERE "userId" = $1 AND ("createdAt","trackId") < ($c,$id) ORDER BY "createdAt" DESC, "trackId" DESC LIMIT 21)
UNION ALL
(SELECT 'collection', "collectionId", "createdAt" FROM collection_like WHERE "userId" = $1 AND ("createdAt","collectionId") < ($c,$id) ORDER BY "createdAt" DESC, "collectionId" DESC LIMIT 21)
ORDER BY 3 DESC LIMIT 21;
```

Check for unindexed foreign keys (it must return 0 rows after W2-P1):

```sql
SELECT c.conrelid::regclass AS tbl, a.attname AS col
FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
WHERE c.contype = 'f' AND array_length(c.conkey,1) = 1
  AND NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1]);
```

---

## 6. Implementation plan for parallel agents

Rules for every package:
- Branch from the current `master`.
- Run `pnpm check-types && pnpm lint && pnpm test`, plus the integration tests against a **local** DB (recipe in `docs/REFACTOR.md` "Recipes used in the cloud sandbox"; never the ambient `DATABASE_URL`).
- Add the tests named in each finding's acceptance criteria.
- Update `docs/REFACTOR.md` (status and log) for behaviour changes.
- Touch only the files your package owns; if you need another file, stop and report.
- Within a wave, no file is owned by two packages. Waves run in order.

### Wave 1: critical correctness and security

| Package | IDs | Files owned | Prerequisites |
|---|---|---|---|
| **W1-P1 Counters, purge and cron** | DB-01, OPS-01 | `src/server/modules/accounts/deletion.ts`, `src/server/modules/recount.ts`, `src/server/modules/housekeeping.ts`, `src/server/modules/notifications/email.ts`, `src/app/api/cron/daily/route.ts`, `tests/integration/accounts.test.ts`, `tests/integration/infrastructure.test.ts` | none |
| **W1-P2 Player engine bugs** | BUG-01, BUG-04, BUG-05, BUG-11 | `src/store/player.tsx`, `src/lib/player-queue.ts` (+test), new `src/store/player.test.ts` | none |
| **W1-P3 Cursor pagination** | BUG-02, BUG-03 | `src/server/modules/feed/index.ts`, `src/server/modules/notifications/read.ts`, `src/server/api/routers/notifications.ts`, `src/components/notifications/*`, `src/app/(player)/notifications/*`, `tests/integration/social.test.ts` | none |
| **W1-P4 Errors and boundaries** | SEC-01, ERR-01 | `src/app/api/trpc/[trpc]/route.ts`, `src/server/api/trpc.ts`, `src/lib/error-messages.ts` (+test), new `src/app/(player)/error.tsx`, new `src/app/global-error.tsx`, `src/app/(player)/studio/{tracks,sets}/[id]/edit/page.tsx` | none |
| **W1-P5 Upload hardening** | SEC-06, SEC-07, BUG-14 | `src/server/api/routers/upload.ts`, `src/server/modules/tracks/analysis.ts`, new `src/server/modules/tracks/duration-probe.ts`, `tests/integration/upload-lifecycle.test.ts` | none |
| **W1-P6 Auth and access edges** | SEC-02, SEC-03, SEC-04, SEC-05, SEC-08, SEC-09 | `src/lib/auth.ts`, `src/server/modules/tracks/dto.ts` (`userAvatarUrl` only), `src/server/api/routers/collections.ts` (`tracksOf` only), `src/server/modules/collections/preview.ts` (`playableTracks` only), `src/hooks/useCollectionQueue.ts`, `src/server/modules/tracks/comments.ts`, `src/server/api/routers/engagement.ts`, `src/app/api/tracks/[trackId]/play/route.ts`, `src/server/modules/tracks/plays.ts`, `src/server/modules/rate-limit/index.ts`, `tests/integration/{visibility,trust,plays}.test.ts` | none |
| **W1-P7 Waveform versioning** | CACHE-01 | `src/server/modules/tracks/access.ts` (+test), `src/server/api/routers/tracks.ts` (`forEdit` line), `tests/integration/editing.test.ts` | W1-P6 also edits `tracks/dto.ts`: **W1-P7 does not touch `dto.ts`**. It reads `audioAssetId` via `track.audioAssetId`, which is already a scalar on the track select, or it waits for W1-P6. |
| **W1-P8 Release pipeline and env** | OPS-02, OPS-03, OPS-04 | `.github/workflows/dependency-updates.yml`, `scripts/deps/config.json`, `.github/actions/verify/action.yml`, `package.json` (scripts), new `scripts/check-migrations.mjs`, `src/env.js`, `.env.example`, `src/server/modules/email/index.ts`, `src/server/modules/accounts/admin-role.ts`, `docs/RELEASE.md` | none |

Ready-to-paste prompts:

- **W1-P1**
  > You are fixing DB-01 and OPS-01 from `docs/CODE_REVIEW.md` in the music-stream-app-2025 repo (Next 16, Prisma 7, Postgres). Read `AGENTS.md`, `docs/REFACTOR.md` and both findings first.
  >
  > 1. Remove the global `recountCounters(db)` call from `purgeAccountContent` (`src/server/modules/accounts/deletion.ts`). Instead, collect the affected track, collection, comment and user ids inside the purge transaction before deleting, and recount only those rows' like, repost, comment and follow counters with `WHERE id = ANY(...)`. Never recompute `playCount` from `play_event` here, because events older than 396 days are pruned. Document in `src/server/modules/recount.ts` that the full recount is for manual repair only, and make its `playCount` statement keep `GREATEST(existing, counted)`.
  > 2. Restructure `runDailyHousekeeping` (`src/server/modules/housekeeping.ts`):
  >    - Run the cheap retention steps first.
  >    - Wrap every step in its own try/catch.
  >    - Pass one shared deadline (well under `maxDuration=60`) to every step, including `sendDailyDigests` in `notifications/email.ts`, which checks it between recipients.
  >    - Delete old play events in batches of 5,000 until the deadline.
  >    - Fix `purgeDeletedAccounts`: order by `updatedAt`, and query "still has content" and "past retention" separately.
  > 3. Add the integration tests listed in both findings' acceptance criteria.
  >
  > Own only these files: `deletion.ts`, `recount.ts`, `housekeeping.ts`, `notifications/email.ts`, the cron route, and `tests/integration/{accounts,infrastructure}.test.ts`. Run typecheck, lint, unit and integration tests against a local Postgres; never the ambient `DATABASE_URL`.

- **W1-P2**
  > Fix BUG-01, BUG-04, BUG-05 and BUG-11 from `docs/CODE_REVIEW.md` in `src/store/player.tsx` (and `src/lib/player-queue.ts` if needed). Read the findings first.
  >
  > - **BUG-01:** `isCurrentAudioSource` must recognise the cache-busted retry source. Track the src the store assigned in a module variable, set it at every `audio.src =` assignment, and compare against it.
  > - **BUG-04:** `playContext` must pin the clicked track first in a shuffled order. Add a `startId` parameter to `setPlaylist`.
  > - **BUG-05:** guard `continueWithRelated` against stale responses and duplicate calls with a module token checked after the await.
  > - **BUG-11:** report a play when `listenedMs` reaches 5 s, not when `audio.currentTime` does.
  >
  > Write `src/store/player.test.ts` (node:test, stub the audio element and `vanillaApi`) covering each acceptance criterion, and extend `player-queue.test.ts`. Do not restructure the file; the split is a later package (ARCH-01). Own only `src/store/player.tsx`, `src/lib/player-queue.ts`, their tests and the new test file. Run check-types, lint and `pnpm test`.

- **W1-P3**
  > Fix BUG-02 (feed) and BUG-03 (notifications) from `docs/CODE_REVIEW.md`. Both paginations take the cursor from the wrong raw row after grouping. In `src/server/modules/feed/index.ts` and `src/server/modules/notifications/read.ts`:
  > - Walk the ordered raw rows. Stop when the (limit+1)-th distinct group key first appears, and use the row before it as the cursor.
  > - For notifications, change the cursor to a compound `(createdAt, id)` that matches `orderBy [{createdAt:desc},{id:asc}]`. Update the router input and the notification UI callers that pass the cursor.
  >
  > Add integration tests in `tests/integration/social.test.ts` that prove every target or group appears exactly once across pages, including ties on `createdAt`. Own only the listed files. Run check-types, lint, unit and integration tests on a local DB.

- **W1-P4**
  > Implement SEC-01 and ERR-01 from `docs/CODE_REVIEW.md`.
  > 1. `src/app/api/trpc/[trpc]/route.ts`: always log errors in `onError`, with path, code, userId and cause for INTERNAL_SERVER_ERROR. Never log input.
  > 2. `src/server/api/trpc.ts` `errorFormatter`: replace the message of INTERNAL_SERVER_ERROR in production.
  > 3. `src/lib/error-messages.ts` `friendlyError`: return the fallback for INTERNAL_SERVER_ERROR (add a unit test).
  > 4. Add `src/app/(player)/error.tsx` (client, with reset) and `src/app/global-error.tsx`.
  > 5. In `src/app/(player)/studio/{tracks,sets}/[id]/edit/page.tsx`, rethrow every error except a TRPC NOT_FOUND/FORBIDDEN.
  >
  > Keep hidden-content 404s working (the e2e tests rely on them). Own only these files. Run check-types, lint, unit and integration tests.

- **W1-P5**
  > Implement SEC-06, SEC-07 and BUG-14 from `docs/CODE_REVIEW.md` in `src/server/api/routers/upload.ts` and `src/server/modules/tracks/analysis.ts`:
  > - Sign `ContentLength` in both presigned PUT commands and lower `expiresIn` to 900.
  > - Call `claimAndDeleteMediaAsset` when verification or image processing fails.
  > - Validate the client-reported duration against the object: at least a bitrate plausibility bound from `byteSize`. Preferably parse the container duration from a ranged GET in a new `src/server/modules/tracks/duration-probe.ts` (a small, well-maintained parser dependency is allowed if it removes code). Reject mismatches with BAD_REQUEST.
  > - Never delete the deterministic waveform key on a CONFLICT.
  >
  > Add tests in `tests/integration/upload-lifecycle.test.ts` with a mocked `r2Client.send`. Do not move code into modules yet (ARCH-02 does that in Wave 3). Run all checks on a local DB.

- **W1-P6**
  > Implement SEC-02, SEC-03, SEC-04, SEC-05, SEC-08 and SEC-09 from `docs/CODE_REVIEW.md`. In order:
  > 1. `src/lib/auth.ts`: `disabledPaths: ["/update-user"]` (check the UI never calls `authClient.updateUser`), limit `name` length on sign-up, and a DB-backed rate limit hook for sign-in, sign-up, request-password-reset and reset-password using `consumeRateLimit` with new `RATE_LIMITS` entries. Restrict `userAvatarUrl` fallback images to Google hosts (`src/server/modules/tracks/dto.ts`, that function only).
  > 2. `collections.tracksOf` must check `collectionAccess` and accept an optional secret (router, `playableTracks`, `useCollectionQueue`).
  > 3. Hide comments whose author is not ACTIVE (`tracks/comments.ts`).
  > 4. Reposts use `verifiedProcedure`.
  > 5. Rate-limit and IP-dedupe anonymous plays (`play/route.ts`, `tracks/plays.ts`).
  >
  > Use Better Auth 1.7.29 APIs only as found in `node_modules/better-auth`. Add the integration tests from each finding. Own only the listed files. Run all checks on a local DB.

- **W1-P7**
  > Implement CACHE-01 from `docs/CODE_REVIEW.md`: the waveform URL version must change when a track's audio is replaced.
  > - Change `trackUrls` in `src/server/modules/tracks/access.ts` to take a content key (the `audioAssetId`) instead of the never-written `waveformVersion`.
  > - Update the `tracks.forEdit` waveform URL in `src/server/api/routers/tracks.ts`.
  > - Coordinate with W1-P6 on `src/server/modules/tracks/dto.ts`: if `audioAssetId` is not yet in `trackDtoSelect`, add only that field after W1-P6 merges, or ask the lead.
  >
  > Add an `access.test.ts` unit test and an `editing.test.ts` integration test (replaceAudio changes `waveformUrl`). Run all checks.

- **W1-P8**
  > Implement OPS-02, OPS-03 and OPS-04 from `docs/CODE_REVIEW.md`.
  > 1. Dependency bot: scheduled runs must pass `--no-major`; majors only through manual dispatch and always as a PR without auto-merge. Extend `ignoreMajor` in `scripts/deps/config.json`.
  > 2. `package.json` `vercel-build`: build first, then `prisma migrate deploy` in production.
  > 3. Add `scripts/check-migrations.mjs` and a verify step that fails on destructive SQL in new migration files without a `-- destructive-ok:` marker.
  > 4. `src/env.js`: `BETTER_AUTH_SECRET` min 32; `CRON_SECRET`, `RESEND_API_KEY` and `EMAIL_FROM` required on Vercel production. Route email and admin env reads through `env`. Never print email bodies in production, and log FAILED sends.
  > 5. Update `.env.example` and `docs/RELEASE.md`.
  >
  > Do not change real secrets. Run all checks.

### Wave 2: database and caching

| Package | IDs | Files owned | Prerequisites |
|---|---|---|---|
| **W2-P1 Indexes and pool** | DB-02, DB-10, DB-11, DB-13, DB-14 (pool) | `prisma/schema.prisma`, new `prisma/migrations/4_*`, `src/server/prisma-client.ts`, `src/server/modules/analytics/index.ts` (`onlineNow` only) | Wave 1 merged |
| **W2-P2 Distinct and keyset rewrites** | DB-03, DB-08 | `src/server/modules/library/index.ts`, `src/server/modules/profiles/lists.ts`, `src/server/modules/accounts/suggestions.ts`, `src/server/modules/notifications/email.ts` (recipient query only) | W1-P1 (email.ts) |
| **W2-P3 Search** | DB-04, DB-09, DB-14 (suggest) | `src/server/modules/search/index.ts`, `tests/integration/search.test.ts` | none |
| **W2-P4 Previews and feed queries** | DB-05, DB-06, QUAL-01 (SQL fragment only) | `src/server/modules/collections/preview.ts`, `src/server/modules/feed/index.ts`, `src/server/modules/feed/posts.ts`, `src/server/modules/visibility/index.ts` | W1-P3 (feed cursor), W1-P6 (preview `playableTracks`) |
| **W2-P5 Messages** | DB-07 (+ optional messages split) | `src/server/modules/messages/*`, `tests/integration/messages.test.ts` | none |
| **W2-P6 Public data caching** | CACHE-02, DB-12, BUG-10 | `src/server/modules/charts/index.ts`, `src/server/modules/recommendations/index.ts`, `src/server/api/routers/discover.ts`, `src/server/modules/tracks/tags.ts`, new `src/server/cache-tags.ts`, `tests/integration/{discover,recommendations}.test.ts` | none |
| **W2-P7 Request dedupe and waterfalls** | PERF-03, PERF-04, PERF-05 | `TrackPage.tsx`, `ProfileShell.tsx`, `src/app/_components/HomeFeed.tsx`, `src/app/(player)/layout.tsx`, `src/components/PlayerControllerWrapper.tsx`, `src/server/session-user.ts`, `src/server/modules/accounts/admin-role.ts`, `src/server/api/trpc.ts` (middlewares/context) | W1-P4 (`trpc.ts`), W1-P8 (`admin-role.ts`) |
| **W2-P8 Client query hygiene** | CACHE-03, CACHE-04 (editor part) | `src/trpc/query-client.ts`, `src/components/editor/CollectionEditor.tsx` | none |
| **W2-P9 Scheduled counter** | BUG-07 | `src/server/modules/housekeeping.ts`, `src/server/modules/publishing/fields.ts`, `tests/integration/editing.test.ts` | W1-P1 (housekeeping) |

Prompts:

- **W2-P1**
  > Implement DB-02, DB-10, DB-11 and DB-13 from `docs/CODE_REVIEW.md` §5 as one migration, plus the pool settings from DB-14.
  > - Add the `@@index` lines to `prisma/schema.prisma` and remove `PageView @@index([lastSeenAt])`.
  > - Write `prisma/migrations/4_fk_and_hot_indexes/migration.sql` with matching `CREATE INDEX` statements, plus the BRIN and partial indexes from §5. Follow how `1_search` handled concurrent index creation.
  > - Change `onlineNow` in `analytics/index.ts` to filter on `startedAt` first.
  > - Set `max: 5` and `idleTimeoutMillis: 5000` in `src/server/prisma-client.ts`.
  >
  > Verify on a local DB:
  > - `prisma migrate deploy` works.
  > - `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` passes.
  > - The unindexed-FK catalog query in §5 returns no rows.
  > - All integration tests pass.

- **W2-P2**
  > Implement DB-03 and DB-08 from `docs/CODE_REVIEW.md`. Replace Prisma `distinct`+`take` (applied in memory in Prisma 7) with `$queryRaw` `DISTINCT ON` id queries, then hydrate with `findMany({ where: { id: { in } } })` and keep the SQL order:
  > - listening history in `library/index.ts`
  > - digest recipients in `notifications/email.ts`, recipient query only
  > - suggestions in `accounts/suggestions.ts`
  >
  > Replace the offset-plus-merge likes pages (`profiles/lists.ts` `likesPage`, `library/index.ts`) with a keyset cursor over `(createdAt, id)` across both like tables. Keep the cursor an opaque string so the UI does not change. Always apply the visibility builders from `modules/visibility`. Prove the LIMIT is in the SQL (query log) and add tests with large seeded data. Run all checks.

- **W2-P3**
  > Rewrite the track search candidate query in `src/server/modules/search/index.ts` per DB-04: index-driven `UNION` arms, `%` instead of `similarity() >`, and an ordered, limited creator CTE.
  > - Add word-similarity typo tolerance per DB-09 (`<%`, `word_similarity`, usernames).
  > - Compute `blockedEitherWay` once in `suggest`.
  > - Keep the ranking formula and the re-check with `publicTrackWhere` unchanged.
  > - Add the new search test cases.
  > - Show `EXPLAIN ANALYZE` output on a seeded local DB with ≥ 50k tracks in your PR notes.
  >
  > Run all checks.

- **W2-P4**
  > Implement DB-05 and DB-06 from `docs/CODE_REVIEW.md`.
  > - Add `publicTrackSql(now)` and `accessibleTrackSql(viewerId, now)` (`Prisma.Sql` fragments equivalent to the Prisma builders) to `src/server/modules/visibility/index.ts`, with a unit test comparing results on seeded data.
  > - Rewrite `attachPreviews` in `collections/preview.ts` as one window-function query plus one track `findMany`.
  > - Bound the feed and posts activity queries (90-day window, or the lateral top-N in §5).
  > - Replace the unbounded `collectionTrack.findMany` in `feed/posts.ts` with `DISTINCT ON`.
  > - Keep the BUG-02 cursor semantics from Wave 1.
  >
  > Run all checks and count queries before and after.

- **W2-P5**
  > Implement DB-07 from `docs/CODE_REVIEW.md`: load each conversation's last message with a LATERAL query (or a denormalised `lastMessageId` written in `sendMessage`), not a nested Prisma take. Optionally split `messages/index.ts` into `policy`, `send`, `conversations` and `cards` files per §3. Batch the link-card lookups in `getThread`. `tests/integration/messages.test.ts` must pass. Add a test with long histories.

- **W2-P6**
  > Implement CACHE-02, DB-12 and BUG-10 from `docs/CODE_REVIEW.md`. Read `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/{unstable_cache,revalidateTag}.md` first.
  > - Create `src/server/cache-tags.ts` (tag names and invalidate helpers).
  > - Cache only viewer-independent results (`viewerId === null`) for charts, discover public lists and genres, and tags, with the TTLs in §4. Hydrate `likedByMe` outside the cache, and never cache empty charts.
  > - Score New & Hot in SQL with `ORDER BY … LIMIT`.
  > - In the taste profile, stop caching `blocked`, bound the Map, and merge fresh likes.
  > - **Do not** edit mutation modules owned by other packages. List the invalidation call sites from §4 in your PR so the lead can add them in Wave 3, or add them only in files nobody else owns in this wave.

- **W2-P7**
  > Implement PERF-03, PERF-04 and PERF-05 from `docs/CODE_REVIEW.md`.
  > - Wrap `loadTrack` (`TrackPage.tsx`) and the profile loader (`ProfileShell.tsx`) in React `cache()` with primitive arguments.
  > - Parallelise `HomeFeed.tsx`.
  > - Remove the unused `getSession` call and `userId` prop chain in `(player)/layout.tsx` and `PlayerControllerWrapper` (keep the `PlayerController` prop optional until W3-P1 removes it).
  > - Pass the loaded user row into `ensureAdminRole`.
  > - Memoise the account row lookup once per tRPC context and use it in `enforceUserIsAuthed`, `accountProcedure` and `adminProcedure` (`src/server/api/trpc.ts`).
  >
  > Keep the suspended and deleted checks exactly as strict. Verify with the Prisma query log. Run all checks, including the trust tests for suspension.

- **W2-P8**
  > Implement CACHE-03 and the CollectionEditor part of CACHE-04 from `docs/CODE_REVIEW.md`: a default `retry` that skips 4xx `TRPCClientError`s in `src/trpc/query-client.ts`, and invalidate `collections.tracksOf` after add, remove and reorder in `CollectionEditor.tsx`. Remove per-call `retry: false` only where it becomes redundant. Run checks and the relevant e2e test.

- **W2-P9**
  > Implement BUG-07 from `docs/CODE_REVIEW.md`: in the daily housekeeping, recount `publicTrackCount` for users with SCHEDULED tracks whose `publishAt` passed in the last 2 days, wrapped as its own deadline-aware step (follow W1-P1's step pattern). Add an integration test with `freezeClock`. Run all checks.

### Wave 3: refactors and splits

| Package | IDs | Files owned | Prerequisites |
|---|---|---|---|
| **W3-P1 Player split, performance and accessibility** | ARCH-01, PERF-01 (player-side), A11Y-01, A11Y-02, A11Y-03 (sheet), useTrackPlayback (§3) | `src/store/player.tsx`, new `src/features/player/*`, `src/app/_components/GlobalPlaybackControls.tsx` (→ `src/components/player/bar/*`), `src/components/auth/OnboardingForm.tsx`, `src/app/embed/EmbedPlayer.tsx`, `src/app/_components/{WaveformTrackItem,TrackDetailHero,TrackCard}.tsx`, `src/app/(player)/charts/ChartList.tsx`, `src/app/_components/MixesCarousel.tsx`, new `src/hooks/useTrackPlayback.ts`, `src/components/PlayerControllerWrapper.tsx` | W1-P2, W2-P7 |
| **W3-P2 Routers to modules** | ARCH-02 (+ SEC-10 while moving collections) | `src/server/api/routers/{upload,tracks,collections,profiles,account,plans}.ts`, new `src/server/modules/{media/uploads,media/policy,tracks/page,collections/page,profiles/relationship,accounts/profile,plans/change}.ts`, `src/server/modules/accounts/index.ts` (`changeUsername` accepts `tx`) | W1-P5, W1-P6, W1-P7 |
| **W3-P3 Engagement hook and comments/posts split** | ARCH-03, PERF-01 (Composer), A11Y-03 (PostsViewer), CACHE-04 (likes) | `src/hooks/useTrackLike.ts`, new `src/hooks/useOptimisticToggle.ts`, new `src/store/engagement.ts`, `src/app/_components/{RepostButton,LikeButton,CommentsSection}.tsx`, `src/app/_components/collection/CollectionLikeButton.tsx`, `src/components/posts/*`, new `src/components/comments/*` | Wave 1 |
| **W3-P4 Upload UI** | PERF-02, BUG-08, BUG-09, BUG-12, BUG-13, ARCH-04 (ReleaseStage), EditorFields split | `src/store/uploadBatch.ts`, `src/components/upload/*`, `src/components/editor/TrackEditor.tsx`, `src/components/ImageUploader.tsx` (or its real path), new `src/lib/datetime-local.ts`, new `src/components/plans/Upsell.tsx` | W1-P5 |
| **W3-P5 Settings split** | SettingsForms split (§3) | `src/app/(player)/settings/**` | none |
| **W3-P6 Lazy layout and cache invalidation wiring** | ARCH-04 (layout), CACHE-02 invalidation call sites | `src/app/(player)/layout.tsx`, `src/components/player/LazyDialogs.tsx`, the mutation modules listed in §4 that **no other Wave 3 package owns** (`publishing/*`, `collections/edit.ts`, `trust/admin.ts`, `social/*`, `tracks/likes.ts`) | W2-P6, W2-P7 |

Prompts:

- **W3-P1**
  > Split `src/store/player.tsx` per `docs/CODE_REVIEW.md` §3 into `src/features/player/*`, keeping `src/store/player.tsx` as a re-export barrel so no importer changes. Then implement:
  > - **PERF-01** (player-side selectors, `MiniProgress`, a `<TrackWaveform>` wrapper owning `currentTime`, `useMediaSession` selecting `floor(t/5)`, OnboardingForm, EmbedPlayer)
  > - **A11Y-01** (keyboard-operable seek and volume, mute `aria-pressed`)
  > - **A11Y-02** (shortcut guards)
  > - **A11Y-03** (the phone sheet on Radix Dialog)
  > - **E5:** extract `src/hooks/useTrackPlayback.ts` and adopt it in WaveformTrackItem, TrackDetailHero, TrackCard, ChartList and MixesCarousel
  >
  > Remove the unused `userId` prop. Keep every behaviour the Wave 1 player tests assert. No new file over 250 LOC. Run check-types, lint, unit tests and the e2e specs `listening`, `a11y` and `layout` locally.

- **W3-P2**
  > Move business logic out of routers per ARCH-02 in `docs/CODE_REVIEW.md`. Routers keep zod input, rate limits and one module call, and use `ctx.db` (no `db` singleton import in routers).
  > - Create the modules listed in the finding.
  > - Make `changeUsername` accept a transaction client and call it inside the `updateProfile` transaction (add the atomicity test).
  > - Route plan-change and admin notifications through `modules/notifications`.
  > - Add a shared `resolvePermalink`.
  > - Add the SEC-10 rate limits to the playlist procedures.
  >
  > Behaviour must not change otherwise: all integration and e2e tests must pass unchanged.

- **W3-P3**
  > Implement ARCH-03 from `docs/CODE_REVIEW.md`:
  > - `useOptimisticToggle` (rollback, no-op guard, isPending, auth prompt).
  > - A small `src/store/engagement.ts` keyed by `kind:id`, so the player bar, rows and the track page share like and repost state (fixes the stale bar heart).
  > - Adopt it in useTrackLike, RepostButton, CollectionLikeButton, PostsViewer and the comment like.
  > - Invalidate `library.recentLikes` on like success.
  >
  > Split `CommentsSection.tsx` into `src/components/comments/*` per §3. Its Composer selects only `isCurrent` (PERF-01). Split `PostsViewer` per §3 and give its dialog proper focus management (A11Y-03). Add the e2e test from ARCH-03. Run all checks.

- **W3-P4**
  > Implement PERF-02, BUG-08, BUG-09, BUG-12 and BUG-13 from `docs/CODE_REVIEW.md`, and split `EditorFields.tsx` and `ReleaseStage.tsx` per §3 (with `ReleaseStage` loaded through `next/dynamic` from `UploadApp`).
  > - Selector discipline on `useUploadBatch`.
  > - An `AbortController` and liveness checks after each await in `run()`.
  > - Stall detection instead of a total XHR timeout.
  > - Local-date helper `src/lib/datetime-local.ts`.
  > - Revoke object URLs in effect cleanups.
  >
  > Add `uploadBatch.test.ts`. Run all checks and `upload.e2e.spec.ts`.

- **W3-P5**
  > Split `src/app/(player)/settings/SettingsForms.tsx` per `docs/CODE_REVIEW.md` §3 into `settings/_forms/*`, with a `useAuthSessions` react-query hook replacing the manual `useEffect` fetch. No behaviour change. Run check-types, lint and the settings e2e and a11y specs.

- **W3-P6**
  > Lazy-load `PostsViewer` and `AuthDialog` through `next/dynamic` (`ssr:false`) from the `(player)` layout or `LazyDialogs` (ARCH-04). Then wire the CACHE-02 invalidation calls listed in `docs/CODE_REVIEW.md` §4, using the helpers W2-P6 created in `src/server/cache-tags.ts`. Add them only in the mutation modules this package owns, and add an integration test that a tag edit shows up on the cached tag page. Run all checks.

### Wave 4: tests, accessibility and cleanup

| Package | IDs | Files owned | Prerequisites |
|---|---|---|---|
| **W4-P1 Security lows** | SEC-11, SEC-12, SEC-13 | `src/server/modules/notifications/read.ts`, `notifications/email.ts`, `prisma/schema.prisma` + new migration, `src/server/modules/trust/admin.ts`, `src/server/modules/reserved/*`, `src/server/api/routers/admin.ts`, `src/server/modules/accounts/profile.ts` (deleteAccount moved in W3-P2) or `routers/account.ts`, `next.config.js`, settings delete UI | Wave 3 |
| **W4-P2 Visibility consolidation and CI** | QUAL-01 (rest), QUAL-02, OPS-05 | `src/server/modules/recount.ts`, `studio/index.ts`, `publishing/fields.ts`, new `src/server/modules/visibility/no-handwritten.test.ts`, `.github/**`, `tests/e2e/public.e2e.spec.ts`, `src/app/layout.tsx`, `src/app/sitemap.ts`, `README.md` | Wave 3 |
| **W4-P3 Accessibility polish** | A11Y-04 | `src/app/_components/WaveformVisualizer.tsx` (+ `lib/waveform-canvas.ts`), `src/styles/globals.css`, `RelatedTracks.tsx`, `tests/e2e/a11y.e2e.spec.ts` | W3-P1 |
| **W4-P4 Dead code and duplication** | CLEAN-01, CLEAN-02, CLEAN-03 | `package.json`, `pnpm-lock.yaml`, `src/components/ui/*` (unused), `.cursor/rules/*`, `hooks/useUser.ts`, new `lib/licenses.ts`, `ui/form-styles.ts`, `components/RelativeTime.tsx`, `modules/profiles/dto.ts`, and the call sites (after Wave 3, which avoids collisions) | Wave 3 |
| **W4-P5 Test matrix** | the tests below | `tests/integration/auth-matrix.test.ts` (new), `tests/integration/visibility.test.ts`, `tests/e2e/a11y.e2e.spec.ts` (coordinate with W4-P3: P5 adds new `test()` blocks only, in a new file `a11y-player.e2e.spec.ts`) | Waves 1–3 |

Prompts:

- **W4-P1**
  > Implement SEC-11, SEC-12 and SEC-13 from `docs/CODE_REVIEW.md`.
  > - Re-check target visibility and actor status when reading notifications and digests.
  > - Make `ModerationAction.adminId` nullable with `onDelete: SetNull` (new migration), write audits inside the action transactions, and audit the reserved-name actions.
  > - Require a fresh session (or a password) for account deletion.
  > - Add the `nosniff`, `Referrer-Policy` and `Permissions-Policy` headers in `next.config.js` without breaking `/embed/*` framing.
  >
  > Add the tests in each finding. Run all checks.

- **W4-P2**
  > Implement QUAL-01, QUAL-02 and OPS-05 from `docs/CODE_REVIEW.md`.
  > - Replace hand-written visibility conditions in `recount.ts` (use the app clock), `studio/index.ts` (with an exhaustive `never` check) and `publishing/fields.ts` with the `modules/visibility` builders and SQL fragments.
  > - Add a grep-style unit test that forbids `'SCHEDULED'` outside `modules/visibility`.
  > - Add `pnpm format:check` and an e2e cron test with a secret to CI, and pin the actions in `dependency-updates.yml` to SHAs.
  > - Make `SKIP_ENV_VALIDATION=1 pnpm build` work without a DB (`metadataBase` fallback, sitemap not prerendered at build), and fix the README.

- **W4-P3**
  > Implement A11Y-04 from `docs/CODE_REVIEW.md`: `aria-valuetext` and full keyboard support on the waveform slider (move `drawWaveform` to `lib/waveform-canvas.ts`), and reduced-motion handling for the pulse and equaliser animations. Add Playwright checks with `emulateMedia({ reducedMotion: "reduce" })`. Axe must stay at 0 violations.

- **W4-P4**
  > Implement CLEAN-01, CLEAN-02 and CLEAN-03 from `docs/CODE_REVIEW.md`.
  > - Remove the unused dependencies, shadcn files, exports and `useUser` dead code (keep the documented redirect shims).
  > - Replace `.cursor/rules` with one pointer file.
  > - Deduplicate licenses, `formatCount`, form input styles, the user-summary mapping and relative-time rendering (`<RelativeTime>`, hydration-safe).
  >
  > Do this after Wave 3, so the moved files exist. Run install, check-types, lint, build and all tests.

- **W4-P5**
  > Add the test matrix from `docs/CODE_REVIEW.md` §6, "Highest-risk test gaps" (below).

### Highest-risk test gaps (W4-P5)

1. **`tests/integration/auth-matrix.test.ts`: "every procedure outside the public allowlist rejects anonymous, suspended and deleted callers".**
   - Iterate `appRouter._def.procedures` with a minimal input fixture map.
   - Expect UNAUTHORIZED unless the path is in an explicit `PUBLIC` set.
   - Every `admin.*` procedure returns NOT_FOUND for a normal user.
   - Every `verifiedProcedure` path returns `EMAIL_NOT_VERIFIED` for an unverified user (catches SEC-08-style regressions).
2. **`visibility.test.ts`: "every read path hides private, scheduled-future, removed and suspended-owner content".**
   - Table-driven over: `tracks.byPermalink`, `profiles.tabPage` (all tabs), `discover.*`, `charts.*`, `search.*`, `feed`, `tracks.related`, `collections.tracksOf` (SEC-03), message link cards, notifications (SEC-11), the `/api/tracks/[id]/{stream,waveform,artwork,download}` handlers, `/api/images/[id]`, and the embed pages.
   - Check the scheduled boundary at `publishAt − 1 ms` and at `publishAt` exactly.
3. **`upload-lifecycle.test.ts`:**
   - HEAD returns oversized, empty or `text/html`: BAD_REQUEST, plus a queued deletion (SEC-06).
   - An implausible duration is rejected (SEC-07).
   - Upload-URL rate limit: the 61st call in a minute gets `RATE_LIMITED` with `retryAfterSeconds`.
4. **`accounts.test.ts`:**
   - After `deleteAccount`, the existing session's protected call is UNAUTHORIZED.
   - The user's storage keys are queued.
   - Search and profile return nothing.
   - Counters elsewhere are unchanged except for the user's own contributions (DB-01).
5. **`messages.test.ts`:** a third user calling `thread`, `send`, `markRead`, `hide` or `trust.report` on another pair's conversation id gets NOT_FOUND. Thread DTOs never contain `secretToken` or `publishAt`.
6. **e2e `public.e2e.spec.ts`:** the cron with the right secret returns 200 and a JSON report. A second run reports 0 expirations (idempotent).
7. **e2e `a11y-player.e2e.spec.ts`:**
   - Seek and volume via the keyboard (A11Y-01).
   - Tabs and dialogs do not trigger shortcuts (A11Y-02).
   - The phone sheet traps and returns focus (A11Y-03).
   - Reduced motion (A11Y-04).
   - A page error keeps the player mounted (ERR-01).
8. **e2e `listening.e2e.spec.ts`:** the first `/stream` responds with a 500, and playback still starts and advances to the next track (BUG-01).

---

## 7. Out of scope / needs a human decision

| Topic | Options | Recommendation |
|---|---|---|
| **Artwork of private tracks gets a public R2 URL** when `R2_PUBLIC_BASE_URL` is set (`routers/upload.ts:245,468`; `artwork/route.ts:54` redirects to it). Anyone holding the URL can fetch it, bypassing visibility. The keys contain unguessable UUIDs. | (a) Accept: covers are low-sensitivity and URLs are unguessable. (b) Store private artwork under a non-public prefix and serve it via presigned GET, moving the object on visibility change. (c) Always presign artwork. | (a) for now, documented in `docs/REFACTOR.md`. Revisit if pre-release covers become a concern. |
| **`cacheComponents` / `use cache` adoption** | (a) Keep dynamic rendering and cache data (§4). (b) Turn on `cacheComponents`. That needs Suspense boundaries, which conflicts with the deliberate "no `loading.tsx`, real 404 for hidden tracks" rule (REFACTOR M8). | (a). Revisit if Next adds a way to return 404 status codes from streamed routes. |
| **Comments by suspended users (SEC-04)** | Hide them (consistent with "content disappears") or keep them, attributed to "Suspended user". | Hide (implemented in W1-P6). Confirm with the owner. |
| **Play-count anti-fraud depth (SEC-09)** | An IP rate limit plus IP-only dedupe (cheap), or device fingerprinting and anomaly detection for charts. | Cheap version now; charts are a demo feature. |
| **Server-side audio duration (SEC-07)** | A bitrate plausibility bound (no dependency), or a container parser (`music-metadata`, a ranged GET). | The parser. It is more accurate, and the owner allows dependencies that remove code. |
| **Reauthentication for account deletion (SEC-13)** | A fresh-session window (24 h `freshAge`) or a password prompt (with a Google re-auth flow). | Fresh-session window. It is simplest and needs no new UI. |
| **Dependency majors (OPS-02)** | Fully manual, or a bot PR with required human review. | A bot PR without auto-merge. |
| **`plans.setPlan` lets anyone become PRO** | It is documented as a demo. If billing ever arrives, it must become admin-only or webhook-driven. | Leave as is; it is already documented. |
| **Bulk edit is not transactional (documented)** | One transaction, or the current per-track behaviour. | Unchanged; out of scope. |
