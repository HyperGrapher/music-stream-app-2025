"use client";

import { Pause, Play } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Seamless ticker (docs/styling-prd.md 3.6). The content is rendered twice and the track slides by half its width, so
 * the loop has no seam. It pauses while hovered or while anything inside has focus, has a visible pause button
 * (WCAG 2.2.2: moving content needs a way to stop it), and stands still under reduced motion. The copy is aria-hidden.
 */
export function Marquee({
  children,
  label,
  seconds = 40,
  className,
}: {
  children: React.ReactNode;
  /** Accessible name of the region. */
  label: string;
  /** Duration of one full loop. */
  seconds?: number;
  className?: string;
}) {
  const [paused, setPaused] = useState(false);
  return (
    <section aria-label={label} className={cn("group/marquee relative flex items-center overflow-hidden", className)}>
      <div
        className={cn(
          "flex w-max animate-marquee motion-reduce:animate-none group-hover/marquee:[animation-play-state:paused] group-focus-within/marquee:[animation-play-state:paused]",
          paused && "[animation-play-state:paused]",
        )}
        style={{ "--marquee-duration": `${seconds}s` } as React.CSSProperties}
      >
        <div className="flex shrink-0 items-center">{children}</div>
        <div className="flex shrink-0 items-center" aria-hidden inert>
          {children}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-pressed={paused}
        aria-label={paused ? "Play ticker" : "Pause ticker"}
        className="absolute right-2 z-10 grid size-8 place-items-center rounded-full bg-ink-950/85 text-paper-dim ring-1 ring-line backdrop-blur transition-colors hover:text-paper motion-reduce:hidden sm:right-3"
      >
        {paused ? <Play className="size-3.5 fill-current" /> : <Pause className="size-3.5 fill-current" />}
      </button>
    </section>
  );
}
