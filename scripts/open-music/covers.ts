/**
 * Covers, avatars and banners drawn by code, for everything whose real picture is not known to be openly licensed.
 * Abstract shapes only. The same key always draws the same picture.
 */
import { chance, stableInt, stablePick } from "./identity";

/** Background (two stops), then three accents. */
const PALETTES: readonly (readonly [string, string, string, string, string])[] = [
  ["#1b1033", "#4b1d6b", "#ff7a59", "#ffc15e", "#f7e6ff"],
  ["#06232b", "#0f4c5c", "#e36414", "#fb8b24", "#f1e9da"],
  ["#14213d", "#1f3a6e", "#fca311", "#e5e5e5", "#7fb7be"],
  ["#2b0a0a", "#7a1f1f", "#f4a259", "#f4e285", "#8cb369"],
  ["#0b2b26", "#235347", "#8eb69b", "#daf1de", "#f2c14e"],
  ["#231942", "#5e548e", "#e0b1cb", "#9f86c0", "#ffe5d9"],
  ["#101419", "#36454f", "#d9ae94", "#f1dabf", "#9a8f97"],
  ["#3d0c11", "#d80032", "#f9dec9", "#f78ca2", "#2b2d42"],
  ["#003049", "#1d6a96", "#f77f00", "#fcbf49", "#eae2b7"],
  ["#1d2b1f", "#4f6d4a", "#e9c46a", "#f4a261", "#fefae0"],
  ["#2d1e2f", "#704264", "#dbafa0", "#f0ece2", "#49243e"],
  ["#0d1b2a", "#415a77", "#e0e1dd", "#ef476f", "#ffd166"],
];

const r1 = (n: number) => Math.round(n * 10) / 10;

interface Canvas {
  key: string;
  w: number;
  h: number;
  colors: readonly [string, string, string, string, string];
}

/** Rings around a point that sits off the canvas centre. */
function rings({ key, w, h, colors }: Canvas) {
  const cx = w * (0.15 + chance(`${key}:cx`) * 0.7);
  const cy = h * (0.15 + chance(`${key}:cy`) * 0.7);
  const count = stableInt(`${key}:n`, 7, 13);
  const reach = Math.hypot(w, h);
  return Array.from({ length: count }, (_, i) => {
    const radius = reach * (1 - i / count) * 0.8;
    const color = colors[2 + (i % 3)]!;
    return `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(radius)}" fill="${i % 2 ? "url(#bg)" : color}" fill-opacity="${i % 2 ? 1 : 0.9}"/>`;
  }).join("");
}

/** Rounded bars like a waveform. */
function bars({ key, w, h, colors }: Canvas) {
  const count = Math.round((w / h) * stableInt(`${key}:n`, 13, 23));
  const gap = w / (count + 1);
  const width = gap * 0.56;
  const phase = chance(`${key}:phase`) * Math.PI * 2;
  return Array.from({ length: count }, (_, i) => {
    const swell = 0.5 + 0.5 * Math.sin(phase + (i / count) * Math.PI * 3.2 * (w / h));
    const height = h * (0.08 + 0.62 * swell * (0.45 + 0.55 * chance(`${key}:bar:${i}`)));
    const color = colors[2 + Math.floor((i / count) * 3)]!;
    return `<rect x="${r1(gap * (i + 1) - width / 2)}" y="${r1((h - height) / 2)}" width="${r1(width)}" height="${r1(height)}" rx="${r1(width / 2)}" fill="${color}"/>`;
  }).join("");
}

/** A low sun cut by horizontal lines over hills. */
function sun({ key, w, h, colors }: Canvas) {
  const cx = w * (0.3 + chance(`${key}:cx`) * 0.4);
  const radius = h * (0.24 + chance(`${key}:r`) * 0.12);
  const cy = h * 0.46;
  const cuts = Array.from({ length: 6 }, (_, i) => `<rect x="0" y="${r1(cy + radius * (0.1 + i * 0.16))}" width="${w}" height="${r1(h * (0.004 + i * 0.0035))}" fill="${colors[1]}"/>`).join("");
  const hill = (level: number, color: string, n: number) => {
    const steps = Math.max(4, Math.round((w / h) * 4));
    const points = Array.from({ length: steps + 1 }, (_, i) => [(w * i) / steps, h * (level + 0.1 * (chance(`${key}:hill:${n}:${i}`) - 0.5))] as const);
    const path = points.slice(1).map(([x, y], i) => {
      const [px, py] = points[i]!;
      const mid = (px + x) / 2;
      return `C${r1(mid)} ${r1(py)} ${r1(mid)} ${r1(y)} ${r1(x)} ${r1(y)}`;
    });
    return `<path d="M0 ${r1(points[0]![1])}${path.join("")}V${h}H0Z" fill="${color}"/>`;
  };
  return `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(radius)}" fill="${colors[2]}"/>${cuts}${hill(0.68, colors[3], 1)}${hill(0.8, colors[4], 2)}${hill(0.9, colors[0], 3)}`;
}

/** Soft coloured lights. */
function glow({ key, w, h, colors }: Canvas) {
  const spots = Array.from({ length: 6 }, (_, i) => {
    const color = colors[2 + (i % 3)]!;
    return `<circle cx="${r1(w * chance(`${key}:x:${i}`))}" cy="${r1(h * chance(`${key}:y:${i}`))}" r="${r1(h * (0.16 + 0.3 * chance(`${key}:r:${i}`)))}" fill="${color}" fill-opacity="${r1(0.5 + 0.4 * chance(`${key}:o:${i}`))}"/>`;
  }).join("");
  const line = h * (0.3 + 0.4 * chance(`${key}:line`));
  // A little larger than the picture, so the blur has no dark rim.
  return `<g transform="translate(${r1(-w * 0.15)} ${r1(-h * 0.15)}) scale(1.3)" filter="url(#soft)"><rect width="${w}" height="${h}" fill="url(#bg)"/>${spots}</g><circle cx="${r1(w / 2)}" cy="${r1(line)}" r="${r1(h * 0.13)}" fill="none" stroke="${colors[4]}" stroke-width="${r1(h * 0.006)}"/>`;
}

/** Quarter circles on a grid. */
function tiles({ key, w, h, colors }: Canvas) {
  const rows = stableInt(`${key}:n`, 3, 5);
  const size = h / rows;
  const out: string[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col * size < w; col++) {
      const id = `${key}:${row}:${col}`;
      const x = col * size;
      const y = row * size;
      const fill = stablePick(`${id}:fill`, colors.slice(2));
      const back = stablePick(`${id}:back`, colors.slice(0, 2));
      const turn = stableInt(`${id}:turn`, 0, 3) * 90;
      const shape = chance(`${id}:shape`) < 0.7
        ? `<path d="M0 0H${r1(size)}A${r1(size)} ${r1(size)} 0 0 1 0 ${r1(size)}Z" fill="${fill}"/>`
        : `<circle cx="${r1(size / 2)}" cy="${r1(size / 2)}" r="${r1(size * 0.34)}" fill="${fill}"/>`;
      out.push(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(size + 0.5)}" height="${r1(size + 0.5)}" fill="${back}"/><g transform="translate(${r1(x)} ${r1(y)}) rotate(${turn} ${r1(size / 2)} ${r1(size / 2)})">${shape}</g>`);
    }
  }
  return out.join("");
}

const STYLES = [rings, bars, sun, glow, tiles] as const;

/** SVG source of a picture; `purpose` only changes its shape. */
export function drawPicture(key: string, purpose: "ARTWORK" | "AVATAR" | "BANNER"): string {
  const [w, h] = purpose === "BANNER" ? [2480, 520] : [640, 640];
  const colors = stablePick(`${key}:palette`, PALETTES);
  const draw = stablePick(`${key}:style`, STYLES);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient>`,
    `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${r1(h * 0.06)}"/></filter></defs>`,
    `<rect width="${w}" height="${h}" fill="url(#bg)"/>`,
    draw({ key, w, h, colors }),
    "</svg>",
  ].join("");
}
