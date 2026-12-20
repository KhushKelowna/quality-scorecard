/** Collects one week's snapshot from every source (REQ-SNAP-002, REQ-SNAP-005, REQ-SNAP-006). */
import { repoWithRole, type Config } from "../lib/config.ts";
import type { RadarFacts, Snapshot } from "../lib/snapshot.ts";
import { weekEnd, weekOf, weekStart } from "../lib/week.ts";
import { collectAutomation, collectEvals, collectRepo, GitHub } from "./github.ts";
import type { Fetch } from "./http.ts";
import { collectRadar } from "./radar.ts";

export interface CollectDeps {
  fetch: Fetch;
  token?: string;
  now: Date;
}

export async function collectWeek(
  deps: CollectDeps,
  config: Config,
  week: string,
  previous?: Snapshot,
  gh = new GitHub(deps.fetch, deps.token),
): Promise<Snapshot> {
  const start = weekStart(week);
  const partial = weekOf(deps.now) === week;
  const end = partial ? deps.now : weekEnd(week);

  const repos = [];
  for (const repo of config.repos) repos.push(await collectRepo(gh, repo, start, end));

  let radar: RadarFacts;
  if (partial) radar = await collectRadar(deps.fetch, config.radar.baseUrl, config.radar.projects, deps.now);
  else if (previous?.radar.collected) radar = previous.radar;
  else radar = { collected: false, reason: "the radar only serves its current state, and this week has ended" };

  return {
    week,
    collectedAt: deps.now.toISOString(),
    partial,
    repos,
    radar,
    automation: await collectAutomation(gh, repoWithRole(config, "automation"), end),
    evals: await collectEvals(gh, repoWithRole(config, "evals"), end),
  };
}
