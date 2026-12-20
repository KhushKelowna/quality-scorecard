import { describe, expect, it } from "vitest";
import { fakeFetch } from "../test/fake-fetch.ts";
import { collectRadar } from "./radar.ts";

const NOW = new Date("2026-12-20T22:00:00Z");
const BASE = "https://radar.example";

describe("collectRadar", () => {
  it("REQ-SNAP-006: stores each test's score and label exactly as the radar returns them", async () => {
    const fetch = fakeFetch({
      [`${BASE}/api/projects/app/tests`]: {
        generatedAt: NOW.toISOString(),
        tests: [
          { testId: "t1", suite: "s", name: "n", score: 0.12, label: "Flaky", countedResults: 9 },
          { testId: "t2", suite: "s", name: "n", score: null, label: null, countedResults: 2 },
        ],
      },
      [`${BASE}/api/projects/e2e/tests`]: { tests: [{ testId: "t3", score: 0, label: "Stable" }] },
    });
    expect(await collectRadar(fetch, `${BASE}/`, ["app", "e2e"], NOW)).toEqual({
      collected: true,
      readAt: "2026-12-20T22:00:00.000Z",
      tests: [
        { project: "app", testId: "t1", score: 0.12, label: "Flaky" },
        { project: "app", testId: "t2", score: null, label: null },
        { project: "e2e", testId: "t3", score: 0, label: "Stable" },
      ],
    });
  });

  it("REQ-SNAP-004: an unknown project makes the radar not collected, not empty", async () => {
    const result = await collectRadar(fakeFetch({}), BASE, ["gone"], NOW);
    expect(result).toEqual({ collected: false, reason: `GET ${BASE}/api/projects/gone/tests returned 404` });
  });
});
