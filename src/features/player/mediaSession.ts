"use client";

import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";

import { usePlayerStore } from "@/store/player";

// MediaSession API support (PL-P8)
export function useMediaSession() {
  // PERF-01: the position only matters every 5 s here, so the controller does not re-render on each timeupdate.
  const positionBucket = usePlayerStore((state) => Math.floor(state.currentTime / 5));
  const { currentTrack, status, duration, play, pause, nextTrack, previousTrack, seek } = usePlayerStore(
    useShallow((state) => ({
      currentTrack: state.currentTrack,
      status: state.status,
      duration: state.duration,
      play: state.play,
      pause: state.pause,
      nextTrack: state.nextTrack,
      previousTrack: state.previousTrack,
      seek: state.seek,
    })),
  );

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;

    if (currentTrack) {
      // Every rendition, so the OS picks the size it needs; type and size are left for the browser to detect.
      const srcSet = currentTrack.artworkSrcSet
        ?.split(",")
        .map((entry) => entry.trim().split(/\s+/))
        .flatMap(([src, w]) => (src && w ? [{ src, sizes: `${Number.parseInt(w, 10)}x${Number.parseInt(w, 10)}` }] : []));
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artistName ?? currentTrack.user?.name ?? "Unknown Artist",
        album: currentTrack.albumId ?? "",
        artwork: srcSet?.length ? srcSet : currentTrack.artworkUrl ? [{ src: currentTrack.artworkUrl }] : [],
      });
    } else {
      navigator.mediaSession.metadata = null;
    }

    navigator.mediaSession.playbackState = status === "playing" ? "playing" : status === "paused" ? "paused" : "none";

    navigator.mediaSession.setActionHandler("play", () => play());
    navigator.mediaSession.setActionHandler("pause", () => pause());
    navigator.mediaSession.setActionHandler("nexttrack", () => nextTrack());
    navigator.mediaSession.setActionHandler("previoustrack", () => previousTrack());
    navigator.mediaSession.setActionHandler("seekto", (details) => {
      if (details.seekTime !== undefined) seek(details.seekTime);
    });
    navigator.mediaSession.setActionHandler("seekbackward", (details) => seek(Math.max(0, usePlayerStore.getState().currentTime - (details.seekOffset ?? 10))));
    navigator.mediaSession.setActionHandler("seekforward", (details) => seek(usePlayerStore.getState().currentTime + (details.seekOffset ?? 10)));

    return () => {
      for (const action of ["play", "pause", "nexttrack", "previoustrack", "seekto", "seekbackward", "seekforward"] as const) {
        navigator.mediaSession.setActionHandler(action, null);
      }
    };
  }, [currentTrack, status, play, pause, nextTrack, previousTrack, seek]);

  // Keep the OS scrubber in step (setPositionState must always satisfy position <= duration).
  useEffect(() => {
    if (!("mediaSession" in navigator) || !currentTrack || !(duration > 0)) return;
    try {
      navigator.mediaSession.setPositionState({ duration, position: Math.min(usePlayerStore.getState().currentTime, duration), playbackRate: 1 });
    } catch {
      // Unsupported value combinations are ignored.
    }
  }, [currentTrack, duration, positionBucket]);  
}
