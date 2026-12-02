import Link from "next/link";

import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/server/session-user";

import { LikesBox, HistoryBox, NewTracksBox, SuggestedArtistsBox } from "./boxes";

const asideClass = "no-scrollbar hidden w-[21rem] shrink-0 self-start space-y-4 overflow-y-auto px-3 py-8 lg:sticky lg:top-0 lg:-mx-3 lg:block lg:max-h-screen lg:pb-28";

/** Shown while the server resolves the session: the column (and its width) is reserved at once so the main content never reflows. */
export function DiscoverSidebarSkeleton() {
  const box = "rounded-xl border border-zinc-800 bg-zinc-900/60 p-4";
  return (
    <aside aria-hidden className={asideClass}>
      <section className={box}><Skeleton className="mb-3 h-3 w-24" /><div className="flex gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-16 shrink-0 rounded-full" />)}</div><div className="h-5" /></section>
      {[0, 1, 2].map((i) => <section key={i} className={box}><Skeleton className="mb-3 h-3 w-28" /><div className="flex gap-3"><Skeleton className="h-16 w-16 shrink-0 rounded" /><div className="flex-1 space-y-2 pt-1"><Skeleton className="h-3 w-1/3" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /></div></div></section>)}
    </aside>
  );
}

/**
 * Right-hand column of `/discover` on wide screens. Every box is a client component that loads its own data,
 * so the page itself never waits for the sidebar. Visitors get one sign-in prompt instead.
 */
export async function DiscoverSidebar() {
  const user = await getSessionUser();
  return (
    <aside aria-label="Made for you" className={asideClass}>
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
          <Link href="/signin?next=/discover" className={buttonVariants({ variant: "primary", size: "sm", className: "mt-4 px-6" })}>Sign in</Link>
        </section>
      )}
    </aside>
  );
}
