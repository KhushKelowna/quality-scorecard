/** Synthetic test data shaped like the real responses. */
import type { Snapshot } from "../lib/snapshot.ts";

export const SHA_A = "a".repeat(40);
export const SHA_B = "b".repeat(40);

export function snapshotFixture(): Snapshot {
  return {
    week: "2026-W51",
    collectedAt: "2026-12-20T22:00:00Z",
    partial: true,
    repos: [
      {
        owner: "acme",
        name: "app",
        role: "app",
        pullRequests: {
          collected: true,
          items: [
            {
              number: 3,
              title: "feat: ingest API",
              createdAt: "2026-12-17T10:00:00Z",
              mergedAt: "2026-12-17T12:00:00Z",
              firstCommitAt: "2026-12-17T09:00:00Z",
              mergeCommitSha: SHA_A,
              mergeCi: "success",
            },
          ],
        },
        ciRuns: {
          collected: true,
          workflow: "ci.yml",
          items: [{ id: 1, headSha: SHA_A, conclusion: "success", startedAt: "2026-12-17T12:00:05Z", updatedAt: "2026-12-17T12:02:00Z" }],
        },
        escapedDefects: { tracked: false },
      },
    ],
    radar: { collected: true, readAt: "2026-12-20T22:00:00Z", tests: [{ project: "app", testId: "t1", score: 0.12, label: "Flaky" }] },
    automation: { collected: true, commit: SHA_B, designed: [{ id: "TC-DASH-001", priority: "P1" }], automated: ["TC-DASH-001"] },
    evals: { collected: false, reason: "no baselines/ at the commit" },
  };
}
