/** The executive summary: the facts Claude may use, and the check that it used nothing else (REQ-SUM-001, REQ-SUM-002). */
import { METRICS } from "../catalog.ts";
import { formatValue } from "../format.ts";
import type { MetricValue } from "../metrics.ts";
import type { OkrReport } from "../okr-score.ts";

export const SYSTEM_PROMPT = [
  "You write the weekly quality summary that an engineering leader reads first.",
  "Write exactly three sentences of plain text: no markdown, no lists, no headings.",
  "Use only the facts you are given. Every number you write must appear in the facts exactly as written there.",
  "Never compute a number of your own: no sums, differences, averages or new percentages.",
  "Write dates, weeks and quarters exactly as the facts write them, and never comment on the facts themselves.",
  "Say what went well, what needs attention, and where data is missing or the sample is small.",
].join(" ");

export interface FactsInput {
  week: string;
  partial: boolean;
  metrics: Record<string, MetricValue>;
  okrs: OkrReport;
}

/** The facts block sent to Claude, written the same way the report writes each number. */
export function buildFacts(input: FactsInput): string {
  const lines = [`Week: ${input.week}${input.partial ? " (still in progress)" : ""}`, "", "Metrics:"];
  for (const metric of METRICS) {
    const m = input.metrics[metric.id];
    if (!m) continue;
    const parts = [formatValue(metric.unit, m.value)];
    if (m.value === null) parts[0] = "no value";
    if (m.lowSample) parts.push("low sample");
    for (const [key, value] of Object.entries(m.detail ?? {})) {
      if (typeof value === "number") parts.push(`${key} ${Number.isInteger(value) ? value : value.toFixed(1)}`);
    }
    if (m.note) parts.push(m.note);
    lines.push(`- ${metric.name}: ${parts.join("; ")}`);
  }
  // The share of the quarter passed is left out: it changes every day, which would make a stored summary stale (REQ-SUM-003).
  lines.push("", `OKRs for ${input.okrs.quarter}:`);
  for (const objective of input.okrs.objectives) {
    lines.push(`- ${objective.id} ${objective.title}: score ${objective.score === null ? "none" : objective.score.toFixed(1)}`);
    for (const kr of objective.keyResults) {
      const unit = METRICS.find((m) => m.id === kr.metric)?.unit ?? "count";
      const score = kr.score === null ? "no score" : `score ${kr.score.toFixed(1)}`;
      lines.push(`  - ${kr.id} ${kr.title}: now ${kr.current === null ? "no value" : formatValue(unit, kr.current)}, target ${formatValue(unit, kr.target)}, ${score}, ${kr.status}`);
    }
  }
  return lines.join("\n");
}

/** Dates (2026-12-27), ISO weeks (2026-W51) and quarters (2027-Q1) are one value each, so a changed year is caught. */
const VALUE = /\d{4}-\d{2}-\d{2}|\d{4}-[WQ]\d{1,2}|\d+(?:\.\d+)?/g;

function numbersIn(text: string): string[] {
  return [...text.replace(/(\d),(\d{3})\b/g, "$1$2").matchAll(VALUE)].map((m) => m[0]);
}

/** Plain numbers compare by value (5 and 5.0 match); dates, weeks and quarters as written. */
function key(value: string): string {
  return /^\d+(?:\.\d+)?$/.test(value) ? String(Number(value)) : value;
}

/** REQ-SUM-002: the numbers in the summary that are not in the facts it was given. */
export function unsupportedNumbers(summary: string, facts: string): string[] {
  const allowed = new Set(numbersIn(facts).map(key));
  return [...new Set(numbersIn(summary).filter((n) => !allowed.has(key(n))))];
}

/** Returns why a summary cannot be published, or null when it can. */
export function summaryProblem(summary: string, facts: string): string | null {
  const text = summary.trim();
  if (text === "") return "the summary is empty";
  if (/^\s*([#*-]|\d+\.)\s/m.test(text)) return "the summary uses markdown";
  const bad = unsupportedNumbers(text, facts);
  if (bad.length > 0) return `the summary states numbers that are not in the facts: ${bad.join(", ")}`;
  return null;
}

export interface StoredSummary {
  week: string;
  createdAt: string;
  modelUsed: string | null;
  /** The facts the summary was written from, kept so anyone can check it. */
  facts: string;
  text: string;
}

/** REQ-SUM-003: a stored summary is shown only when it was written from this week's facts as they are now. */
export function usableSummary(stored: StoredSummary | undefined, facts: string): string | undefined {
  if (!stored || stored.facts !== facts) return undefined;
  return summaryProblem(stored.text, stored.facts) === null ? stored.text.trim() : undefined;
}
