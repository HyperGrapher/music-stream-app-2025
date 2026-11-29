"use client";

import { useCallback } from "react";
import { useShallow } from "zustand/react/shallow";

import WaveformVisualizer from "@/app/_components/WaveformVisualizer";
import { useTrackWaveform } from "@/hooks/useTrackWaveform";
import { usePlayerStore } from "@/store/player";

import { collectionMeta, type ListedTrack } from "./types";

/**
 * The waveform of a playlist/album: the track playing from it, or its first track while idle. Clicking it starts the
 * collection (from that track) and seeks. Variant "detail" is the taller header version.
 */
export function CollectionWaveform({ collection, first, getTracks, variant = "list", height = 72 }: { collection: { id: string; title: string }; first: ListedTrack | undefined; getTracks: () => Promise<ListedTrack[]>; variant?: "list" | "detail"; height?: number }) {
  const { playing, currentTime, playContext, seek } = usePlayerStore(useShallow((s) => ({
    playing: s.contextCollectionId === collection.id ? s.currentTrack : null,
    currentTime: s.contextCollectionId === collection.id ? s.currentTime : 0,
    playContext: s.playContext,
    seek: s.seek,
  })));
  const shown = (playing) ?? first;
  const { peaks, isLoading } = useTrackWaveform(shown?.waveformUrl, shown?.waveformStatus === "FAILED");
  const onSeek = useCallback(
    async (position: number) => {
      if (!shown) return;
      if (!playing) {
        const all = await getTracks();
        playContext(all, all.find((t) => t.id === shown.id) ?? shown, collectionMeta(collection));
      }
      seek(position);
    },
    [collection, getTracks, playContext, playing, seek, shown],
  );
  if (!shown) return null;
  return <WaveformVisualizer waveformData={peaks} duration={shown.duration} currentTime={playing ? currentTime : 0} onSeek={onSeek} height={height} variant={variant} isLoading={isLoading} />;
}
