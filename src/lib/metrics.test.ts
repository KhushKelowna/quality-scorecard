import { describe, expect, it } from "vitest";
import { snapshotFixture } from "../test/fixtures.ts";
import { metricIds } from "./catalog.ts";
import { computeMetrics, isFixTitle, median, redPeriods, type MetricInput } from "./metrics.ts";
import type { CiRunFact, PullRequestFact, RepoFacts, Snapshot } from "./snapshot.ts";

const sha = (n: number) => String(n).padStart(40, "0");

function pr(number: number, title: string, firstCommitAt: string, mergedAt: string, mergeCi: PullRequestFact["mergeCi"] = "success"): PullRequestFact {
  return { number, title, createdAt: firstCommitAt, mergedAt, firstCommitAt, mergeCommitSha: sha(number), mergeCi };
}

function run(id: number, conclusion: CiRunFact["conclusion"], startedAt: string, updatedAt = startedAt): CiRunFact {
  return { id, headSha: sha(id), conclusion, startedAt, updatedAt };
}

function repo(name: string, prs: PullRequestFact[], runs: CiRunFact[] = [], role = "tooling"): RepoFacts {
  return {
    owner: "acme",
    name,
    role,
    pullRequests: { collected: true, items: prs },
    ciRuns: { collected: true, workflow: "ci.yml", items: runs },
    escapedDefects: { tracked: false },
  };
}

function week(name: string, collectedAt: string, repos: RepoFacts[], partial = false): Snapshot {
  return { ...snapshotFixture(), week: name, collectedAt, partial, repos };
}

function input(snapshots: Snapshot[], weekName = "2026-W51"): MetricInput {
  return { week: weekName, snapshots, assumptions: { manualMinutesPerCase: 6, upkeepMinutesPerChange: 60 }, appRepo: "app", automationRepo: "e2e" };
}

describe("median", () => {
  it("takes the middle value, or the mean of the two middle values", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe("isFixTitle", () => {
  it("REQ-DORA-003: knows fix and revert pull requests by their title", () => {
    expect(isFixTitle("fix: upload timeout")).toBe(true);
    expect(isFixTitle("fix(ingest): trim slash")).toBe(true);
    expect(isFixTitle('Revert "feat: chart"')).toBe(true);
    expect(isFixTitle("feat: fix later")).toBe(false);
    expect(isFixTitle("fixture: data")).toBe(false);
    expect(isFixTitle("Milestone 2: fix things")).toBe(false);
  });
});

describe("redPeriods", () => {
  it("REQ-DORA-004: runs from the first failed run's start to the next success's end", () => {
    const runs = [
      run(4, "success", "2026-12-16T12:00:00Z", "2026-12-16T12:05:00Z"),
      run(1, "success", "2026-12-15T08:00:00Z"),
      run(2, "failure", "2026-12-15T10:00:00Z"),
      run(3, "timed_out", "2026-12-15T11:00:00Z"),
    ];
    expect(redPeriods(runs)).toEqual([{ start: "2026-12-15T10:00:00Z", end: "2026-12-16T12:05:00Z" }]);
  });

  it("REQ-DORA-004: cancelled, skipped and running runs neither start nor end a red period", () => {
    const runs = [
      run(1, "cancelled", "2026-12-15T08:00:00Z"),
      run(2, "failure", "2026-12-15T09:00:00Z"),
      run(3, "pending", "2026-12-15T10:00:00Z"),
      run(4, "skipped", "2026-12-15T11:00:00Z"),
    ];
    expect(redPeriods(runs)).toEqual([{ start: "2026-12-15T09:00:00Z", end: null }]);
  });

  it("REQ-DORA-004: counts a run seen in two snapshots once", () => {
    const failed = run(2, "failure", "2026-12-15T09:00:00Z");
    expect(redPeriods([failed, failed, run(3, "success", "2026-12-15T10:00:00Z")])).toHaveLength(1);
  });
});

describe("computeMetrics: DORA", () => {
  const w51 = week("2026-W51", "2026-12-21T00:00:00Z", [
    repo(
      "app",
      [
        pr(1, "feat: a", "2026-12-15T00:00:00Z", "2026-12-15T10:00:00Z"),
        pr(2, "fix: a", "2026-12-15T12:00:00Z", "2026-12-15T14:00:00Z"),
        pr(3, "feat: b", "2026-12-16T00:00:00Z", "2026-12-16T20:00:00Z"),
        // Red CI on the merge commit: not a deployment.
        pr(4, "feat: c", "2026-12-17T00:00:00Z", "2026-12-17T01:00:00Z", "failure"),
      ],
      [
        run(10, "success", "2026-12-15T10:00:00Z"),
        run(11, "failure", "2026-12-15T14:00:00Z"),
        run(12, "success", "2026-12-15T16:00:00Z", "2026-12-15T17:00:00Z"),
        run(13, "failure", "2026-12-20T22:00:00Z"),
      ],
      "app",
    ),
    repo("e2e", [pr(5, "test: x", "2026-12-18T00:00:00Z", "2026-12-18T06:00:00Z")], [], "automation"),
  ]);
  const w52 = week("2026-W52", "2026-12-28T12:00:00Z", [
    repo("app", [pr(6, "fix: b", "2026-12-22T00:00:00Z", "2026-12-22T01:00:00Z")], [run(14, "success", "2026-12-21T02:00:00Z", "2026-12-21T03:00:00Z")], "app"),
    repo("e2e", [], [], "automation"),
  ]);

  it("REQ-DORA-001: counts merges with green CI, in total and per repo", () => {
    expect(computeMetrics(input([w51, w52])).deployments).toEqual({ id: "deployments", value: 4, n: 4, lowSample: false, detail: { app: 3, e2e: 1 } });
  });

  it("REQ-DORA-002: takes the median hours from first commit to merge", () => {
    // 10 h, 2 h, 20 h, 6 h → median 8 h.
    expect(computeMetrics(input([w51, w52]))["lead-time-hours"]).toEqual({ id: "lead-time-hours", value: 8, n: 4, lowSample: false });
  });

  it("REQ-DORA-003: a deployment failed when the next one in its repo is a fix within 7 days", () => {
    // #1 is followed by fix #2; #3 by fix #6 (6 days later, next week); #2 by #3 (not a fix); #5 by nothing.
    expect(computeMetrics(input([w51, w52]))["change-failure-rate"]).toEqual({
      id: "change-failure-rate",
      value: 0.5,
      n: 4,
      lowSample: true,
      detail: { failed: 2 },
    });
  });

  it("REQ-DORA-003: is not reported until 7 days have passed after the week's last deployment", () => {
    expect(computeMetrics(input([w51]))["change-failure-rate"]).toEqual({
      id: "change-failure-rate",
      value: null,
      n: 4,
      lowSample: false,
      note: "final once 7 days have passed after the last deployment, on 2026-12-25",
    });
  });

  it("REQ-DORA-004: takes the median red period that ended in the week, and shows one still open", () => {
    const m = computeMetrics(input([w51, w52]))["time-to-restore-hours"];
    expect(m).toEqual({
      id: "time-to-restore-hours",
      value: 3,
      n: 1,
      lowSample: true,
      detail: { "red since (app)": "2026-12-20T22:00:00Z" },
    });
    // The red period that started in W51 ends in W52 after 5 hours.
    expect(computeMetrics(input([w51, w52], "2026-W52"))["time-to-restore-hours"]?.value).toBe(5);
  });

  it("REQ-DORA-006: is not computed when a repo's pull requests or CI runs were not collected", () => {
    const broken = week("2026-W51", "2026-12-21T00:00:00Z", [
      { ...repo("app", []), pullRequests: { collected: false, reason: "502" }, ciRuns: { collected: false, reason: "502" } },
      repo("e2e", []),
    ]);
    const m = computeMetrics(input([broken]));
    expect(m.deployments).toEqual({ id: "deployments", value: null, n: 0, lowSample: false, note: "pull requests not collected for app" });
    expect(m["time-to-restore-hours"]?.note).toBe("CI runs not collected for app");
  });

  it("REQ-QM-006: a week with no deployments has no lead time, not zero", () => {
    const quiet = week("2026-W51", "2026-12-21T00:00:00Z", [repo("app", []), repo("e2e", [])]);
    expect(computeMetrics(input([quiet]))["lead-time-hours"]).toEqual({
      id: "lead-time-hours",
      value: null,
      n: 0,
      lowSample: false,
      note: "no deployments this week",
    });
  });
});

describe("computeMetrics: quality", () => {
  function base(): Snapshot {
    return week("2026-W51", "2026-12-21T00:00:00Z", [
      repo("app", [pr(1, "feat: a", "2026-12-15T00:00:00Z", "2026-12-15T01:00:00Z"), pr(2, "feat: b", "2026-12-15T00:00:00Z", "2026-12-15T01:00:00Z")]),
      repo("e2e", [pr(3, "test: a", "2026-12-15T00:00:00Z", "2026-12-15T01:00:00Z")]),
    ]);
  }

  it("REQ-CI-002: computes every metric in the catalogue", () => {
    expect(Object.keys(computeMetrics(input([base()]))).sort()).toEqual([...metricIds()].sort());
  });

  it("REQ-QM-001: flaky rate counts the radar's Flaky label among scored tests only", () => {
    const s = base();
    s.radar = {
      collected: true,
      readAt: "2026-12-20T00:00:00Z",
      tests: [
        { project: "p", testId: "1", score: 0.12, label: "Flaky" },
        { project: "p", testId: "2", score: 0.05, label: "Watch" },
        { project: "p", testId: "3", score: 0, label: "Stable" },
        { project: "p", testId: "4", score: 0, label: "Stable" },
        { project: "p", testId: "5", score: null, label: null },
      ],
    };
    const m = computeMetrics(input([s]));
    expect(m["flaky-rate"]).toEqual({ id: "flaky-rate", value: 0.25, n: 4, lowSample: true, detail: { flaky: 1 } });
    expect(m["unscored-share"]).toEqual({ id: "unscored-share", value: 0.2, n: 5, lowSample: false, detail: { unscored: 1 } });
  });

  it("REQ-QM-006: no scored tests means no flaky rate, not 0%", () => {
    const s = base();
    s.radar = { collected: true, readAt: "2026-12-20T00:00:00Z", tests: [{ project: "p", testId: "1", score: null, label: null }] };
    expect(computeMetrics(input([s]))["flaky-rate"]).toEqual({
      id: "flaky-rate",
      value: null,
      n: 0,
      lowSample: false,
      note: "none of the 1 tests has a flaky score yet",
    });
  });

  it("REQ-QM-002: counts escaped defects opened in the week and those still open at its end", () => {
    const s = base();
    const app = s.repos[0];
    if (!app) throw new Error("fixture changed");
    app.escapedDefects = {
      tracked: true,
      issues: [
        { number: 1, createdAt: "2026-12-10T00:00:00Z", closedAt: null },
        { number: 2, createdAt: "2026-12-16T00:00:00Z", closedAt: "2026-12-17T00:00:00Z" },
        { number: 3, createdAt: "2026-12-18T00:00:00Z", closedAt: "2026-12-22T00:00:00Z" },
      ],
    };
    expect(computeMetrics(input([s]))["escaped-defects"]).toEqual({
      id: "escaped-defects",
      value: 2,
      n: 2,
      lowSample: false,
      detail: { stillOpen: 2 },
      note: "not tracked in e2e",
    });
  });

  it("REQ-QM-002: with no repo tracking escaped defects there is no value, not zero", () => {
    expect(computeMetrics(input([base()]))["escaped-defects"]).toEqual({
      id: "escaped-defects",
      value: null,
      n: 0,
      lowSample: false,
      note: "no repo has an escaped-defect label yet",
    });
  });

  it("REQ-QM-003: automation coverage overall and for P1 cases", () => {
    const s = base();
    s.automation = {
      collected: true,
      commit: sha(9),
      designed: [
        { id: "TC-A-001", priority: "P1" },
        { id: "TC-A-002", priority: "P1" },
        { id: "TC-A-003", priority: "P2" },
        { id: "TC-A-004", priority: "P3" },
      ],
      automated: ["TC-A-001", "TC-A-003"],
    };
    const m = computeMetrics(input([s]));
    expect(m["automation-coverage"]).toEqual({ id: "automation-coverage", value: 0.5, n: 4, lowSample: true, detail: { automated: 2, designed: 4 } });
    expect(m["p1-automation-coverage"]?.value).toBe(0.5);
  });

  it("REQ-QM-004: shows the recorded eval values with their commit", () => {
    const s = base();
    s.evals = { collected: true, commit: sha(7), retrievalHitAt5: 0.943, answerPassRate: 0.844, agentPassRate: 1, designerCoverage: 0.979, judgeKappa: 0.26 };
    const m = computeMetrics(input([s]));
    expect(m["judge-kappa"]).toEqual({ id: "judge-kappa", value: 0.26, n: 1, lowSample: false, detail: { commit: "0000000" } });
    expect(m["answer-pass-rate"]?.value).toBe(0.844);
  });

  it("REQ-QM-005: test ROI weighs manual time saved per app deployment against upkeep time", () => {
    // 2 app deployments × 1 automated case × 6 min = 0.2 h saved; 1 e2e change × 60 min = 1 h spent.
    const m = computeMetrics(input([base()]));
    expect(m["hours-saved"]?.value).toBeCloseTo(0.2);
    expect(m["test-roi"]?.value).toBeCloseTo(-0.8);
    expect(m["test-roi"]?.detail).toEqual({ appDeployments: 2, automatedCases: 1, automationChanges: 1, hoursSpent: 1 });
  });

  it("REQ-QM-005: no ROI for a week with nothing spent", () => {
    const s = base();
    s.repos[1] = repo("e2e", []);
    expect(computeMetrics(input([s]))["test-roi"]?.note).toBe("nothing was spent on automation this week");
  });

  it("throws for a week with no snapshot", () => {
    expect(() => computeMetrics(input([base()], "2026-W52"))).toThrow(/no snapshot for 2026-W52/);
  });
});
