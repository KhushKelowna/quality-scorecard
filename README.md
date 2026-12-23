# quality-scorecard

A weekly quality scorecard for leadership, built with Claude Code.

Engineering leaders don't read test logs. They want to know whether the team ships faster, whether
quality holds, and whether the quarter's goals are on track. This repo answers that from real data:
it reads the repos of an AI-first QA lab and the live
[Flaky Test Radar](https://github.com/KhushKelowna/flaky-test-radar), computes DORA and quality
metrics, and scores them against quarterly OKRs.

**Live report:** https://khushkelowna.github.io/quality-scorecard/ (updated every week)

![The scorecard for 2026-W51: the 2027-Q1 OKR table, then DORA and test signal tiles](docs/images/scorecard.png)

Part of the AI-first QA lab:
[Flaky Test Radar](https://github.com/KhushKelowna/flaky-test-radar) (app under test) ·
[spec-to-test-cases](https://github.com/KhushKelowna/spec-to-test-cases) (AI test design) ·
[flaky-test-radar-e2e](https://github.com/KhushKelowna/flaky-test-radar-e2e) (automation and self-healing) ·
[qa-radar-mcp](https://github.com/KhushKelowna/qa-radar-mcp) (MCP server) ·
[qa-team-kit](https://github.com/KhushKelowna/qa-team-kit) (Claude Code plugin) ·
[qa-ai-evals](https://github.com/KhushKelowna/qa-ai-evals) (AI evaluations) ·
[cloud-test-grid](https://github.com/KhushKelowna/cloud-test-grid) (parallel runs, AWS IaC) ·
[qa-agent-redteam](https://github.com/KhushKelowna/qa-agent-redteam) (agent security tests).

## What it measures

Every number has a written definition in [`docs/requirements.md`](docs/requirements.md).

| Area | Metrics | Source |
| --- | --- | --- |
| Delivery (DORA) | Deployments, lead time for changes, change failure rate, time to restore | GitHub pull requests and CI runs |
| Test signal | Flaky rate, tests with no flaky score | Flaky Test Radar's read API |
| Escapes | Escaped defects | GitHub issues labelled `escaped-defect` |
| Automation | Coverage of designed cases, P1 coverage, test ROI | flaky-test-radar-e2e |
| AI quality | Retrieval hit@5, answer and agent pass rates, designer coverage, judge agreement | qa-ai-evals baselines |

Read [How this scorecard reports quality to leadership](docs/case-study.md) for the reasoning
behind it and what the first week showed.

Quarterly goals live in [`okrs.yaml`](okrs.yaml). Each key result points at a metric, so progress
is computed every week and never typed by hand.

## Status

| Milestone | What it adds | State |
| --- | --- | --- |
| 1 | Metric and OKR definitions, config, CI | Done |
| 2 | Collectors and weekly snapshots, backfilled from 2026-12-17 | Done |
| 3 | Metric engine | Done |
| 4 | OKR scoring | Done |
| 5 | Report page on GitHub Pages, weekly workflow | Done |
| 6 | Fact-checked AI summary, case study | In review |

## Run it

```sh
npm ci
npm run lint && npm run typecheck && npm test && npm run validate

# Read GitHub and the radar into data/snapshots/<week>.json (read-only).
GITHUB_TOKEN=... npm run collect -- --backfill

# Print a week's metrics (default: the latest snapshot).
npm run metrics -- --week 2026-W51

# Score the OKRs in okrs.yaml against those metrics.
npm run okrs

# Build the static report into site/ (open site/index.html).
npm run build
```

## How it works

The [weekly workflow](.github/workflows/weekly.yml) collects on Sunday at 22:00 UTC and on Monday
at 06:00 UTC, commits the snapshot, and publishes the report to GitHub Pages.

OKR scoring follows REQ-OKR-002 to 005: a **move** key result scores how far it has come from
baseline to target (0.0 to 1.0), a **hold** key result scores the share of the quarter's weeks it
stayed on target, and each gets a status of on track, at risk or off track against how much of the
quarter has passed.

A snapshot holds raw facts for one ISO week: merged pull requests, CI runs on the default branch,
escaped-defect issues, the radar's tests, the designed and automated cases, and the eval baselines.
Anything that could not be read is stored as "not collected" with the reason, never as zero.

## AI summary, fact-checked

The summary at the top of the report is written by Claude through the Claude Code CLI
(`claude -p` with `CLAUDE_CODE_OAUTH_TOKEN`, so no API key and no per-use billing). Claude gets
the week's facts written exactly as the report writes them. The build fails if the summary
states any number that isn't in those facts, such as a sum, a difference or a rounding the model
made up. Each summary is stored in `data/summaries/<week>.json` together with its facts, so it
can be audited, and the report shows it only while those facts are unchanged.

```sh
CLAUDE_CODE_OAUTH_TOKEN=... npm run summarize
```

## License

MIT
