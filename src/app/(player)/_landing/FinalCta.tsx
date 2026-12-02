import { UserPlus } from "lucide-react";
import Link from "next/link";

import { CtaPill } from "@/components/brand/CtaPill";
import { padButtonVariants } from "@/components/brand/PadButton";
import { Reveal } from "@/components/brand/Reveal";
import { genreLabel } from "@/lib/genres";
import { cn } from "@/lib/utils";

import { UPLOAD_HREF } from "./UploadSection";

/** (05) Final call to action and a drum-pad footer (docs/styling-prd.md 4.6). */
export function FinalCta({ genres }: { genres: string[] }) {
  const pads = [
    { label: "Discover", href: "/discover", hint: "Fresh" },
    { label: "Charts", href: "/charts", hint: "Top 50" },
    ...genres.slice(0, 3).map((g) => ({ label: genreLabel(g), href: `/charts?genre=${g}`, hint: "Genre" })),
    { label: "Search", href: "/search", hint: "Find" },
    { label: "Upload", href: UPLOAD_HREF, hint: "Create" },
    { label: "Sign in", href: "/signin", hint: "Account" },
  ];

  return (
    <footer className="relative isolate overflow-hidden border-t border-line">
      <div aria-hidden className="absolute inset-0 -z-10">
        <img
          src="/images/landing/crowd-hands-800.webp"
          srcSet="/images/landing/crowd-hands-800.webp 800w, /images/landing/crowd-hands-1600.webp 1600w"
          sizes="100vw"
          width={800}
          height={533}
          alt=""
          loading="lazy"
          className="size-full object-cover object-[50%_30%] opacity-30 grayscale"
        />
        <div className="absolute inset-0 bg-ember-700 mix-blend-multiply opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-b from-ink-950 via-ink-950/70 to-ink-950" />
      </div>

      <div className="mx-auto max-w-page px-gutter pt-section">
        <Reveal className="flex flex-col items-center text-center">
          <p className="eyebrow text-paper-dim">(05) Your turn</p>
          <h2 className="mt-5 text-paper">
            <span className="display block text-display-2xl">Press play</span>
            <span className="-mt-[0.1em] block font-serif text-[clamp(2.25rem,5.5vw,5rem)] leading-none text-ember-500 italic">on what&apos;s next.</span>
          </h2>
          <div className="mt-12 flex flex-wrap justify-center gap-4">
            <CtaPill href="/signup" size="lg" icon={UserPlus}>
              Create a free account
            </CtaPill>
            <CtaPill href="/discover" size="lg" variant="ink">
              Start listening
            </CtaPill>
          </div>
        </Reveal>

        <div className="mt-section rounded-card bg-ink-900/90 p-3 ring-1 ring-line backdrop-blur sm:p-4">
          <div className="eyebrow mb-3 flex items-center justify-between px-1 text-paper-mute">
            <span>Footer · {pads.length} pads · hit one</span>
            <span aria-hidden className="size-1.5 animate-led rounded-full bg-ember-500" />
          </div>
          <nav aria-label="Footer">
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
              {pads.map((pad, i) => (
                <li key={pad.href + pad.label}>
                  <Link
                    href={pad.href}
                    className={cn(
                      padButtonVariants({ variant: pad.label === "Upload" ? "ember" : "pad" }),
                      "h-auto w-full flex-col items-stretch justify-between rounded-pad p-3 text-left aspect-[2.2] sm:aspect-[1.25]",
                    )}
                  >
                    <span className="flex justify-between font-mono text-[10px] tracking-wider opacity-60">
                      <span>{String(i + 1).padStart(2, "0")}</span>
                      <span className="uppercase">{pad.hint}</span>
                    </span>
                    <span className="text-sm font-semibold sm:text-base">{pad.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="eyebrow flex flex-col gap-3 border-t border-line pt-6 pb-32 mt-12 text-paper-mute sm:flex-row sm:justify-between sm:pb-28">
          <span>© {new Date().getFullYear()} Music Stream · Independent music, streamed live</span>
          <span>Photography via Pexels</span>
        </div>
      </div>
    </footer>
  );
}
