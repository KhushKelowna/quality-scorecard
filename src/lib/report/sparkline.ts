/** A small single-series trend line for a stat tile (hand-made SVG, no chart library). */
import { escapeHtml } from "./html.ts";

export interface TrendPoint {
  week: string;
  value: number | null;
  /** The value as the report writes it, for the tooltip. */
  label: string;
}

const W = 120;
const H = 32;
const PAD = 4;

export function sparkline(points: readonly TrendPoint[], name: string): string {
  const valued = points.filter((p) => p.value !== null);
  // One week is not a trend.
  if (valued.length < 2) return "";
  const values = valued.map((p) => p.value ?? 0);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = points.length > 1 ? (W - 2 * PAD) / (points.length - 1) : 0;
  const x = (i: number) => (points.length > 1 ? PAD + i * step : W / 2);
  const y = (v: number) => (max === min ? H / 2 : H - PAD - ((v - min) / span) * (H - 2 * PAD));

  // A gap in the data breaks the line rather than bridging it.
  const segments: string[] = [];
  let current: string[] = [];
  points.forEach((p, i) => {
    if (p.value === null) {
      if (current.length > 1) segments.push(current.join(" "));
      current = [];
      return;
    }
    current.push(`${x(i).toFixed(1)},${y(p.value).toFixed(1)}`);
  });
  if (current.length > 1) segments.push(current.join(" "));

  const lastIndex = points.length - 1;
  const dots = points
    .map((p, i) => {
      if (p.value === null) return "";
      const last = i === lastIndex;
      return `<g class="pt"><circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="9" class="hit"/><circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="${last ? 4 : 2.5}" class="${last ? "now" : "dot"}"/><title>${escapeHtml(`${p.week}: ${p.label}`)}</title></g>`;
    })
    .join("");
  const lines = segments.map((s) => `<polyline points="${s}" class="line"/>`).join("");
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escapeHtml(`${name}, weekly trend`)}">${lines}${dots}</svg>`;
}
