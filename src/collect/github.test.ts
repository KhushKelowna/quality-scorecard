import { describe, expect, it } from "vitest";
import { fakeFetch, without } from "../test/fake-fetch.ts";
import { API, APP, appRoutes, E2E, E2E_HEAD, e2eRoutes, EVALS, EVALS_HEAD, evalsRoutes, MERGE_1, MERGE_2, WEEK_END, WEEK_START } from "../test/github-routes.ts";
import { collectAutomation, collectEvals, collectRepo, GitHub } from "./github.ts";

describe("collectRepo", () => {
  it("REQ-SNAP-002: keeps only pull requests merged in the week, with their first commit and merge CI", async () => {
    const facts = await collectRepo(new GitHub(fakeFetch(appRoutes())), APP, WEEK_START, WEEK_END);
    expect(facts.pullRequests).toEqual({
      collected: true,
      items: [
        { number: 2, title: "feat: ingest", createdAt: "2026-12-15T10:00:00Z", mergedAt: "2026-12-15T12:00:00Z", firstCommitAt: "2026-12-14T22:00:00Z", mergeCommitSha: MERGE_1, mergeCi: "failure" },
        { number: 4, title: "fix: ingest", createdAt: "2026-12-16T10:00:00Z", mergedAt: "2026-12-16T11:00:00Z", firstCommitAt: "2026-12-16T10:30:00Z", mergeCommitSha: MERGE_2, mergeCi: "pending" },
      ],
    });
  });

  it("REQ-SNAP-002: stores the week's CI runs on the default branch, oldest first", async () => {
    const facts = await collectRepo(new GitHub(fakeFetch(appRoutes())), APP, WEEK_START, WEEK_END);
    expect(facts.ciRuns).toEqual({
      collected: true,
      workflow: "ci.yml",
      items: [
        { id: 11, headSha: MERGE_1, conclusion: "failure", startedAt: "2026-12-15T12:00:00Z", updatedAt: "2026-12-15T12:00:59Z" },
        { id: 12, headSha: MERGE_2, conclusion: "pending", startedAt: "2026-12-16T11:00:00Z", updatedAt: "2026-12-16T11:00:59Z" },
      ],
    });
  });

  it("REQ-QM-002: stores escaped-defect issues and leaves pull requests out", async () => {
    const facts = await collectRepo(new GitHub(fakeFetch(appRoutes())), APP, WEEK_START, WEEK_END);
    expect(facts.escapedDefects).toEqual({ tracked: true, issues: [{ number: 7, createdAt: "2026-12-16T15:00:00Z", closedAt: null }] });
  });

  it("REQ-QM-002: marks a repo without the escaped-defect label as not tracked", async () => {
    const routes = without(appRoutes(), `${API}/repos/acme/app/labels/escaped-defect`);
    const facts = await collectRepo(new GitHub(fakeFetch(routes)), APP, WEEK_START, WEEK_END);
    expect(facts.escapedDefects).toEqual({ tracked: false });
  });

  it("REQ-SNAP-004: stores a failed read as not collected, with the reason", async () => {
    const url = `${API}/repos/acme/app/pulls?state=closed&base=main&sort=created&direction=asc&per_page=100&page=1`;
    const facts = await collectRepo(new GitHub(fakeFetch(appRoutes(), { [url]: 502 })), APP, WEEK_START, WEEK_END);
    expect(facts.pullRequests).toEqual({ collected: false, reason: `GET ${url} returned 502` });
  });

  it("REQ-SNAP-004: a missing CI workflow is not collected, not zero runs", async () => {
    const repo = { ...APP, ciWorkflow: "build.yml" };
    const facts = await collectRepo(new GitHub(fakeFetch(appRoutes())), repo, WEEK_START, WEEK_END);
    expect(facts.ciRuns).toEqual({ collected: false, reason: "workflow build.yml not found" });
  });

  it("REQ-SNAP-003: sends GITHUB_TOKEN when given, and nothing when not", async () => {
    const withToken = fakeFetch(appRoutes());
    await collectRepo(new GitHub(withToken, "secret"), APP, WEEK_START, WEEK_END);
    expect(withToken.calls.every((c) => c.headers.authorization === "Bearer secret")).toBe(true);
    const without = fakeFetch(appRoutes());
    await collectRepo(new GitHub(without), APP, WEEK_START, WEEK_END);
    expect(without.calls.some((c) => "authorization" in c.headers)).toBe(false);
  });

  it("REQ-SNAP-003: reads every page of a long list", async () => {
    const routes = appRoutes();
    const base = `${API}/repos/acme/app/pulls?state=closed&base=main&sort=created&direction=asc`;
    const full = Array.from({ length: 100 }, (_, i) => ({ number: 100 + i, title: "old", created_at: "2026-01-01T00:00:00Z", merged_at: "2026-01-01T00:00:00Z", merge_commit_sha: "0".repeat(40) }));
    routes[`${base}&per_page=100&page=2`] = routes[`${base}&per_page=100&page=1`];
    routes[`${base}&per_page=100&page=1`] = full;
    const facts = await collectRepo(new GitHub(fakeFetch(routes)), APP, WEEK_START, WEEK_END);
    expect(facts.pullRequests.collected && facts.pullRequests.items.map((p) => p.number)).toEqual([2, 4]);
  });
});

describe("collectAutomation", () => {
  it("REQ-SNAP-007: reads designed cases and the ones a test title automates", async () => {
    const facts = await collectAutomation(new GitHub(fakeFetch(e2eRoutes())), E2E, WEEK_END);
    expect(facts).toEqual({
      collected: true,
      commit: E2E_HEAD,
      designed: [
        { id: "TC-DASH-001", priority: "P1" },
        { id: "TC-DASH-002", priority: "P2" },
        { id: "TC-SCORE-001", priority: "P1" },
      ],
      automated: ["TC-DASH-001", "TC-DASH-002"],
    });
  });

  it("REQ-SNAP-004: is not collected when the repo has no commit yet", async () => {
    const routes = e2eRoutes();
    routes[`${API}/repos/acme/e2e/commits?sha=main&until=2026-12-21T00:00:00.000Z&per_page=1`] = [];
    expect(await collectAutomation(new GitHub(fakeFetch(routes)), E2E, WEEK_END)).toEqual({
      collected: false,
      reason: "no commit before the end of the week",
    });
  });
});

describe("collectEvals", () => {
  it("REQ-QM-004: reads the committed baselines at the week's last commit", async () => {
    expect(await collectEvals(new GitHub(fakeFetch(evalsRoutes())), EVALS, WEEK_END)).toEqual({
      collected: true,
      commit: EVALS_HEAD,
      retrievalHitAt5: 0.943,
      answerPassRate: 0.844,
      agentPassRate: 1,
      designerCoverage: 0.979,
      judgeKappa: 0.26,
    });
  });

  it("REQ-SNAP-004: names the missing baseline file", async () => {
    const routes = without(evalsRoutes(), `${API}/repos/acme/evals/contents/baselines/judge-agreement.json?ref=${EVALS_HEAD}`);
    expect(await collectEvals(new GitHub(fakeFetch(routes)), EVALS, WEEK_END)).toEqual({
      collected: false,
      reason: "no baselines/judge-agreement.json at the commit",
    });
  });
});
