"use client";

import { useCallback } from "react";

import { api } from "@/trpc/react";

import type { ListedTrack } from "./types";

/** Resolves every playable track of a collection: the five a listing already has, or all of them when it is longer. */
export function useCollectionQueue(collection: { id: string; trackCount: number; secret?: string | null }, preview: ListedTrack[]) {
  const utils = api.useUtils();
  return useCallback(async (): Promise<ListedTrack[]> => {
    if (preview.length >= collection.trackCount) return preview;
    try {
      const all = await utils.collections.tracksOf.fetch({ collectionId: collection.id, secret: collection.secret ?? undefined }, { staleTime: 60_000 });
      return all.length > 0 ? (all) : preview;
    } catch {
      return preview;
    }
  }, [collection.id, collection.trackCount, collection.secret, preview, utils]);
}
