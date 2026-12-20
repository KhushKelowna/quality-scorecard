/** Everything the report and the summary are built from, for one week. */
import { readFile } from "node:fs/promises";
import { z } from "zod";
import type { Config } from "../src/lib/config.ts";
import type { MetricValue } from "../src/lib/metrics.ts";
import { scoreOkrs, type OkrReport } from "../src/lib/okr-score.ts";
import type { Snapshot } from "../src/lib/snapshot.ts";
import { buildFacts, type StoredSummary } from "../src/lib/summary/summary.ts";
import { loadConfig, loadOkrs, loadSnapshots, metricsByWeek } from "./load.ts";

export const SUMMARY_DIR = "data/summaries";

export interface WeekModel {
  config: Config;
  week: string;
  snapshot: Snapshot;
  snapshots: Snapshot[];
  metricsByWeek: Record<string, Record<string, MetricValue>>;
  okrs: OkrReport;
  facts: string;
}

export async function loadWeek(week: string | undefined, now: Date): Promise<WeekModel> {
  const [config, okrs, snapshots] = await Promise.all([loadConfig(), loadOkrs(), loadSnapshots()]);
  const chosen = week ?? snapshots.at(-1)?.week;
  const snapshot = snapshots.find((s) => s.week === chosen);
  if (!chosen || !snapshot) throw new Error(chosen ? `no snapshot for ${chosen}` : "no snapshots yet: run npm run collect");
  const metrics = metricsByWeek(config, snapshots);
  const report = scoreOkrs({ okrs, metricsByWeek: metrics, week: chosen, now });
  const weekMetrics = metrics[chosen] ?? {};
  return {
    config,
    week: chosen,
    snapshot,
    snapshots,
    metricsByWeek: metrics,
    okrs: report,
    facts: buildFacts({ week: chosen, partial: snapshot.partial, metrics: weekMetrics, okrs: report }),
  };
}

const storedSummary = z.object({
  week: z.string(),
  createdAt: z.string(),
  modelUsed: z.string().nullable(),
  facts: z.string(),
  text: z.string(),
});

export async function readSummary(week: string): Promise<StoredSummary | undefined> {
  const text = await readFile(`${SUMMARY_DIR}/${week}.json`, "utf8").catch(() => null);
  if (text === null) return undefined;
  return storedSummary.parse(JSON.parse(text));
}
