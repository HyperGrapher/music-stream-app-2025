import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { CollectionCard } from "@/app/_components/CollectionCard";
import { Eyebrow } from "@/components/brand/Eyebrow";

/** Shown only from this many liked playlists: fewer would leave the shelf looking empty. */
export const KEPT_TAPES_MIN = 3;

interface Playlist {
  id: string;
  title: string;
  permalink: string;
  type: string;
  isPlaylist: boolean;
  trackCount: number;
  artworkUrl: string | null;
  artworkSrcSet: string | null;
  owner: { name: string };
}

/**
 * "Tapes you kept" on /discover (docs/styling-prd.md 3.9): the playlists you liked, on a shelf lit by a stack of
 * cassettes. The art is cut off at its left edge on purpose, so it sits flush with the panel's left side.
 */
export function KeptTapes({ playlists }: { playlists: Playlist[] }) {
  if (playlists.length < KEPT_TAPES_MIN) return null;
  return (
    <section aria-labelledby="kept-tapes" className="surface relative isolate overflow-hidden rounded-card">
      <div aria-hidden className="relative -z-10 h-36 w-[17rem] max-w-[80%] sm:absolute sm:inset-y-0 sm:left-0 sm:h-auto sm:w-[12.5rem] sm:max-w-none lg:w-[14rem]">
        <img
          src="/images/discover/cassette-stack-400.webp"
          srcSet="/images/discover/cassette-stack-400.webp 400w, /images/discover/cassette-stack-800.webp 800w"
          sizes="(min-width: 640px) 224px, 272px"
          width={400}
          height={588}
          alt=""
          loading="lazy"
          className="size-full object-cover object-[100%_0%] sm:drop-shadow-[8px_0_24px_rgb(0_0_0/0.6)]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent from-40% to-ink-900 sm:via-transparent sm:to-ink-900/80" />
      </div>
      <div aria-hidden className="pointer-events-none absolute -top-24 left-24 -z-20 size-80 rounded-full bg-[radial-gradient(circle,rgb(255_90_31/0.16),transparent_65%)]" />

      <div className="-mt-8 px-4 pb-5 sm:mt-0 sm:py-7 sm:pr-6 sm:pl-[14rem] lg:pl-[16rem]">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <Eyebrow className="mb-2">Your liked playlists</Eyebrow>
            <h2 id="kept-tapes" className="display text-[clamp(1.75rem,3vw,2.5rem)] leading-none text-paper">Tapes you kept</h2>
            <p className="mt-2 max-w-md text-sm text-pretty text-paper-dim">Playlists you liked, rewound and ready. Pick one up where the mood left off.</p>
          </div>
          <Link href="/you/sets" className="hidden flex-none items-center gap-1 text-sm font-semibold text-paper-mute hover:text-paper sm:inline-flex">
            See all <ArrowUpRight className="size-4" />
          </Link>
        </div>

        <ul className="no-scrollbar -mx-1 mt-5 flex snap-x gap-4 overflow-x-auto px-1 pt-1 pb-2">
          {playlists.slice(0, 12).map((playlist) => (
            <li key={playlist.id} className="w-32 shrink-0 snap-start sm:w-40">
              <CollectionCard collection={playlist} />
            </li>
          ))}
        </ul>
        <Link href="/you/sets" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-paper-mute hover:text-paper sm:hidden">
          See all <ArrowUpRight className="size-4" />
        </Link>
      </div>
    </section>
  );
}
