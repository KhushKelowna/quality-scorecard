import { describe, expect, it } from "vitest";
import { snapshotFixture } from "../../test/fixtures.ts";
import { METRICS } from "../catalog.ts";
import { computeMetrics } from "../metrics.ts";
import { scoreOkrs } from "../okr-score.ts";
import type { Okrs } from "../okrs.ts";
import { renderSite, type SiteModel } from "./render.ts";

const okrs: Okrs = {
  quarter: "2027-Q1",
  objectives: [
    {
      id: "O1",
      title: "Automate what matters",
      keyResults: [
        { id: "KR1.1", title: "Automate more cases", metric: "automation-coverage", kind: "move", baseline: 0.5, target: 1 },
        { id: "KR1.2", title: "Flaky rate under 5%", metric: "flaky-rate", kind: "hold", direction: "atMost", target: 0.05 },
      ],
    },
  ],
};

function model(overrides: Partial<SiteModel> = {}): SiteModel {
  const snapshot = snapshotFixture();
  const app = snapshot.repos[0];
  if (app?.pullRequests.collected) {
    const pr = app.pullRequests.items[0];
    if (pr) pr.title = `feat: <script>alert("x")</script>`;
  }
  const snapshots = [snapshot];
  const metrics = computeMetrics({
    week: snapshot.week,
    snapshots,
    assumptions: { manualMinutesPerCase: 6, upkeepMinutesPerChange: 60 },
    appRepo: "app",
    automationRepo: "e2e",
  });
  const metricsByWeek = { [snapshot.week]: metrics };
  return {
    week: snapshot.week,
    partial: snapshot.partial,
    generatedAt: "2026-12-20T22:30:00Z",
    metricsByWeek,
    okrs: scoreOkrs({ okrs, metricsByWeek, week: snapshot.week, now: new Date("2027-02-15T00:00:00Z") }),
    snapshot,
    snapshots,
    assumptions: {
      manualMinutesPerCase: { value: 6, why: "Planning estimate & not measured" },
      upkeepMinutesPerChange: { value: 60, why: "Planning estimate" },
    },
    requirements: Object.fromEntries(METRICS.map((m) => [m.requirement, `Definition of **${m.requirement}**`]).concat([["REQ-OKR-002", "Move scores"], ["REQ-CFG-002", "Assumptions"]])),
    sourceUrl: "https://github.com/acme/quality-scorecard",
    ...overrides,
  };
}

describe("renderSite", () => {
  it("REQ-RPT-001: writes the scorecard, the definitions and a page per repo", () => {
    expect(Object.keys(renderSite(model())).sort()).toEqual(["definitions.html", "index.html", "repos/app.html"]);
  });

  it("REQ-RPT-001: shows a tile for every metric in the catalogue and the OKR table", () => {
    const html = renderSite(model())["index.html"] ?? "";
    for (const m of METRICS) expect(html).toContain(`id="m-${m.id}"`);
    expect(html).toContain("2027-Q1 OKRs");
    expect(html).toContain("KR1.1");
  });

  it("REQ-RPT-002: links every number to its definition and shows the week it came from", () => {
    const html = renderSite(model())["index.html"] ?? "";
    for (const m of METRICS) expect(html).toContain(`definitions.html#${m.requirement}`);
    expect(html).toContain("Week 2026-W51 (week in progress)");
    const defs = renderSite(model())["definitions.html"] ?? "";
    expect(defs).toContain('<dt id="REQ-DORA-002">');
    expect(defs).toContain("Definition of <strong>REQ-DORA-002</strong>");
  });

  it("REQ-RPT-003: marks a low-sample value", () => {
    const html = renderSite(model())["index.html"] ?? "";
    // One deployment gives a median lead time over fewer than 3 values.
    expect(html).toMatch(/id="m-lead-time-hours">[\s\S]*?low sample/);
  });

  it("REQ-QM-006: shows a missing value as a dash with its reason, never 0", () => {
    const html = renderSite(model())["index.html"] ?? "";
    expect(html).toMatch(/id="m-answer-pass-rate">[\s\S]*?<div class="value">–<\/div>\s*<div class="note">no baselines\/ at the commit/);
  });

  it("REQ-CFG-002: shows the assumptions next to hours saved and ROI", () => {
    const html = renderSite(model())["index.html"] ?? "";
    expect(html).toContain("6 minutes to run one case by hand (Planning estimate &amp; not measured)");
  });

  it("REQ-RPT-005: shows each status with an icon and a word, never colour alone", () => {
    const html = renderSite(model())["index.html"] ?? "";
    expect(html).toMatch(/<span class="chip (good|warn|bad|idle)"><i aria-hidden="true">.<\/i>(on track|at risk|off track|no data)<\/span>/);
    expect(html).toContain("at most 5%");
  });

  it("escapes text that comes from GitHub", () => {
    const repo = renderSite(model())["repos/app.html"] ?? "";
    expect(repo).toContain("feat: &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(repo).not.toContain("<script>");
  });

  it("REQ-SUM-001: leaves the summary out until there is one, and escapes it", () => {
    expect(renderSite(model())["index.html"]).not.toContain("<h2>Summary</h2>");
    expect(renderSite(model({ summary: "Coverage rose to 40% <b>" }))["index.html"]).toContain("Coverage rose to 40% &lt;b&gt;");
  });

  it("REQ-QM-002: a repo page says when escaped defects are not tracked", () => {
    expect(renderSite(model())["repos/app.html"]).toContain("Not tracked: this repo has no <code>escaped-defect</code> label");
  });
});
