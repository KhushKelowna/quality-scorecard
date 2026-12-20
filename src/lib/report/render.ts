/** Renders the static report site (REQ-RPT-001 to REQ-RPT-003, REQ-CFG-002). Pure: returns path -> HTML. */
import { METRICS, type Metric } from "../catalog.ts";
import type { Config } from "../config.ts";
import { formatValue } from "../format.ts";
import type { MetricValue } from "../metrics.ts";
import { redPeriods } from "../metrics.ts";
import type { KrStatus, OkrReport } from "../okr-score.ts";
import type { Snapshot } from "../snapshot.ts";
import { escapeHtml as e, inlineMarkdown } from "./html.ts";
import { sparkline } from "./sparkline.ts";

export interface SiteModel {
  week: string;
  partial: boolean;
  generatedAt: string;
  metricsByWeek: Record<string, Record<string, MetricValue>>;
  okrs: OkrReport;
  /** The reported week's snapshot. */
  snapshot: Snapshot;
  /** Every snapshot, for red periods that span weeks. */
  snapshots: readonly Snapshot[];
  assumptions: Config["assumptions"];
  /** Requirement text by ID, from docs/requirements.md. */
  requirements: Record<string, string>;
  /** The executive summary (REQ-SUM). Left out until there is one. */
  summary?: string;
  /** This repo on GitHub, for the source link. */
  sourceUrl: string;
}

const TREND_WEEKS = 12;

/** Metrics whose value is a median or a rate over a sample, so the sample size is worth showing. */
const SAMPLED = new Set(["lead-time-hours", "change-failure-rate", "time-to-restore-hours", "flaky-rate", "unscored-share", "automation-coverage", "p1-automation-coverage"]);

const AREAS: { title: string; ids: string[] }[] = [
  { title: "Delivery (DORA)", ids: ["deployments", "lead-time-hours", "change-failure-rate", "time-to-restore-hours"] },
  { title: "Test signal and escapes", ids: ["flaky-rate", "unscored-share", "escaped-defects"] },
  { title: "Automation", ids: ["automation-coverage", "p1-automation-coverage", "hours-saved", "test-roi"] },
  { title: "AI quality", ids: ["retrieval-hit-at-5", "answer-pass-rate", "agent-pass-rate", "designer-coverage", "judge-kappa"] },
];

const STATUS: Record<KrStatus, { icon: string; cls: string }> = {
  "on track": { icon: "✓", cls: "good" },
  achieved: { icon: "✓", cls: "good" },
  "at risk": { icon: "!", cls: "warn" },
  "off track": { icon: "✕", cls: "bad" },
  missed: { icon: "✕", cls: "bad" },
  "not started": { icon: "○", cls: "idle" },
  "no data": { icon: "–", cls: "idle" },
};

function metric(id: string): Metric {
  const found = METRICS.find((m) => m.id === id);
  if (!found) throw new Error(`unknown metric ${id}`);
  return found;
}

function weeksUpTo(model: SiteModel): string[] {
  return Object.keys(model.metricsByWeek)
    .filter((w) => w <= model.week)
    .sort()
    .slice(-TREND_WEEKS);
}

function weekLabel(model: SiteModel): string {
  return `${model.week}${model.partial ? " (week in progress)" : ""}`;
}

function defLink(prefix: string, requirement: string, text = requirement): string {
  return `<a href="${prefix}definitions.html#${e(requirement)}">${e(text)}</a>`;
}

const CSS = `
:root{color-scheme:light;--surface:#ffffff;--panel:#f6f6f4;--line:#e2e2de;--text:#191919;--muted:#666666;--accent:#257de0;--deemph:#a3a3a3;--good:#0aac23;--warn:#fbb315;--bad:#dc3c3d}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--surface:#191919;--panel:#222221;--line:#383838;--text:#efefef;--muted:#9c9c9c;--accent:#338ced;--deemph:#6b6b6b}}
*{box-sizing:border-box}body{margin:0;background:var(--surface);color:var(--text);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1080px;margin:0 auto;padding:32px 20px 64px}a{color:var(--accent)}
header{border-bottom:1px solid var(--line);margin-bottom:24px;padding-bottom:16px}h1{margin:0 0 4px;font-size:26px}h2{font-size:19px;margin:32px 0 12px}
.meta{color:var(--muted);font-size:13px}.summary{background:var(--panel);border-left:4px solid var(--accent);padding:12px 16px;border-radius:4px}
nav a{margin-right:16px;font-size:14px}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.04em}td.num{font-variant-numeric:tabular-nums;white-space:nowrap}
tr.objective td{background:var(--panel);font-weight:600}
.chip{display:inline-flex;gap:6px;align-items:center;white-space:nowrap;font-size:13px}.chip i{font-style:normal;display:inline-grid;place-items:center;width:18px;height:18px;border-radius:50%;color:#fff;font-size:11px;font-weight:700}
.chip.good i{background:var(--good)}.chip.warn i{background:var(--warn);color:#0b0b0b}.chip.bad i{background:var(--bad)}.chip.idle i{background:var(--deemph)}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.tile{border:1px solid var(--line);border-radius:8px;padding:14px 16px;display:flex;flex-direction:column;gap:4px}
.tile .label{font-size:13px;color:var(--muted)}.tile .value{font-size:28px;font-weight:600;line-height:1.2}
.tile .note{font-size:12px;color:var(--muted)}.tile .foot{margin-top:auto;font-size:11px;color:var(--muted);display:flex;justify-content:space-between;gap:8px}
.tag{display:inline-block;font-size:11px;border:1px solid var(--line);border-radius:10px;padding:0 6px;color:var(--muted);margin-left:6px;vertical-align:middle}
.spark .line{fill:none;stroke:var(--deemph);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.spark .dot{fill:var(--deemph)}.spark .now{fill:var(--accent);stroke:var(--surface);stroke-width:2}.spark .hit{fill:transparent}
.spark .pt:hover .dot{fill:var(--accent)}
.assumptions{font-size:13px;color:var(--muted)}details{margin-top:24px}summary{cursor:pointer;color:var(--accent)}
dl dt{font-weight:600;margin-top:16px}dl dd{margin:4px 0 0}code{font-size:13px;background:var(--panel);padding:1px 4px;border-radius:3px}
footer{margin-top:48px;font-size:12px;color:var(--muted)}
@media print{:root{color-scheme:light;--surface:#fff;--panel:#f3f3f3;--text:#000;--muted:#444}nav,details,footer a{display:none}.tile{break-inside:avoid}main{padding:0}h2{break-after:avoid}}
`;

function page(title: string, prefix: string, model: SiteModel, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
<nav><a href="${prefix}index.html">Scorecard</a><a href="${prefix}definitions.html">How each number is made</a><a href="${e(model.sourceUrl)}">Source</a></nav>
${body}
<footer>Generated ${e(model.generatedAt.slice(0, 16).replace("T", " "))} UTC from public data only. Every number links to its definition.</footer>
</main>
</body>
</html>
`;
}

function chip(status: KrStatus): string {
  const s = STATUS[status];
  return `<span class="chip ${s.cls}"><i aria-hidden="true">${s.icon}</i>${e(status)}</span>`;
}

function okrTable(model: SiteModel): string {
  const score = (s: number | null) => (s === null ? "–" : s.toFixed(1));
  const rows = model.okrs.objectives
    .map((o) => {
      const krs = o.keyResults
        .map((kr) => {
          const m = metric(kr.metric);
          const verb = kr.kind === "move" ? "reach" : kr.direction === "atMost" ? "at most" : "at least";
          const target = `${verb} ${formatValue(m.unit, kr.target)}`;
          const held = kr.held && kr.held.of > 0 ? `<div class="meta">held ${kr.held.weeks} of ${kr.held.of} weeks</div>` : "";
          const note = kr.note ? `<div class="meta">${e(kr.note)}</div>` : "";
          return `<tr><td>${e(kr.id)}</td><td>${e(kr.title)}${held}${note}</td><td class="num">${defLink("", m.requirement, formatValue(m.unit, kr.current))}</td><td class="num">${e(target)}</td><td class="num">${score(kr.score)}</td><td>${chip(kr.status)}</td></tr>`;
        })
        .join("\n");
      return `<tr class="objective"><td>${e(o.id)}</td><td colspan="3">${e(o.title)}</td><td class="num">${score(o.score)}</td><td></td></tr>\n${krs}`;
    })
    .join("\n");
  const elapsed = Math.round(model.okrs.elapsed * 100);
  return `<h2 id="okrs">${e(model.okrs.quarter)} OKRs</h2>
<p class="meta">${elapsed}% of the quarter has passed. Scores run from 0.0 to 1.0 (${defLink("", "REQ-OKR-002", "how they are scored")}).</p>
<table><thead><tr><th>ID</th><th>Key result</th><th>Now (${e(model.week)})</th><th>Target</th><th>Score</th><th>Status</th></tr></thead>
<tbody>
${rows}
</tbody></table>`;
}

function tile(model: SiteModel, id: string, weeks: string[]): string {
  const m = metric(id);
  const value = model.metricsByWeek[model.week]?.[id];
  const points = weeks.map((w) => {
    const v = model.metricsByWeek[w]?.[id]?.value ?? null;
    return { week: w, value: v, label: formatValue(m.unit, v) };
  });
  const low = value?.lowSample ? `<span class="tag">low sample</span>` : "";
  const note = value?.note ? `<div class="note">${e(value.note)}</div>` : "";
  return `<div class="tile" id="m-${e(id)}">
<div class="label">${e(m.name)}</div>
<div class="value">${e(formatValue(m.unit, value?.value ?? null))}${low}</div>
${note}${sparkline(points, m.name)}
<div class="foot"><span>${e(model.week)}${value && value.n > 0 && SAMPLED.has(id) ? ` · n=${value.n}` : ""}</span>${defLink("", m.requirement)}</div>
</div>`;
}

function weeklyTable(model: SiteModel, weeks: string[]): string {
  const head = weeks.map((w) => `<th>${e(w)}</th>`).join("");
  const rows = METRICS.map((m) => {
    const cells = weeks.map((w) => `<td class="num">${e(formatValue(m.unit, model.metricsByWeek[w]?.[m.id]?.value ?? null))}</td>`).join("");
    return `<tr><td>${e(m.name)}</td>${cells}</tr>`;
  }).join("\n");
  return `<details><summary>Weekly values as a table</summary>
<table><thead><tr><th>Metric</th>${head}</tr></thead><tbody>
${rows}
</tbody></table></details>`;
}

function renderIndex(model: SiteModel): string {
  const weeks = weeksUpTo(model);
  const summary = model.summary ? `<h2>Summary</h2><p class="summary">${e(model.summary)}</p>` : "";
  const areas = AREAS.map((a) => {
    const assumptions =
      a.title === "Automation"
        ? `<p class="assumptions">Hours saved and ROI use two estimates, not measurements (${defLink("", "REQ-CFG-002", "REQ-CFG-002")}):
${e(String(model.assumptions.manualMinutesPerCase.value))} minutes to run one case by hand (${e(model.assumptions.manualMinutesPerCase.why)})
and ${e(String(model.assumptions.upkeepMinutesPerChange.value))} minutes of upkeep per merged change to the automation repo (${e(model.assumptions.upkeepMinutesPerChange.why)})</p>`
        : "";
    return `<h2>${e(a.title)}</h2>\n<div class="tiles">\n${a.ids.map((id) => tile(model, id, weeks)).join("\n")}\n</div>${assumptions}`;
  }).join("\n");
  const repos = model.snapshot.repos.map((r) => `<a href="repos/${e(r.name)}.html">${e(r.name)}</a>`).join(" · ");
  const body = `<header><h1>Quality scorecard</h1>
<div class="meta">Week ${e(weekLabel(model))} · DORA proxies: a merge with green CI counts as a deployment (${defLink("", "REQ-DORA-001", "REQ-DORA-001")})</div></header>
${summary}
${okrTable(model)}
${areas}
<h2>Repos</h2><p>${repos}</p>
${weeklyTable(model, weeks)}`;
  return page(`Quality scorecard ${model.week}`, "", model, body);
}

function hours(from: string, to: string): string {
  return `${((Date.parse(to) - Date.parse(from)) / 3_600_000).toFixed(1)} h`;
}

function renderRepo(model: SiteModel, name: string): string {
  const repo = model.snapshot.repos.find((r) => r.name === name);
  if (!repo) throw new Error(`no repo ${name}`);
  const url = `https://github.com/${repo.owner}/${repo.name}`;
  const prs = repo.pullRequests.collected
    ? repo.pullRequests.items.length === 0
      ? "<p>No pull requests were merged this week.</p>"
      : `<table><thead><tr><th>Pull request</th><th>Merged</th><th>Lead time</th><th>CI on merge</th><th>Counts as</th></tr></thead><tbody>
${repo.pullRequests.items
  .map(
    (p) =>
      `<tr><td><a href="${e(`${url}/pull/${p.number}`)}">#${p.number}</a> ${e(p.title)}</td><td class="num">${e(p.mergedAt.slice(0, 16).replace("T", " "))}</td><td class="num">${hours(p.firstCommitAt, p.mergedAt)}</td><td>${e(p.mergeCi)}</td><td>${p.mergeCi === "success" ? "deployment" : "not a deployment"}</td></tr>`,
  )
  .join("\n")}
</tbody></table>`
    : `<p>Not collected: ${e(repo.pullRequests.reason)}</p>`;

  let ci: string;
  if (!repo.ciRuns.collected) ci = `<p>Not collected: ${e(repo.ciRuns.reason)}</p>`;
  else {
    const runs = model.snapshots.flatMap((s) => s.repos.filter((r) => r.name === name).flatMap((r) => (r.ciRuns.collected ? r.ciRuns.items : [])));
    const periods = redPeriods(runs);
    const weekRuns = repo.ciRuns.items;
    const counts = new Map<string, number>();
    for (const r of weekRuns) counts.set(r.conclusion, (counts.get(r.conclusion) ?? 0) + 1);
    const summary = [...counts.entries()].map(([k, v]) => `${v} ${k}`).join(", ") || "no runs";
    const list =
      periods.length === 0
        ? "<p>The default branch was never red in the collected weeks.</p>"
        : `<table><thead><tr><th>Red from</th><th>Green again</th><th>Time to restore</th></tr></thead><tbody>${periods
            .map((p) => `<tr><td class="num">${e(p.start.slice(0, 16).replace("T", " "))}</td><td class="num">${p.end ? e(p.end.slice(0, 16).replace("T", " ")) : "still red"}</td><td class="num">${p.end ? hours(p.start, p.end) : "–"}</td></tr>`)
            .join("")}</tbody></table>`;
    ci = `<p>${e(summary)} on the default branch this week (workflow <code>${e(repo.ciRuns.workflow)}</code>).</p>${list}`;
  }

  const escaped = repo.escapedDefects.tracked
    ? `<p>${repo.escapedDefects.issues.length} issue(s) labelled <code>escaped-defect</code>, ${repo.escapedDefects.issues.filter((i) => i.closedAt === null).length} open.</p>`
    : `<p>Not tracked: this repo has no <code>escaped-defect</code> label (${defLink("../", "REQ-QM-002", "REQ-QM-002")}).</p>`;

  const body = `<header><h1><a href="${e(url)}">${e(repo.owner)}/${e(repo.name)}</a></h1><div class="meta">Role: ${e(repo.role)} · Week ${e(weekLabel(model))}</div></header>
<h2>Merged pull requests</h2>${prs}
<p class="meta">Lead time runs from the first commit to the merge (${defLink("../", "REQ-DORA-002", "REQ-DORA-002")}).</p>
<h2>CI on the default branch</h2>${ci}
<p class="meta">${defLink("../", "REQ-DORA-004", "REQ-DORA-004")}: red from a failed run's start until the next success ends.</p>
<h2>Escaped defects</h2>${escaped}`;
  return page(`${repo.name}: quality scorecard ${model.week}`, "../", model, body);
}

function renderDefinitions(model: SiteModel): string {
  const ids = Object.keys(model.requirements).sort((a, b) => {
    const order = ["DORA", "QM", "OKR", "CFG", "SNAP", "RPT", "SUM", "CI"];
    const group = (id: string) => order.indexOf(id.split("-")[1] ?? "");
    return group(a) - group(b) || a.localeCompare(b);
  });
  const used = (id: string) => METRICS.filter((m) => m.requirement === id).map((m) => m.name);
  const items = ids
    .map((id) => {
      const metrics = used(id);
      const tag = metrics.length > 0 ? ` <span class="meta">(${e(metrics.join(", "))})</span>` : "";
      return `<dt id="${e(id)}">${e(id)}${tag}</dt><dd>${inlineMarkdown(e(model.requirements[id] ?? ""))}</dd>`;
    })
    .join("\n");
  const body = `<header><h1>How each number is made</h1><div class="meta">From <a href="${e(model.sourceUrl)}/blob/main/docs/requirements.md">docs/requirements.md</a>. Tests reference these IDs.</div></header>
<dl>
${items}
</dl>`;
  return page("How each number is made", "", model, body);
}

export function renderSite(model: SiteModel): Record<string, string> {
  const pages: Record<string, string> = {
    "index.html": renderIndex(model),
    "definitions.html": renderDefinitions(model),
  };
  for (const repo of model.snapshot.repos) pages[`repos/${repo.name}.html`] = renderRepo(model, repo.name);
  return pages;
}
