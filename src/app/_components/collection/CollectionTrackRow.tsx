"use client";

import { Link2, Pause, Play, Share2 } from "lucide-react";
import Link from "next/link";
import { memo } from "react";
import { useShallow } from "zustand/react/shallow";

import { LikeButton } from "@/app/_components/LikeButton";
import { RepostButton } from "@/app/_components/RepostButton";
import { absoluteUrl, copyText, TrackMenu } from "@/components/player/TrackMenu";
import { formatCount } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { useDialogs } from "@/store/dialogs";
import { usePlayerStore } from "@/store/player";

import type { ListedTrack } from "./types";

const iconButton = "inline-flex h-7 items-center gap-1 rounded px-1.5 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-700 hover:text-white";

/**
 * One numbered track inside a playlist/album. Hover (or keyboard focus) highlights the row and puts a play icon on the
 * artwork; the track that is playing from this collection turns orange and swaps its play count for like, repost, share,
 * copy link and the menu. Hovering any row shows the same actions.
 */
export const CollectionTrackRow = memo(function CollectionTrackRow({ track, index, collectionId, onPlay }: { track: ListedTrack; index: number; collectionId: string; onPlay: (track: ListedTrack) => void }) {
  const { current, playing } = usePlayerStore(useShallow((s) => ({
    current: s.currentTrack?.id === track.id && s.contextCollectionId === collectionId,
    playing: s.currentTrack?.id === track.id && s.contextCollectionId === collectionId && s.status === "playing",
  })));
  const share = () => track.permalink && useDialogs.getState().openShare({ kind: "track", id: track.id, title: track.title, path: track.permalink, isPrivate: track.isPrivate, embeddable: track.embeddable, secret: new URLSearchParams(track.accessQuery).get("s") });
  return (
    <li data-testid="collection-track" className={cn("group/row flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors focus-within:bg-zinc-800/70 hover:bg-zinc-800/70", current && "bg-zinc-800/40")}>
      <button type="button" onClick={() => onPlay(track)} aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`} className="relative h-10 w-10 shrink-0 overflow-hidden rounded bg-zinc-800">
        <img src={track.artworkUrl ?? "/placeholder-track.jpg"} alt="" loading="lazy" className="h-full w-full object-cover" />
        <span className={cn("absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition group-focus-within/row:opacity-100 group-hover/row:opacity-100", current && "opacity-100")}>
          {playing ? <Pause className="h-4 w-4 fill-white text-white" /> : <Play className="h-4 w-4 fill-white text-white" />}
        </span>
      </button>
      <span className="w-7 shrink-0 text-right text-sm text-zinc-400 tabular-nums" aria-hidden>{index + 1} ·</span>
      <Link href={track.permalink ?? "#"} className={cn("min-w-0 flex-1 truncate text-sm font-semibold", current ? "text-orange-500" : "text-zinc-100 hover:text-orange-400")}>{track.title}</Link>
      <div className="shrink-0">
        <span className={cn("inline-flex items-center gap-1 text-xs text-zinc-400 group-focus-within/row:hidden group-hover/row:hidden group-has-[[data-state=open]]/row:hidden", current && "hidden")} title="Plays">
          <Play className="h-3 w-3 fill-current" aria-hidden /> {formatCount(track.playCount ?? 0)}
          <span className="sr-only"> plays</span>
        </span>
        <div className={cn("items-center gap-0.5", current ? "flex" : "hidden group-focus-within/row:flex group-hover/row:flex group-has-[[data-state=open]]/row:flex")}>
          <LikeButton trackId={track.id} creatorId={track.userId} access={track.accessQuery} isPrivate={track.isPrivate} initialLiked={track.likedByMe} initialCount={track.likeCount ?? 0} variant="pill" className={iconButton} />
          <RepostButton kind="track" id={track.id} ownerId={track.userId} isPrivate={track.isPrivate} initialReposted={track.repostedByMe} initialCount={track.repostCount ?? 0} variant="pill" className={iconButton} />
          <button type="button" aria-label="Share track" className={iconButton} onClick={share}><Share2 className="h-3.5 w-3.5" /></button>
          <button type="button" aria-label="Copy track link" className={iconButton} onClick={() => track.permalink && copyText(absoluteUrl(track.permalink))}><Link2 className="h-3.5 w-3.5" /></button>
          <TrackMenu track={track} className="h-7 w-7" />
        </div>
      </div>
    </li>
  );
});
