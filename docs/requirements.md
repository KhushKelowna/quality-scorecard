# Requirements

What this repo must do. Every requirement has an ID such as `REQ-DORA-002`, and tests reference
these IDs in their names.

The systems this scorecard reads have their own rules, which are never re-defined here. Flaky Test
Radar's score and labels (`REQ-SCORE-…`) and its read API (`REQ-MOB-005` to `REQ-MOB-008`) live in
its [`specs/`](https://github.com/KhushKelowna/flaky-test-radar/tree/main/specs). The scorecard
uses the radar's labels as they are and never recomputes them.

Times are UTC. A **week** is an ISO week: Monday 00:00 UTC up to the next Monday 00:00 UTC,
written `2026-W51`.

## Configuration (`REQ-CFG`)

- **REQ-CFG-001:** `scorecard.yaml` lists the repos to read (owner, name, the role each plays,
  and optionally its CI workflow file),
  the radar's base URL and the radar projects to include, the first week to report on, and the
  assumptions used by test ROI. It is checked against a schema, and each problem names the path
  inside the file.
- **REQ-CFG-002:** Every assumption (a number not measured, such as minutes to run one test case
  by hand) lives in `scorecard.yaml` with a `why` note. The report shows the assumptions beside
  the numbers that use them.
- **REQ-CFG-003:** Repo names are unique, the first week is a valid ISO week, and the radar URL
  is `https`. Exactly one repo has each of the roles `app` (the app under test), `automation`,
  `test-design` and `evals`. Any other repo has the role `tooling`.

## Snapshots (`REQ-SNAP`)

- **REQ-SNAP-001:** A snapshot holds the raw facts for one week and is stored as
  `data/snapshots/<week>.json` (for example `data/snapshots/2026-W51.json`). It is checked
  against a schema when written and when read, and its `week` matches its file name.
- **REQ-SNAP-002:** A snapshot stores facts, not metrics. Metrics are computed from snapshots, so
  a corrected formula re-computes every past week. For each repo it stores:
  - the pull requests merged into the default branch during the week: number, title, when it was
    opened and merged, its first commit's time, its merge commit and how CI ended on that commit;
  - the runs of the repo's CI workflow (`ci.yml` unless `scorecard.yaml` says otherwise) started
    on the default branch by a push during the week: commit, result, start and end time;
  - every issue labelled `escaped-defect`, with when it was opened and closed, or that the repo
    has no such label.
  It also stores the radar's tests (REQ-SNAP-006), the designed and automated test cases from the
  `automation` repo, and the eval results from the `evals` repo, both read at the last commit
  on the default branch before the end of the week (or before now, for the current week).
- **REQ-SNAP-003:** Collectors only read. They never write to GitHub or the radar. Their `fetch`
  is injectable, and tests use recorded fixtures, never the network. GitHub requests send
  `GITHUB_TOKEN` when it is set.
- **REQ-SNAP-004:** `npm run collect` collects the current week. `--backfill` also collects
  every finished week from the first week in `scorecard.yaml` that has no snapshot yet, and
  `--week <week>` collects one week. A fact that cannot be read is stored as not collected, with
  the reason, never as zero.
- **REQ-SNAP-005:** A snapshot for a finished week is never rewritten unless `--force` is given.
  The current, unfinished week is rewritten on every run and marked partial. A partial snapshot
  of a week that has since finished is rewritten once, as final.
- **REQ-SNAP-006:** The radar only serves its current state, so its tests (ID, project, score and
  label as the radar returns them) are read only for the current week. When a partial snapshot
  becomes final, it keeps the radar facts it already had. A finished week with no earlier
  partial snapshot has the radar marked not collected.
- **REQ-SNAP-007:** A test case is automated when a test title in the `automation` repo's
  `tests/` starts with its ID and a colon, written as `test("TC-DASH-001: …"` (the call may span
  lines). Designed cases are those in its `cases/*.yaml`, each with its ID and priority.

## DORA metrics (`REQ-DORA`)

These follow the four [DORA](https://dora.dev/) software delivery metrics.
The repos deploy in different ways (the radar from the Vercel CLI, the libraries not at all), so
a merge with green CI stands in for a deployment everywhere, and the report says so.

- **REQ-DORA-001:** A **deployment** is a pull request merged into a repo's default branch whose
  merge commit has a successful CI run on that branch. **Deployment frequency** is the number of
  deployments in the week, in total and per repo.
- **REQ-DORA-002:** **Lead time for changes** of a deployment is the time from its pull request's
  first commit to its merge. The week's value is the median over that week's deployments, in
  hours.
- **REQ-DORA-003:** A **fix deployment** is one whose pull request title starts with `fix:`,
  `fix(…):` or `Revert`. A deployment **failed** if a fix deployment in the same repo follows it
  within 7 days and no other deployment in that repo came between them. A fix deployment can itself
  fail. **Change failure rate** is failed deployments / deployments for the week, counting each
  deployment once, and is reported once its 7 days have passed.
- **REQ-DORA-004:** The default branch is **red** from the start of a failed CI run (`failure`,
  `timed_out` or `startup_failure`) until the end of the next successful run on that branch. Runs
  that were cancelled, skipped or are still running neither start nor end a red period. **Time to restore** is the length of a red period.
  The week's value is the median over red periods that ended in the week, in hours. A red period
  still open at the end of the week is shown as "red since" with its start time.
- **REQ-DORA-006:** A DORA metric is not computed for a week in which any repo's pull requests
  (REQ-DORA-001 to 003) or CI runs (REQ-DORA-004) were not collected. It names the repos instead.
- **REQ-DORA-005:** The report does not assign DORA performance bands (elite, high and so on),
  because those thresholds change from year to year and are built for production services.

## Quality metrics (`REQ-QM`)

- **REQ-QM-001:** **Flaky rate** is the share of scored tests that the radar labels Flaky
  (REQ-SCORE-008), across the radar projects in `scorecard.yaml`. A test with no score
  (REQ-SCORE-002, REQ-SCORE-010) is left out of the rate. The report also shows the **unscored
  share**, the tests with no score out of all tests, because a low flaky rate means little when
  most tests have no score.
- **REQ-QM-002:** An **escaped defect** is an issue labelled `escaped-defect` in any configured
  repo: a bug found after its change was merged. The week's value is the number opened in the week,
  and the report also shows how many are still open. A repo without the label is shown as "not
  tracked", never as zero.
- **REQ-QM-003:** **Automation coverage** is automated cases / designed cases, as collected
  under REQ-SNAP-007. The report also shows coverage for P1 cases alone.
- **REQ-QM-004:** **AI eval quality** is read from qa-ai-evals' committed `baselines/` at the
  default branch as it stood at the end of the week: retrieval hit@5, answer pass rate, triage
  agent pass rate, test designer coverage, and the judge's agreement with human labels (Cohen's
  kappa). Values are shown as recorded, never recomputed.
- **REQ-QM-005:** **Test ROI** compares time saved with time spent. Hours saved = deployments of
  the app under test in the week × automated cases × manual minutes per case / 60. Hours spent =
  merged pull requests in the automation repo in the week × upkeep minutes per change / 60.
  ROI = (saved − spent) / spent. Both minute values are assumptions (REQ-CFG-002). ROI is not
  shown for a week with nothing spent.
- **REQ-QM-006:** A metric whose facts were not collected, or that has nothing to count (no
  scored tests, no red period that ended), has no value and says why. It is never shown as 0.

## OKRs (`REQ-OKR`)

- **REQ-OKR-001:** `okrs.yaml` names a quarter (`2027-Q1`) and its objectives. Each objective
  has key results, and each key result names a metric from the catalogue, a baseline, a target
  and a kind. It is checked against a schema, and a key result that names an unknown metric is an
  error.
- **REQ-OKR-002:** A **move** key result goes from its baseline to its target, up or down. Its
  score is (current − baseline) / (target − baseline), kept between 0 and 1 and rounded to one
  decimal place. A baseline equal to its target is an error.
- **REQ-OKR-003:** A **hold** key result must stay at or above (or at or below) its target every
  week. Its score is the share of the quarter's weeks so far in which it held, counting only weeks
  where its metric has a value. A week belongs to the quarter its Monday falls in.
- **REQ-OKR-004:** A key result whose metric has no value this week has no score, not a score of
  0. An objective's score is the mean of its key results that have a score.
- **REQ-OKR-005:** A key result is **on track** when its score is at least the share of the
  quarter that has passed, **at risk** when it is within 0.25 below that, and **off track**
  below that. A hold key result is instead on track while it has held every week, at risk while its score is
  0.7 or more, and off track below that. Before the quarter
  starts, every key result is **not started**, and a move key result still shows its score as a
  preview. Once the quarter has ended, 0.7 or more is **achieved** and less is **missed**.

## Report (`REQ-RPT`)

- **REQ-RPT-001:** The report is a static page: the executive summary, the OKR table, one tile
  per metric with its last weeks as a trend, and a page per repo. It prints cleanly to PDF.
- **REQ-RPT-002:** Every number links to its definition in this file and shows the week it came
  from.
- **REQ-RPT-003:** A median over fewer than 3 values, or a rate over fewer than 5 items, is
  marked "low sample". A trend line needs at least two weeks with a value.
- **REQ-RPT-004:** A scheduled workflow collects snapshots on Sunday at 22:00 UTC (so the radar
  is read near the end of the week) and on Monday at 06:00 UTC (so last week becomes final),
  commits them, and publishes the report to GitHub Pages. A merge to `main` republishes the report
  from the committed snapshots without collecting.
- **REQ-RPT-005:** The report shows each OKR status as an icon and a word, never as colour alone,
  and it reads in light and dark mode and when printed.

## AI summary (`REQ-SUM`)

- **REQ-SUM-001:** The executive summary is written by Claude through the Claude Code CLI
  (`claude -p`) with `CLAUDE_CODE_OAUTH_TOKEN`. No API key or per-use billing.
- **REQ-SUM-002:** Claude gets the week's facts written exactly as the report writes them, and
  every number in the summary must appear in those facts. A summary that is empty, uses markdown or
  states any other number (one the model worked out itself, for example) fails the build. A date,
  ISO week or quarter (`2026-12-27`, `2026-W51`, `2027-Q1`) counts as one value and must appear in
  the facts whole.
- **REQ-SUM-003:** The summary is stored in `data/summaries/<week>.json` with the facts it was
  written from, so anyone can check it. The report shows it only while the week's facts are still
  the same. Without `CLAUDE_CODE_OAUTH_TOKEN` the report is published without a summary.

## Continuous integration (`REQ-CI`)

- **REQ-CI-001:** Every pull request runs lint, type check, unit tests and `npm run validate`,
  which checks `scorecard.yaml`, `okrs.yaml` and every committed snapshot.
- **REQ-CI-002:** Every metric in the catalogue (`src/lib/catalog.ts`) names a requirement in
  this file, and a test fails if that requirement is missing.
