"use client";

import { memo, useCallback } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  MessageCircle,
  Pause,
  Play,
  Link2,
  Share2,
} from "lucide-react";
import Link from "next/link";
import { useShallow } from "zustand/react/shallow";

import { useTrackWaveform } from "@/hooks/useTrackWaveform";
import { usePlayerStore, type ContextMeta } from "@/store/player";
import { useDialogs } from "@/store/dialogs";
import { TrackMenu, copyText, absoluteUrl } from "@/components/player/TrackMenu";
import type { PlayerTrack as Track } from "@/types/player-track";
import { actionButton, iconActionButton } from "./action-buttons";
import { LikeButton } from "./LikeButton";
import { RepostButton } from "./RepostButton";
import WaveformVisualizer from "./WaveformVisualizer";
import { ARTWORK_SIZES } from "@/lib/artwork";
import { genreLabel } from "@/lib/genres";
import { formatCount } from "@/lib/utils";
import { transportVariants } from "@/components/brand/TransportButton";

interface WaveformTrackItemProps {
  track: Track & {
    user?: { name: string; username?: string; image?: string | null };
  };
  playlist?: Track[];
  /** Where the list comes from: names the queue and credits plays (collection page, profile, ...). */
  context?: ContextMeta;
}

/** Animated bars next to the title of the track that is playing. */
function Equaliser() {
  return (
    <span className="mr-2 inline-flex h-3 items-end gap-0.5 align-baseline" aria-label="Playing" role="img">
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="w-0.5 animate-pulse motion-reduce:animate-none bg-orange-700" style={{ height: `${60 + delay / 5}%`, animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

const actionClass = actionButton;
const iconActionClass = iconActionButton;

export const WaveformTrackItem = memo(function WaveformTrackItem({
  track,
  playlist,
  context,
}: WaveformTrackItemProps) {
  const { peaks, isLoading, error } = useTrackWaveform(
    track.waveformUrl,
    track.waveformStatus === "FAILED",
  );
  const currentTime = usePlayerStore((state) =>
    state.currentTrack?.id === track.id ? state.currentTime : 0,
  );
  const {
    isCurrentTrack,
    isPlaying,
    togglePlay,
    playContext,
    seek,
  } = usePlayerStore(useShallow(
    (state) => ({
      isCurrentTrack: state.currentTrack?.id === track.id,
      isPlaying:
        state.currentTrack?.id === track.id && state.status === "playing",
      togglePlay: state.togglePlay,
      playContext: state.playContext,
      seek: state.seek,
    })));

  const playFromQueue = useCallback(() => {
    playContext(playlist?.length ? playlist : [track], track, context);
  }, [context, playContext, playlist, track]);

  const handlePlayPause = useCallback(() => {
    if (isCurrentTrack) togglePlay();
    else playFromQueue();
  }, [isCurrentTrack, playFromQueue, togglePlay]);

  const handleSeek = useCallback(
    (position: number) => {
      if (!isCurrentTrack) playFromQueue();
      seek(position);
    },
    [isCurrentTrack, playFromQueue, seek],
  );

  const artistName = track.user?.name ?? "Unknown artist";
  const artworkSize = "h-32 w-32 sm:h-36 sm:w-36 lg:h-44 lg:w-44";

  return (
    <article className="group/item border-b border-zinc-800/80 py-5 first:pt-0">
      <div className="flex gap-4 lg:gap-5">
        <Link
          href={track.permalink ?? "#"}
          className={`${artworkSize} relative shrink-0 self-start overflow-hidden rounded bg-zinc-900`}
        >
          <img
            src={track.artworkUrl ?? "/placeholder-track.jpg"}
            srcSet={track.artworkSrcSet ?? undefined}
            sizes={ARTWORK_SIZES.listItem}
            alt={`${track.title} artwork`}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover/item:scale-[1.02]"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={handlePlayPause}
              className={transportVariants({ size: "md", className: "mt-0.5" })}
              data-playing={isPlaying || undefined}
              aria-label={
                isPlaying ? `Pause ${track.title}` : `Play ${track.title}`
              }
            >
              {isPlaying ? (
                <Pause />
              ) : (
                <Play className="translate-x-[1.5px]" />
              )}
            </button>

            <div className="min-w-0 flex-1">
              <Link
                href={track.user?.username ? `/${track.user.username}` : "#"}
                className="block truncate py-0.5 text-sm font-medium text-zinc-400 transition hover:text-zinc-300"
              >
                {artistName}
              </Link>
              <Link
                href={track.permalink ?? "#"}
                className="block truncate text-base font-semibold text-zinc-100 transition hover:text-orange-500"
              >
                {isPlaying ? <Equaliser /> : null}
                {track.title}
              </Link>
            </div>

            <div className="hidden shrink-0 flex-col items-end gap-2 sm:flex">
              {track.createdAt && (
                <time className="text-xs text-zinc-400">
                  {formatDistanceToNow(new Date(track.createdAt), {
                    addSuffix: true,
                  })}
                </time>
              )}
              {track.genre && (
                <span className="rounded-full bg-zinc-800 px-3 py-1 text-xs text-zinc-300">
                  # {genreLabel(track.genre)}
                </span>
              )}
            </div>
          </div>

          <div className="mt-3">
            <WaveformVisualizer
              waveformData={peaks}
              duration={track.duration}
              currentTime={currentTime}
              onSeek={handleSeek}
              height={72}
              variant="list"
              isLoading={isLoading}
            />
            {error && (
              <p className="mt-1 text-[11px] text-red-400">
                Waveform unavailable
              </p>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <LikeButton
              trackId={track.id}
              creatorId={track.userId}
              access={track.accessQuery}
              isPrivate={track.isPrivate}
              initialLiked={track.likedByMe}
              initialCount={track.likeCount ?? 0}
              variant="pill"
              className={actionClass}
            />
            <RepostButton kind="track" id={track.id} ownerId={track.userId} isPrivate={track.isPrivate} initialReposted={track.repostedByMe} initialCount={track.repostCount ?? 0} variant="pill" className={actionClass} />
            <button
              type="button"
              className={iconActionClass}
              aria-label="Share track"
              onClick={() => track.permalink && useDialogs.getState().openShare({ kind: "track", id: track.id, title: track.title, path: track.permalink, isPrivate: track.isPrivate, embeddable: track.embeddable, secret: new URLSearchParams(track.accessQuery).get("s"), atSeconds: isCurrentTrack ? currentTime : 0 })}
            >
              <Share2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className={iconActionClass}
              aria-label="Copy track link"
              onClick={() => track.permalink && copyText(absoluteUrl(track.permalink))}
            >
              <Link2 className="h-3.5 w-3.5" />
            </button>
            <TrackMenu track={track} className={iconActionButton} />
            <div className="ml-auto flex items-center gap-4 text-xs text-zinc-400 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden /> {formatCount(track.playCount ?? 0)}<span className="sr-only"> plays</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <MessageCircle className="h-3.5 w-3.5" aria-hidden /> {formatCount(track.commentCount ?? 0)}<span className="sr-only"> comments</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
});

export default WaveformTrackItem;
