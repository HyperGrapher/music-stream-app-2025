"use client";

import { formatDistanceToNow } from "date-fns";
import { Flag, Pause, Pencil, Play, Shuffle } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";

import { startReport } from "@/components/player/ReportDialog";
import { useUser } from "@/hooks/useUser";
import { ARTWORK_SIZES } from "@/lib/artwork";
import { genreLabel } from "@/lib/genres";
import { usePlayerStore } from "@/store/player";

import { iconActionButton } from "@/app/_components/action-buttons";
import { CollectionActionBar, barButton } from "./CollectionActionBar";
import { CollectionWaveform } from "./CollectionWaveform";
import { collectionMeta, type ListedCollection, type ListedTrack, TYPE_LABEL } from "./types";

/** Header of the playlist/album page: like the track hero (artwork, play, title, waveform, actions) but with no comment avatars. */
export function CollectionHero({ collection, tracks, editHref }: { collection: ListedCollection; tracks: ListedTrack[]; editHref?: string }) {
  const { user } = useUser();
  const { isCurrent, playing, togglePlay, playContext, toggleShuffle, shuffle } = usePlayerStore(useShallow((s) => ({
    isCurrent: s.contextCollectionId === collection.id && s.status !== "idle",
    playing: s.contextCollectionId === collection.id && s.status === "playing",
    togglePlay: s.togglePlay,
    playContext: s.playContext,
    toggleShuffle: s.toggleShuffle,
    shuffle: s.shuffle,
  })));
  const getTracks = useMemo(() => async () => tracks, [tracks]);
  const year = new Date(collection.releaseDate ?? collection.publishedAt ?? collection.createdAt).getFullYear();
  const when = collection.publishedAt ?? collection.createdAt;
  const meta = collectionMeta(collection);

  return (
    <section className="relative overflow-hidden rounded-xl border border-zinc-800 bg-black">
      {collection.artworkUrl && <img src={collection.artworkUrl} alt="" fetchPriority="low" decoding="async" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-3xl" />}
      <div className="absolute inset-0 bg-gradient-to-r from-black via-black/95 to-black/60" />
      <div className="relative grid min-h-[380px] gap-8 p-6 md:grid-cols-[minmax(0,1fr)_320px] lg:p-8">
        <div className="flex min-w-0 flex-col">
          <div className="flex items-start gap-4">
            <button
              type="button"
              disabled={tracks.length === 0}
              onClick={() => (isCurrent ? togglePlay() : tracks[0] && playContext(tracks, tracks[0], meta))}
              aria-label={playing ? `Pause ${collection.title}` : `Play ${collection.title}`}
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-black/70 text-white transition hover:scale-105 hover:border-orange-500 hover:text-orange-500 disabled:opacity-40"
            >
              {playing ? <Pause className="h-7 w-7 fill-current" /> : <Play className="ml-1 h-7 w-7 fill-current" />}
            </button>
            <div className="min-w-0 flex-1 pt-0.5">
              <h1 className="truncate text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">{collection.title}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-zinc-400">
                <Link href={`/${collection.owner.username}`} className="transition hover:text-orange-500">{collection.owner.name}</Link>
                <span>·</span>
                <span>{TYPE_LABEL[collection.type] ?? "Set"}{collection.isPlaylist ? "" : ` · ${year}`}</span>
                <span>·</span>
                <span>{collection.trackCount} {collection.trackCount === 1 ? "track" : "tracks"}</span>
                <span>·</span>
                <span>{formatDistanceToNow(new Date(when), { addSuffix: true })}</span>
                {collection.genre && <span className="rounded-full bg-zinc-800 px-3 py-0.5 text-xs text-zinc-300"># {genreLabel(collection.genre)}</span>}
              </div>
            </div>
          </div>

          <div className="mt-auto pt-10">
            <CollectionWaveform collection={collection} first={tracks[0]} getTracks={getTracks} variant="detail" height={142} />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <CollectionActionBar collection={collection} getTracks={getTracks} />
            <button
              type="button"
              disabled={tracks.length === 0}
              aria-label="Shuffle"
              aria-pressed={shuffle}
              className={barButton}
              onClick={() => {
                const first = tracks[Math.floor(Math.random() * tracks.length)];
                if (!first) return;
                playContext(tracks, first, meta);
                if (!shuffle) toggleShuffle();
              }}
            ><Shuffle className="h-3.5 w-3.5" /></button>
            {editHref && <Link href={editHref} className={barButton} aria-label="Edit"><Pencil className="h-3.5 w-3.5" /> Edit</Link>}
            {user?.id !== collection.ownerId && (
              <button type="button" aria-label="Report" className={iconActionButton} onClick={() => startReport(!!user, { targetType: "COLLECTION", targetId: collection.id, label: collection.title })}><Flag className="h-3.5 w-3.5" /></button>
            )}
          </div>
        </div>

        <div className="relative order-first aspect-square w-full self-center overflow-hidden rounded-lg bg-zinc-900 shadow-2xl md:order-last">
          <img src={collection.artworkUrl ?? "/placeholder-track.jpg"} srcSet={collection.artworkSrcSet ?? undefined} sizes={ARTWORK_SIZES.hero} alt={`${collection.title} artwork`} fetchPriority="high" className="h-full w-full object-cover" />
        </div>
      </div>
    </section>
  );
}
