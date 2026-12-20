import { describe, expect, it } from "vitest";
import type { Config } from "../lib/config.ts";
import { checkSnapshot } from "../lib/snapshot.ts";
import { fakeFetch } from "../test/fake-fetch.ts";
import { APP, appRoutes, E2E, e2eRoutes, EVALS, evalsRoutes } from "../test/github-routes.ts";
import { snapshotFixture } from "../test/fixtures.ts";
import { collectWeek } from "./week.ts";

const config: Config = {
  firstWeek: "2026-W51",
  radar: { baseUrl: "https://radar.example", projects: ["app"] },
  repos: [APP, E2E, { owner: "acme", name: "cases", role: "test-design", ciWorkflow: "ci.yml" }, EVALS],
  assumptions: { manualMinutesPerCase: { value: 6, why: "x" }, upkeepMinutesPerChange: { value: 60, why: "x" } },
};

function routes(): Record<string, unknown> {
  return {
    ...appRoutes(),
    ...e2eRoutes(),
    ...evalsRoutes(),
    "https://api.github.com/repos/acme/cases": { default_branch: "main" },
    "https://radar.example/api/projects/app/tests": { tests: [{ testId: "t9", score: 0.05, label: "Watch" }] },
  };
}

describe("collectWeek", () => {
  it("REQ-SNAP-006: a finished week keeps the radar facts of its earlier partial snapshot", async () => {
    const previous = snapshotFixture();
    const now = new Date("2026-12-22T06:00:00Z");
    const snapshot = await collectWeek({ fetch: fakeFetch(routes()), now }, config, "2026-W51", previous);
    expect(snapshot.partial).toBe(false);
    expect(snapshot.radar).toEqual(previous.radar);
    expect(checkSnapshot(snapshot, "2026-W51").problems).toEqual([]);
  });

  it("REQ-SNAP-006: a finished week with no earlier snapshot has the radar not collected", async () => {
    const now = new Date("2026-12-22T06:00:00Z");
    const snapshot = await collectWeek({ fetch: fakeFetch(routes()), now }, config, "2026-W51");
    expect(snapshot.radar).toEqual({ collected: false, reason: "the radar only serves its current state, and this week has ended" });
    expect(snapshot.automation.collected).toBe(true);
    expect(snapshot.evals.collected).toBe(true);
  });

  it("REQ-SNAP-005: the current week is partial and reads the radar now", async () => {
    const now = new Date("2026-12-20T23:00:00Z");
    const all = routes();
    // Before the end of the current week, commits are looked up until now.
    for (const repo of ["e2e", "evals"]) {
      const key = `https://api.github.com/repos/acme/${repo}/commits?sha=main&until=2026-12-21T00:00:00.000Z&per_page=1`;
      all[`https://api.github.com/repos/acme/${repo}/commits?sha=main&until=2026-12-20T23:00:00.000Z&per_page=1`] = all[key];
    }
    const snapshot = await collectWeek({ fetch: fakeFetch(all), now }, config, "2026-W51");
    expect(snapshot.partial).toBe(true);
    expect(snapshot.radar).toEqual({ collected: true, readAt: "2026-12-20T23:00:00.000Z", tests: [{ project: "app", testId: "t9", score: 0.05, label: "Watch" }] });
    expect(checkSnapshot(snapshot, "2026-W51").problems).toEqual([]);
  });
});
