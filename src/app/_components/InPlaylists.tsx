import Link from "next/link";

interface PlaylistRow {
  id: string;
  title: string;
  permalink: string;
  artworkUrl: string | null;
  ownerName: string;
  ownerUsername: string;
}

/** "In playlists" / "Albums from this user" box of the track page side panel: the first three, with "See all" for the whole tab. */
export function InPlaylists({ playlists, seeAllHref, title = "In playlists" }: { playlists: PlaylistRow[]; seeAllHref: string; title?: string }) {
  if (playlists.length === 0) return null;
  return (
    <section aria-label={title} className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
      <div className="flex items-baseline justify-between pb-3">
        <h2 className="text-xs font-bold tracking-wide text-zinc-300 uppercase">{title}</h2>
        <Link href={seeAllHref} className="text-xs font-semibold text-zinc-400 hover:text-white">See all</Link>
      </div>
      <ul className="space-y-3">
        {playlists.slice(0, 3).map((playlist) => (
          <li key={playlist.id} className="flex items-center gap-3">
            <Link href={playlist.permalink} aria-hidden tabIndex={-1} className="h-14 w-14 shrink-0 overflow-hidden rounded bg-zinc-800">
              <img src={playlist.artworkUrl ?? "/placeholder-track.jpg"} alt="" loading="lazy" className="h-full w-full object-cover" />
            </Link>
            <div className="min-w-0">
              <Link href={playlist.permalink} className="block truncate text-sm leading-6 font-semibold hover:text-orange-400">{playlist.title}</Link>
              <Link href={`/${playlist.ownerUsername}`} className="block truncate text-xs text-zinc-400 hover:text-white">{playlist.ownerName}</Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
