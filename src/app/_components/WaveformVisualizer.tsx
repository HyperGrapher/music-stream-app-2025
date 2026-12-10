"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { formatDuration } from "@/lib/utils";
import { buildWaveformBars, type WaveformPeak } from "@/lib/waveform-utils";

interface WaveformProps {
  waveformData: WaveformPeak[];
  duration: number;
  currentTime: number;
  onSeek: (position: number) => void;
  height?: number;
  variant?: "list" | "detail";
  isLoading?: boolean;
  color?: string;
  reflectionColor?: string;
  progressColor?: string;
  progressReflectionColor?: string;
}

/** Horizontal space per bar in CSS pixels: a 2 px bar and a 1 px gap. */
const BAR_PITCH = 3;
const BAR_WIDTH = 2;

function drawWaveform(
  canvas: HTMLCanvasElement,
  bars: number[],
  width: number,
  height: number,
  pixelRatio: number,
  variant: "list" | "detail",
  upperColor: string,
  lowerColor: string,
  drawAxis: boolean,
) {
  canvas.width = Math.max(1, Math.round(width * pixelRatio));
  canvas.height = Math.max(1, Math.round(height * pixelRatio));
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const context = canvas.getContext("2d");
  if (!context) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);

  const baseline = Math.round(height * (variant === "detail" ? 0.53 : 0.66));
  const topRoom = baseline - 3;
  const reflectionRoom = height - baseline - 3;
  const pitch = width / Math.max(bars.length, 1);
  const barWidth = Math.max(1, Math.min(BAR_WIDTH, pitch - 1));
  // Snap to device pixels so every bar is equally sharp.
  const snap = (value: number) => Math.round(value * pixelRatio) / pixelRatio;

  if (drawAxis) {
    context.fillStyle = "rgba(255, 255, 255, 0.18)";
    context.fillRect(0, baseline, width, 1);
  }

  bars.forEach((amplitude, index) => {
    const upperHeight = Math.max(2, Math.round(amplitude * topRoom));
    const reflectionHeight = Math.max(
      1,
      Math.round(amplitude * reflectionRoom * 0.86),
    );
    const x = snap(index * pitch + (pitch - barWidth) / 2);

    context.fillStyle = upperColor;
    context.fillRect(x, baseline - upperHeight, barWidth, upperHeight);
    context.fillStyle = lowerColor;
    context.fillRect(x, baseline + 2, barWidth, reflectionHeight);
  });
}

export default function WaveformVisualizer({
  waveformData,
  duration,
  currentTime,
  onSeek,
  height = 72,
  variant = "list",
  isLoading = false,
  // Canvas needs literal colours: these mirror tokens.css (paper-dim, ink-600, ember-500, a dark ember).
  color = "#c2b9ab",
  reflectionColor = "#4a4138",
  progressColor = "#ff5a1f",
  progressReflectionColor = "#8f300f",
}: WaveformProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement>(null);
  const progressCanvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const measure = () => setWidth(container.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const visibleBars = useMemo(
    () =>
      buildWaveformBars(
        waveformData,
        Math.max(1, Math.floor(width / BAR_PITCH)),
      ),
    [waveformData, width],
  );

  useEffect(() => {
    if (!width || !visibleBars.length) return;
    const pixelRatio = window.devicePixelRatio || 1;
    if (baseCanvasRef.current) {
      drawWaveform(
        baseCanvasRef.current,
        visibleBars,
        width,
        height,
        pixelRatio,
        variant,
        color,
        reflectionColor,
        true,
      );
    }
    if (progressCanvasRef.current) {
      drawWaveform(
        progressCanvasRef.current,
        visibleBars,
        width,
        height,
        pixelRatio,
        variant,
        progressColor,
        progressReflectionColor,
        false,
      );
    }
  }, [
    color,
    height,
    progressColor,
    progressReflectionColor,
    reflectionColor,
    variant,
    visibleBars,
    width,
  ]);

  const ratioFromPointer = useCallback((clientX: number) => {
    const bounds = containerRef.current?.getBoundingClientRect();
    if (!bounds?.width) return 0;
    return Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width));
  }, []);

  const seekToRatio = useCallback(
    (ratio: number) => {
      if (duration > 0) onSeek(ratio * duration);
    },
    [duration, onSeek],
  );
  const progress =
    duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const baselinePercent = variant === "detail" ? 53 : 66;

  return (
    <div
      ref={containerRef}
      className="relative w-full cursor-pointer overflow-hidden select-none"
      style={{ height }}
      role="slider"
      tabIndex={0}
      aria-label="Seek through track"
      aria-valuemin={0}
      aria-valuemax={Math.max(0, duration)}
      aria-valuenow={Math.round(Math.max(0, currentTime))}
      aria-valuetext={`${formatDuration(Math.max(0, currentTime))} of ${formatDuration(Math.max(0, duration))}`}
      onMouseMove={(event) => setHoverRatio(ratioFromPointer(event.clientX))}
      onMouseLeave={() => setHoverRatio(null)}
      onClick={(event) => seekToRatio(ratioFromPointer(event.clientX))}
      onKeyDown={(event) => {
        const steps: Record<string, number> = { ArrowLeft: -0.01, ArrowDown: -0.01, ArrowRight: 0.01, ArrowUp: 0.01, PageDown: -0.1, PageUp: 0.1 };
        const step = steps[event.key];
        if (step !== undefined) seekToRatio(Math.max(0, Math.min(1, progress + step)));
        else if (event.key === "Home") seekToRatio(0);
        else if (event.key === "End") seekToRatio(1);
        else return;
        event.preventDefault(); // no page scroll while seeking
      }}
    >
      <canvas ref={baseCanvasRef} className="absolute inset-0" />
      <div
        className="pointer-events-none absolute inset-y-0 left-0 overflow-hidden"
        style={{ width: `${progress * 100}%` }}
      >
        <canvas
          ref={progressCanvasRef}
          className="absolute inset-0 max-w-none"
        />
      </div>

      {!visibleBars.length && (
        <div className="absolute inset-0 flex items-center">
          <div
            className="h-2/3 w-full animate-pulse motion-reduce:animate-none opacity-40"
            style={{
              backgroundImage:
                "repeating-linear-gradient(90deg, #968c7e 0, #968c7e 1px, transparent 1px, transparent 3px)",
            }}
            aria-label={
              isLoading ? "Waveform is processing" : "Waveform unavailable"
            }
          />
        </div>
      )}

      {hoverRatio !== null && visibleBars.length > 0 && (
        <div
          className="pointer-events-none absolute inset-y-0 z-10 w-px bg-white/80"
          style={{ left: `${hoverRatio * 100}%` }}
        />
      )}

      {duration > 0 && (
        <>
          {progress > 0 && (
            <span
              className="pointer-events-none absolute z-20 -translate-y-full bg-black/80 px-1 py-0.5 text-[10px] leading-none font-semibold text-white tabular-nums"
              style={{
                left: `${progress * 100}%`,
                top: `${baselinePercent}%`,
                transform:
                  progress > 0.9
                    ? "translate(-100%, -100%)"
                    : "translate(0, -100%)",
              }}
            >
              {formatDuration(currentTime)}
            </span>
          )}
          <span
            className="pointer-events-none absolute right-0 z-20 bg-black/80 px-1 py-0.5 text-[10px] leading-none font-semibold text-zinc-200 tabular-nums"
            style={{ top: `${baselinePercent + 2}%` }}
          >
            {formatDuration(duration)}
          </span>
        </>
      )}
    </div>
  );
}
