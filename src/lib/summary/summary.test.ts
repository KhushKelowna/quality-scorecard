import { describe, expect, it } from "vitest";
import type { MetricValue } from "../metrics.ts";
import type { OkrReport } from "../okr-score.ts";
import { buildFacts, summaryProblem, SYSTEM_PROMPT, unsupportedNumbers, usableSummary } from "./summary.ts";

const metrics: Record<string, MetricValue> = {
  deployments: { id: "deployments", value: 50, n: 50, lowSample: false, detail: { app: 15 } },
  "flaky-rate": { id: "flaky-rate", value: null, n: 0, lowSample: false, note: "none of the 117 tests has a flaky score yet" },
  "automation-coverage": { id: "automation-coverage", value: 0.3231, n: 130, lowSample: false, detail: { automated: 42, designed: 130 } },
  "time-to-restore-hours": { id: "time-to-restore-hours", value: 0.08, n: 2, lowSample: true },
};

const okrs: OkrReport = {
  quarter: "2027-Q1",
  elapsed: 0,
  objectives: [
    {
      id: "O3",
      title: "Automate what matters",
      score: 0,
      keyResults: [{ id: "KR3.1", title: "Automate 80 of 130 designed cases", metric: "automation-coverage", kind: "move", target: 0.615, current: 0.3231, score: 0, status: "not started" }],
    },
  ],
};

const facts = buildFacts({ week: "2026-W51", partial: true, metrics, okrs });

describe("buildFacts", () => {
  it("REQ-SUM-002: writes each number the way the report does, with notes and small samples", () => {
    expect(facts).toContain("Week: 2026-W51 (still in progress)");
    expect(facts).toContain("- Deployments: 50; app 15");
    expect(facts).toContain("- Flaky rate: no value; none of the 117 tests has a flaky score yet");
    expect(facts).toContain("- Automation coverage: 32.3%; automated 42; designed 130");
    expect(facts).toContain("- Time to restore: 0.1 h; low sample");
    expect(facts).toContain("KR3.1 Automate 80 of 130 designed cases: now 32.3%, target 61.5%, score 0.0, not started");
  });
});

describe("unsupportedNumbers", () => {
  it("REQ-SUM-002: accepts numbers that appear in the facts, however they are padded", () => {
    expect(unsupportedNumbers("50 deployments, 32.3% coverage (42 of 130), score 0.0 in 2027-Q1.", facts)).toEqual([]);
  });

  it("REQ-SUM-002: rejects a number the model worked out itself", () => {
    // 130 - 42 = 88 cases left, and 32.3% rounded to 32%.
    expect(unsupportedNumbers("88 cases are left to automate and coverage is 32%.", facts)).toEqual(["88", "32"]);
  });

  it("REQ-SUM-002: reads a date, ISO week or quarter as one value, so a changed year is caught", () => {
    const withDate = "Change failure rate: final on 2026-12-27. Week 2026-W51, OKRs for 2027-Q1.";
    expect(unsupportedNumbers("Final on 2026-12-27 for 2026-W51 and 2027-Q1.", withDate)).toEqual([]);
    // The first live summary wrote 2027-12-27: every part is in the facts, the date is not.
    expect(unsupportedNumbers("Final only after 2027-12-27.", withDate)).toEqual(["2027-12-27"]);
    expect(unsupportedNumbers("Week 2027-W51.", withDate)).toEqual(["2027-W51"]);
  });

  it("reads thousands separators as one number", () => {
    expect(unsupportedNumbers("1,284 runs", "1284 runs")).toEqual([]);
  });
});

describe("summaryProblem", () => {
  it("REQ-SUM-002: passes a plain summary that only uses the facts", () => {
    expect(summaryProblem("The lab shipped 50 deployments. Coverage is 32.3%. No test has a flaky score yet.", facts)).toBeNull();
  });

  it("REQ-SUM-002: fails an empty summary, markdown, or an invented number", () => {
    expect(summaryProblem("  ", facts)).toBe("the summary is empty");
    expect(summaryProblem("- 50 deployments", facts)).toBe("the summary uses markdown");
    expect(summaryProblem("Coverage is 35%.", facts)).toBe("the summary states numbers that are not in the facts: 35");
  });
});

describe("SYSTEM_PROMPT", () => {
  it("REQ-SUM-002: forbids numbers that are not in the facts", () => {
    expect(SYSTEM_PROMPT).toContain("Never compute a number of your own");
  });
});

describe("usableSummary", () => {
  const stored = { week: "2026-W51", createdAt: "2026-12-20T22:00:00Z", modelUsed: null, facts, text: "The lab shipped 50 deployments." };

  it("REQ-SUM-003: uses a summary written from the current facts", () => {
    expect(usableSummary(stored, facts)).toBe("The lab shipped 50 deployments.");
  });

  it("REQ-SUM-003: drops a summary whose facts have changed since, or that fails the number check", () => {
    expect(usableSummary(stored, `${facts}\n- something new`)).toBeUndefined();
    expect(usableSummary({ ...stored, text: "The lab shipped 52 deployments." }, facts)).toBeUndefined();
    expect(usableSummary(undefined, facts)).toBeUndefined();
  });
});
