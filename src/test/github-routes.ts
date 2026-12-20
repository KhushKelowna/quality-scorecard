/** Recorded-style GitHub responses for a small synthetic lab (REQ-SNAP-003). */
import type { Repo } from "../lib/config.ts";

export const API = "https://api.github.com";
export const APP: Repo = { owner: "acme", name: "app", role: "app", ciWorkflow: "ci.yml" };
export const E2E: Repo = { owner: "acme", name: "e2e", role: "automation", ciWorkflow: "ci.yml" };
export const EVALS: Repo = { owner: "acme", name: "evals", role: "evals", ciWorkflow: "ci.yml" };

export const MERGE_1 = "1".repeat(40);
export const MERGE_2 = "2".repeat(40);
export const E2E_HEAD = "e".repeat(40);
export const EVALS_HEAD = "f".repeat(40);

/** Week 2026-W51: 2026-12-14T00:00:00Z to 2026-12-21T00:00:00Z. */
export const WEEK_START = new Date("2026-12-14T00:00:00Z");
export const WEEK_END = new Date("2026-12-21T00:00:00Z");

const page = "per_page=100&page=1";

function run(id: number, sha: string, conclusion: string | null, started: string, status = "completed") {
  return { id, head_sha: sha, status, conclusion, run_started_at: started, created_at: started, updated_at: started.replace(/:00Z$/, ":59Z") };
}

export function appRoutes(): Record<string, unknown> {
  const base = `${API}/repos/acme/app`;
  return {
    [base]: { default_branch: "main" },
    [`${base}/pulls?state=closed&base=main&sort=created&direction=asc&${page}`]: [
      // Merged before the week: left out.
      { number: 1, title: "chore: scaffold", created_at: "2026-12-10T08:00:00Z", merged_at: "2026-12-10T09:00:00Z", merge_commit_sha: "0".repeat(40) },
      { number: 2, title: "feat: ingest", created_at: "2026-12-15T10:00:00Z", merged_at: "2026-12-15T12:00:00Z", merge_commit_sha: MERGE_1 },
      // Closed without merging: left out.
      { number: 3, title: "feat: abandoned", created_at: "2026-12-15T10:00:00Z", merged_at: null, merge_commit_sha: null },
      { number: 4, title: "fix: ingest", created_at: "2026-12-16T10:00:00Z", merged_at: "2026-12-16T11:00:00Z", merge_commit_sha: MERGE_2 },
    ],
    [`${base}/pulls/2/commits?${page}`]: [
      { sha: "c".repeat(40), commit: { author: { date: "2026-12-15T09:30:00Z" }, committer: { date: "2026-12-15T09:31:00Z" } } },
      { sha: "d".repeat(40), commit: { author: { date: "2026-12-14T22:00:00Z" }, committer: { date: "2026-12-15T09:32:00Z" } } },
    ],
    [`${base}/pulls/4/commits?${page}`]: [
      { sha: "c".repeat(40), commit: { author: null, committer: { date: "2026-12-16T10:30:00Z" } } },
    ],
    [`${base}/actions/workflows/ci.yml/runs?head_sha=${MERGE_1}&branch=main&event=push&per_page=1`]: {
      workflow_runs: [run(11, MERGE_1, "failure", "2026-12-15T12:00:00Z")],
    },
    [`${base}/actions/workflows/ci.yml/runs?head_sha=${MERGE_2}&branch=main&event=push&per_page=1`]: {
      workflow_runs: [run(12, MERGE_2, null, "2026-12-16T11:00:00Z", "in_progress")],
    },
    [`${base}/actions/workflows/ci.yml/runs?branch=main&event=push&created=2026-12-14T00:00:00.000Z..2026-12-20T23:59:59.000Z&${page}`]: {
      workflow_runs: [run(12, MERGE_2, null, "2026-12-16T11:00:00Z", "in_progress"), run(11, MERGE_1, "failure", "2026-12-15T12:00:00Z")],
    },
    [`${base}/labels/escaped-defect`]: { name: "escaped-defect" },
    [`${base}/issues?labels=escaped-defect&state=all&${page}`]: [
      { number: 7, created_at: "2026-12-16T15:00:00Z", closed_at: null },
      // Pull requests show up in the issues API too: left out.
      { number: 8, created_at: "2026-12-16T15:00:00Z", closed_at: null, pull_request: { url: "x" } },
    ],
  };
}

export function e2eRoutes(): Record<string, unknown> {
  const base = `${API}/repos/acme/e2e`;
  const raw = (path: string) => `${base}/contents/${path}?ref=${E2E_HEAD}`;
  return {
    [base]: { default_branch: "main" },
    [`${base}/commits?sha=main&until=2026-12-21T00:00:00.000Z&per_page=1`]: [{ sha: E2E_HEAD, commit: { author: null, committer: null } }],
    [`${base}/git/trees/${E2E_HEAD}?recursive=1`]: {
      tree: [
        { path: "cases", type: "tree" },
        { path: "cases/SOURCE.json", type: "blob" },
        { path: "cases/dash.yaml", type: "blob" },
        { path: "cases/score.yaml", type: "blob" },
        { path: "tests/web/dash.spec.ts", type: "blob" },
        { path: "tests/fixtures.ts", type: "blob" },
      ],
    },
    [raw("cases/dash.yaml")]: "area: DASH\ncases:\n  - id: TC-DASH-001\n    priority: P1\n  - id: TC-DASH-002\n    priority: P2\n",
    [raw("cases/score.yaml")]: "area: SCORE\ncases:\n  - id: TC-SCORE-001\n    priority: P1\n",
    [raw("tests/web/dash.spec.ts")]:
      'test("TC-DASH-002: second", async () => {});\ntest(\n  "TC-DASH-001: first",\n  async () => {},\n);\ntest("TC-DASH-099: not designed", async () => {});\n',
  };
}

export function evalsRoutes(): Record<string, unknown> {
  const base = `${API}/repos/acme/evals`;
  const raw = (path: string) => `${base}/contents/${path}?ref=${EVALS_HEAD}`;
  return {
    [base]: { default_branch: "main" },
    [`${base}/commits?sha=main&until=2026-12-21T00:00:00.000Z&per_page=1`]: [{ sha: EVALS_HEAD, commit: { author: null, committer: null } }],
    [raw("baselines/retrieval.json")]: { hitAt1: 0.679, hitAt5: 0.943 },
    [raw("baselines/answers.json")]: { passRate: 0.844 },
    [raw("baselines/agent.json")]: { passRate: 1 },
    [raw("baselines/designer.json")]: { coverage: 0.979 },
    [raw("baselines/judge-agreement.json")]: { passKappa: 0.26 },
  };
}
