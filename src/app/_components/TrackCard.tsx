"use client";

import { memo } from "react";
import { Headphones } from "lucide-react";
import Link from "next/link";

import { useHoverPreview } from "@/hooks/useHoverPreview";
import { genreLabel } from "@/lib/genres";
import { formatCount, formatDuration } from "@/lib/utils";
import { usePlayerStore, type ContextMeta } from "@/store/player";
import { PlayPad } from "@/components/brand/PlayPad";
import { TrackMenu } from "@/components/player/TrackMenu";
import type { PlayerTrack } from "@/types/player-track";
import { ARTWORK_SIZES } from "@/lib/artwork";

type CardTrack = PlayerTrack & { user?: { name: string; image?: string | null } };

interface TrackCardProps {
  track: CardTrack;
  /** The list this card belongs to: becomes the player queue when a card is played. */
  playlist: CardTrack[];
  context?: ContextMeta;
}

export const TrackCard = memo(function TrackCard({ track, playlist, context }: TrackCardProps) {
  const isCurrentTrack = usePlayerStore((state) => state.currentTrack?.id === track.id);

  const preview = useHoverPreview(track);

  return (
    <article className="group min-w-0">
      <div
        className={`relative aspect-square overflow-hidden rounded-xl bg-ink-900 ring-1 transition-[translate,box-shadow] duration-[var(--dur-base)] ease-out-expo motion-safe:group-hover:-translate-y-1 group-hover:shadow-card ${
          isCurrentTrack ? "shadow-[0_0_40px_-14px_var(--color-ember-500)] ring-ember-500/60" : "ring-line group-hover:ring-line-strong"
        }`}
        {...preview}
      >
        <Link href={track.permalink ?? "#"} className="block h-full w-full" tabIndex={-1}>
          <img
            src={track.artworkUrl ?? "/placeholder-track.jpg"}
            srcSet={track.artworkSrcSet ?? undefined}
            sizes={ARTWORK_SIZES.card}
            alt={`${track.title} artwork`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-[var(--dur-reveal)] ease-out-expo motion-safe:group-hover:scale-[1.04]"
          />
        </Link>
        <div
          className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950/80 via-transparent to-transparent transition-opacity ${
            isCurrentTrack ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          }`}
        />
        <PlayPad
          track={track}
          queue={playlist}
          context={context}
          idleVariant="ember"
          className={`absolute right-3 bottom-3 focus-visible:opacity-100 ${isCurrentTrack ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
        />
        <TrackMenu track={track} className="absolute top-1.5 left-1.5 bg-ink-950/70 backdrop-blur opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100" />
        {track.duration > 0 && (
          <span className="pointer-events-none absolute top-2 right-2 rounded-md bg-ink-950/70 px-1.5 py-0.5 font-mono text-[11px] text-paper tabular-nums backdrop-blur">
            {formatDuration(track.duration)}
          </span>
        )}
      </div>

      <div className="mt-3 min-w-0">
        <Link
          href={track.permalink ?? "#"}
          className="block truncate text-sm leading-6 font-semibold text-paper transition-colors hover:text-ember-400"
          title={track.title}
        >
          {track.title}
        </Link>
        {track.user?.username && (
          <Link
            href={`/${track.user.username}`}
            className="block truncate text-sm leading-6 text-paper-dim transition-colors hover:text-paper"
          >
            {track.user.name}
          </Link>
        )}
        <div className="mt-1 flex items-center gap-3 text-xs text-paper-mute">
          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
            <Headphones className="h-3.5 w-3.5" />
            {formatCount(track.playCount ?? 0)}
          </span>
          {track.genre && <span className="truncate">{genreLabel(track.genre)}</span>}
        </div>
      </div>
    </article>
  );
});
