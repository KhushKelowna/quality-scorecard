import { describe, expect, it } from "vitest";
import { checkConfig, repoWithRole } from "./config.ts";

function valid(): Record<string, unknown> {
  return {
    firstWeek: "2026-W51",
    radar: { baseUrl: "https://radar.example", projects: ["demo-app"] },
    repos: [
      { owner: "acme", name: "app", role: "app" },
      { owner: "acme", name: "e2e", role: "automation" },
      { owner: "acme", name: "cases", role: "test-design" },
      { owner: "acme", name: "evals", role: "evals" },
      { owner: "acme", name: "mcp", role: "tooling" },
    ],
    assumptions: {
      manualMinutesPerCase: { value: 6, why: "Synthetic estimate" },
      upkeepMinutesPerChange: { value: 60, why: "Synthetic estimate" },
    },
  };
}

describe("checkConfig", () => {
  it("REQ-CFG-001: accepts a complete config", () => {
    const { config, problems } = checkConfig(valid());
    expect(problems).toEqual([]);
    expect(config?.repos).toHaveLength(5);
  });

  it("REQ-CFG-001: names the path of each problem", () => {
    const raw = valid();
    raw.radar = { baseUrl: "https://radar.example", projects: [] };
    const { problems } = checkConfig(raw);
    expect(problems).toEqual([expect.stringMatching(/^radar\.projects: /)]);
  });

  it("REQ-CFG-002: requires a why note for every assumption", () => {
    const raw = valid();
    raw.assumptions = { manualMinutesPerCase: { value: 6 }, upkeepMinutesPerChange: { value: 60, why: "x" } };
    expect(checkConfig(raw).problems).toEqual([expect.stringMatching(/^assumptions\.manualMinutesPerCase\.why: /)]);
  });

  it("REQ-CFG-002: rejects a negative or zero assumption", () => {
    const raw = valid();
    raw.assumptions = { manualMinutesPerCase: { value: 0, why: "x" }, upkeepMinutesPerChange: { value: 60, why: "x" } };
    expect(checkConfig(raw).problems).toEqual([expect.stringMatching(/^assumptions\.manualMinutesPerCase\.value: /)]);
  });

  it("REQ-CFG-003: rejects a week that does not exist and a radar URL that is not https", () => {
    const raw = valid();
    raw.firstWeek = "2027-W53";
    raw.radar = { baseUrl: "http://radar.example", projects: ["demo-app"] };
    const { problems } = checkConfig(raw);
    expect(problems).toEqual(
      expect.arrayContaining([expect.stringMatching(/^firstWeek: /), expect.stringMatching(/^radar\.baseUrl: /)]),
    );
  });

  it("REQ-CFG-003: rejects a repo listed twice", () => {
    const raw = valid();
    (raw.repos as unknown[]).push({ owner: "acme", name: "mcp", role: "tooling" });
    expect(checkConfig(raw).problems).toEqual(["repos: acme/mcp is listed twice"]);
  });

  it("REQ-CFG-003: needs exactly one repo for each of app, automation, test-design and evals", () => {
    const raw = valid();
    raw.repos = [
      { owner: "acme", name: "app", role: "app" },
      { owner: "acme", name: "app2", role: "app" },
      { owner: "acme", name: "e2e", role: "automation" },
      { owner: "acme", name: "evals", role: "evals" },
    ];
    expect(checkConfig(raw).problems).toEqual([
      'repos: role "app" needs exactly one repo, found 2',
      'repos: role "test-design" needs exactly one repo, found 0',
    ]);
  });

  it("REQ-CFG-001: defaults each repo's CI workflow to ci.yml and accepts another file", () => {
    const raw = valid();
    (raw.repos as Record<string, unknown>[])[4] = { owner: "acme", name: "mcp", role: "tooling", ciWorkflow: "build.yaml" };
    const { config } = checkConfig(raw);
    expect(config?.repos[0]?.ciWorkflow).toBe("ci.yml");
    expect(config?.repos[4]?.ciWorkflow).toBe("build.yaml");
    (raw.repos as Record<string, unknown>[])[4] = { owner: "acme", name: "mcp", role: "tooling", ciWorkflow: "../x" };
    expect(checkConfig(raw).problems).toEqual([expect.stringMatching(/^repos\.4\.ciWorkflow: /)]);
  });

  it("reports a file that is not an object", () => {
    expect(checkConfig("nope").problems).toEqual([expect.stringMatching(/^\(root\): /)]);
  });
});

describe("repoWithRole", () => {
  it("REQ-CFG-003: finds the one repo with a role", () => {
    const { config } = checkConfig(valid());
    if (!config) throw new Error("expected a valid config");
    expect(repoWithRole(config, "automation")).toEqual({ owner: "acme", name: "e2e", role: "automation", ciWorkflow: "ci.yml" });
  });
});
