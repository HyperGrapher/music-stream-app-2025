"use client";

import { useCallback } from "react";
import { useShallow } from "zustand/react/shallow";

import { usePlayerStore } from "@/store/player";

import { CollectionTrackRow } from "./CollectionTrackRow";
import { collectionMeta, type ListedTrack } from "./types";

export type TrackEntry = ({ available: true; position: number } & ListedTrack) | { available: false; position: number; id: string };

/** Numbered tracks of a playlist/album. Playing one starts the whole collection from it; the playing one toggles pause. */
export function CollectionTrackList({ collection, entries, getTracks, label = "Tracks" }: { collection: { id: string; title: string }; entries: TrackEntry[]; getTracks: () => Promise<ListedTrack[]>; label?: string }) {
  const { currentId, contextId, togglePlay, playContext } = usePlayerStore(useShallow((s) => ({ currentId: s.currentTrack?.id, contextId: s.contextCollectionId, togglePlay: s.togglePlay, playContext: s.playContext })));
  const play = useCallback(
    async (track: ListedTrack) => {
      if (currentId === track.id && contextId === collection.id) return togglePlay();
      const all = await getTracks();
      playContext(all, all.find((t) => t.id === track.id) ?? track, collectionMeta(collection));
    },
    [collection, contextId, currentId, getTracks, playContext, togglePlay],
  );
  return (
    <ol aria-label={label} className="space-y-0.5">
      {entries.map((entry, index) =>
        entry.available ? (
          <CollectionTrackRow key={entry.id} track={entry} index={index} collectionId={collection.id} onPlay={play} />
        ) : (
          <li key={entry.id} data-testid="unavailable-track" className="px-2 py-3 text-sm text-zinc-400">{index + 1}. This track is not available</li>
        ),
      )}
    </ol>
  );
}
