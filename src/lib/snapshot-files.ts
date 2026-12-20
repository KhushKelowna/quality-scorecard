/** Names of the committed snapshot files (REQ-SNAP-001). Their content schema comes in milestone 2. */
import { parseWeek } from "./week.ts";

export function checkSnapshotFileNames(names: readonly string[]): string[] {
  return names
    .filter((name) => name !== ".gitkeep")
    .filter((name) => {
      const match = /^(.+)\.json$/.exec(name);
      return !match?.[1] || parseWeek(match[1]) === null;
    })
    .map((name) => `data/snapshots/${name}: the name must be an existing ISO week, such as 2026-W51.json`);
}
