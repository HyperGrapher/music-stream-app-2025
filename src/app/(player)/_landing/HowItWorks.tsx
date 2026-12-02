import { Reveal } from "@/components/brand/Reveal";

const STEPS = [
  {
    n: "01",
    title: "Upload",
    body: "Drop in MP3, WAV, FLAC, OGG, AAC or M4A. Your waveform is drawn while the file uploads, so the track is ready in seconds.",
    meta: "Single tracks or a whole EP",
    image: "mixer-hand",
    alt: "A hand adjusting a lit DJ mixer",
    w: 640,
    h: 427,
  },
  {
    n: "02",
    title: "Share",
    body: "One link for every track, album and playlist. Start-time links, embeds for your site, private links for the people you choose.",
    meta: "Links · embeds · secret links",
    image: "beam-hands",
    alt: "Hands raised into a beam of orange light",
    w: 560,
    h: 747,
  },
  {
    n: "03",
    title: "Grow",
    body: "Listeners follow, like, repost and leave comments at the exact second that hit them. Climb the charts, watch it happen in Insights.",
    meta: "Timed comments · charts · insights",
    image: "crowd-hands",
    alt: "A crowd with raised hands under stage lights",
    w: 800,
    h: 533,
  },
] as const;

/** (03) How it works: three steps on pad-like cards (docs/styling-prd.md 4.4). */
export function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="border-t border-line py-section">
      <div className="mx-auto max-w-page px-gutter">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="eyebrow text-paper-mute">(03) How it works</p>
            <h2 id="how-title" className="display mt-4 text-display-lg text-paper">
              Three steps.
              <br />
              <span className="font-serif text-[1.02em] tracking-normal text-paper-dim normal-case italic">No label needed.</span>
            </h2>
          </div>
          <p className="max-w-md text-paper-dim lg:col-span-5 lg:justify-self-end lg:pb-3">
            Music Stream is built for independent artists, DJs and podcasters. Everything between the upload and the
            audience is already there.
          </p>
        </div>

        <ol className="mt-12 grid gap-5 md:grid-cols-3 lg:mt-16 lg:gap-6">
          {STEPS.map((step, i) => (
            <Reveal as="li" key={step.n} delay={i * 110}>
              <article className="group/step relative flex h-full flex-col overflow-hidden rounded-card bg-ink-900 ring-1 ring-line transition-[translate,box-shadow] duration-[var(--dur-base)] ease-out-expo shadow-[0_4px_0_#0a0807] hover:-translate-y-1 hover:ring-line-strong hover:shadow-[0_8px_0_#0a0807,0_30px_50px_-30px_rgb(255_90_31/0.45)]">
                <div className="relative aspect-[16/10] overflow-hidden">
                  <img
                    src={`/images/landing/${step.image}-${step.w}.webp`}
                    srcSet={`/images/landing/${step.image}-${step.w}.webp ${step.w}w, /images/landing/${step.image}-${step.w * 2}.webp ${step.w * 2}w`}
                    sizes="(min-width: 768px) 33vw, 100vw"
                    width={step.w}
                    height={step.h}
                    alt={step.alt}
                    loading="lazy"
                    className="size-full object-cover grayscale-[0.85] contrast-[1.1] transition-[scale,filter] duration-[var(--dur-reveal)] ease-out-expo group-hover/step:scale-105 group-hover/step:grayscale-0"
                  />
                  {/* Duotone grade: ink shadows, ember highlights. */}
                  <div aria-hidden className="absolute inset-0 bg-ember-600 mix-blend-multiply opacity-35 transition-opacity duration-[var(--dur-slow)] group-hover/step:opacity-15" />
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink-900 to-transparent to-60%" />
                  <span aria-hidden className="display absolute bottom-2 left-5 text-7xl text-transparent [-webkit-text-stroke:1.5px_var(--color-paper)]">
                    {step.n}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-3 p-5 sm:p-6">
                  <h3 className="flex items-baseline gap-3 text-2xl font-semibold text-paper">
                    <span className="sr-only">Step {step.n}: </span>
                    {step.title}
                  </h3>
                  <p className="text-paper-dim">{step.body}</p>
                  <p className="eyebrow mt-auto pt-3 text-ember-400">{step.meta}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
