import type { ReactNode } from "react";

import { PixelVisualizer } from "@/components/brand/PixelVisualizer";

/**
 * Full-page auth screens (sign in, sign up, password reset): a raised ink card over a dim pixel-visualizer floor and a
 * soft ember glow (docs/styling-prd.md Stage 3.1). The visualizer is decorative and static under reduced motion.
 */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="ember relative isolate flex min-h-[calc(100svh-140px)] items-center justify-center overflow-hidden px-4 py-12 sm:py-16">
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-56 sm:h-72">
        <PixelVisualizer variant="floor" className="opacity-60 [mask-image:linear-gradient(to_top,black,transparent)]" />
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[42rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgb(255_90_31/0.14),transparent_65%)]"
      />

      <div className="w-full max-w-md rounded-card bg-ink-900/85 p-6 text-paper shadow-card ring-1 ring-line backdrop-blur-md sm:p-8">
        <p className="eyebrow text-ember-400">Music Stream</p>
        <h1 className="display mt-3 text-display-sm text-paper">{title}</h1>
        {subtitle && <p className="mt-3 text-sm text-pretty text-paper-dim">{subtitle}</p>}
        <div className="mt-7">{children}</div>
      </div>
    </div>
  );
}
