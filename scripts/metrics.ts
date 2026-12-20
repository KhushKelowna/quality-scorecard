/** Prints one week's metrics (default: the latest snapshot). `npm run metrics -- [--week 2026-W51] [--json]` */
import { parseArgs } from "node:util";
import { METRICS } from "../src/lib/catalog.ts";
import { formatValue } from "../src/lib/format.ts";
import { loadConfig, loadSnapshots, metricsByWeek } from "./load.ts";

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { week: { type: "string" }, json: { type: "boolean", default: false } } });
  const config = await loadConfig();
  const snapshots = await loadSnapshots();
  const week = values.week ?? snapshots.at(-1)?.week;
  if (!week) throw new Error("no snapshots yet: run npm run collect");
  const metrics = metricsByWeek(config, snapshots)[week];
  if (!metrics) throw new Error(`no snapshot for ${week}`);

  if (values.json) {
    console.log(JSON.stringify(metrics, null, 2));
    return;
  }
  const partial = snapshots.find((s) => s.week === week)?.partial ? " (partial week)" : "";
  console.log(`Metrics for ${week}${partial}\n`);
  for (const metric of METRICS) {
    const m = metrics[metric.id];
    if (!m) continue;
    const flags = [m.lowSample ? "low sample" : "", m.note ?? ""].filter((f) => f !== "").join("; ");
    console.log(`${metric.name.padEnd(34)} ${formatValue(metric.unit, m.value).padStart(8)}  ${flags}`);
  }
}

await main();
