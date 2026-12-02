"use client";

import { Pause, Play } from "lucide-react";
import { useCallback } from "react";
import { useShallow } from "zustand/react/shallow";

import { cn } from "@/lib/utils";
import { usePlayerStore, type ContextMeta } from "@/store/player";
import type { PlayerTrack } from "@/types/player-track";

import { PadButton, type PadButtonProps } from "./PadButton";

interface PlayPadProps extends Omit<PadButtonProps, "onClick" | "children" | "variant"> {
  track: PlayerTrack;
  /** The list the track belongs to; it becomes the player queue (same contract as TrackCard). */
  queue: PlayerTrack[];
  context?: ContextMeta;
  /** Pad look when this track is not the current one. The current track is always ember. */
  idleVariant?: "pad" | "ember";
}

/**
 * Drum-pad play/pause for one track in a list (docs/styling-prd.md 3.2). Starts the track with `queue` as its context,
 * or toggles it when it is already the current track. While loading, the icon pulses.
 */
export function PlayPad({ track, queue, context, idleVariant = "pad", size = "icon", className, ...props }: PlayPadProps) {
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
    <PadButton
      {...props}
      size={size}
      variant={isCurrent ? "ember" : idleVariant}
      onClick={onClick}
      aria-label={`${isPlaying ? "Pause" : "Play"} ${track.title}`}
      aria-pressed={isPlaying}
      className={cn(isLoading && "[&_svg]:animate-pulse", className)}
    >
      {isPlaying ? <Pause className="fill-current" /> : <Play className="translate-x-px fill-current" />}
    </PadButton>
  );
}
