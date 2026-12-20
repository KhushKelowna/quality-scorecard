import { describe, expect, it } from "vitest";
import type { MetricValue } from "./metrics.ts";
import { holds, moveScore, roundScore, scoreOkrs, statusOf } from "./okr-score.ts";
import type { Okrs } from "./okrs.ts";

const okrs: Okrs = {
  quarter: "2027-Q1",
  objectives: [
    {
      id: "O1",
      title: "Trust our test signal",
      keyResults: [
        { id: "KR1.1", title: "Flaky rate under 5%", metric: "flaky-rate", kind: "hold", direction: "atMost", target: 0.05 },
        { id: "KR1.2", title: "Automate 80 of 130", metric: "automation-coverage", kind: "move", baseline: 0.3, target: 0.6 },
      ],
    },
  ],
};

function m(id: string, value: number | null, note?: string): MetricValue {
  return { id, value, n: 1, lowSample: false, ...(note ? { note } : {}) };
}

function weeks(values: Record<string, { flaky: number | null; coverage: number | null }>): Record<string, Record<string, MetricValue>> {
  return Object.fromEntries(
    Object.entries(values).map(([w, v]) => [w, { "flaky-rate": m("flaky-rate", v.flaky, v.flaky === null ? "no scored tests" : undefined), "automation-coverage": m("automation-coverage", v.coverage) }]),
  );
}

describe("moveScore", () => {
  it("REQ-OKR-002: is the share of the way from baseline to target, between 0 and 1, to one decimal", () => {
    expect(moveScore(0.45, 0.3, 0.6)).toBe(0.5);
    expect(moveScore(0.2, 0.3, 0.6)).toBe(0);
    expect(moveScore(0.9, 0.3, 0.6)).toBe(1);
    // Going down: from 10 hours to 2 hours, now at 4 hours.
    expect(moveScore(4, 10, 2)).toBe(0.8);
  });
});

describe("holds", () => {
  it("REQ-OKR-003: compares against the target in the key result's direction, target included", () => {
    expect(holds(0.05, "atMost", 0.05)).toBe(true);
    expect(holds(0.06, "atMost", 0.05)).toBe(false);
    expect(holds(0.844, "atLeast", 0.844)).toBe(true);
    expect(holds(0.8, "atLeast", 0.844)).toBe(false);
  });
});

describe("roundScore", () => {
  it("rounds to one decimal place", () => {
    expect(roundScore(2 / 3)).toBe(0.7);
    expect(roundScore(0.25)).toBe(0.3);
  });
});

describe("statusOf", () => {
  it("REQ-OKR-005: a move is on track at or above the share of the quarter passed, at risk within 0.25", () => {
    expect(statusOf("move", 0.5, 0.5)).toBe("on track");
    expect(statusOf("move", 0.3, 0.5)).toBe("at risk");
    expect(statusOf("move", 0.2, 0.5)).toBe("off track");
  });

  it("REQ-OKR-005: a hold is on track only while it has held every week", () => {
    expect(statusOf("hold", 1, 0.5)).toBe("on track");
    expect(statusOf("hold", 0.8, 0.5)).toBe("at risk");
    expect(statusOf("hold", 0.6, 0.1)).toBe("off track");
  });

  it("REQ-OKR-005: before the quarter everything is not started, after it 0.7 is achieved", () => {
    expect(statusOf("move", 0.9, 0)).toBe("not started");
    expect(statusOf("move", 0.7, 1)).toBe("achieved");
    expect(statusOf("hold", 0.6, 1)).toBe("missed");
  });

  it("REQ-OKR-004: a key result with no score has no data, not off track", () => {
    expect(statusOf("move", null, 0.5)).toBe("no data");
  });
});

describe("scoreOkrs", () => {
  const midQuarter = new Date("2027-02-15T00:00:00Z"); // half the quarter has passed

  it("REQ-OKR-003: scores a hold by the weeks it held, leaving out weeks with no value", () => {
    const report = scoreOkrs({
      okrs,
      metricsByWeek: weeks({
        "2026-W53": { flaky: 0.5, coverage: 0.3 }, // starts 2026-12-28: not in Q1
        "2027-W01": { flaky: 0.04, coverage: 0.35 },
        "2027-W02": { flaky: 0.06, coverage: 0.4 },
        "2027-W03": { flaky: null, coverage: 0.42 },
        "2027-W04": { flaky: 0.03, coverage: 0.45 },
        "2027-W05": { flaky: 0.01, coverage: 0.5 }, // after the reported week: left out
      }),
      week: "2027-W04",
      now: midQuarter,
    });
    const [hold, move] = report.objectives[0]?.keyResults ?? [];
    expect(hold).toMatchObject({ current: 0.03, score: 0.7, held: { weeks: 2, of: 3 }, status: "at risk" });
    expect(move).toMatchObject({ current: 0.45, score: 0.5, status: "on track" });
    expect(report.elapsed).toBeCloseTo(0.5);
  });

  it("REQ-OKR-004: an objective scores the mean of the key results that have a score", () => {
    const report = scoreOkrs({
      okrs,
      metricsByWeek: weeks({ "2027-W04": { flaky: null, coverage: 0.45 } }),
      week: "2027-W04",
      now: midQuarter,
    });
    const objective = report.objectives[0];
    expect(objective?.score).toBe(0.5);
    expect(objective?.keyResults[0]).toMatchObject({ score: null, status: "no data", note: "no scored tests" });
  });

  it("REQ-OKR-005: before the quarter, a move shows a preview score and a hold has none", () => {
    const report = scoreOkrs({
      okrs,
      metricsByWeek: weeks({ "2026-W51": { flaky: 0.02, coverage: 0.323 } }),
      week: "2026-W51",
      now: new Date("2026-12-20T00:00:00Z"),
    });
    const [hold, move] = report.objectives[0]?.keyResults ?? [];
    expect(hold).toMatchObject({ score: null, status: "not started", note: "the quarter has not started" });
    expect(move).toMatchObject({ score: 0.1, status: "not started" });
  });
});
