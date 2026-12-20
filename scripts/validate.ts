/** Checks scorecard.yaml, okrs.yaml and the committed snapshots (REQ-CI-001). */
import { METRICS, metricIds } from "../src/lib/catalog.ts";
import { checkConfig } from "../src/lib/config.ts";
import { checkOkrs } from "../src/lib/okrs.ts";
import { checkSnapshotFileNames } from "../src/lib/snapshot-files.ts";
import { readSnapshot, readYaml, snapshotFiles } from "./load.ts";

async function main(): Promise<void> {
  const problems: string[] = [];

  const config = checkConfig(await readYaml("scorecard.yaml"));
  problems.push(...config.problems.map((p) => `scorecard.yaml: ${p}`));

  const okrs = checkOkrs(await readYaml("okrs.yaml"), metricIds());
  problems.push(...okrs.problems.map((p) => `okrs.yaml: ${p}`));

  const snapshots = await snapshotFiles();
  const badNames = checkSnapshotFileNames(snapshots);
  problems.push(...badNames);
  for (const name of snapshots) {
    if (badNames.some((p) => p.startsWith(`data/snapshots/${name}:`))) continue;
    const { problems: snapshotProblems } = await readSnapshot(name);
    problems.push(...snapshotProblems.map((p) => `data/snapshots/${name}: ${p}`));
  }

  if (problems.length > 0) {
    for (const problem of problems) console.error(problem);
    console.error(`\n${problems.length} problem(s) found.`);
    process.exitCode = 1;
    return;
  }

  const keyResults = okrs.okrs?.objectives.flatMap((o) => o.keyResults).length ?? 0;
  console.log(`scorecard.yaml: ${config.config?.repos.length ?? 0} repos, first week ${config.config?.firstWeek}`);
  console.log(`okrs.yaml: ${okrs.okrs?.quarter}, ${okrs.okrs?.objectives.length ?? 0} objectives, ${keyResults} key results`);
  console.log(`catalogue: ${METRICS.length} metrics`);
  console.log(`data/snapshots: ${snapshots.length} snapshots`);
}

await main();
