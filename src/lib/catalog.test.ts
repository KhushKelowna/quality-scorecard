import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { METRICS, metricIds } from "./catalog.ts";

const requirements = readFileSync(new URL("../../docs/requirements.md", import.meta.url), "utf8");
const defined = new Set([...requirements.matchAll(/\*\*(REQ-[A-Z]+-\d{3}):\*\*/g)].map((m) => m[1]));

describe("metric catalogue", () => {
  it("REQ-CI-002: every metric names a requirement that exists in docs/requirements.md", () => {
    for (const metric of METRICS) {
      expect(defined, `${metric.id} names ${metric.requirement}`).toContain(metric.requirement);
    }
  });

  it("gives every metric a unique kebab-case id", () => {
    const ids = metricIds();
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("covers the four DORA metrics", () => {
    expect(metricIds()).toEqual(
      expect.arrayContaining(["deployments", "lead-time-hours", "change-failure-rate", "time-to-restore-hours"]),
    );
  });
});
