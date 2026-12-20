/** Scores OKRs from weekly metrics (REQ-OKR-002 to REQ-OKR-005). Pure. */
import type { MetricValue } from "./metrics.ts";
import type { KeyResult, Okrs } from "./okrs.ts";
import { parseQuarter, quarterElapsed, weekStart } from "./week.ts";

export type KrStatus = "on track" | "at risk" | "off track" | "not started" | "achieved" | "missed" | "no data";

export interface KeyResultScore {
  id: string;
  title: string;
  metric: string;
  kind: KeyResult["kind"];
  target: number;
  /** For a hold: which side of the target counts. */
  direction?: "atLeast" | "atMost";
  /** The metric's value in the reported week. */
  current: number | null;
  score: number | null;
  status: KrStatus;
  /** For a hold: weeks held / weeks with a value. */
  held?: { weeks: number; of: number };
  note?: string;
}

export interface ObjectiveScore {
  id: string;
  title: string;
  score: number | null;
  keyResults: KeyResultScore[];
}

export interface OkrReport {
  quarter: string;
  /** Share of the quarter that has passed, 0 to 1. */
  elapsed: number;
  objectives: ObjectiveScore[];
}

export function roundScore(value: number): number {
  return Math.round(value * 10) / 10;
}

/** REQ-OKR-002: progress from baseline to target, kept between 0 and 1. */
export function moveScore(current: number, baseline: number, target: number): number {
  const raw = (current - baseline) / (target - baseline);
  return roundScore(Math.min(1, Math.max(0, raw)));
}

export function holds(value: number, direction: "atLeast" | "atMost", target: number): boolean {
  return direction === "atLeast" ? value >= target : value <= target;
}

/** REQ-OKR-005 */
export function statusOf(kind: KeyResult["kind"], score: number | null, elapsed: number): KrStatus {
  if (elapsed <= 0) return "not started";
  if (score === null) return "no data";
  if (elapsed >= 1) return score >= 0.7 ? "achieved" : "missed";
  if (kind === "hold") return score >= 1 ? "on track" : score >= 0.7 ? "at risk" : "off track";
  if (score >= elapsed) return "on track";
  return score >= elapsed - 0.25 ? "at risk" : "off track";
}

export interface ScoreInput {
  okrs: Okrs;
  /** Metrics by week, for every week with a snapshot. */
  metricsByWeek: Record<string, Record<string, MetricValue>>;
  /** The week being reported. */
  week: string;
  now: Date;
}

export function scoreOkrs(input: ScoreInput): OkrReport {
  const quarter = parseQuarter(input.okrs.quarter);
  if (!quarter) throw new Error(`"${input.okrs.quarter}" is not a quarter`);
  const elapsed = quarterElapsed(input.okrs.quarter, input.now);
  const reportedStart = weekStart(input.week).getTime();
  const quarterWeeks = Object.keys(input.metricsByWeek).filter((w) => {
    const t = weekStart(w).getTime();
    return t >= quarter.start.getTime() && t < quarter.end.getTime() && t <= reportedStart;
  });

  const objectives = input.okrs.objectives.map((objective) => {
    const keyResults = objective.keyResults.map((kr): KeyResultScore => {
      const metric = input.metricsByWeek[input.week]?.[kr.metric];
      const current = metric?.value ?? null;
      const base = { id: kr.id, title: kr.title, metric: kr.metric, kind: kr.kind, target: kr.target, current };
      if (kr.kind === "move") {
        const score = current === null ? null : moveScore(current, kr.baseline, kr.target);
        const note = current === null ? (metric?.note ?? "no value this week") : undefined;
        return { ...base, score, status: statusOf("move", score, elapsed), ...(note ? { note } : {}) };
      }
      const valued = quarterWeeks
        .map((w) => input.metricsByWeek[w]?.[kr.metric]?.value ?? null)
        .filter((v): v is number => v !== null);
      const held = valued.filter((v) => holds(v, kr.direction, kr.target)).length;
      const score = valued.length === 0 ? null : roundScore(held / valued.length);
      const note =
        valued.length === 0
          ? elapsed <= 0
            ? "the quarter has not started"
            : (metric?.note ?? "no week in the quarter has a value yet")
          : undefined;
      return { ...base, direction: kr.direction, score, status: statusOf("hold", score, elapsed), held: { weeks: held, of: valued.length }, ...(note ? { note } : {}) };
    });
    const scores = keyResults.map((k) => k.score).filter((s): s is number => s !== null);
    const score = scores.length === 0 ? null : roundScore(scores.reduce((a, b) => a + b, 0) / scores.length);
    return { id: objective.id, title: objective.title, score, keyResults };
  });
  return { quarter: input.okrs.quarter, elapsed, objectives };
}
