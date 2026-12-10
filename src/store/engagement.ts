import { create } from "zustand";

/**
 * ARCH-03: the last known like state of a track, shared by every like button (page, player bar, sheet, lists).
 * An entry remembers which server values (`base*`) it was derived from; it only applies while a button still holds
 * those same server values, so fresher data from a refresh or navigation always wins over an old entry.
 */
export interface TrackLikeEntry {
  liked: boolean;
  count: number;
  baseLiked: boolean;
  baseCount: number;
}

interface EngagementState {
  tracks: Record<string, TrackLikeEntry>;
  setTrackLike: (trackId: string, entry: TrackLikeEntry) => void;
}

export const useEngagement = create<EngagementState>((set) => ({
  tracks: {},
  setTrackLike: (trackId, entry) => set((state) => ({ tracks: { ...state.tracks, [trackId]: entry } })),
}));
