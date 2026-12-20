import { describe, expect, it } from "vitest";
import { checkSnapshotFileNames } from "./snapshot-files.ts";

describe("checkSnapshotFileNames", () => {
  it("REQ-SNAP-001: accepts <week>.json names and ignores .gitkeep", () => {
    expect(checkSnapshotFileNames(["2026-W51.json", "2026-W53.json", ".gitkeep"])).toEqual([]);
  });

  it("REQ-SNAP-001: rejects names that are not an existing ISO week", () => {
    expect(checkSnapshotFileNames(["2027-W53.json", "latest.json", "2026-W51.yaml"])).toEqual([
      "data/snapshots/2027-W53.json: the name must be an existing ISO week, such as 2026-W51.json",
      "data/snapshots/latest.json: the name must be an existing ISO week, such as 2026-W51.json",
      "data/snapshots/2026-W51.yaml: the name must be an existing ISO week, such as 2026-W51.json",
    ]);
  });
});
