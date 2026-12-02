"use client";

import { useShallow } from "zustand/react/shallow";

import { usePlayerStore } from "@/store/player";

/** Tells visitors that the hero visualizer is driven by what they play (and what it is showing right now). */
export function NowVisualizing() {
  const { title, artist, playing } = usePlayerStore(
    useShallow((s) => ({
      title: s.currentTrack?.title ?? null,
      artist: s.currentTrack?.artistName ?? s.currentTrack?.user?.name ?? null,
      playing: s.status === "playing",
    })),
  );

  return (
    <p className="eyebrow flex min-w-0 items-center gap-2.5 text-paper-mute" aria-live="polite">
      <span aria-hidden className={`flex h-3 items-end gap-[2px] ${playing ? "text-ember-500" : "text-paper-mute"}`}>
        {[0, 220, 110].map((delay) => (
          <span key={delay} className={`h-3 w-[2px] origin-bottom bg-current ${playing ? "animate-eq" : "scale-y-50"}`} style={{ animationDelay: `${delay}ms` }} />
        ))}
      </span>
      {playing && title ? (
        <span className="truncate">
          Visualizing <span className="text-paper">{title}</span>
          {artist ? ` · ${artist}` : ""}
        </span>
      ) : (
        <span className="truncate">Press play on any track and watch this space</span>
      )}
    </p>
  );
}
