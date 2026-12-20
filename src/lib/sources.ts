/** Pure parsing of what the collectors read from other repos (REQ-SNAP-002, REQ-SNAP-007, REQ-QM-004). */
import { z } from "zod";
import { formatIssues } from "./problems.ts";
import { ciConclusion, type CiConclusion } from "./snapshot.ts";

const TITLE = /\btest\(\s*["'`](TC-[A-Z]+-\d{3}):/g;

/** Case IDs that start a `test("TC-…: …"` title, in the order they appear. */
export function extractAutomatedCaseIds(source: string): string[] {
  return [...source.matchAll(TITLE)].map((m) => m[1] ?? "").filter((id) => id !== "");
}

const caseFile = z.object({
  cases: z.array(z.object({ id: z.string().regex(/^TC-[A-Z]+-\d{3}$/), priority: z.string().regex(/^P\d$/) })),
});

export function parseCaseFile(raw: unknown): { cases: { id: string; priority: string }[] } | { problem: string } {
  const parsed = caseFile.safeParse(raw);
  if (!parsed.success) return { problem: formatIssues(parsed.error).join("; ") };
  return { cases: parsed.data.cases.map(({ id, priority }) => ({ id, priority })) };
}

const evalFiles = z.object({
  retrieval: z.object({ hitAt5: z.number() }),
  answers: z.object({ passRate: z.number() }),
  agent: z.object({ passRate: z.number() }),
  designer: z.object({ coverage: z.number() }),
  judge: z.object({ passKappa: z.number() }),
});

export interface EvalValues {
  retrievalHitAt5: number;
  answerPassRate: number;
  agentPassRate: number;
  designerCoverage: number;
  judgeKappa: number;
}

/** Picks the recorded values from qa-ai-evals' baselines, never recomputing them (REQ-QM-004). */
export function evalFactsFrom(files: Record<string, unknown>): { facts: EvalValues } | { problem: string } {
  const parsed = evalFiles.safeParse(files);
  if (!parsed.success) return { problem: formatIssues(parsed.error).join("; ") };
  const f = parsed.data;
  return {
    facts: {
      retrievalHitAt5: f.retrieval.hitAt5,
      answerPassRate: f.answers.passRate,
      agentPassRate: f.agent.passRate,
      designerCoverage: f.designer.coverage,
      judgeKappa: f.judge.passKappa,
    },
  };
}

/** The earliest of some ISO times, or null when there are none. */
export function earliest(times: readonly string[]): string | null {
  let best: string | null = null;
  for (const t of times) {
    if (best === null || Date.parse(t) < Date.parse(best)) best = t;
  }
  return best;
}

/** A workflow run's result as stored in a snapshot. */
export function ciConclusionOf(run: { status: string; conclusion: string | null }): CiConclusion {
  if (run.status !== "completed") return "pending";
  const parsed = ciConclusion.safeParse(run.conclusion);
  return parsed.success ? parsed.data : "none";
}
