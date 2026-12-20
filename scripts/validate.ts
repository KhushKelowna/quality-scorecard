/** Checks scorecard.yaml, okrs.yaml and the committed snapshots (REQ-CI-001). */
import { readdir, readFile } from "node:fs/promises";
import { parse } from "yaml";
import { METRICS, metricIds } from "../src/lib/catalog.ts";
import { checkConfig } from "../src/lib/config.ts";
import { checkOkrs } from "../src/lib/okrs.ts";
import { checkSnapshotFileNames } from "../src/lib/snapshot-files.ts";

async function readYaml(file: string): Promise<unknown> {
  return parse(await readFile(file, "utf8"));
}

async function main(): Promise<void> {
  const problems: string[] = [];

  const config = checkConfig(await readYaml("scorecard.yaml"));
  problems.push(...config.problems.map((p) => `scorecard.yaml: ${p}`));

  const okrs = checkOkrs(await readYaml("okrs.yaml"), metricIds());
  problems.push(...okrs.problems.map((p) => `okrs.yaml: ${p}`));

  const snapshots = await readdir("data/snapshots");
  problems.push(...checkSnapshotFileNames(snapshots));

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
  console.log(`data/snapshots: ${snapshots.filter((n) => n.endsWith(".json")).length} snapshots`);
}

await main();
