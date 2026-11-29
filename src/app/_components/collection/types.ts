import type { PlayerTrack } from "@/types/player-track";

/** A playlist/album as listings and the collection page hand it to the shared UI. */
export interface ListedCollection {
  id: string;
  title: string;
  permalink: string;
  type: string;
  isPlaylist: boolean;
  visibility: string;
  trackCount: number;
  genre: string | null;
  createdAt: Date | string;
  releaseDate: Date | string | null;
  publishedAt: Date | string | null;
  likeCount: number;
  repostCount: number;
  ownerId: string;
  owner: { name: string; username: string };
  artworkUrl: string | null;
  artworkSrcSet: string | null;
  likedByMe: boolean;
  repostedByMe: boolean;
}

export type ListedTrack = PlayerTrack & { user?: { name: string; username?: string; image?: string | null } };

export const TYPE_LABEL: Record<string, string> = { PLAYLIST: "Playlist", ALBUM: "Album", EP: "EP", SINGLE: "Single", COMPILATION: "Compilation" };

export const collectionMeta = (collection: { id: string; title: string }) => ({ name: collection.title, source: "COLLECTION" as const, collectionId: collection.id });
