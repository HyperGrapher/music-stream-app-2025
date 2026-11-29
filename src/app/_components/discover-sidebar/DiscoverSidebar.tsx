import Link from "next/link";

import { getSessionUser } from "@/server/session-user";

import { LikesBox, HistoryBox, NewTracksBox, SuggestedArtistsBox } from "./boxes";

/**
 * Right-hand column of `/discover` on wide screens. Every box is a client component that loads its own data,
 * so the page itself never waits for the sidebar. Visitors get one sign-in prompt instead.
 */
export async function DiscoverSidebar() {
  const user = await getSessionUser();
  return (
    <aside aria-label="Made for you" className="hidden w-80 shrink-0 space-y-4 pt-8 lg:block">
      {user ? (
        <>
          <NewTracksBox />
          <LikesBox />
          <HistoryBox />
          <SuggestedArtistsBox />
        </>
      ) : (
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 text-center">
          <h2 className="text-base font-bold">Made for you</h2>
          <p className="mt-2 text-sm text-zinc-400">Sign in to see personalised content made for you.</p>
          <Link href="/signin?next=/discover" className="mt-4 inline-flex h-9 items-center rounded-full bg-orange-700 px-6 text-sm font-semibold text-white hover:bg-orange-600">Sign in</Link>
        </section>
      )}
    </aside>
  );
}
