/** Prints the OKR scores for a week (default: the latest snapshot). `npm run okrs -- [--week 2026-W51] [--json]` */
import { parseArgs } from "node:util";
import { METRICS } from "../src/lib/catalog.ts";
import { formatValue } from "../src/lib/format.ts";
import { scoreOkrs } from "../src/lib/okr-score.ts";
import { loadConfig, loadOkrs, loadSnapshots, metricsByWeek } from "./load.ts";

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { week: { type: "string" }, json: { type: "boolean", default: false } } });
  const [config, okrs, snapshots] = await Promise.all([loadConfig(), loadOkrs(), loadSnapshots()]);
  const week = values.week ?? snapshots.at(-1)?.week;
  if (!week) throw new Error("no snapshots yet: run npm run collect");
  const report = scoreOkrs({ okrs, metricsByWeek: metricsByWeek(config, snapshots), week, now: new Date() });

  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  const score = (s: number | null) => (s === null ? "–" : s.toFixed(1));
  console.log(`${report.quarter} OKRs as of ${week} (${Math.round(report.elapsed * 100)}% of the quarter passed)\n`);
  for (const objective of report.objectives) {
    console.log(`${objective.id} ${objective.title}  [${score(objective.score)}]`);
    for (const kr of objective.keyResults) {
      const unit = METRICS.find((m) => m.id === kr.metric)?.unit ?? "count";
      const now = formatValue(unit, kr.current).padStart(7);
      const extra = [kr.held && kr.held.of > 0 ? `held ${kr.held.weeks}/${kr.held.of} weeks` : "", kr.note ?? ""].filter((x) => x !== "").join("; ");
      console.log(`  ${kr.id.padEnd(6)} ${score(kr.score).padStart(3)}  ${kr.status.padEnd(11)} now ${now}  ${kr.title}${extra ? `  (${extra})` : ""}`);
    }
  }
}

await main();
