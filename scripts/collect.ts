/**
 * Collects weekly snapshots (REQ-SNAP-004 to REQ-SNAP-006).
 *   npm run collect                     the current week
 *   npm run collect -- --backfill       plus every finished week without a snapshot
 *   npm run collect -- --week 2026-W51  one week
 *   --force                             rewrite final snapshots too
 */
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { collectWeek } from "../src/collect/week.ts";
import { planWeeks } from "../src/lib/plan.ts";
import { checkSnapshot, type Snapshot } from "../src/lib/snapshot.ts";
import { parseWeek } from "../src/lib/week.ts";
import { loadConfig, readSnapshot, SNAPSHOT_DIR, snapshotFiles } from "./load.ts";

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { backfill: { type: "boolean", default: false }, force: { type: "boolean", default: false }, week: { type: "string" } },
  });
  if (values.week !== undefined && parseWeek(values.week) === null) throw new Error(`--week ${values.week} is not an ISO week`);

  const config = await loadConfig();
  const now = new Date();
  const existing: Record<string, Snapshot> = {};
  for (const name of await snapshotFiles()) {
    const { snapshot, problems } = await readSnapshot(name);
    if (!snapshot) throw new Error(`${SNAPSHOT_DIR}/${name}: ${problems.join("; ")}`);
    existing[snapshot.week] = snapshot;
  }

  const plan = planWeeks({
    firstWeek: config.firstWeek,
    now,
    existing,
    backfill: values.backfill,
    force: values.force,
    ...(values.week !== undefined ? { week: values.week } : {}),
  });
  for (const { week, reason } of plan.skipped) console.log(`${week}: skipped, ${reason}`);

  const token = process.env.GITHUB_TOKEN || undefined;
  for (const week of plan.weeks) {
    const snapshot = await collectWeek({ fetch, now, ...(token ? { token } : {}) }, config, week, existing[week]);
    const { problems } = checkSnapshot(snapshot, week);
    if (problems.length > 0) throw new Error(`${week}: collected an invalid snapshot:\n${problems.join("\n")}`);
    await writeFile(`${SNAPSHOT_DIR}/${week}.json`, `${JSON.stringify(snapshot, null, 2)}\n`);
    const missing = [
      ...snapshot.repos.flatMap((r) => [
        ...(r.pullRequests.collected ? [] : [`${r.name} pull requests (${r.pullRequests.reason})`]),
        ...(r.ciRuns.collected ? [] : [`${r.name} CI runs (${r.ciRuns.reason})`]),
      ]),
      ...(snapshot.radar.collected ? [] : [`radar (${snapshot.radar.reason})`]),
      ...(snapshot.automation.collected ? [] : [`automation (${snapshot.automation.reason})`]),
      ...(snapshot.evals.collected ? [] : [`evals (${snapshot.evals.reason})`]),
    ];
    const merged = snapshot.repos.reduce((n, r) => n + (r.pullRequests.collected ? r.pullRequests.items.length : 0), 0);
    console.log(`${week}: written${snapshot.partial ? " (partial)" : ""}, ${merged} merged pull requests`);
    for (const m of missing) console.log(`  not collected: ${m}`);
  }
}

await main();
