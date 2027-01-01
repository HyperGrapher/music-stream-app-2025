"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { LinkedText } from "@/components/LinkedText";
import { cn } from "@/lib/utils";

/**
 * The track's Details block: the description first, clamped to three lines, and the metadata (label, dates, BPM,
 * licence, buy link...) below it. "Show more" opens both. The metadata stays in the page (hidden) so search engines still see it.
 */
export function TrackDetails({ description, children }: { description: string | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="track-details">
      <h2 id="track-details" className="border-b border-zinc-800 pb-3 eyebrow text-paper-dim">Details</h2>
      {description ? <p id="track-description" className={cn("mt-4 text-sm leading-7 whitespace-pre-line text-zinc-300", !open && "line-clamp-3")}><LinkedText text={description} /></p> : null}
      <div id="track-meta" className={cn("mt-5 space-y-5", !open && "hidden")}>{children}</div>
      <button type="button" aria-expanded={open} aria-controls="track-meta" onClick={() => setOpen((value) => !value)} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-zinc-300 hover:text-white">
        {open ? "Show less" : "Show more"}
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
    </section>
  );
}
