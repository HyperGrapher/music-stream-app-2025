import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

// A fixed, pleasant waveform (decorative).
const BARS = Array.from({ length: 34 }, (_, i) => 0.25 + 0.75 * Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.21 + 0.6)));

/**
 * Decorative "upload in progress" card for the Upload section. It plays once when its section reveals (Queued →
 * Analysing → Ready with the waveform drawing in) and then rests on "Ready"; CSS only. It waits, paused, until the
 * parent `Reveal` is `[data-reveal=shown]`; under reduced motion it jumps straight to the finished state.
 */
export function UploadCard({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "group/card rounded-[16px] bg-ink-850/95 p-4 shadow-card ring-1 ring-line-strong backdrop-blur-md",
        "[--run:paused] [[data-reveal=shown]_&]:[--run:running]",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-pad bg-ember-500 text-ink-950 shadow-pad-ember">
          <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
            <path d="M9 18V6l11-2v12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinejoin="round" />
            <circle cx="6" cy="18" r="3" />
            <circle cx="17" cy="16" r="3" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-paper">late-night-demo.wav</p>
          <div className="relative mt-0.5 h-4 overflow-hidden font-mono text-[11px] tracking-wide text-paper-mute uppercase">
            {/* Three labels stacked; the column slides up through them once. */}
            <div className="animate-[upload-status_2.8s_steps(1,end)_0.4s_both] [animation-play-state:var(--run)]">
              <p className="h-4">Uploading · 42%</p>
              <p className="h-4">Analysing waveform</p>
              <p className="flex h-4 items-center gap-1 text-ember-400">
                <Check className="size-3" strokeWidth={3} /> Ready to publish
              </p>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-4 flex h-10 items-end gap-[3px]">
        {BARS.map((h, i) => (
          <span
            key={i}
            className="flex-1 origin-bottom animate-[bar-in_0.5s_var(--ease-out-expo)_both] rounded-[1px] bg-ember-500 [animation-play-state:var(--run)]"
            style={{ height: `${Math.round(h * 100)}%`, animationDelay: `${600 + i * 45}ms`, opacity: 0.35 + h * 0.65 }}
          />
        ))}
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-ink-700">
        <div className="h-full origin-left animate-[progress-fill_2.6s_var(--ease-out-expo)_0.4s_both] rounded-full bg-ember-500 [animation-play-state:var(--run)]" />
      </div>
    </div>
  );
}
