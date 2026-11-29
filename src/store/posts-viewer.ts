import { create } from "zustand";

import type { RouterOutputs } from "@/trpc/react";

export type PostArtist = RouterOutputs["feed"]["posts"]["artists"][number];

/** The full-screen "New tracks" viewer: which artists it lists and which one it opens on. While open the global player bar is hidden. */
interface PostsViewerState {
  artists: PostArtist[];
  startId: string | null;
  open: (artists: PostArtist[], startId: string) => void;
  close: () => void;
}

export const usePostsViewer = create<PostsViewerState>((set) => ({
  artists: [],
  startId: null,
  open: (artists, startId) => set({ artists, startId }),
  close: () => set({ startId: null }),
}));
