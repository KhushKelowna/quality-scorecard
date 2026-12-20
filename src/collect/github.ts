/** Reads one repo's facts from the GitHub REST API. Read-only (REQ-SNAP-003). */
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import type { Repo } from "../lib/config.ts";
import type { AutomationFacts, CiConclusion, EvalFacts, RepoFacts } from "../lib/snapshot.ts";
import { ciConclusionOf, earliest, evalFactsFrom, extractAutomatedCaseIds, parseCaseFile } from "../lib/sources.ts";
import { HttpError, reasonOf, type Fetch } from "./http.ts";

const PAGE = 100;

export class GitHub {
  private readonly cache = new Map<string, Promise<string | null>>();

  constructor(
    private readonly fetch: Fetch,
    private readonly token?: string,
    private readonly api = "https://api.github.com",
  ) {}

  /** GET a path. Returns null on 404, throws on any other error. Responses are cached per run. */
  private get(path: string, accept = "application/vnd.github+json"): Promise<string | null> {
    const key = `${accept} ${path}`;
    let cached = this.cache.get(key);
    if (!cached) {
      cached = this.load(path, accept);
      this.cache.set(key, cached);
    }
    return cached;
  }

  private async load(path: string, accept: string): Promise<string | null> {
    const url = `${this.api}${path}`;
    const headers: Record<string, string> = { accept, "x-github-api-version": "2022-11-28" };
    if (this.token) headers.authorization = `Bearer ${this.token}`;
    const response = await this.fetch(url, { headers });
    if (response.status === 404) return null;
    if (!response.ok) throw new HttpError(url, response.status);
    return response.text();
  }

  async json<T>(path: string, schema: z.ZodType<T>): Promise<T | null> {
    const text = await this.get(path);
    return text === null ? null : schema.parse(JSON.parse(text));
  }

  /** Every page of a list endpoint. `pick` finds the list in a page. Null when the first page is a 404. */
  async all<T>(path: string, schema: z.ZodType<T[]>, pick: (page: unknown) => unknown = (p) => p): Promise<T[] | null> {
    const items: T[] = [];
    const join = path.includes("?") ? "&" : "?";
    for (let page = 1; ; page++) {
      const text = await this.get(`${path}${join}per_page=${PAGE}&page=${page}`);
      if (text === null) return page === 1 ? null : items;
      const list = schema.parse(pick(JSON.parse(text)));
      items.push(...list);
      if (list.length < PAGE) return items;
    }
  }

  /** A file's text at a commit, or null when it does not exist. */
  raw(repo: Repo, path: string, ref: string): Promise<string | null> {
    return this.get(`/repos/${repo.owner}/${repo.name}/contents/${path}?ref=${ref}`, "application/vnd.github.raw+json");
  }
}

const repoInfo = z.object({ default_branch: z.string() });

const pullSchema = z.object({
  number: z.number(),
  title: z.string(),
  created_at: z.string(),
  merged_at: z.string().nullable(),
  merge_commit_sha: z.string().nullable(),
});

const commitSchema = z.object({
  sha: z.string(),
  commit: z.object({ author: z.object({ date: z.string() }).nullable(), committer: z.object({ date: z.string() }).nullable() }),
});

const runSchema = z.object({
  id: z.number(),
  head_sha: z.string(),
  status: z.string(),
  conclusion: z.string().nullable(),
  run_started_at: z.string().optional(),
  created_at: z.string(),
  updated_at: z.string(),
});
const runsPage = (page: unknown): unknown => (page as { workflow_runs?: unknown }).workflow_runs;

const issueSchema = z.object({
  number: z.number(),
  created_at: z.string(),
  closed_at: z.string().nullable(),
  pull_request: z.unknown().optional(),
});

export async function defaultBranch(gh: GitHub, repo: Repo): Promise<string> {
  const info = await gh.json(`/repos/${repo.owner}/${repo.name}`, repoInfo);
  if (!info) throw new Error(`${repo.owner}/${repo.name} was not found`);
  return info.default_branch;
}

/** The last commit on the default branch before `until`, or null if there is none. */
export async function commitAt(gh: GitHub, repo: Repo, until: Date): Promise<string | null> {
  const branch = await defaultBranch(gh, repo);
  const commits = await gh.json(
    `/repos/${repo.owner}/${repo.name}/commits?sha=${branch}&until=${until.toISOString()}&per_page=1`,
    z.array(commitSchema),
  );
  return commits?.[0]?.sha ?? null;
}

function within(time: string | null, start: Date, end: Date): time is string {
  if (time === null) return false;
  const t = Date.parse(time);
  return t >= start.getTime() && t < end.getTime();
}

async function mergeCi(gh: GitHub, repo: Repo, branch: string, sha: string): Promise<CiConclusion> {
  const runs = await gh.json(
    `/repos/${repo.owner}/${repo.name}/actions/workflows/${repo.ciWorkflow}/runs?head_sha=${sha}&branch=${branch}&event=push&per_page=1`,
    z.object({ workflow_runs: z.array(runSchema) }),
  );
  const run = runs?.workflow_runs[0];
  return run ? ciConclusionOf(run) : "none";
}

async function pullRequests(gh: GitHub, repo: Repo, branch: string, start: Date, end: Date): Promise<RepoFacts["pullRequests"]> {
  const base = `/repos/${repo.owner}/${repo.name}`;
  const pulls = await gh.all(`${base}/pulls?state=closed&base=${branch}&sort=created&direction=asc`, z.array(pullSchema));
  if (!pulls) throw new Error("pull requests not found");
  const items: Extract<RepoFacts["pullRequests"], { collected: true }>["items"] = [];
  for (const pr of pulls) {
    if (!within(pr.merged_at, start, end) || !pr.merge_commit_sha) continue;
    const commits = (await gh.all(`${base}/pulls/${pr.number}/commits`, z.array(commitSchema))) ?? [];
    const first = earliest(commits.flatMap((c) => c.commit.author?.date ?? c.commit.committer?.date ?? []));
    items.push({
      number: pr.number,
      title: pr.title,
      createdAt: pr.created_at,
      mergedAt: pr.merged_at,
      firstCommitAt: first ?? pr.created_at,
      mergeCommitSha: pr.merge_commit_sha,
      mergeCi: await mergeCi(gh, repo, branch, pr.merge_commit_sha),
    });
  }
  return { collected: true, items };
}

async function ciRuns(gh: GitHub, repo: Repo, branch: string, start: Date, end: Date): Promise<RepoFacts["ciRuns"]> {
  const range = `${start.toISOString()}..${new Date(end.getTime() - 1000).toISOString()}`;
  const runs = await gh.all(
    `/repos/${repo.owner}/${repo.name}/actions/workflows/${repo.ciWorkflow}/runs?branch=${branch}&event=push&created=${range}`,
    z.array(runSchema),
    runsPage,
  );
  if (!runs) return { collected: false, reason: `workflow ${repo.ciWorkflow} not found` };
  const items = runs
    .map((r) => ({
      id: r.id,
      headSha: r.head_sha,
      conclusion: ciConclusionOf(r),
      startedAt: r.run_started_at ?? r.created_at,
      updatedAt: r.updated_at,
    }))
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  return { collected: true, workflow: repo.ciWorkflow, items };
}

async function escapedDefects(gh: GitHub, repo: Repo): Promise<RepoFacts["escapedDefects"]> {
  const base = `/repos/${repo.owner}/${repo.name}`;
  const label = await gh.json(`${base}/labels/escaped-defect`, z.object({ name: z.string() }));
  if (!label) return { tracked: false };
  const issues = (await gh.all(`${base}/issues?labels=escaped-defect&state=all`, z.array(issueSchema))) ?? [];
  return {
    tracked: true,
    issues: issues
      .filter((i) => i.pull_request === undefined)
      .map((i) => ({ number: i.number, createdAt: i.created_at, closedAt: i.closed_at })),
  };
}

async function attempt<T extends { collected: boolean }>(work: () => Promise<T>): Promise<T | { collected: false; reason: string }> {
  try {
    return await work();
  } catch (error) {
    return { collected: false, reason: reasonOf(error) };
  }
}

/** One repo's pull requests, CI runs and escaped defects for the week [start, end) (REQ-SNAP-002). */
export async function collectRepo(gh: GitHub, repo: Repo, start: Date, end: Date): Promise<RepoFacts> {
  const branch = await defaultBranch(gh, repo);
  return {
    owner: repo.owner,
    name: repo.name,
    role: repo.role,
    pullRequests: await attempt(() => pullRequests(gh, repo, branch, start, end)),
    ciRuns: await attempt(() => ciRuns(gh, repo, branch, start, end)),
    escapedDefects: await escapedDefects(gh, repo),
  };
}

const treeSchema = z.object({ tree: z.array(z.object({ path: z.string(), type: z.string() })) });

/** Designed and automated test cases at the last commit before `until` (REQ-SNAP-007). */
export async function collectAutomation(gh: GitHub, repo: Repo, until: Date): Promise<AutomationFacts> {
  return attempt(async () => {
    const commit = await commitAt(gh, repo, until);
    if (!commit) return { collected: false as const, reason: "no commit before the end of the week" };
    const tree = await gh.json(`/repos/${repo.owner}/${repo.name}/git/trees/${commit}?recursive=1`, treeSchema);
    const files = (tree?.tree ?? []).filter((e) => e.type === "blob").map((e) => e.path);
    const caseFiles = files.filter((p) => /^cases\/[^/]+\.ya?ml$/.test(p));
    if (caseFiles.length === 0) return { collected: false as const, reason: "no cases/*.yaml at the commit" };

    const designed: { id: string; priority: string }[] = [];
    for (const path of caseFiles) {
      const parsed = parseCaseFile(parseYaml((await gh.raw(repo, path, commit)) ?? ""));
      if ("problem" in parsed) return { collected: false as const, reason: `${path}: ${parsed.problem}` };
      designed.push(...parsed.cases);
    }
    const titled = new Set<string>();
    for (const path of files.filter((p) => /^tests\/.+\.spec\.ts$/.test(p))) {
      for (const id of extractAutomatedCaseIds((await gh.raw(repo, path, commit)) ?? "")) titled.add(id);
    }
    const automated = designed.map((c) => c.id).filter((id) => titled.has(id));
    return { collected: true as const, commit, designed, automated: [...new Set(automated)].sort() };
  });
}

const BASELINES = {
  retrieval: "baselines/retrieval.json",
  answers: "baselines/answers.json",
  agent: "baselines/agent.json",
  designer: "baselines/designer.json",
  judge: "baselines/judge-agreement.json",
} as const;

/** The evals repo's committed baselines at the last commit before `until` (REQ-QM-004). */
export async function collectEvals(gh: GitHub, repo: Repo, until: Date): Promise<EvalFacts> {
  return attempt(async () => {
    const commit = await commitAt(gh, repo, until);
    if (!commit) return { collected: false as const, reason: "no commit before the end of the week" };
    const files: Record<string, unknown> = {};
    for (const [key, path] of Object.entries(BASELINES)) {
      const text = await gh.raw(repo, path, commit);
      if (text === null) return { collected: false as const, reason: `no ${path} at the commit` };
      files[key] = JSON.parse(text);
    }
    const result = evalFactsFrom(files);
    if ("problem" in result) return { collected: false as const, reason: result.problem };
    return { collected: true as const, commit, ...result.facts };
  });
}
