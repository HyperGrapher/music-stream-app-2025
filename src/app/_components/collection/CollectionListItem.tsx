"use client";

import { formatDistanceToNow } from "date-fns";
import { Pause, Play, Repeat2 } from "lucide-react";
import Link from "next/link";
import { memo, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";

import { ARTWORK_SIZES } from "@/lib/artwork";
import { genreLabel } from "@/lib/genres";
import { usePlayerStore } from "@/store/player";

import { CollectionActionBar } from "./CollectionActionBar";
import { CollectionTrackList } from "./CollectionTrackList";
import { CollectionWaveform } from "./CollectionWaveform";
import { collectionMeta, type ListedCollection, type ListedTrack, TYPE_LABEL } from "./types";
import { useCollectionQueue } from "./useCollectionQueue";

export const SHOWN_TRACKS = 5;

/**
 * A playlist or album in a listing (profile, feed, search, tags, library): the same look as a single-track item
 * (artwork, play button, title, waveform, actions), plus its first five numbered tracks and "View N tracks".
 */
export const CollectionListItem = memo(function CollectionListItem({ collection, previewTracks, reposter }: { collection: ListedCollection; previewTracks: ListedTrack[]; reposter?: string }) {
  const getTracks = useCollectionQueue(collection, previewTracks);
  const { isCurrent, playing, togglePlay, playContext } = usePlayerStore(useShallow((s) => ({
    isCurrent: s.contextCollectionId === collection.id && s.status !== "idle",
    playing: s.contextCollectionId === collection.id && s.status === "playing",
    togglePlay: s.togglePlay,
    playContext: s.playContext,
  })));
  const entries = useMemo(() => previewTracks.slice(0, SHOWN_TRACKS).map((track, position) => ({ ...track, available: true as const, position })), [previewTracks]);
  const year = new Date(collection.releaseDate ?? collection.publishedAt ?? collection.createdAt).getFullYear();
  const when = collection.publishedAt ?? collection.createdAt;
  const start = async () => {
    if (isCurrent) return togglePlay();
    const all = await getTracks();
    if (all[0]) playContext(all, all[0], collectionMeta(collection));
  };

  return (
    <article className="group/item border-b border-zinc-800/80 py-5 first:pt-0" data-testid="collection-item">
      {reposter && (
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-400"><Repeat2 className="h-3.5 w-3.5" /> {reposter} reposted</p>
      )}
      <div className="flex gap-4 lg:gap-5">
        <Link href={collection.permalink} className="relative h-32 w-32 shrink-0 self-start overflow-hidden rounded bg-zinc-900 sm:h-36 sm:w-36 lg:h-44 lg:w-44">
          <img src={collection.artworkUrl ?? "/placeholder-track.jpg"} srcSet={collection.artworkSrcSet ?? undefined} sizes={ARTWORK_SIZES.listItem} alt={`${collection.title} artwork`} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover/item:scale-[1.02]" />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-3">
            <button type="button" onClick={() => void start()} aria-label={playing ? `Pause ${collection.title}` : `Play ${collection.title}`} className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-black transition hover:scale-105 hover:bg-orange-500 hover:text-white">
              {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
            </button>
            <div className="min-w-0 flex-1">
              <Link href={`/${collection.owner.username}`} className="block truncate py-0.5 text-sm font-medium text-zinc-400 transition hover:text-zinc-300">{collection.owner.name}</Link>
              <Link href={collection.permalink} className="block truncate text-base font-semibold text-zinc-100 transition hover:text-orange-500">
                {collection.title} <span className="font-normal text-zinc-400">{TYPE_LABEL[collection.type] ?? "Set"}{collection.isPlaylist ? "" : ` · ${year}`}</span>
              </Link>
            </div>
            <div className="hidden shrink-0 flex-col items-end gap-2 sm:flex">
              <time className="text-xs text-zinc-400">{formatDistanceToNow(new Date(when), { addSuffix: true })}</time>
              {collection.genre && <span className="rounded-full bg-zinc-800 px-3 py-1 text-xs text-zinc-300"># {genreLabel(collection.genre)}</span>}
            </div>
          </div>

          <div className="mt-3">
            <CollectionWaveform collection={collection} first={previewTracks[0]} getTracks={getTracks} />
          </div>
        </div>
      </div>

      <div className="mt-4 sm:ml-0">
        <CollectionTrackList collection={collection} entries={entries} getTracks={getTracks} />
        {collection.trackCount > SHOWN_TRACKS && (
          <Link href={collection.permalink} className="mt-2 inline-block px-2 py-1 text-sm font-semibold text-zinc-300 hover:text-white">View {collection.trackCount} tracks</Link>
        )}
        <div className="mt-3 px-2"><CollectionActionBar collection={collection} getTracks={getTracks} /></div>
      </div>
    </article>
  );
});
