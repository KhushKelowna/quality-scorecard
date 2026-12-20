/** The scorecard's configuration, `scorecard.yaml` (REQ-CFG-001 to REQ-CFG-003). */
import { z } from "zod";
import { formatIssues } from "./problems.ts";
import { parseWeek } from "./week.ts";

export const SINGLE_ROLES = ["app", "automation", "test-design", "evals"] as const;
export const ROLES = [...SINGLE_ROLES, "tooling"] as const;
export type Role = (typeof ROLES)[number];

const name = z.string().regex(/^[A-Za-z0-9_.-]+$/, "use letters, digits, '.', '_' or '-'");

const assumption = z.object({
  value: z.number().positive(),
  why: z.string().trim().min(1, "say where this number comes from"),
});

const configSchema = z.object({
  firstWeek: z.string().refine((w) => parseWeek(w) !== null, "must be an existing ISO week such as 2026-W51"),
  radar: z.object({
    baseUrl: z.url({ protocol: /^https$/, error: "must be an https URL" }),
    projects: z.array(name).min(1, "list at least one radar project"),
  }),
  repos: z
    .array(
      z.object({
        owner: name,
        name,
        role: z.enum(ROLES),
        ciWorkflow: z.string().regex(/^[\w.-]+\.ya?ml$/, "name a workflow file such as ci.yml").default("ci.yml"),
      }),
    )
    .min(1),
  assumptions: z.object({
    manualMinutesPerCase: assumption,
    upkeepMinutesPerChange: assumption,
  }),
});

export type Config = z.infer<typeof configSchema>;
export type Repo = Config["repos"][number];

export function checkConfig(raw: unknown): { config?: Config; problems: string[] } {
  const parsed = configSchema.safeParse(raw);
  if (!parsed.success) return { problems: formatIssues(parsed.error) };
  const config = parsed.data;
  const problems: string[] = [];

  const seen = new Set<string>();
  for (const repo of config.repos) {
    const key = `${repo.owner}/${repo.name}`;
    if (seen.has(key)) problems.push(`repos: ${key} is listed twice`);
    seen.add(key);
  }
  for (const role of SINGLE_ROLES) {
    const count = config.repos.filter((r) => r.role === role).length;
    if (count !== 1) problems.push(`repos: role "${role}" needs exactly one repo, found ${count}`);
  }
  return problems.length > 0 ? { problems } : { config, problems };
}

/** The one repo with a role that needs exactly one (checked by checkConfig). */
export function repoWithRole(config: Config, role: (typeof SINGLE_ROLES)[number]): Repo {
  const repo = config.repos.find((r) => r.role === role);
  if (!repo) throw new Error(`no repo has the role "${role}"`);
  return repo;
}
