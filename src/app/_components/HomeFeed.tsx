import Link from "next/link";

import { Carousel } from "@/app/_components/Carousel";
import { CollectionCard } from "@/app/_components/CollectionCard";
import { MixesCarousel } from "@/app/_components/MixesCarousel";
import { TrackCarousel } from "@/app/_components/TrackCarousel";
import { TrackGrid } from "@/app/_components/TrackGrid";
import { WhoToFollow } from "@/app/_components/WhoToFollow";
import { genreLabel } from "@/lib/genres";
import { getSessionUser } from "@/server/session-user";
import { api } from "@/trpc/server";
import type { PlayerTrack } from "@/types/player-track";
import { Eyebrow } from "@/components/brand/Eyebrow";
import { KeptTapes } from "@/app/_components/discover-top/KeptTapes";
import { LatestUpload } from "@/app/_components/discover-top/LatestUpload";

const sectionLink = "text-sm font-semibold text-zinc-400 hover:text-white";

async function firstGenres() {
  const me = await api.account.me().catch(() => null);
  return me?.favoriteGenres?.slice(0, 3) ?? [];
}

/**
 * The listening modules shared by `/discover` (the signed-in Home, PRD 10.1) and the landing page `/` (visitors).
 * Personal rows appear only when signed in; every module hides itself when empty.
 */
export async function HomeFeed({ contained = true, heading = true }: { contained?: boolean; heading?: boolean } = {}) {
  const user = await getSessionUser();
  // PERF-04: the public, personal and visitor-only groups are independent, so they start together; only the trending
  // rows depend on the user's favourite genres and follow in a second stage.
  const publicRows = Promise.all([
    api.charts.top({ limit: 12 }).catch(() => []),
    api.discover.tracks({ sort: "popular", limit: 12 }).catch(() => []),
    api.discover.tracks({ sort: "latest", limit: 12 }).catch(() => []),
    api.discover.newReleases({ limit: 12 }).catch(() => []),
  ]);
  const personalRows = user
    ? Promise.all([
        api.library.history({ limit: 12 }).catch(() => []),
        api.discover.forYou({ limit: 12 }).catch(() => []),
        api.discover.following({ limit: 12 }).catch(() => []),
        firstGenres(),
        api.discover.mixes().catch(() => []),
        api.studio.latestUpload().catch(() => null),
        api.library.collections({ kind: "playlists", filter: "liked" }).catch(() => null),
      ])
    : Promise.resolve(null);
  const visitorRows = user ? Promise.resolve([[], []] as const) : Promise.all([api.discover.genres().catch(() => []), api.profiles.suggestions({ limit: 6 }).catch(() => [])]);
  const [[chart, popular, latest, releases], personal, [genres, creators]] = await Promise.all([publicRows, personalRows, visitorRows]);
  // Trending = the 7-day chart; before any daily stats exist, the most played tracks.
  const trending: PlayerTrack[] = chart.length > 0 ? chart.map((c) => c.track) : popular.filter((t) => (t.playCount ?? 0) > 0);
  const genreRows = personal ? await Promise.all(personal[3].map(async (genre) => ({ genre, tracks: await api.discover.trending({ genre, limit: 12 }).catch(() => []) }))) : [];

  return (
      <div className={contained ? "mx-auto max-w-[1240px] space-y-12 px-5 pt-8 sm:px-7" : "space-y-12 pt-8"}>
        {heading && (user ? <div><Eyebrow className="mb-2">Made for you</Eyebrow><h1 className="display text-display-sm text-paper">Discover</h1></div> : <h1 className="sr-only">Browse music</h1>)}
        {user && personal && (
          <>
            {personal[5] ? <LatestUpload latest={personal[5]} /> : null}
            {personal[6] ? <KeptTapes playlists={personal[6].items} /> : null}
            <TrackCarousel id="recent" title="Recently played" href="/you/history" tracks={personal[0].map((h) => h.track)} context={{ name: "Recently played", source: "HISTORY" }} />
            <TrackCarousel id="for-you" title="More of what you like" tracks={personal[1]} context={{ name: "More of what you like", source: "HOME" }} />
            <MixesCarousel mixes={personal[4]} />
            <TrackCarousel id="following" title="New from people you follow" href="/feed" tracks={personal[2]} context={{ name: "New from people you follow", source: "HOME" }} />
            {genreRows.map((row) => (
              <TrackCarousel key={row.genre} id={`trending-${row.genre}`} title={`Trending in ${genreLabel(row.genre)}`} href={`/charts?genre=${row.genre}`} tracks={row.tracks} context={{ name: `Trending in ${genreLabel(row.genre)}`, source: "HOME" }} />
            ))}
          </>
        )}

        {latest.length === 0 ? (
          <div className="rounded border border-dashed border-zinc-800 px-6 py-20 text-center">
            <p className="text-lg font-semibold">No tracks yet</p>
            <p className="mt-1 text-sm text-zinc-400">Be the first to share something.</p>
            <Link href="/upload" className="mt-5 inline-block rounded-full bg-orange-700 px-5 py-2 text-sm font-semibold hover:bg-orange-600">Upload a track</Link>
          </div>
        ) : (
          <>
            {trending.length > 0 && (
              <section aria-labelledby="trending">
                <div className="mb-4 flex items-baseline justify-between">
                  <h2 id="trending" className="text-xl font-semibold tracking-tight text-paper">Trending now</h2>
                  <Link href="/charts" className={sectionLink}>Charts</Link>
                </div>
                <TrackGrid tracks={trending.slice(0, 6)} context={{ name: "Trending now", source: "HOME" }} />
              </section>
            )}
            {releases.length > 0 && (
              <Carousel id="releases" title="New releases">
                {releases.map((collection) => <CollectionCard key={collection.id} collection={collection} />)}
              </Carousel>
            )}
            <section aria-labelledby="latest">
              <div className="mb-4 flex items-baseline justify-between">
                <h2 id="latest" className="text-xl font-semibold tracking-tight text-paper">Fresh tracks</h2>
              </div>
              <TrackGrid tracks={latest.slice(0, 6)} context={{ name: "Fresh tracks", source: "HOME" }} />
            </section>
          </>
        )}

        {!user && genres.length > 0 && (
          <section aria-labelledby="genres">
            <h2 id="genres" className="mb-4 text-xl font-semibold tracking-tight text-paper">Browse by genre</h2>
            <ul className="flex flex-wrap gap-3">
              {genres.slice(0, 12).map(({ genre }) => (
                <li key={genre}><Link href={`/charts?genre=${genre}`} className="block rounded-lg bg-zinc-900 px-5 py-4 font-semibold hover:bg-zinc-800">{genreLabel(genre)}</Link></li>
              ))}
            </ul>
          </section>
        )}
        {!user && creators.length > 0 && (
          <section aria-labelledby="creators">
            <h2 id="creators" className="mb-4 text-xl font-semibold tracking-tight text-paper">Popular creators</h2>
            <ul className="flex flex-wrap gap-4">{creators.map((c) => <li key={c.id}><Link href={`/${c.username}`} className="text-sm font-semibold text-zinc-200 hover:text-orange-400">{c.name}</Link></li>)}</ul>
          </section>
        )}
        {user && <WhoToFollow />}
      </div>
  );
}
