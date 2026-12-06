# Styling PRD: "Ember" visual identity

> Living document. Another agent must be able to continue from this file alone. Update it **in the same commit** as the
> work it describes, tick checkboxes with the commit hash, and add to the decision log whenever a choice is made.

Branch: `new-design` (from `master`). Reference repo (read-only): `HyperGrapher/web-musician-dj-design` ("DJ repo").

---

## 1. Vision

Music Stream currently looks like a generic dark web app: zinc greys, system-ish type, flat buttons and a landing page
that is just `/discover` with a hero. The new identity, **Ember**, should feel like a warm, dark club room lit by one
orange light: energetic and with character, but calm enough to browse for hours.

**Mood words:** warm dark, tactile, signal-orange, poster type, hardware (pads, meters, LEDs), editorial.

### Design principles

1. **One light in the room.** Warm near-black surfaces, cream text, and a single signal colour (ember orange) used for
   what matters: the primary action, what is playing, focus. If everything glows, nothing does.
2. **Things you can press look pressable.** Buttons and playback controls borrow from hardware drum pads: a raised
   body, a plinth shadow, a real pressed state. Links stay links.
3. **Poster type, readable body.** Big condensed display type gives the page a voice; body text stays a calm
   grotesk at comfortable sizes. Display type is never used below `text-3xl`.
4. **Motion has a job.** Motion confirms an action (press), shows life (what is playing), or guides attention
   (enter-on-scroll). Nothing loops forever without a way to stop it; everything honours `prefers-reduced-motion`.
5. **Generous rhythm.** Sections breathe (`--spacing-section`), content sits on a consistent gutter, and hierarchy
   comes from size and space before colour.
6. **Accessible by default.** WCAG AA contrast, a visible ember focus ring on every interactive element, full keyboard
   support, semantic landmarks.

---

## 2. Design tokens

**Where they live:** `src/styles/tokens.css` (imported first by `src/styles/globals.css`). Colours, fonts, type scale,
spacing, radii, shadows and easings are Tailwind 4 `@theme` tokens, so each one is also a utility (`bg-ink-900`,
`text-ember-500`, `font-display`, `text-display-xl`, `py-section`, `rounded-pad`, `shadow-pad`, `ease-out-expo`).
Durations and a few composite values are plain CSS custom properties on `:root`. Font files are loaded with
`next/font/google` in `src/app/layout.tsx`, which sets the `--font-*-face` variables the tokens reference.

Change a value there and it changes everywhere. Do not hard-code hex values in components.

### 2.1 Palette

| Token | Value | Use |
| --- | --- | --- |
| `ink-950` | `#0f0d0b` | Page background (warm near-black, never pure `#000`) |
| `ink-900` | `#161310` | Raised sections, footer |
| `ink-850` | `#1d1915` | Cards, inputs |
| `ink-800` | `#26211c` | Pad body (top of gradient), hover surfaces |
| `ink-700` | `#342d26` | Pad hover, strong borders |
| `ink-600` | `#4a4138` | Disabled fills, dividers on raised surfaces |
| `paper` | `#f1ebe0` | Primary text (16.4:1 on ink-950) |
| `paper-dim` | `#c2b9ab` | Secondary text (10:1) |
| `paper-mute` | `#968c7e` | Tertiary text, meta labels (5.9:1 on ink-950, 4.8:1 on ink-800: AA) |
| `ember-300` | `#ff9566` | Hover tint, small highlights |
| `ember-400` | `#ff7340` | Focus ring, links on dark (7.2:1) |
| `ember-500` | `#ff5a1f` | **Brand accent**, primary buttons, active/playing (6.2:1 as text on ink-950) |
| `ember-600` | `#e8420c` | Primary pressed / gradient bottom |
| `ember-700` | `#b8320a` | Primary plinth (3D edge) |
| `brass` | `#e0b77a` | Rare warm secondary accent (serif accents, peak LEDs) |
| `line` | `rgb(255 236 214 / 0.09)` | Hairlines |
| `line-strong` | `rgb(255 236 214 / 0.16)` | Input borders, card borders on hover |

**Rule:** text on ember is **ink**, never white (white on `ember-500` is only 2.6:1; ink is 6.2:1).

### 2.2 Typography

| Role | Family | Token | Notes |
| --- | --- | --- | --- |
| Display | **Anton** (400) | `font-display` | Condensed poster grotesk, always uppercase, tight leading (0.88). Headlines only. |
| Accent | **Instrument Serif** (italic) | `font-serif` | One or two words inside a headline or a pull line, for contrast and warmth. |
| Body / UI | **Geist** (variable) | `font-sans` | Already the app font. Everything that is read. |
| Meta / labels | **Geist Mono** (variable) | `font-mono` | Eyebrows, counters, durations, keyboard hints. Uppercase + tracking for eyebrows. |

Why: Anton gives the DJ-poster energy, the italic serif adds a human, editorial counterpoint, and keeping Geist for body
means the app-wide reading experience does not change while the identity rolls out. All four come from
`next/font/google` (self-hosted at build time, `display: swap`, size-adjusted fallbacks, so no layout shift); only Geist
and Geist Mono are variable, Anton and Instrument Serif load a single style each.

Type scale (fluid, `@theme --text-*`):

| Token | Size | Line height |
| --- | --- | --- |
| `text-display-2xl` | `clamp(4rem, 13vw, 13rem)` | 0.84 |
| `text-display-xl` | `clamp(3.25rem, 9vw, 8.5rem)` | 0.86 |
| `text-display-lg` | `clamp(2.75rem, 6.5vw, 6rem)` | 0.88 |
| `text-display-md` | `clamp(2.25rem, 4.5vw, 4rem)` | 0.9 |
| `text-eyebrow` | `0.6875rem` (11px) | 1.4, `tracking-[0.16em]`, uppercase, mono |
| body | Tailwind defaults (`text-base` 16px, `text-lg` for lead copy) | |

### 2.3 Spacing and layout

- Base: Tailwind's 4px scale.
- `--spacing-gutter`: `clamp(1.25rem, 4vw, 3rem)` page side padding (`px-gutter`).
- `--spacing-section`: `clamp(5rem, 11vw, 10rem)` vertical rhythm between landing sections (`py-section`).
- `--container-page`: `1320px` max content width (`max-w-page`).

### 2.4 Radii

`rounded-pad` 10px (pads, inputs), `rounded-card` 18px (cards, panels), `rounded-full` (pills).

### 2.5 Shadows (elevation)

| Token | Purpose |
| --- | --- |
| `shadow-pad` | Raised drum pad: inner top highlight + 4px solid plinth + soft drop |
| `shadow-pad-pressed` | Pressed pad: plinth collapses to 1px |
| `shadow-pad-ember` / `shadow-pad-ember-pressed` | Same for the orange primary pad (plinth in `ember-700`) |
| `shadow-card` | Floating panels (search listbox, cards on hover) |
| `shadow-glow` | Ember halo for the focused search box and "now playing" |

### 2.6 Motion

| Token | Value | Use |
| --- | --- | --- |
| `ease-out-expo` | `cubic-bezier(0.19, 1, 0.22, 1)` | Default for reveals, sliding labels (from DJ repo) |
| `ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Pad release (slight overshoot) |
| `--dur-press` | `90ms` | Pad press down |
| `--dur-fast` | `160ms` | Hover colour changes |
| `--dur-base` | `320ms` | Most transitions |
| `--dur-slow` | `600ms` | Label swaps, reveals |
| `--dur-reveal` | `900ms` | Enter-on-scroll |

Reduced motion: a global rule in `tokens.css` sets durations to ~0 and stops CSS animations under
`prefers-reduced-motion: reduce`; JS-driven motion (visualizer, marquee) checks the media query itself and renders a
static frame.

---

## 3. Component specs

All new brand components live in `src/components/brand/`. They are generic (no landing-page knowledge), so later stages
can adopt them app-wide.

### 3.1 `PadButton` (app-wide buttons, `src/components/brand/PadButton.tsx`)

Based on the DJ footer drum pads ("10 pads · hit them").
- **Variants:** `pad` (dark raised, default), `ember` (primary, orange), `ghost` (flat, for tertiary actions; still gets
  the press feedback).
- **Sizes:** `sm` (h-9), `md` (h-11), `lg` (h-14), `icon-sm` / `icon` / `icon-lg` (square, for playback).
- **States:** rest (raised, 4px plinth) → hover (lighter body) → active/pressed (translateY 3px, plinth 1px, quick
  ember glow flash from inside, `--dur-press`) → release (spring back). `focus-visible`: 2px ember-400 outline, 3px
  offset. `disabled`: flat, 50% opacity, no plinth. `data-state="on"` / `aria-pressed="true"`: lit LED (ember inner
  glow) for toggles.
- Exposes `padButtonVariants` (cva) so links can use the look via `asChild`.

### 3.2 `TransportButton` and `PlayPad` (playback controls, `src/components/brand/`)

Every play/pause control in the app is a round **transport key** (`.transport` in `tokens.css`, `transportVariants` /
`TransportButton`). It is built like the DJ site's drum pads (radial gradient body lit from the top-left, a bright top
lip, an inner shadow, a concave dish in the cap, a solid plinth and a soft drop shadow; pressing drops it 2px onto the
plinth) but is round and never orange (D20).
- **Graphite** (default): warm dark metal with a paper icon. Lists, rows, cards, artwork overlays.
- **Porcelain** (`tone="porcelain"`): warm cream with an ink icon. The one main play control of a view: the player bar
  and mini player, track and collection heroes, the #1 chart feature, "Play all", the embed player.
- **Playing:** `playing` / `data-playing` lights a cream halo ring and glow. Disabled sits pressed at 45% opacity.
- Sizes `sm` 36px, `md` 44px, `lg` 56px, `xl` 72px, and `pill` (44px high, for labelled actions such as Play all/Shuffle).

`PlayPad` wraps it for one track in a list (queue), wired to `usePlayerStore` (`playContext` / `togglePlay`): play,
pause or a loading pulse; `aria-label` "Play X" / "Pause X"; `aria-pressed` reflects playing.

### 3.3 `CtaPill` (marketing CTAs, `src/components/brand/CtaPill.tsx`)

The DJ repo's rounded pill with an icon disc: the label slides up to reveal a copy of itself, the disc swaps its icon
diagonally, and a fill wipes up from the bottom on hover. **No magnetic effect**: the button never moves with the
pointer. Variants `ember` (primary), `paper` (light), `ink` (outline on dark). Renders a `next/link` when given
`href`, else a `<button>`. Any lucide icon can go in the disc (default: arrow up-right).

### 3.4 `PixelVisualizer` (section backgrounds, `src/components/brand/PixelVisualizer.tsx`)

Evolution of the DJ "(08) Newsletter" dot-matrix spectrum.
- Canvas 2D; device pixel ratio capped at 2; the dim grid is pre-rendered once to an offscreen canvas per resize, so
  each frame only paints lit cells.
- **Reacts to real music:** when the global player is playing, bar heights follow the current track's actual waveform
  peaks around the playhead (the stored waveform JSON, via `useTrackWaveform`), interpolated between `timeupdate` events.
  No Web Audio analyser, so no CORS risk with presigned R2 audio. Idle: a slow, layered procedural "breathing" pattern.
- **Pointer:** a soft ember glow follows the pointer; a click/tap sends a ripple ring through the grid.
- Mirrored spectrum (bass in the centre), peak-hold LEDs in `brass`, cell colour ramps from dim ember to bright ember.
- **Performance:** pauses when off-screen (IntersectionObserver) and when the tab is hidden; frame rate is capped at 60
  and degrades to 30 if frames run long; no allocations per frame.
- **Reduced motion:** draws one static, attractive frame and never starts the loop.
- `aria-hidden`; tokens (colours) read from CSS variables at mount.

### 3.5 `HeroSearch` (`src/components/brand/HeroSearch.tsx`)

Large, focal search field. Shares its logic with the navbar `SearchBox` through `useSearchCombobox`
(`src/hooks/useSearchCombobox.ts`): debounced suggestions (`api.search.suggest`), recent searches, ARIA combobox +
listbox, arrow keys / Enter / Escape. Submits to `/search?q=`. Visuals: 64px tall pad-like field on `ink-850`, inset
shadow, ember focus ring + glow, animated equaliser glyph that "listens" while you type, a `/` keyboard shortcut hint
(pressing `/` anywhere focuses it), and a pad-style submit button.
`placeholder="Search for artists, bands, tracks, podcasts"`.

### 3.6 `Marquee` (`src/components/brand/Marquee.tsx`)

Seamless CSS-transform ticker. Pauses on hover and focus-within, has a visible pause/play toggle (WCAG 2.2.2), and is
static under reduced motion. Duplicated content is `aria-hidden`.

### 3.7 `Reveal` (`src/components/brand/Reveal.tsx`)

Enter-on-scroll wrapper: IntersectionObserver sets `data-shown`; CSS does a short rise + fade with `ease-out-expo`.
Content is visible without JS (progressive enhancement: hidden state only applies once the observer is attached) and
under reduced motion.

### 3.8 Cards

`TrendingRow` / `TrendingFeature` are landing-specific compositions (in `src/app/(player)/_landing/`). The general
`Card` restyle (ink-850 body, `rounded-card`, hairline border that warms on hover, artwork lift) is specified here and
scheduled for Stage 2.

### 3.9 Discover: personal panels (`src/app/_components/discover-top/`)

Two panels open the signed-in `/discover`, under the page title and above "Recently played" (D22):

- **`LatestUpload`** ("Your latest upload"): the creator's newest track of any visibility except removed
  (`studio.latestUpload`). A `.surface` panel lit by the artwork itself (blurred, 30%, behind an ink gradient); the
  artwork with a porcelain transport key; a state pill (Public / Private / Scheduled + date) and "Uploaded … ago";
  title and artist; a sunken four-cell readout of plays, likes, reposts and comments (mono figures; icons only on
  phones); then chips for Share (share dialog), Pin to profile (`aria-pressed`, porcelain when pinned) and Edit, the
  usual `TrackMenu` and an Insights link. "All your tracks" links to Studio. Hidden when nothing was uploaded.
- **`KeptTapes`** ("Tapes you kept", eyebrow "Your liked playlists", caption "Playlists you liked, rewound and ready.
  Pick one up where the mood left off."): shown only from 3 liked playlists (`library.collections`, filter `liked`).
  The cassette stack sits flush on the panel's left edge from `sm` up (its art is cut on the left on purpose) with
  a faint ember glow behind the title; on phones it becomes a banner across the top that fades into the panel. A
  scrolling row of up to 12 `CollectionCard`s and "See all" to `/you/sets`.

---

## 4. Landing page spec (`/`)

Route: `src/app/(player)/page.tsx`. **Logged-in users keep today's behaviour** (server redirect to `/discover`). The
global navbar and player bar stay as they are; on `/` the navbar hides its own search box because the hero search is the
focal point.

Sections (in order):

1. **Hero: "Hear it first."** Full-bleed `PixelVisualizer` background, eyebrow `(01) Independent music, streamed live`,
   display headline "Hear it / *first.*" (serif italic accent), one-line lead copy, and the **HeroSearch** as the focal
   element, with quick genre chips under it. Secondary links: "Start listening" (to `/discover`) and "Sign up free".
2. **Ticker band:** a `Marquee` of the current trending titles and genres, between the hero and the chart.
3. **"Hear what's trending":** the real 7-day chart (`api.charts.top`, falling back to most played like `HomeFeed`).
   Proposed instead of an artwork marquee: a **ranked chart rack**. #1 is a feature tile (big artwork, waveform, big
   `PlayPad`), #2 to #10 are compact rows with rank numeral, rank change (up/down/new), artwork, title, artist, 7-day
   plays and a `PlayPad`. All play within the chart as the queue. Why: a moving target is hard to read and click,
   ranks tell a story ("what's rising"), and it works identically on touch, keyboard and with reduced motion. The motion
   lives in the ticker band and the visualizer instead.
4. **How it works:** three numbered pad-cards: *Upload* (any format, waveform in seconds), *Share* (links, embeds,
   timed comments), *Grow* (followers, charts, insights). Short copy, one stock photo strip.
5. **"Upload your own":** "Your sound. / Your scene. / Your moment." (three lines, revealed line by line), sub-copy
   "From your first track to a global following: all it takes is an upload.", primary `CtaPill` "Upload your track"
   (upload icon). Logged-out visitors go to `/signup?next=/upload`; after sign-up and onboarding they land on `/upload`.
   A duotone photo plus a small animated "upload card" (Queued → Analysing → Ready with a waveform drawing in) on the
   right. A second, lower-intensity visualizer as the section floor.
6. **Final CTA + footer:** "Press play." with sign-up pill and "Browse charts", then a row of drum-pad navigation
   (Discover, Charts, genres, Upload, Sign in) and a small legal/credits line.

Kept out on purpose (not bloated): testimonials, pricing, app-store badges, fake usage numbers.

---

## 5. Assets

Stock photography from the DJ repo (`src/images/`, originally from Pexels, free to use), re-encoded with `sharp` to
WebP (quality 70) at 1x/2x widths for their largest box and stored in `public/images/landing/`:

| File | Source (DJ repo) | Used in | Alt text |
| --- | --- | --- | --- |
| `booth-red-{560,1120}.webp` (11/27 KB) | `pexels-tolgaaslanturk-10781266.webp` (Tolga Aslantürk) | Upload section | "A producer at the decks in a red-lit booth" |
| `crowd-hands-{800,1600}.webp` (18/50 KB) | `pexels-maorattias-5192299.webp` (Maor Attias) | How it works, final CTA | "A crowd with raised hands under stage lights" |
| `mixer-hand-{640,1280}.webp` (13/32 KB) | `pexels-gigxels-7918711.webp` (Gigxels) | How it works | "A hand adjusting a lit DJ mixer" |
| `beam-hands-{560,1120}.webp` (12/30 KB) | `pexels-narmin-aslanli-701641061-19073186.webp` (Narmin Aslanli) | How it works | "Hands raised into a beam of orange light" |

`public/images/discover/cassette-stack-{400,800}.webp` (53/175 KB): the cassette stack of "Tapes you kept", supplied
by the project owner as `public/casette-playlist.png` (1.1 MB) and re-encoded to WebP (quality 82, alpha kept).

Fonts: Anton, Instrument Serif, Geist, Geist Mono (Google Fonts, SIL OFL), via `next/font/google`.
Icons: `lucide-react` (already a dependency).

---

## 6. Staged plan

Tick with the commit hash: `- [x] Stage 1.1: ... (abc1234)`. A commit cannot contain its own hash, so an item is ticked
in the commit that does the work and its hash is filled in by the next commit.

### Stage 0: Discovery
- [x] Stage 0.1: Explore app + DJ repo, write this PRD (f9354cf)

### Stage 1: Foundations + landing page
- [x] Stage 1.1: Design tokens (`tokens.css`) + fonts loaded with `next/font` (ea07121)
- [x] Stage 1.2: Brand primitives: `PadButton`, `PlayPad`, `CtaPill`, `Reveal`, `Marquee` (9cfff7c)
- [x] Stage 1.3: `PixelVisualizer` (newsletter-style, music-reactive, perf + reduced motion) (c983a28)
- [x] Stage 1.4: `HeroSearch` + shared `useSearchCombobox` (navbar `SearchBox` refactored onto it, unchanged look) (55e0b09)
- [x] Stage 1.5: Stock images copied and optimised (dd221b7)
- [x] Stage 1.6: Landing page sections (hero, ticker, trending rack, how it works, upload, final CTA/footer) (6eabe81)
- [x] Stage 1.7: Sign-up → onboarding → `next` redirect so "Upload" CTA lands on `/upload` (a1857ea)
- [x] Stage 1.8: QA: lint, typecheck, build, screenshots (mobile/tablet/desktop), logged-out/in, reduced motion (e0a4756)

### Stage 2: App-wide foundations
- [x] Stage 2.1: Warm palette alias (`zinc`/`gray`/`neutral` → warm ink greys, `orange` → ember, `black` → warm near-black) in `tokens.css`; shadcn `.dark` variables point at it (D16) (19f0e7e)
- [x] Stage 2.2: `Button` (`src/components/ui/button.tsx`) gets the drum-pad look (`default`/`secondary` pad, new `primary` ember pad, `destructive` red pad); app buttons migrated by codemod (D17) (e973410)
- [x] Stage 2.3: Global player bar (desktop + mobile mini player) play/pause is an ember `PadButton`; `TrackCard` uses `PlayPad`; seek/progress fills are ember; app `<main>` reserves the bar's 69px on desktop (a0c6739)
- [x] Stage 2.4: Card restyle: `TrackCard`/`CollectionCard` artwork on `rounded-xl` ink tiles with a `line` ring, hover lift + `shadow-card` (motion-safe), slow expo zoom, ember ring/glow on the current track, mono duration/play counts, paper text tokens; `card.tsx` uses `rounded-card`, `border-line`, `shadow-card` (3b56fb4)
- [x] Stage 2.5: Navbar restyle: warm ink bar with `line` border, ember logo + Anton wordmark (xl+), `NavLink` with `aria-current` and an ember underline (half on hover), Upload as a pad (icon-only below lg so search keeps room), ember avatar ring (05bbb46)
- [x] Stage 2.6: Headings: page titles (/discover, /charts, /feed, profile name) in Anton via new `text-display-sm`; section titles `text-xl font-semibold tracking-tight text-paper`; small uppercase section labels (Spotlight, Details, Comments, Related, In playlists, chart name) become `.eyebrow` (D18) (3dc9cf2)

### Stage 3: Polish
- [x] Stage 3.1: Auth pages (`AuthShell`: sign in, sign up, forgot/reset password): `.ember` scope, raised ink card (`rounded-card`, `shadow-card`, `line` ring, blur) with an eyebrow + Anton title, over a masked `floor` visualizer and a soft ember glow (fa0c881)
- [x] Stage 3.2: Inputs/textarea/select trigger (`h-10`, `rounded-pad`, ember focus ring, hover border), dialogs (`rounded-card`, `line` border, `shadow-card`, blurred ink overlay, ember close focus), dropdown/select popovers (`rounded-xl`, `shadow-card`), Sonner toasts (ink-850, `line-strong`, pad radius); last white-on-`orange-600` controls (comment Post, Discover sidebar Sign in, mix play, suspended page) moved to ember with ink text (31d2cf1)
- [x] Stage 3.3: Visual regression in Playwright (`tests/e2e/visual.e2e.spec.ts`, opt-in via `pnpm test:visual`): landing (per section) and sign-in at 390/820/1440, discover/charts/track/profile at 1440, a hovered track card and the navbar; reduced motion, relative dates masked (D19). `Reveal` no longer hides content under reduced motion (ca39d8d)

### Stage 4: Remaining pages
- [x] Stage 4.1: Page titles on studio (insights, spotlight), settings, library (`/you/*`), notifications, search, tags, upload, editors, onboarding, status/error/404 pages use `display text-display-sm` (D18); admin tools, the messages panel and collection titles keep Geist. Waveform canvas colours follow the tokens (paper-dim bars, ink-600 reflection, ember progress); `#282828` borders on the player bar and phone tab bar become `border-line`; upload drop zone on an ink card with a pad icon that lifts on drag (motion-safe) and an ember hover/drag state; settings forms use `variant="primary"` (c49687f)

### Stage 5: Shared identity pass
- [x] Stage 5.1: Round transport keys replace every play/pause control (player bar, mini player, track cards, mixes, feed/profile rows, chart rows and Play all, Likes Play all/Shuffle, track and collection heroes, collection list items, posts viewer, embed player, landing chart) (D20) (59a8b32)
- [x] Stage 5.2: One visual language on every page: `.chip` (18 filter pills, segmented choices and studio/library sub-nav; quiet ink at rest, porcelain when active via ARIA state; charts/tags chips too), `.surface` / `.surface-sunken` (44 hand-styled panels on 32 files become ink with a line ring and lit top edge), `Eyebrow` (mono label with the ember status dot) above every display page title (Discover, Charts, Feed, library, notifications, search, studio, settings, upload, editors, onboarding, error/404/suspended), porcelain Follow buttons (D21) (f2b56ce)
- [x] Stage 5.3: Final sweep: the app toaster (configured unstyled in `layout.tsx`, so 3.2 never reached it) moves from cyan to an ink surface with an ember action and ink/paper accents; the embed player's cyan accents become ember; Charts genre chips scroll in one row on phones; all Stage 5 pages checked at 390px (no overflow) (094e556)
- [x] Stage 5.4: Full e2e suite green on the redesign: tests that expected the old home at `/` now use `/discover` (cards, navbar search, autocomplete, J1) and the landing tests check the "Hear it" hero and its search; the ticker rank loses `opacity-70` (contrast on ember); `Reveal` arms without playing its transition backwards (cards faded mid-arm failed contrast); the a11y helper scans once finite animations settle (the share dialog was caught mid fade-in); the layout spec keeps the configured Chromium path when it overrides launch options

### Stage 6: Discover personal panels
- [x] Stage 6.1: "Your latest upload" and "Tapes you kept" at the top of the signed-in `/discover` (3.9, D22): `studio.latestUpload`, `studio.pinTrack` / `studio.unpinTrack` (the profile spotlight), cassette art re-encoded to WebP; integration test for the new procedures; checked at 1440px and 390px with axe

---

## 7. Decision log

| # | Decision | Why |
| --- | --- | --- |
| D1 | Tokens in a new `src/styles/tokens.css` as Tailwind 4 `@theme` tokens, imported by `globals.css` | One place to change values; tokens become utilities; shadcn's existing semantic variables are untouched until Stage 2, so no existing page changes. |
| D2 | Warm near-black `ink` scale instead of zinc/pure black | Brief: no pure `#000`; warm tones read richer next to orange. |
| D3 | Ember `#ff5a1f` (a touch brighter than the DJ repo's `#f2441d`) | Keeps 6.2:1 as text on ink and stays vivid on small UI. |
| D4 | Text on ember is ink, never white | White fails AA (2.6:1). |
| D5 | Anton + Instrument Serif italic + Geist + Geist Mono | Poster energy + editorial warmth; body font unchanged so the rollout is incremental. |
| D6 | Trending as a ranked chart rack + a text ticker, not an artwork marquee | Readable and clickable, keyboard/touch friendly, works under reduced motion; rank change adds a story. |
| D7 | Visualizer reacts to the current track's stored waveform peaks, not a Web Audio analyser | Audio is served from presigned cross-origin R2 URLs; routing it through an analyser needs CORS on the bucket and risks muting playback. Peaks are already fetched for waveforms. |
| D8 | Keep the global app navbar and player bar on `/` (navbar search hidden on `/` only) | Don't restyle everything at once; two search boxes on one screen would compete. |
| D9 | Logged-out "Upload" CTA goes to `/signup?next=/upload`; `next` is threaded through onboarding | Today sign-up always ends on `/` (then `/discover`); the brief asks for upload after sign-up. Sign-in already honours `next`. |
| D10 | No sounds on pad presses | The app plays music; surprise UI sounds would clash with the player. |
| D11 | Brand components in `src/components/brand/`, landing sections in `src/app/(player)/_landing/` (private folder) | Generic vs page-specific; private folder keeps sections out of routing. |
| D13 | Tailwind's `font-mono` now resolves to Geist Mono app-wide | The token replaces the default stack; the few existing uses (admin tables, embed code) only change typeface, which is harmless and consistent. |
| D14 | Hero bars capped at 40% of the hero height and masked to fade by 70% | At 60% (the DJ value) the bars ran behind the search and genre chips and hurt legibility. |
| D16 | Stage 2.1 restyles the app by redefining Tailwind's `zinc`, `gray`, `neutral`, `orange` and `black` in `tokens.css` (same lightness per step, warm/ember hue), instead of remapping only the shadcn variables | The app uses ~970 `zinc-*` and ~310 `orange-*` utilities and only 84 semantic-token classes; remapping shadcn alone would change almost nothing. Keeping each step's lightness keeps every contrast pair as it was (checked), so it is a safe, one-file, revertible shift. `zinc-500` is lifted to L 60.5% so it passes AA as text (it was 4.1:1). Hard-coded `bg-[#0d0d0d]`-style greys were replaced with zinc steps. |
| D17 | Stage 2.2 restyles shadcn `Button` in place with a solid-colour pad recipe (plinth shadow + press travel) instead of wrapping `PadButton`, adds a `primary` (ember) variant, and migrates call sites with a codemod: `bg-orange-700 text-white` overrides → `variant="primary"` (27), the common `outline border-zinc-700 bg-transparent` override → default pad (32), red overrides → `destructive` (2). `outline` and `ghost` stay flat | Keeping `Button`'s API and class order means remaining `className` overrides still merge through tailwind-merge, so no page breaks. Ember buttons now carry ink text (D4), removing the white-on-orange contrast failures. Flat `outline`/`ghost` remain for tinted banners and toolbars where a raised pad would be too loud. |
| D18 | Display type only on page titles and profile names; track titles stay in Geist | Track titles are user-supplied and often long; Anton uppercase would truncate them early and shout. A smaller `text-display-sm` (36–52px) keeps app pages calmer than the landing page. |
| D19 | Visual baselines are opt-in (`E2E_VISUAL=1`, `pnpm test:visual`) and the landing page is shot per section | Pixel baselines depend on the machine's font rasteriser; generated here (Linux Chromium), they could fail on CI runners for reasons unrelated to a change, and "don't break existing pages" includes CI. Chromium's full-page capture drops composited image layers far below the fold, so one tall shot silently missed the photos. |
| D20 | Play controls are round graphite/porcelain transport keys, not orange square pads | Feedback: the square orange pads read as generic buttons, not a high-end player. Round keys keep the drum pad's physical build (lip, plinth, press travel) while the cream/graphite materials read premium; orange stays for actions and accents, so playback no longer competes with CTAs. Porcelain marks the single main play control of a view. |
| D22 | "Pin to profile" means the profile spotlight; it refuses when the spotlight is full instead of replacing a pick, and private or scheduled tracks cannot be pinned | The spotlight already is the profile's pinned area, with plan limits (Free 1, Pro 5) and a public-only rule. Silently dropping an earlier pick would surprise the creator, so a full spotlight gets a toast with a "Manage" link to Studio → Spotlight. A new pin goes first. |
| D21 | Shared page grammar through three CSS components (`.chip`, `.surface`, `Eyebrow`) instead of per-page restyles | Feedback: pages did not feel like one identity. The landing page's signature is the eyebrow + display title, ink cards with fine rings, and quiet controls with one bright active state. Encoding those as components the pages already use (ARIA state drives chips) means every page and future page gets them, and porcelain is now the single "selected/primary" material, with ember reserved for accents and CTAs. |
| D15 | Upload card animation plays once on reveal and rests on "Ready" | A decorative loop that never stops would be distracting next to the CTA (and WCAG 2.2.2). |
| D12 | Images pre-optimised to static WebP in `public/` with `srcset`, explicit `width`/`height` | Matches the app's existing `<img srcset>` approach; no CLS. |

### Open questions
- Should the app's name/wordmark change with the identity? (Kept "Music Stream" for now.)
- Is a light theme ever wanted? Tokens are dark-only today.

---

## 8. How to continue

**Current stage:** Stage 2 (app-wide foundations), Stage 5 and 6.1 done; see open questions for what could come next. See the first unticked item in section 6.

**Stage 2.1 check:** before/after screenshots of /discover, a track page, a profile, /charts, /signin, /feed, /upload
and /settings: identical layouts, warmer greys, ember accents; no regressions found. Known pre-existing contrast gap:
white text on `orange-600` (hover state of some buttons) is 3.6:1. Stage 2.2 removed it from every `Button` and Stage 3.2 from the remaining
controls. White on `orange-700` (badges, chips, unread counts) is 5.2:1 and passes AA.

**Stage 5.3 check:** discover, charts, feed, likes, insights, settings, a profile and a track page at 390px (no
horizontal overflow); a live toast; `pnpm test` 107/107, `pnpm test:visual` 11/11, full `pnpm test:e2e` run before
merging to master.

**Stage 6.1 check:** `/discover` as a creator with 6 liked playlists at 1440px and 390px (no overflow), pin → pinned →
unpin, the track menu and the share dialog from the panel, axe clean on both panels at both widths;
`tests/integration/studio.test.ts` 12/12.

**Stage 5.4 check:** `pnpm test:e2e` 98 passed (12 opt-in visual tests skipped), `pnpm test:visual` 11/11, `pnpm test`
all pass, `pnpm check` (eslint + tsc) clean. Stop the dev server and `rm -rf .next` before an e2e run.

**Stage 5 check:** discover, charts, feed, library, notifications, insights, settings and a profile screenshotted
logged in at 1280px; transport keys on charts, profile (playing), player bar, track hero and cards at 2x. `pnpm test`
107/107, lint and typecheck clean, `pnpm test:visual` 11/11 after refreshing the 4 baselines these changes touch
(charts, landing chart on phone, track card hover, track page).

**Stage 4.1 check:** studio, insights, messages, notifications, library, upload, settings, feed and a track page
screenshotted logged in at 1280px; `pnpm test` 107/107; `pnpm test:visual` 11/11 (changes stay inside the 1% tolerance,
so no baseline moved). Note: running the e2e production build while `pnpm dev` is up corrupts the dev server's `.next`
(endless recompiles, client data never loads); stop the dev server and delete `.next` before switching.

**Stage 3.3 check:** `pnpm test:visual` (fresh seeded test DB, production build) passes 11/11 twice in a row
against the committed baselines; the default `pnpm test:e2e` run skips the visual spec. Found and fixed on the way:
under reduced motion, `Reveal` kept below-the-fold content hidden until it scrolled into view.

**Running the visual tests:**

```bash
TEST_DATABASE_URL=postgresql://app:app@localhost:5432/streamapp_e2e pnpm test:visual
```

After an intended visual change, add `--update-snapshots`, then review the changed PNGs in the diff before committing.

**Stage 3.2 check:** focused input on /signin, Discover sidebar button, the More menu and the keyboard-shortcuts
dialog screenshotted at 1280px; lint and typecheck clean.

**Stage 3.1 check:** /signin, /signup at 1440/820/390 and /forgot-password at 1440: card centred, no overflow,
visualizer stays behind the card; lint and typecheck clean.

**Stage 2.6 check:** /charts, a profile, /feed, a track page and /discover screenshotted at 1280px; titles fit, no
wrapping regressions; lint and typecheck clean.

**Stage 2.5 check:** navbar at 1440/820/390, logged out and in, on /charts: active underline, hover state, no
overflow; `pnpm test` 107/107.

**Stage 2.4 check:** /discover track and collection carousels hovered and playing at 1280px; lift stays inside
the carousel's padding (no clipping); lint and typecheck clean.

**Stage 2.3 check:** player bar, hovered/playing `TrackCard`, phone mini player and the bottom of /discover
screenshotted while playing; content clears the bar; play/pause labels toggle.

**Stage 2.2 check:** `pnpm lint` and `pnpm check-types` clean; screenshots of /signin, /settings/profile, a profile and
/upload show ember primary pads with ink text and raised grey pads; no layout changes.

**Stage 1 QA results** (production build, local Postgres, seeded demo data; screenshots in
`docs/screenshots/landing/`):
- `pnpm lint`, `pnpm check-types`, `pnpm build`, `pnpm test` (107/107) all clean.
- 390 / 820 / 1440 px: no horizontal overflow, no console errors.
- Logged out `/` shows the landing page; logged in `/` redirects to `/discover` (unchanged). `/discover` looks as before.
- "Upload your track" → `/signup?next=%2Fupload` → `/onboarding?next=%2Fupload` → `/upload` (Playwright, real sign-up).
  `/signin?next=%2Fupload` → `/upload`.
- Hero search: `/` focuses it, suggestions with `aria-activedescendant`, Enter → `/search?q=`.
- Chart play pads start real playback with the chart as the queue; the hero reads "Visualizing <track>" and the bars
  follow the track.
- Visualizer + ticker: CLS 0.0009 over a full scroll; 60 fps (p95 frame 16.8 ms) in headless Chromium.
- Reduced motion: visualizer frames identical over time, ticker animation `none`, upload card shows its end state.

**Re-running the QA:** the Playwright scripts used are simple enough to rewrite; the checks above are the list.

**Run locally**
```bash
pnpm install
# Local Postgres (cloud sessions: the shell may export DATABASE_URL for production; always override it)
export DATABASE_URL="postgresql://app:app@localhost:5432/streamapp"
unset DATABASE_URL_POOLED DATABASE_URL_UNPOOLED RESEND_API_KEY
pnpm db:migrate && pnpm db:seed      # seed reads demo media from R2 (needs the R2_* variables)
pnpm dev                             # http://localhost:3000
```
Demo login: `demo@example.test` / `DemoPassword123!`.

**Checks:** `pnpm lint`, `pnpm check-types`, `pnpm build` (needs env; `SKIP_ENV_VALIDATION=1` for a dry build),
`pnpm test`.

**Known issues**
- Fixed in Stage 2.3: the fixed desktop player bar used to cover the bottom of short pages (e.g. the `/onboarding`
  step buttons); `<main>` now has `sm:pb-[69px]`.
- New sign-ups are unverified until they click the email link; `/upload` then shows the existing "Verify your email to
  upload" banner. That is the app's rule (AU-4), not a landing-page bug.
