import { create } from "zustand";

import type { RouterOutputs } from "@/trpc/react";

export type PostArtist = RouterOutputs["feed"]["postsViewer"]["artists"][number];

/** The full-screen "New tracks" viewer: which artist it opens on (its data is fetched when it opens). While open the global player bar is hidden. */
interface PostsViewerState {
  startId: string | null;
  open: (startId: string) => void;
  close: () => void;
}

export const usePostsViewer = create<PostsViewerState>((set) => ({
  startId: null,
  open: (startId) => set({ startId }),
  close: () => set({ startId: null }),
}));
