/** Builds the static report into site/ (REQ-RPT-001). `npm run build -- [--week 2026-W51]` */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { renderSite } from "../src/lib/report/render.ts";
import { extractRequirements } from "../src/lib/report/requirements.ts";
import { usableSummary } from "../src/lib/summary/summary.ts";
import { loadWeek, readSummary } from "./report-model.ts";

const OUT = "site";
const SOURCE_URL = "https://github.com/KhushKelowna/quality-scorecard";

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { week: { type: "string" } } });
  const now = new Date();
  const model = await loadWeek(values.week, now);
  const summary = usableSummary(await readSummary(model.week), model.facts);

  const pages = renderSite({
    week: model.week,
    partial: model.snapshot.partial,
    generatedAt: now.toISOString(),
    metricsByWeek: model.metricsByWeek,
    okrs: model.okrs,
    snapshot: model.snapshot,
    snapshots: model.snapshots,
    assumptions: model.config.assumptions,
    requirements: extractRequirements(await readFile("docs/requirements.md", "utf8")),
    sourceUrl: SOURCE_URL,
    ...(summary ? { summary } : {}),
  });

  await rm(OUT, { recursive: true, force: true });
  for (const [path, html] of Object.entries(pages)) {
    const file = join(OUT, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, html);
  }
  await writeFile(join(OUT, ".nojekyll"), "");
  console.log(`${OUT}/: ${Object.keys(pages).length} pages for ${model.week}${summary ? ", with the summary" : ", no summary"}`);
}

await main();
