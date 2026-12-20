/** File I/O shared by the scripts. */
import { readdir, readFile } from "node:fs/promises";
import { parse } from "yaml";
import { metricIds } from "../src/lib/catalog.ts";
import { checkConfig, repoWithRole, type Config } from "../src/lib/config.ts";
import { computeMetrics, type MetricValue } from "../src/lib/metrics.ts";
import { checkOkrs, type Okrs } from "../src/lib/okrs.ts";
import { checkSnapshot, type Snapshot } from "../src/lib/snapshot.ts";

export const SNAPSHOT_DIR = "data/snapshots";

export async function readYaml(file: string): Promise<unknown> {
  return parse(await readFile(file, "utf8"));
}

export async function loadConfig(): Promise<Config> {
  const { config, problems } = checkConfig(await readYaml("scorecard.yaml"));
  if (!config) throw new Error(`scorecard.yaml is not valid:\n${problems.join("\n")}`);
  return config;
}

export async function snapshotFiles(): Promise<string[]> {
  return (await readdir(SNAPSHOT_DIR)).filter((name) => name !== ".gitkeep").sort();
}

/** Reads and checks one snapshot file (REQ-SNAP-001). */
export async function readSnapshot(name: string): Promise<{ snapshot?: Snapshot; problems: string[] }> {
  const week = name.replace(/\.json$/, "");
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(`${SNAPSHOT_DIR}/${name}`, "utf8"));
  } catch (error) {
    return { problems: [`not valid JSON: ${error instanceof Error ? error.message : String(error)}`] };
  }
  return checkSnapshot(raw, week);
}

/** Every committed snapshot, checked, oldest first. */
export async function loadSnapshots(): Promise<Snapshot[]> {
  const snapshots: Snapshot[] = [];
  for (const name of await snapshotFiles()) {
    const { snapshot, problems } = await readSnapshot(name);
    if (!snapshot) throw new Error(`${SNAPSHOT_DIR}/${name}: ${problems.join("; ")}`);
    snapshots.push(snapshot);
  }
  return snapshots;
}

/** Metrics for every week that has a snapshot. */
export function metricsByWeek(config: Config, snapshots: readonly Snapshot[]): Record<string, Record<string, MetricValue>> {
  const assumptions = {
    manualMinutesPerCase: config.assumptions.manualMinutesPerCase.value,
    upkeepMinutesPerChange: config.assumptions.upkeepMinutesPerChange.value,
  };
  return Object.fromEntries(
    snapshots.map((s) => [
      s.week,
      computeMetrics({
        week: s.week,
        snapshots,
        assumptions,
        appRepo: repoWithRole(config, "app").name,
        automationRepo: repoWithRole(config, "automation").name,
      }),
    ]),
  );
}

export async function loadOkrs(): Promise<Okrs> {
  const { okrs, problems } = checkOkrs(await readYaml("okrs.yaml"), metricIds());
  if (!okrs) throw new Error(`okrs.yaml is not valid:\n${problems.join("\n")}`);
  return okrs;
}
