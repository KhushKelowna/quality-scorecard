/** Builds the static report into site/ (REQ-RPT-001). `npm run build -- [--week 2026-W51]` */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { scoreOkrs } from "../src/lib/okr-score.ts";
import { renderSite } from "../src/lib/report/render.ts";
import { extractRequirements } from "../src/lib/report/requirements.ts";
import { loadConfig, loadOkrs, loadSnapshots, metricsByWeek } from "./load.ts";

const OUT = "site";
const SOURCE_URL = "https://github.com/KhushKelowna/quality-scorecard";

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { week: { type: "string" } } });
  const [config, okrs, snapshots, requirementsMd] = await Promise.all([
    loadConfig(),
    loadOkrs(),
    loadSnapshots(),
    readFile("docs/requirements.md", "utf8"),
  ]);
  const week = values.week ?? snapshots.at(-1)?.week;
  const snapshot = snapshots.find((s) => s.week === week);
  if (!week || !snapshot) throw new Error(week ? `no snapshot for ${week}` : "no snapshots yet: run npm run collect");

  const now = new Date();
  const metrics = metricsByWeek(config, snapshots);
  const pages = renderSite({
    week,
    partial: snapshot.partial,
    generatedAt: now.toISOString(),
    metricsByWeek: metrics,
    okrs: scoreOkrs({ okrs, metricsByWeek: metrics, week, now }),
    snapshot,
    snapshots,
    assumptions: config.assumptions,
    requirements: extractRequirements(requirementsMd),
    sourceUrl: SOURCE_URL,
  });

  await rm(OUT, { recursive: true, force: true });
  for (const [path, html] of Object.entries(pages)) {
    const file = join(OUT, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, html);
  }
  await writeFile(join(OUT, ".nojekyll"), "");
  console.log(`${OUT}/: ${Object.keys(pages).length} pages for ${week}`);
}

await main();
