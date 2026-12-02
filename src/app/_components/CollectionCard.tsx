import Link from "next/link";

import { ARTWORK_SIZES } from "@/lib/artwork";

interface CollectionCardProps {
  collection: {
    title: string;
    permalink: string;
    type: string;
    isPlaylist: boolean;
    trackCount: number;
    artworkUrl: string | null;
    artworkSrcSet: string | null;
  };
  /** Small label above the title, e.g. "Reposted". */
  badge?: string;
}

const TYPE_LABEL: Record<string, string> = { PLAYLIST: "Playlist", ALBUM: "Album", EP: "EP", SINGLE: "Single", COMPILATION: "Compilation" };

export function CollectionCard({ collection, badge }: CollectionCardProps) {
  return (
    <Link href={collection.permalink} className="group block min-w-0 rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ember-400">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-ink-900 ring-1 ring-line transition-[translate,box-shadow] duration-[var(--dur-base)] ease-out-expo group-hover:shadow-card group-hover:ring-line-strong motion-safe:group-hover:-translate-y-1">
        <img
          src={collection.artworkUrl ?? "/placeholder-track.jpg"}
          srcSet={collection.artworkSrcSet ?? undefined}
          sizes={ARTWORK_SIZES.card}
          alt={`${collection.title} artwork`}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-[var(--dur-reveal)] ease-out-expo motion-safe:group-hover:scale-[1.04]"
        />
      </div>
      {badge && <p className="eyebrow mt-3 text-ember-400">{badge}</p>}
      <p className={`${badge ? "mt-1 " : "mt-3 "}truncate text-sm font-semibold text-paper transition-colors group-hover:text-ember-400`}>{collection.title}</p>
      <p className="text-xs text-paper-mute">
        {TYPE_LABEL[collection.type] ?? collection.type} · {collection.trackCount} {collection.trackCount === 1 ? "track" : "tracks"}
      </p>
    </Link>
  );
}
