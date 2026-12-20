/** Which weeks `npm run collect` writes (REQ-SNAP-004, REQ-SNAP-005). */
import { weekOf, weekStart, weeksBetween } from "./week.ts";

export interface PlanInput {
  firstWeek: string;
  now: Date;
  /** Snapshots already committed, by week. */
  existing: Record<string, { partial: boolean }>;
  backfill: boolean;
  force: boolean;
  /** Collect only this week. */
  week?: string;
}

export interface Plan {
  weeks: string[];
  skipped: { week: string; reason: string }[];
}

export function planWeeks(input: PlanInput): Plan {
  const current = weekOf(input.now);
  const skipped: Plan["skipped"] = [];

  const candidates = input.week !== undefined ? [input.week] : weeksBetween(input.firstWeek, current);
  const weeks = candidates.filter((week) => {
    const start = weekStart(week).getTime();
    if (start < weekStart(input.firstWeek).getTime()) {
      skipped.push({ week, reason: `before the first week, ${input.firstWeek}` });
      return false;
    }
    if (start > weekStart(current).getTime()) {
      skipped.push({ week, reason: "has not started yet" });
      return false;
    }
    if (week === current) return true;
    const existing = input.existing[week];
    if (existing?.partial) return true;
    if (input.force) return input.week !== undefined || input.backfill;
    if (existing) {
      if (input.week !== undefined) skipped.push({ week, reason: "already final; use --force to rewrite it" });
      return false;
    }
    return input.backfill || input.week !== undefined;
  });
  return { weeks, skipped };
}
