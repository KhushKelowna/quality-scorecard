import { describe, expect, it } from "vitest";
import { snapshotFixture } from "../test/fixtures.ts";
import { checkSnapshot } from "./snapshot.ts";

describe("checkSnapshot", () => {
  it("REQ-SNAP-001: accepts a complete snapshot", () => {
    expect(checkSnapshot(snapshotFixture(), "2026-W51")).toEqual({ snapshot: snapshotFixture(), problems: [] });
  });

  it("REQ-SNAP-001: rejects a snapshot whose week does not match its file name", () => {
    expect(checkSnapshot(snapshotFixture(), "2026-W52").problems).toEqual([
      "week: is 2026-W51 but the file is named 2026-W52.json",
    ]);
  });

  it("REQ-SNAP-004: a fact that was not collected must say why", () => {
    const raw = { ...snapshotFixture(), radar: { collected: false, reason: "" } };
    expect(checkSnapshot(raw).problems).toEqual([expect.stringMatching(/^radar\.reason: /)]);
  });

  it("REQ-SNAP-002: rejects a pull request with a short merge commit SHA", () => {
    const snapshot = snapshotFixture();
    const repo = snapshot.repos[0];
    if (repo?.pullRequests.collected !== true) throw new Error("fixture changed");
    const pr = repo.pullRequests.items[0];
    if (!pr) throw new Error("fixture changed");
    pr.mergeCommitSha = "abc123";
    expect(checkSnapshot(snapshot).problems).toEqual([
      expect.stringMatching(/^repos\.0\.pullRequests\.items\.0\.mergeCommitSha: /),
    ]);
  });
});
