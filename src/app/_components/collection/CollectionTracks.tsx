"use client";

import { useMemo } from "react";

import { CollectionTrackList, type TrackEntry } from "./CollectionTrackList";
import type { ListedTrack } from "./types";

/** The full track list of the collection page: everything is already loaded, so playing never has to fetch. */
export function CollectionTracks({ collection, entries }: { collection: { id: string; title: string }; entries: TrackEntry[] }) {
  const playable = useMemo(() => entries.flatMap((entry) => (entry.available ? [entry as ListedTrack] : [])), [entries]);
  const getTracks = useMemo(() => async () => playable, [playable]);
  return <CollectionTrackList collection={collection} entries={entries} getTracks={getTracks} />;
}
