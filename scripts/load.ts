/** File I/O shared by the scripts. */
import { readdir, readFile } from "node:fs/promises";
import { parse } from "yaml";
import { checkConfig, type Config } from "../src/lib/config.ts";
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
