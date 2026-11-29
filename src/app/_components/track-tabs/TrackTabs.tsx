import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export const TRACK_TABS = [
  { key: "likes", label: "Likes" },
  { key: "reposts", label: "Reposts" },
  { key: "albums", label: "In albums" },
  { key: "sets", label: "In playlists" },
  { key: "related", label: "Related tracks" },
] as const;
export type TrackTab = (typeof TRACK_TABS)[number]["key"];

/** Tab bar of the track page sub-routes: `/{artist}/{track}/{likes|reposts|albums|sets|related}`. The active tab is the last URL segment. */
export function TrackTabs({ base, active, counts, tabs = TRACK_TABS, backLabel = "Track" }: { base: string; active: string; counts: Partial<Record<string, number>>; tabs?: readonly { key: string; label: string }[]; backLabel?: string }) {
  return (
    <nav aria-label="Track tabs" className="flex items-stretch gap-1 overflow-x-auto border-b border-zinc-800 no-scrollbar">
      <Link href={base} className="my-1.5 mr-2 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-700 px-3 text-sm font-semibold text-zinc-200 transition hover:border-zinc-500 hover:text-white">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {backLabel}
        <span className="sr-only"> details and comments</span>
      </Link>
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        const count = counts[tab.key];
        return (
          <Link
            key={tab.key}
            href={`${base}/${tab.key}`}
            aria-current={isActive ? "page" : undefined}
            className={cn("-mb-px shrink-0 border-b-2 px-3 py-3 text-sm font-semibold transition", isActive ? "border-orange-500 text-white" : "border-transparent text-zinc-400 hover:text-white")}
          >
            {tab.label}
            {typeof count === "number" ? <span className="ml-1.5 text-xs text-zinc-400">{count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
