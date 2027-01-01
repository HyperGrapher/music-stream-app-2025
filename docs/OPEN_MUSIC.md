# Real music (`pnpm music:load`)

Fills the app with openly licensed music: real artists with their songs, albums and EPs, listeners with playlists, and
follows, likes, reposts, comments and plays. The code is in [`scripts/open-music`](../scripts/open-music), the music in
[`scripts/open-music/list.json`](../scripts/open-music/list.json) (texts and links only, no audio).

## Run it

You need Node 22, pnpm, [ffmpeg](https://ffmpeg.org) (Windows: `winget install Gyan.FFmpeg`, then a new terminal) and
about 1.5 GB of free disk. The bucket grows by about the same.

1. `pnpm install`
2. In `.env`: `DATABASE_URL`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and
   `R2_PUBLIC_BASE_URL` if the site uses one. Use the values of the site you want to fill.
3. `pnpm music:check` reads the list and shows what it holds. It changes nothing.
4. `pnpm music:load --production`. Without `--production` it refuses any database that is not on your own computer.

Every file is downloaded once into `.cache/open-music`, checked (right format, right length, checksum when the source gives
one), measured and copied to the bucket. A song that fails is skipped and named at the end; run the command again to retry it.
It is safe to stop and run again at any time: it goes on where it was and never makes copies.

The site may show old lists for up to ten minutes (chart and discover caches).

## Clear what was there before

`pnpm music:cleanup --production` shows which accounts, uploads and files would go; `--yes` deletes them. Only the music from
`music:load` stays, so run that first. **Every other account goes, yours included.**

1. Make a branch of the database in Neon. It brings rows back, but not files that were deleted from the bucket.
2. In Vercel, check that `ADMIN_EMAILS` holds your email address.
3. `pnpm music:cleanup --production`, read the list, then `pnpm music:cleanup --production --yes`.
4. Sign up on the site again with that address (Google, or email plus the verification link). You are admin again.

`--keep=<username>` spares an account with its uploads (several: separate them with commas). Folders in the bucket that are
not this app's are left alone.

## Keep it alive

Charts count the plays of the last 7 days, and "New & Hot" the uploads of the last 30. Run `pnpm music:load --production` again
about once a week: it adds the plays of the days since and leaves the rest as it is, without downloading anything again.
Songs added to the list later show up as new uploads.

## Change the music

Edit `list.json` and run `music:load` again. Changed titles, credits and files are updated. Songs that are no longer in the list
stay until you add `--prune`. `pnpm music:remove --production --yes` takes out everything the loader added and nothing else.

Rules for the list:

- Only entries with `"checked": true` are loaded: somebody has read the license on the source page.
- Only CC0, public domain and Creative Commons licenses are accepted, with their version and link.
- The credit, license link and source are the first lines on every track page. Most of these licenses require that, so leave them in.
- A cover or photo needs a license of its own. Without one the loader draws a cover.

## How it works

- Ids are made from the keys in the list ([`identity.ts`](../scripts/open-music/identity.ts)), and every like, comment and play is
  decided by hashing its own key. That is why a second run finds the same rows, and why a new song does not change the others.
- Accounts end in `.open-music.invalid`, have no password or other sign-in, and get no email. Artists never like, follow or comment.
- Counters are updated only for the loader's own content; daily statistics only grow by what was added.
