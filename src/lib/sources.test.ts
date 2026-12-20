import { describe, expect, it } from "vitest";
import { ciConclusionOf, earliest, evalFactsFrom, extractAutomatedCaseIds, parseCaseFile } from "./sources.ts";

describe("extractAutomatedCaseIds", () => {
  it("REQ-SNAP-007: finds case IDs that start a test title, also when the call spans lines", () => {
    const source = [
      'test("TC-DASH-001: Home page shows a chart", { tag: ["@P2"] }, async () => {});',
      "test(",
      "  'TC-SCORE-012: Regression and fix is not flaky',",
      "  async () => {},",
      ");",
      "test(`TC-GEN-002: Uses backticks`, async () => {});",
    ].join("\n");
    expect(extractAutomatedCaseIds(source)).toEqual(["TC-DASH-001", "TC-SCORE-012", "TC-GEN-002"]);
  });

  it("REQ-SNAP-007: ignores IDs that do not start a test title", () => {
    const source = [
      '// covers TC-DASH-009: not a title',
      'test.describe("TC-DASH-010: a describe block", () => {});',
      'test("Checks TC-DASH-011: in the middle", async () => {});',
      'test("TC-DASH-012 without a colon", async () => {});',
    ].join("\n");
    expect(extractAutomatedCaseIds(source)).toEqual([]);
  });
});

describe("parseCaseFile", () => {
  it("REQ-SNAP-007: reads each case's ID and priority", () => {
    const raw = { area: "SCORE", cases: [{ id: "TC-SCORE-001", priority: "P1", title: "x" }, { id: "TC-SCORE-002", priority: "P3" }] };
    expect(parseCaseFile(raw)).toEqual({
      cases: [
        { id: "TC-SCORE-001", priority: "P1" },
        { id: "TC-SCORE-002", priority: "P3" },
      ],
    });
  });

  it("REQ-SNAP-007: reports a file that does not hold cases", () => {
    expect(parseCaseFile({ cases: [{ id: "nope" }] })).toEqual({ problem: expect.stringMatching(/^cases\.0\./) });
  });
});

describe("evalFactsFrom", () => {
  const files = {
    retrieval: { hitAt1: 0.679, hitAt5: 0.943 },
    answers: { cases: 64, passRate: 0.844 },
    agent: { passRate: 1 },
    designer: { coverage: 0.979 },
    judge: { judgeVersion: "judge-v1", passKappa: 0.26 },
  };

  it("REQ-QM-004: picks the recorded values without recomputing them", () => {
    expect(evalFactsFrom(files)).toEqual({
      facts: { retrievalHitAt5: 0.943, answerPassRate: 0.844, agentPassRate: 1, designerCoverage: 0.979, judgeKappa: 0.26 },
    });
  });

  it("REQ-SNAP-004: says which value is missing", () => {
    expect(evalFactsFrom({ ...files, judge: {} })).toEqual({ problem: expect.stringMatching(/^judge\.passKappa: /) });
  });
});

describe("earliest", () => {
  it("REQ-DORA-002: finds the first commit time, or null for none", () => {
    expect(earliest(["2026-12-17T10:00:00Z", "2026-12-16T23:00:00Z", "2026-12-18T01:00:00Z"])).toBe("2026-12-16T23:00:00Z");
    expect(earliest([])).toBeNull();
  });
});

describe("ciConclusionOf", () => {
  it("REQ-SNAP-002: reports a run that has not finished as pending", () => {
    expect(ciConclusionOf({ status: "in_progress", conclusion: null })).toBe("pending");
    expect(ciConclusionOf({ status: "completed", conclusion: "failure" })).toBe("failure");
    expect(ciConclusionOf({ status: "completed", conclusion: null })).toBe("none");
  });
});
