import { Upload } from "lucide-react";
import Link from "next/link";

import { CtaPill } from "@/components/brand/CtaPill";
import { PixelVisualizer } from "@/components/brand/PixelVisualizer";
import { Reveal } from "@/components/brand/Reveal";

import { UploadCard } from "./UploadCard";

/** Where a visitor goes to upload: sign-up first, then onboarding, then /upload (decision D9). */
export const UPLOAD_HREF = "/signup?next=%2Fupload";

/** (04) "Upload your own" (docs/styling-prd.md 4.5). */
export function UploadSection() {
  return (
    <section aria-labelledby="upload-title" className="relative isolate overflow-hidden bg-ink-900 py-section">
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-56 sm:h-72">
        <PixelVisualizer variant="floor" className="[mask-image:linear-gradient(to_top,black,transparent)] opacity-70" />
      </div>

      <div className="mx-auto grid max-w-page items-center gap-14 px-gutter lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-6">
          <p className="eyebrow text-paper-mute">(04) For artists, DJs and podcasters</p>
          <h2 id="upload-title" className="display mt-5 text-[clamp(3rem,7.4vw,6.5rem)] leading-[0.88] whitespace-nowrap text-paper">
            <Reveal as="span" className="block">
              Your sound.
            </Reveal>
            <Reveal as="span" delay={120} className="block text-transparent [-webkit-text-stroke:2px_var(--color-paper-dim)]">
              Your scene.
            </Reveal>
            <Reveal as="span" delay={240} className="block text-ember-500">
              Your moment.
            </Reveal>
          </h2>
          <Reveal delay={360}>
            <p className="mt-8 max-w-md text-lg text-pretty text-paper-dim">
              From your first track to a global following: all it takes is an upload.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
              <CtaPill href={UPLOAD_HREF} size="lg" icon={Upload}>
                Upload your track
              </CtaPill>
              <p className="text-sm text-paper-mute">
                Have an account?{" "}
                <Link href="/signin?next=%2Fupload" className="font-medium text-paper underline decoration-ember-500 decoration-2 underline-offset-4 hover:text-ember-400">
                  Sign in to upload
                </Link>
              </p>
            </div>
            <ul className="eyebrow mt-10 flex flex-wrap gap-x-6 gap-y-2 text-paper-mute">
              <li>Free to start</li>
              <li aria-hidden>·</li>
              <li>60 minutes of uploads on Free</li>
              <li aria-hidden>·</li>
              <li>Pro when you&apos;re ready</li>
            </ul>
          </Reveal>
        </div>

        <div className="relative mx-auto w-full max-w-md lg:col-span-5 lg:col-start-8 lg:max-w-none">
          <Reveal className="relative">
            <div className="relative overflow-hidden rounded-card ring-1 ring-line-strong">
              <img
                src="/images/landing/booth-red-560.webp"
                srcSet="/images/landing/booth-red-560.webp 560w, /images/landing/booth-red-1120.webp 1120w"
                sizes="(min-width: 1024px) 480px, 90vw"
                width={560}
                height={995}
                alt="A producer at the decks in a red-lit booth"
                loading="lazy"
                className="aspect-[4/5] w-full object-cover object-[50%_35%]"
              />
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink-950/80 via-transparent to-transparent" />
            </div>
            <UploadCard className="absolute -bottom-8 -left-4 w-[min(20rem,85%)] sm:-left-10" />
          </Reveal>
        </div>
      </div>
    </section>
  );
}
