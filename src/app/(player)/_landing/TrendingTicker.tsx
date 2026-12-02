import Link from "next/link";
import { Fragment } from "react";

import { Marquee } from "@/components/brand/Marquee";

import type { ChartEntry } from "./types";

function Spark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="mx-6 size-5 flex-none sm:mx-8 sm:size-6">
      <path d="M12 0 L14 10 L24 12 L14 14 L12 24 L10 14 L0 12 L10 10 Z" fill="currentColor" />
    </svg>
  );
}

/** Ember ticker band of the trending titles between the hero and the chart (docs/styling-prd.md 4.2). */
export function TrendingTicker({ entries }: { entries: ChartEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <Marquee label="Trending tracks ticker" seconds={Math.max(30, entries.length * 6)} className="h-16 border-y border-ember-700 bg-ember-500 text-ink-950 sm:h-20">
      <span className="display flex items-center pl-6 text-3xl sm:pl-8 sm:text-4xl">Trending now</span>
      <Spark />
      {entries.map((entry, index) => (
        <Fragment key={entry.track.id}>
          <Link
            href={entry.track.permalink ?? "#"}
            className="display flex items-baseline gap-3 text-3xl whitespace-nowrap underline-offset-4 hover:underline focus-visible:outline-ink-950 sm:text-4xl"
          >
            <span className="font-mono text-sm tracking-normal opacity-70">{String(entry.rank).padStart(2, "0")}</span>
            <span className={index % 2 ? "text-transparent [-webkit-text-stroke:1.5px_var(--color-ink-950)]" : undefined}>{entry.track.title}</span>
          </Link>
          <Spark />
        </Fragment>
      ))}
    </Marquee>
  );
}
