/** OKRs in `okrs.yaml` (REQ-OKR-001, REQ-OKR-002). Scoring comes in milestone 4. */
import { z } from "zod";
import { formatIssues } from "./problems.ts";
import { parseQuarter } from "./week.ts";

const common = {
  id: z.string().regex(/^KR\d+\.\d+$/, "use KR<objective>.<n>, such as KR1.2"),
  title: z.string().trim().min(1),
  metric: z.string(),
  target: z.number(),
};

const keyResult = z.discriminatedUnion("kind", [
  z.object({ ...common, kind: z.literal("move"), baseline: z.number() }),
  z.object({ ...common, kind: z.literal("hold"), direction: z.enum(["atLeast", "atMost"]) }),
]);

const okrsSchema = z.object({
  quarter: z.string().refine((q) => parseQuarter(q) !== null, "must be a quarter such as 2027-Q1"),
  objectives: z
    .array(
      z.object({
        id: z.string().regex(/^O\d+$/, "use O<n>, such as O1"),
        title: z.string().trim().min(1),
        keyResults: z.array(keyResult),
      }),
    )
    .min(1),
});

export type Okrs = z.infer<typeof okrsSchema>;
export type KeyResult = z.infer<typeof keyResult>;

export function checkOkrs(raw: unknown, metricIds: readonly string[]): { okrs?: Okrs; problems: string[] } {
  const parsed = okrsSchema.safeParse(raw);
  if (!parsed.success) return { problems: formatIssues(parsed.error) };
  const okrs = parsed.data;
  const known = new Set(metricIds);
  const problems: string[] = [];
  const objectiveIds = new Set<string>();
  const keyResultIds = new Set<string>();

  for (const objective of okrs.objectives) {
    if (objectiveIds.has(objective.id)) problems.push(`${objective.id}: objective id used twice`);
    objectiveIds.add(objective.id);
    for (const kr of objective.keyResults) {
      if (keyResultIds.has(kr.id)) problems.push(`${kr.id}: key result id used twice`);
      keyResultIds.add(kr.id);
      if (!known.has(kr.metric)) problems.push(`${kr.id}: unknown metric "${kr.metric}"`);
      if (kr.kind === "move" && kr.baseline === kr.target) {
        problems.push(`${kr.id}: baseline and target are both ${kr.target}`);
      }
    }
  }
  return problems.length > 0 ? { problems } : { okrs, problems };
}
