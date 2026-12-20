import { describe, expect, it } from "vitest";
import { planWeeks } from "./plan.ts";

const now = new Date("2027-01-06T12:00:00Z"); // 2027-W01
const base = { firstWeek: "2026-W51", now, backfill: false, force: false };

describe("planWeeks", () => {
  it("REQ-SNAP-004: collects only the current week by default", () => {
    expect(planWeeks({ ...base, existing: {} }).weeks).toEqual(["2027-W01"]);
  });

  it("REQ-SNAP-004: --backfill adds every finished week that has no snapshot", () => {
    const plan = planWeeks({ ...base, backfill: true, existing: { "2026-W52": { partial: false } } });
    expect(plan.weeks).toEqual(["2026-W51", "2026-W53", "2027-W01"]);
  });

  it("REQ-SNAP-005: rewrites a partial snapshot of a finished week once, as final", () => {
    const plan = planWeeks({ ...base, existing: { "2026-W53": { partial: true }, "2026-W52": { partial: false } } });
    expect(plan.weeks).toEqual(["2026-W53", "2027-W01"]);
  });

  it("REQ-SNAP-005: never rewrites a final snapshot without --force", () => {
    const existing = { "2026-W52": { partial: false } };
    expect(planWeeks({ ...base, week: "2026-W52", existing })).toEqual({
      weeks: [],
      skipped: [{ week: "2026-W52", reason: "already final; use --force to rewrite it" }],
    });
    expect(planWeeks({ ...base, week: "2026-W52", force: true, existing }).weeks).toEqual(["2026-W52"]);
  });

  it("REQ-SNAP-005: --backfill --force rewrites every week from the first", () => {
    const existing = { "2026-W52": { partial: false } };
    expect(planWeeks({ ...base, backfill: true, force: true, existing }).weeks).toEqual([
      "2026-W51",
      "2026-W52",
      "2026-W53",
      "2027-W01",
    ]);
  });

  it("REQ-SNAP-004: refuses a week before the first week or after the current one", () => {
    expect(planWeeks({ ...base, week: "2026-W50", existing: {} }).skipped).toEqual([
      { week: "2026-W50", reason: "before the first week, 2026-W51" },
    ]);
    expect(planWeeks({ ...base, week: "2027-W02", existing: {} }).skipped).toEqual([
      { week: "2027-W02", reason: "has not started yet" },
    ]);
  });
});
