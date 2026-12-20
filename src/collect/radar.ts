/** Reads the radar's current tests from its public read API (REQ-SNAP-006, REQ-MOB-006). Read-only. */
import { z } from "zod";
import type { RadarFacts } from "../lib/snapshot.ts";
import { HttpError, reasonOf, type Fetch } from "./http.ts";

const testsResponse = z.object({
  tests: z.array(z.object({ testId: z.string(), score: z.number().nullable(), label: z.string().nullable() })),
});

export async function collectRadar(fetch: Fetch, baseUrl: string, projects: readonly string[], now: Date): Promise<RadarFacts> {
  try {
    const tests: Extract<RadarFacts, { collected: true }>["tests"] = [];
    for (const project of projects) {
      const url = `${baseUrl.replace(/\/$/, "")}/api/projects/${encodeURIComponent(project)}/tests`;
      const response = await fetch(url, { headers: { accept: "application/json" } });
      if (!response.ok) throw new HttpError(url, response.status);
      const body = testsResponse.parse(JSON.parse(await response.text()));
      tests.push(...body.tests.map((t) => ({ project, testId: t.testId, score: t.score, label: t.label })));
    }
    return { collected: true, readAt: now.toISOString(), tests };
  } catch (error) {
    return { collected: false, reason: reasonOf(error) };
  }
}
