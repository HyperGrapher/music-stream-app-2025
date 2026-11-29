"use client";

import { Link2, ListEnd, Share2 } from "lucide-react";
import { toast } from "sonner";

import { RepostButton } from "@/app/_components/RepostButton";
import { absoluteUrl, copyText } from "@/components/player/TrackMenu";
import { useDialogs } from "@/store/dialogs";
import { usePlayerStore } from "@/store/player";

import { CollectionLikeButton } from "./CollectionLikeButton";
import type { ListedCollection, ListedTrack } from "./types";

export const barButton = "inline-flex h-8 items-center gap-1.5 rounded border border-zinc-700 bg-zinc-900 px-2.5 text-xs font-semibold text-zinc-300 transition hover:border-zinc-500 hover:text-white";

/** Like, Repost, Share, Copy link and Add to Next up for the whole playlist/album (not for one track). */
export function CollectionActionBar({ collection, getTracks }: { collection: ListedCollection; getTracks: () => Promise<ListedTrack[]> }) {
  const isPrivate = collection.visibility !== "PUBLIC";
  const secret = /\/s-([^/]+)$/.exec(collection.permalink)?.[1] ?? null;
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  return (
    <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
      <CollectionLikeButton id={collection.id} ownerId={collection.ownerId} isPrivate={isPrivate} initialLiked={collection.likedByMe} initialCount={collection.likeCount} secret={isPrivate ? secret : null} className={barButton} />
      <RepostButton kind="collection" id={collection.id} ownerId={collection.ownerId} isPrivate={isPrivate} initialReposted={collection.repostedByMe} initialCount={collection.repostCount} variant="pill" className={barButton} />
      <button type="button" className={barButton} aria-label="Share" onClick={() => useDialogs.getState().openShare({ kind: "set", id: collection.id, title: collection.title, path: collection.permalink, isPrivate, secret: isPrivate ? secret : null })}><Share2 className="h-3.5 w-3.5" /></button>
      <button type="button" className={barButton} aria-label="Copy link" onClick={() => copyText(absoluteUrl(collection.permalink))}><Link2 className="h-3.5 w-3.5" /></button>
      <button
        type="button"
        className={barButton}
        aria-label="Add to Next up"
        title="Add to Next up"
        onClick={async () => {
          const tracks = await getTracks();
          for (const track of tracks) addToQueue(track);
          toast.success(`Added ${tracks.length} ${tracks.length === 1 ? "track" : "tracks"} to Next up`);
        }}
      ><ListEnd className="h-4 w-4" /></button>
    </div>
  );
}
