"use client";

import { useEffect, useRef } from "react";

import { useTrackWaveform } from "@/hooks/useTrackWaveform";
import { cn } from "@/lib/utils";
import { usePlayerStore } from "@/store/player";

/**
 * Pixel spectrum background (docs/styling-prd.md 3.4), grown out of the DJ site's "(08) Newsletter" dot matrix.
 *
 * - Music-reactive without Web Audio: while the global player plays, the bars follow the current track's stored
 *   waveform around the playhead (the centre is "now", the sides are the last seconds flowing outwards). Idle, a slow
 *   layered "breathing" pattern with a soft 120 BPM pulse keeps it alive.
 * - Pointer: an ember glow follows the pointer; a click or tap sends a ripple through the grid.
 * - Cheap: the dim grid is pre-rendered once per resize and blitted, lit cells are painted row by row (one fillStyle
 *   per row), colours come from a precomputed lookup table, and nothing is allocated per frame. The loop only runs
 *   while the canvas is on screen and the tab is visible, and drops to 30 fps if frames run long.
 * - Reduced motion: one static frame, no loop, no pointer effects.
 */

type Variant = "hero" | "floor";

const PRESETS: Record<Variant, { cell: number; gap: number; maxFrac: number; dim: number; glowRadius: number; idleGain: number }> = {
  hero: { cell: 14, gap: 3, maxFrac: 0.4, dim: 0.05, glowRadius: 150, idleGain: 1 },
  floor: { cell: 12, gap: 3, maxFrac: 0.92, dim: 0.04, glowRadius: 110, idleGain: 0.8 },
};

/** Seconds of the track spread from the centre to the edge while playing. */
const HISTORY_SECONDS = 6;
const LEVELS = 24;

function readColor(name: string, fallback: [number, number, number]): [number, number, number] {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(raw)?.[1];
  if (!hex) return fallback;
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

export function PixelVisualizer({ variant = "hero", className }: { variant?: Variant; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // The current track's waveform (already cached by the browser when the player bar shows it).
  const waveformUrl = usePlayerStore((s) => (s.currentTrack?.waveformStatus === "FAILED" ? null : (s.currentTrack?.waveformUrl ?? null)));
  const { peaks } = useTrackWaveform(waveformUrl);
  // Normalised amplitudes (0..1) for the frame loop, swapped in without restarting it.
  const ampRef = useRef<Float32Array | null>(null);
  useEffect(() => {
    if (!peaks.length) {
      ampRef.current = null;
      return;
    }
    const amp = new Float32Array(peaks.length);
    for (let i = 0; i < peaks.length; i++) amp[i] = Math.max(Math.abs(peaks[i]!.min), Math.abs(peaks[i]!.max));
    const sorted = Float32Array.from(amp).sort();
    const ref = Math.max(0.05, sorted[Math.floor(sorted.length * 0.97)] ?? 1);
    for (let i = 0; i < amp.length; i++) amp[i] = Math.min(1, amp[i]! / ref);
    ampRef.current = amp;
  }, [peaks]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !host || !ctx) return;

    const preset = PRESETS[variant];
    const { cell, gap } = preset;
    const ember = readColor("--color-ember-500", [255, 90, 31]);
    const brass = readColor("--color-brass", [224, 183, 122]);
    const paper = readColor("--color-paper", [241, 235, 224]);

    // Colour ramp: dim ember at the bottom of a bar, hot ember-to-brass at the top.
    const lut: string[] = [];
    for (let i = 0; i < LEVELS; i++) {
      const k = i / (LEVELS - 1);
      const hot = Math.max(0, k - 0.7) / 0.3;
      const r = Math.round(ember[0] + (brass[0] - ember[0]) * hot);
      const g = Math.round(ember[1] + (brass[1] - ember[1]) * hot);
      const b = Math.round(ember[2] + (brass[2] - ember[2]) * hot);
      lut.push(`rgba(${r},${g},${b},${(0.28 + k * 0.72).toFixed(3)})`);
    }
    const glowLut: string[] = [];
    for (let i = 0; i < LEVELS; i++) glowLut.push(`rgba(${ember[0]},${ember[1]},${ember[2]},${((i / (LEVELS - 1)) * 0.6).toFixed(3)})`);
    const peakColor = `rgba(${brass[0]},${brass[1]},${brass[2]},0.95)`;
    const dimColor = `rgba(${paper[0]},${paper[1]},${paper[2]},${preset.dim})`;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    let width = 0;
    let height = 0;
    let dpr = 1;
    let cols = 0;
    let rows = 0;
    let maxBar = 0;
    let heights = new Float32Array(0);
    let peaksHold = new Float32Array(0);
    let targets = new Float32Array(0);
    const grid = document.createElement("canvas");
    const gctx = grid.getContext("2d")!;

    const pointer = { x: -9999, y: -9999, active: false };
    const ripples: { x: number; y: number; t0: number }[] = [];

    // Playback clock, interpolated between the ~4 Hz timeupdate events.
    let playing = false;
    let mediaTime = 0;
    let mediaStamp = 0;
    let duration = 0;
    let mix = 0; // 0 = idle pattern, 1 = track-driven

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      cols = Math.ceil(width / cell);
      rows = Math.ceil(height / cell);
      maxBar = rows * preset.maxFrac;
      heights = new Float32Array(cols);
      peaksHold = new Float32Array(cols);
      targets = new Float32Array(cols);
      // Pre-render the dim grid once.
      grid.width = canvas.width;
      grid.height = canvas.height;
      gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gctx.clearRect(0, 0, width, height);
      gctx.fillStyle = dimColor;
      const size = cell - gap;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) gctx.fillRect(x * cell, y * cell, size, size);
    };

    /** Idle pattern: layered slow waves, mirrored, with a soft kick in the middle. 0..1 */
    const idleLevel = (x: number, t: number) => {
      const mid = (cols - 1) / 2;
      const d = Math.abs(x - mid) / Math.max(1, mid); // 0 centre .. 1 edge
      const beat = Math.pow(Math.max(0, Math.cos(t * Math.PI * 2)), 18); // 60 BPM accent, 120 below
      const half = Math.pow(Math.max(0, Math.cos(t * Math.PI * 4)), 24) * 0.45;
      const waves =
        0.5 +
        0.28 * Math.sin(d * 7.5 - t * 1.7) * Math.cos(d * 2.3 + t * 0.45) +
        0.16 * Math.sin(d * 19 + t * 2.9) +
        0.06 * Math.sin(x * 1.7 + t * 5.3);
      const envelope = 1 - d * 0.55;
      return Math.max(0, Math.min(1, (waves * 0.62 + (beat + half) * (1 - d) * 0.5) * envelope * preset.idleGain));
    };

    /** Track-driven level: amplitude of the moment `d` (0 centre .. 1 edge) seconds-scaled into the past. 0..1 */
    const trackLevel = (x: number, now: number, amp: Float32Array) => {
      const mid = (cols - 1) / 2;
      const d = Math.abs(x - mid) / Math.max(1, mid);
      const time = now - d * HISTORY_SECONDS;
      if (time < 0 || duration <= 0) return 0.04;
      const idx = Math.min(amp.length - 1, Math.floor((time / duration) * amp.length));
      const a = amp[idx] ?? 0;
      // A little per-column shimmer so neighbouring columns don't move as a block.
      const shimmer = 0.88 + 0.12 * Math.sin(x * 2.1 + now * 9);
      return Math.min(1, a * shimmer * (1 - d * 0.35));
    };

    let last = performance.now();
    let slowFrames = 0;
    let halfRate = false;
    let skip = false;

    const draw = (now: number, dt: number) => {
      const t = now / 1000;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(grid, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const amp = ampRef.current;
      const trackDriven = playing && amp !== null;
      mix += ((trackDriven ? 1 : 0) - mix) * (1 - Math.exp(-dt * 3));
      const media = playing ? mediaTime + (now - mediaStamp) / 1000 : mediaTime;

      const ease = 1 - Math.exp(-dt * 14);
      const fall = dt * 9; // peak LEDs fall this many cells per second
      for (let x = 0; x < cols; x++) {
        const idle = idleLevel(x, t);
        const live = amp && mix > 0.001 ? trackLevel(x, media, amp) : 0;
        targets[x] = (idle * (1 - mix * 0.85) + live * mix) * maxBar;
        heights[x]! += (targets[x]! - heights[x]!) * ease;
        peaksHold[x] = Math.max(peaksHold[x]! - fall, heights[x]!);
      }

      const size = cell - gap;
      // Bars, painted row by row so each row needs a single fillStyle.
      const top = Math.ceil(maxBar);
      for (let r = 0; r < top; r++) {
        ctx.fillStyle = lut[Math.min(LEVELS - 1, Math.floor((r / Math.max(1, maxBar)) * LEVELS))]!;
        const y = (rows - 1 - r) * cell;
        for (let x = 0; x < cols; x++) if (heights[x]! > r + 0.35) ctx.fillRect(x * cell, y, size, size);
      }
      // Peak-hold LEDs.
      ctx.fillStyle = peakColor;
      for (let x = 0; x < cols; x++) {
        const p = Math.round(peaksHold[x]!);
        if (p > 1 && p > heights[x]! + 0.6) ctx.fillRect(x * cell, (rows - 1 - p) * cell, size, size);
      }

      // Pointer glow: only the cells inside the glow's bounding box.
      if (pointer.active) {
        const R = preset.glowRadius;
        const x0 = Math.max(0, Math.floor((pointer.x - R) / cell));
        const x1 = Math.min(cols - 1, Math.ceil((pointer.x + R) / cell));
        const y0 = Math.max(0, Math.floor((pointer.y - R) / cell));
        const y1 = Math.min(rows - 1, Math.ceil((pointer.y + R) / cell));
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const dx = x * cell + size / 2 - pointer.x;
            const dy = y * cell + size / 2 - pointer.y;
            const g = 1 - Math.sqrt(dx * dx + dy * dy) / R;
            if (g <= 0) continue;
            ctx.fillStyle = glowLut[Math.min(LEVELS - 1, Math.floor(g * g * LEVELS))]!;
            ctx.fillRect(x * cell, y * cell, size, size);
          }
        }
      }

      // Ripples: sample points along each ring and light the cell under them.
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i]!;
        const age = (now - rp.t0) / 1000;
        if (age > 1.4) {
          ripples.splice(i, 1);
          continue;
        }
        const radius = age * 520;
        const alpha = 1 - age / 1.4;
        ctx.fillStyle = glowLut[Math.min(LEVELS - 1, Math.floor(alpha * LEVELS))]!;
        const steps = Math.max(12, Math.floor((radius * Math.PI * 2) / cell));
        for (let s = 0; s < steps; s++) {
          const a = (s / steps) * Math.PI * 2;
          const cx = Math.floor((rp.x + Math.cos(a) * radius) / cell);
          const cy = Math.floor((rp.y + Math.sin(a) * radius) / cell);
          if (cx >= 0 && cy >= 0 && cx < cols && cy < rows) ctx.fillRect(cx * cell, cy * cell, size, size);
        }
      }
    };

    /** A single, settled frame: used for reduced motion and right after a resize. */
    const drawStatic = () => {
      const t = 2.15; // a pleasing moment of the idle pattern
      for (let x = 0; x < cols; x++) {
        heights[x] = idleLevel(x, t) * maxBar;
        peaksHold[x] = heights[x]! + 1.5 + (x % 3);
      }
      const savedPointer = pointer.active;
      pointer.active = false;
      draw(t * 1000, 0); // dt = 0: heights stay exactly as set above
      pointer.active = savedPointer;
      canvas.dataset.ready = "true";
    };

    let raf = 0;
    let visible = false;
    let running = false;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      if (halfRate && (skip = !skip)) return;
      const started = performance.now();
      draw(now, dt);
      last = now;
      canvas.dataset.ready = "true";
      // Degrade to 30 fps if drawing keeps eating most of a 60 fps frame.
      if (performance.now() - started > 10) slowFrames++;
      else slowFrames = Math.max(0, slowFrames - 1);
      if (slowFrames > 30) halfRate = true;
    };
    const start = () => {
      if (running || reducedQuery.matches || document.hidden || !visible) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    resize();
    drawStatic();

    const ro = new ResizeObserver(() => {
      resize();
      drawStatic();
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) start();
      else stop();
    });
    io.observe(canvas);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    const onReduced = () => {
      if (reducedQuery.matches) {
        stop();
        drawStatic();
      } else start();
    };
    reducedQuery.addEventListener("change", onReduced);

    const local = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || reducedQuery.matches) return;
      const p = local(e);
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.active = true;
    };
    const onLeave = () => (pointer.active = false);
    const onDown = (e: PointerEvent) => {
      if (reducedQuery.matches) return;
      const p = local(e);
      if (ripples.length > 3) ripples.shift();
      ripples.push({ x: p.x, y: p.y, t0: performance.now() });
    };
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointerdown", onDown, { passive: true });

    // Follow the player without re-rendering React.
    const sync = (s: ReturnType<typeof usePlayerStore.getState>) => {
      playing = s.status === "playing";
      if (s.currentTime !== mediaTime || !playing) {
        mediaTime = s.currentTime;
        mediaStamp = performance.now();
      }
      duration = s.duration || s.currentTrack?.duration || 0;
    };
    sync(usePlayerStore.getState());
    const unsubscribe = usePlayerStore.subscribe(sync);

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
      reducedQuery.removeEventListener("change", onReduced);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointerdown", onDown);
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 size-full opacity-0 transition-opacity duration-[var(--dur-reveal)] data-[ready=true]:opacity-100",
        className,
      )}
    />
  );
}
