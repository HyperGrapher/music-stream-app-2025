import Link from "next/link";

import { HeroSearch } from "@/components/brand/HeroSearch";
import { PixelVisualizer } from "@/components/brand/PixelVisualizer";
import { genreLabel } from "@/lib/genres";

import { NowVisualizing } from "./NowVisualizing";

/** (01) Hero: the visualizer, the headline and the focal search (docs/styling-prd.md 4.1). */
export function Hero({ genres }: { genres: string[] }) {
  return (
    <section aria-labelledby="hero-title" className="relative isolate flex min-h-[min(860px,calc(100svh-61px))] items-center overflow-hidden">
      {/* Bars rise from the floor; the top fades out so the headline sits on calm ground. */}
      <PixelVisualizer variant="hero" className="-z-10 [mask-image:linear-gradient(to_top,black_12%,rgb(0_0_0/0.5)_38%,transparent_70%)]" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_45%_at_50%_42%,rgb(15_13_11/0.92),rgb(15_13_11/0.55)_55%,transparent_80%)]"
      />

      <div className="mx-auto w-full max-w-page px-gutter pt-16 pb-28 sm:pt-20 sm:pb-36">
        <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
          <p className="eyebrow flex items-center gap-2.5 text-paper-dim">
            <span aria-hidden className="size-1.5 animate-led rounded-full bg-ember-500 shadow-[0_0_10px_var(--color-ember-500)]" />
            <span>
              <span className="text-paper-mute">(01)</span> Independent music, streamed live
            </span>
          </p>

          <h1 id="hero-title" className="mt-6 text-paper">
            <span className="display block text-display-2xl">Hear it</span>
            <span className="-mt-[0.12em] block font-serif text-[clamp(3.5rem,10vw,9.5rem)] leading-[0.9] text-ember-500 italic">first.</span>
          </h1>

          <p className="mt-6 max-w-xl text-base text-pretty text-paper-dim sm:text-lg">
            New tracks, mixes and podcasts from independent artists, the moment they drop. Find your next obsession, or
            put your own sound out there.
          </p>

          <HeroSearch className="mt-10 w-full max-w-2xl sm:mt-12" />

          {genres.length > 0 && (
            <nav aria-label="Popular genres" className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <span className="eyebrow mr-1 text-paper-mute">Popular</span>
              {genres.map((genre) => (
                <Link
                  key={genre}
                  href={`/charts?genre=${genre}`}
                  className="rounded-full bg-ink-950/75 px-3.5 py-1.5 text-sm text-paper-dim ring-1 ring-line-strong backdrop-blur-sm transition-[color,background-color,box-shadow] duration-[var(--dur-fast)] hover:bg-ink-800 hover:text-paper hover:ring-ember-500/50"
                >
                  {genreLabel(genre)}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-page items-end justify-between gap-6 px-gutter pb-6">
        <NowVisualizing />
        <a href="#trending" className="eyebrow hidden items-center gap-2 text-paper-mute transition-colors hover:text-paper sm:inline-flex">
          Scroll to the chart <span aria-hidden>↓</span>
        </a>
      </div>
    </section>
  );
}
