# quality-scorecard

A weekly quality scorecard for leadership, written with Claude Code. It reads real data from the
AI-first QA lab's public repos and the live [Flaky Test Radar](https://github.com/KhushKelowna/flaky-test-radar),
computes DORA and quality metrics, and scores them against the OKRs in `okrs.yaml`.

## Source of truth

- `docs/requirements.md` holds this repo's requirements (`REQ-CFG`, `REQ-SNAP`, `REQ-DORA`,
  `REQ-QM`, `REQ-OKR`, `REQ-RPT`, `REQ-SUM`, `REQ-CI`). It defines how every number is made.
  Update it first when behaviour changes, and reference the IDs in test names, e.g.
  `it("REQ-DORA-002: takes the median lead time over the week's deployments")`.
- Every metric is listed in `src/lib/catalog.ts` with the requirement that defines it.
- The radar's rules (`REQ-SCORE-…`, `REQ-MOB-…`) live in its `specs/`. Never re-define or
  recompute them here: use the labels its read API returns.

## Data

- Only public data from the repos in `scorecard.yaml` and the live radar. Never commit real
  company data.
- Snapshots in `data/snapshots/` hold raw facts per ISO week, not metrics (REQ-SNAP-002). A
  finished week is never rewritten without `--force`.
- A fact that could not be collected is "not collected", never zero. Estimates live in
  `scorecard.yaml` under `assumptions` with a `why` note (REQ-CFG-002).
- Collectors only read from GitHub and the radar. Their `fetch` is injectable, and tests use
  recorded fixtures, never the network.

## Stack

- TypeScript (strict, ES modules, run with `tsx`), Vitest, ESLint, `yaml`, `zod`. Node 22+.
- Pure logic (schemas, metrics, OKR scoring, report rendering) goes in `src/lib/` with no file,
  network or model access, and every exported function there gets unit tests, written first.
  Scripts in `scripts/` do the I/O and stay thin.
- Charts are inline SVG made by our own code. No chart library.
- No `any`. Validate all external input (YAML, JSON, API responses, CLI arguments) with zod at
  the boundary.

## Models and cost

- The AI summary (REQ-SUM) calls the Claude Code CLI (`claude -p`) with
  `CLAUDE_CODE_OAUTH_TOKEN`. Never use `ANTHROPIC_API_KEY` or any paid per-use API, and never
  pass `--bare` (it ignores the OAuth token).

## Commands

- `npm run lint` / `npm run typecheck` / `npm test` / `npm run validate`
- Run all of them before every commit. CI runs all of them. Never merge with CI red or running.

## Git workflow

- One milestone per branch (`milestone-N/<topic>`) and PR. Small Conventional Commits
  (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `ci:`). Keep the `Co-Authored-By: Claude` trailer.
- PR descriptions list the requirement IDs covered and how the change was verified.

## Where Claude should ask instead of guessing

- New dependencies beyond the stack above.
- Changing a metric's definition, an OKR target or an assumption's value.
- Anything that writes to GitHub or the radar, or needs a paid API.
- Anything that would put real company data in this repo. Everything here is public.
