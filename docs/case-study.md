# How this scorecard reports quality to leadership

A test log tells an engineer what broke. A leader needs to know three things: are we shipping
faster, is quality holding, and are the quarter's goals on track. This repo is a working answer
to that for a small AI-first QA lab, and every number in it comes from public data.

## 1. Pick few metrics, and define each one in writing

The scorecard reports 16 metrics in four groups: delivery (the four DORA metrics), test signal
and escapes, automation, and AI quality. Each one has a requirement in
[`requirements.md`](requirements.md) that says exactly how it is calculated, and a test that
names that requirement. When someone asks "how did you get 32.3%?", the answer is one click
away on the report.

Some definitions are proxies, and the report says so. These repos have no production service,
so a merge with green CI stands in for a deployment (REQ-DORA-001). A proxy you state openly
is better than one a reader finds out about later.

## 2. Never show a zero you did not measure

The most common way a quality dashboard misleads is by showing 0 for "we don't know".
Here a missing fact is stored as "not collected" with the reason (REQ-SNAP-004), and a metric
with nothing to count has no value (REQ-QM-006):

- **Flaky rate** has no value in the first week. None of the 117 radar tests has a flaky score
  yet, because no commit ran twice. Showing "0% flaky" would have been false comfort. The report
  shows that 100% of tests are unscored, which is the real finding: the test signal can't be
  judged yet.
- **Escaped defects** shows "not tracked" because no repo has an `escaped-defect` label. That's
  a gap in the process, not good news.
- **Change failure rate** waits until 7 days after the week's last deployment, so a fix
  that lands later is still counted.

Small samples are marked "low sample" instead of being hidden (REQ-RPT-003).

## 3. Put the estimates next to the numbers that use them

Test ROI needs two numbers that nobody measured: the minutes to run a case by hand, and the
minutes each automation change costs. They live in [`scorecard.yaml`](../scorecard.yaml), each
with a note on where it comes from, and the report prints them beside the ROI tile. A leader can
disagree with an estimate. They can't disagree with one they never saw.

## 4. Compute OKR progress, never type it

Each key result in [`okrs.yaml`](../okrs.yaml) points at a metric. A "move" key result scores
how far the metric has come from baseline to target. A "hold" key result, such as "flaky
rate under 5%", scores the share of weeks it stayed on target. The status (on track, at risk,
off track) compares the score with how much of the quarter has passed. No one fills in a
spreadsheet the night before the review.

## 5. Let AI write the summary, and check every number it writes

The three-sentence summary at the top is written by Claude from a facts block that lists each
number exactly as the report shows it. A check then fails the build if the summary contains any
number that isn't in that block, such as a number the model worked out itself or a rounding it
made up (REQ-SUM-002). The summary is stored with the facts it was written from, so anyone can
audit it.

## What the first week showed (2026-W51)

| Finding | What a leader should take from it |
| --- | --- |
| 50 deployments, with a median lead time of about 6 minutes | Changes written with Claude Code merge within minutes. The slow ones (up to 12 hours) were waiting for a person to merge them, so human review is the delivery bottleneck. |
| 117 radar tests, none scored | The flaky detector needs re-runs on the same commit to see flakiness. Adding a nightly re-run would make the test-signal OKR measurable. |
| 42 of 130 designed cases automated (P1: 24%) | Coverage of the most important cases trails overall coverage. The next automation work should start with P1 cases. |
| LLM judge kappa 0.26 | The AI judge doesn't agree well enough with human labels to be trusted yet. That's a stated finding, not a hidden one. |
