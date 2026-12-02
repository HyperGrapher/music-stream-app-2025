"use client";

import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";

import { CtaPill } from "@/components/brand/CtaPill";
import { PlayPad } from "@/components/brand/PlayPad";
import { Reveal } from "@/components/brand/Reveal";
import { useTrackWaveform } from "@/hooks/useTrackWaveform";
import { genreLabel } from "@/lib/genres";
import { cn, formatCount, formatDuration } from "@/lib/utils";
import { buildWaveformBars } from "@/lib/waveform-utils";
import { usePlayerStore, type ContextMeta } from "@/store/player";

import type { ChartEntry } from "./types";

const CONTEXT: ContextMeta = { name: "Trending this week", source: "HOME" };

function useIsCurrent(id: string) {
  return usePlayerStore(useShallow((s) => ({ current: s.currentTrack?.id === id, playing: s.currentTrack?.id === id && s.status === "playing" })));
}

function Change({ change }: { change: ChartEntry["change"] }) {
  if (change === undefined) return null;
  if (change === null) return <span className="font-mono text-[10px] tracking-wider text-brass">NEW</span>;
  if (change === 0)
    return (
      <span className="text-paper-mute" title="Same place as yesterday">
        <Minus className="size-3" aria-label="No change" />
      </span>
    );
  const up = change > 0;
  return (
    <span className={cn("inline-flex items-center gap-0.5 font-mono text-[10px]", up ? "text-ember-400" : "text-paper-mute")}>
      {up ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />}
      <span className="sr-only">{up ? "Up" : "Down"}</span>
      {Math.abs(change)}
    </span>
  );
}

/** A pixel waveform for the #1 track, with the played part lit when it is the current track. */
function PixelWaveform({ entry }: { entry: ChartEntry }) {
  const { track } = entry;
  const { peaks } = useTrackWaveform(track.waveformStatus === "FAILED" ? null : track.waveformUrl);
  const bars = useMemo(() => (peaks.length ? buildWaveformBars(peaks, 48) : Array.from({ length: 48 }, (_, i) => 0.25 + 0.2 * Math.abs(Math.sin(i * 0.7)))), [peaks]);
  const progress = usePlayerStore((s) => (s.currentTrack?.id === track.id && s.duration > 0 ? s.currentTime / s.duration : 0));
  return (
    <div aria-hidden className="flex h-14 items-end gap-[3px]">
      {bars.map((h, i) => {
        const cells = Math.max(1, Math.round(h * 7));
        const lit = i / bars.length < progress;
        return (
          <div key={i} className="flex flex-1 flex-col-reverse gap-[2px]">
            {Array.from({ length: cells }, (_, c) => (
              <span key={c} className={cn("h-1.5 w-full rounded-[1px] transition-colors duration-[var(--dur-base)]", lit ? "bg-ember-500" : "bg-paper/30")} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function Artwork({ entry, sizes, className }: { entry: ChartEntry; sizes: string; className?: string }) {
  return (
    <img
      src={entry.track.artworkUrl ?? "/placeholder-track.jpg"}
      srcSet={entry.track.artworkSrcSet ?? undefined}
      sizes={sizes}
      alt=""
      loading="lazy"
      width={640}
      height={640}
      className={cn("aspect-square object-cover", className)}
    />
  );
}

function Feature({ entry, queue }: { entry: ChartEntry; queue: ChartEntry["track"][] }) {
  const { track } = entry;
  const { current } = useIsCurrent(track.id);
  return (
    <article
      className={cn(
        "group/feature relative flex h-full flex-col overflow-hidden rounded-card bg-ink-900 ring-1 transition-[box-shadow] duration-[var(--dur-base)]",
        current ? "ring-ember-500/60 shadow-[0_0_60px_-20px_var(--color-ember-500)]" : "ring-line hover:ring-line-strong",
      )}
    >
      <div className="relative overflow-hidden md:max-lg:aspect-[2/1]">
        <Artwork entry={entry} sizes="(min-width: 1024px) 520px, calc(100vw - 40px)" className="w-full md:max-lg:h-full transition-transform duration-[var(--dur-reveal)] ease-out-expo group-hover/feature:scale-[1.03]" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink-900 via-ink-900/10 to-transparent" />
        <span className="display absolute top-3 left-4 text-[7rem] leading-none text-paper/90 [text-shadow:0_6px_30px_rgb(0_0_0/0.5)] sm:text-[9rem]">
          <span className="sr-only">Number </span>1
        </span>
        <span className="eyebrow absolute top-5 right-5 rounded-full bg-ink-950/70 px-2.5 py-1 text-paper backdrop-blur">#1 this week</span>
      </div>
      <div className="relative -mt-16 flex flex-1 flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <h3 className="truncate text-2xl font-semibold text-paper sm:text-3xl">
              <Link href={track.permalink ?? "#"} className="hover:text-ember-400">
                {track.title}
              </Link>
            </h3>
            {track.user?.username ? (
              <Link href={`/${track.user.username}`} className="mt-1 block truncate text-paper-dim hover:text-paper">
                {track.artistName ?? track.user.name}
              </Link>
            ) : null}
          </div>
          <PlayPad track={track} queue={queue} context={CONTEXT} size="icon-lg" idleVariant="ember" />
        </div>
        <PixelWaveform entry={entry} />
        <dl className="eyebrow mt-auto flex flex-wrap gap-x-6 gap-y-2 text-paper-mute">
          <div className="flex gap-2">
            <dt>Plays</dt>
            <dd className="text-paper">{formatCount(entry.plays)}</dd>
          </div>
          {track.genre ? (
            <div className="flex gap-2">
              <dt>Genre</dt>
              <dd className="text-paper">{genreLabel(track.genre)}</dd>
            </div>
          ) : null}
          {track.duration > 0 ? (
            <div className="flex gap-2">
              <dt>Length</dt>
              <dd className="text-paper">{formatDuration(track.duration)}</dd>
            </div>
          ) : null}
        </dl>
      </div>
    </article>
  );
}

function Row({ entry, queue }: { entry: ChartEntry; queue: ChartEntry["track"][] }) {
  const { track } = entry;
  const { current, playing } = useIsCurrent(track.id);
  return (
    <li
      className={cn(
        "group/row relative grid grid-cols-[2.5rem_3.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-[14px] px-2 py-2 transition-colors duration-[var(--dur-fast)] sm:grid-cols-[3rem_3.5rem_minmax(0,1fr)_6rem_auto] sm:gap-4 sm:px-3",
        current ? "bg-ink-850" : "hover:bg-ink-900",
      )}
    >
      <span aria-hidden className={cn("absolute top-3 bottom-3 left-0 w-[3px] rounded-full bg-ember-500 transition-opacity", current ? "opacity-100" : "opacity-0")} />
      <div className="flex flex-col items-center leading-none">
        <span className={cn("display text-3xl tabular-nums transition-colors", current ? "text-ember-500" : "text-paper-mute group-hover/row:text-paper")}>
          <span className="sr-only">Number </span>
          {entry.rank}
        </span>
        <Change change={entry.change} />
      </div>
      <Artwork entry={entry} sizes="56px" className="size-14 rounded-lg ring-1 ring-line transition-transform duration-[var(--dur-base)] ease-out-expo group-hover/row:-translate-y-0.5" />
      <div className="min-w-0">
        <Link href={track.permalink ?? "#"} className="block truncate font-semibold text-paper hover:text-ember-400">
          {track.title}
        </Link>
        <p className="truncate text-sm text-paper-mute">
          {track.user?.username ? (
            <Link href={`/${track.user.username}`} className="hover:text-paper">
              {track.artistName ?? track.user.name}
            </Link>
          ) : null}
          {track.genre ? <span className="hidden md:inline"> · {genreLabel(track.genre)}</span> : null}
        </p>
      </div>
      <p className="eyebrow hidden text-right text-paper-mute sm:block">
        {playing ? <span className="text-ember-400">Playing</span> : <>{formatCount(entry.plays)} plays</>}
      </p>
      <PlayPad track={track} queue={queue} context={CONTEXT} size="icon" />
    </li>
  );
}

/** (02) "Hear what's trending": a ranked chart rack (docs/styling-prd.md 4.3, decision D6). */
export function TrendingRack({ entries }: { entries: ChartEntry[] }) {
  const queue = useMemo(() => entries.map((e) => e.track), [entries]);
  const [first, ...rest] = entries;

  return (
    <section id="trending" aria-labelledby="trending-title" className="scroll-mt-20 py-section">
      <div className="mx-auto max-w-page px-gutter">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="eyebrow text-paper-mute">(02) The chart · last 7 days</p>
            <h2 id="trending-title" className="display mt-4 text-display-lg text-paper">
              Hear what&apos;s <span className="text-ember-500">trending</span>
            </h2>
          </div>
          <CtaPill href="/charts" variant="ink">
            Full charts
          </CtaPill>
        </div>

        {first ? (
          <div className="mt-12 grid gap-6 lg:mt-16 lg:grid-cols-12 lg:gap-8">
            <Reveal className="lg:col-span-5">
              <Feature entry={first} queue={queue} />
            </Reveal>
            <Reveal className="lg:col-span-7" delay={120}>
              <ol aria-label="Places 2 to 10" className="flex flex-col gap-1">
                {rest.map((entry) => (
                  <Row key={entry.track.id} entry={entry} queue={queue} />
                ))}
              </ol>
            </Reveal>
          </div>
        ) : (
          <p className="mt-12 rounded-card px-6 py-16 text-center text-paper-dim ring-1 ring-line">
            The chart fills up as people listen. <Link href="/discover" className="text-ember-400 underline-offset-4 hover:underline">Browse fresh uploads</Link>.
          </p>
        )}
      </div>
    </section>
  );
}
