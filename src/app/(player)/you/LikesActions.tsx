"use client";

import { Play, Shuffle } from "lucide-react";

import { usePlayerStore } from "@/store/player";
import type { PlayerTrack } from "@/types/player-track";
import { transportVariants } from "@/components/brand/TransportButton";

/** Play all / Shuffle for the Likes list (LB-2). */
export function LikesActions({ tracks }: { tracks: PlayerTrack[] }) {
  const playContext = usePlayerStore((s) => s.playContext);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  if (tracks.length === 0) return null;
  const meta = { name: "Your likes", source: "LIBRARY" as const };
  return (
    <div className="mb-4 flex gap-2">
      <button type="button" className={transportVariants({ tone: "porcelain", size: "pill" })} onClick={() => playContext(tracks, tracks[0]!, meta)}><Play /> Play all</button>
      <button type="button" className={transportVariants({ size: "pill" })} onClick={() => { playContext(tracks, tracks[Math.floor(Math.random() * tracks.length)]!, meta); if (!usePlayerStore.getState().shuffle) toggleShuffle(); }}><Shuffle /> Shuffle</button>
    </div>
  );
}
