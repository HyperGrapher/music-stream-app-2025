"use client";

import { Pause, Play } from "lucide-react";
import { useCallback } from "react";
import { useShallow } from "zustand/react/shallow";

import { cn } from "@/lib/utils";
import { usePlayerStore, type ContextMeta } from "@/store/player";
import type { PlayerTrack } from "@/types/player-track";

import { TransportButton, type TransportButtonProps } from "./TransportButton";

interface PlayPadProps extends Omit<TransportButtonProps, "onClick" | "children" | "playing"> {
  track: PlayerTrack;
  /** The list the track belongs to; it becomes the player queue (same contract as TrackCard). */
  queue: PlayerTrack[];
  context?: ContextMeta;
}

/**
 * Play/pause key for one track in a list (docs/styling-prd.md 3.2b). Starts the track with `queue` as its context,
 * or toggles it when it is already the current track. While loading, the icon pulses; while playing, the halo lights.
 */
export function PlayPad({ track, queue, context, className, ...props }: PlayPadProps) {
  const { isCurrent, status } = usePlayerStore(
    useShallow((s) => ({ isCurrent: s.currentTrack?.id === track.id, status: s.currentTrack?.id === track.id ? s.status : "idle" })),
  );
  const isPlaying = isCurrent && status === "playing";
  const isLoading = isCurrent && status === "loading";

  const onClick = useCallback(() => {
    const state = usePlayerStore.getState();
    if (state.currentTrack?.id === track.id) state.togglePlay();
    else state.playContext(queue, track, context);
  }, [context, queue, track]);

  return (
    <TransportButton
      {...props}
      onClick={onClick}
      playing={isCurrent}
      aria-label={`${isPlaying ? "Pause" : "Play"} ${track.title}`}
      aria-pressed={isPlaying}
      className={cn(isLoading && "[&_svg]:animate-pulse", className)}
    >
      {isPlaying ? <Pause /> : <Play className="translate-x-[1.5px]" />}
    </TransportButton>
  );
}
