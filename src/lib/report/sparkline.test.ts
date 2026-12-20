import { describe, expect, it } from "vitest";
import { sparkline } from "./sparkline.ts";

describe("sparkline", () => {
  it("draws nothing until two weeks have a value", () => {
    expect(sparkline([{ week: "2026-W51", value: null, label: "–" }], "Flaky rate")).toBe("");
    expect(sparkline([{ week: "2026-W51", value: 3, label: "3" }], "Deployments")).toBe("");
  });

  it("REQ-RPT-001: marks the latest week and gives every point a tooltip with its week", () => {
    const svg = sparkline(
      [
        { week: "2026-W51", value: 1, label: "1" },
        { week: "2026-W52", value: 3, label: "3" },
      ],
      "Deployments",
    );
    expect(svg).toContain('class="now"');
    expect(svg).toContain("<title>2026-W51: 1</title>");
    expect(svg).toContain('aria-label="Deployments, weekly trend"');
  });

  it("breaks the line at a week with no value instead of bridging it", () => {
    const svg = sparkline(
      [
        { week: "a", value: 1, label: "1" },
        { week: "b", value: 2, label: "2" },
        { week: "c", value: null, label: "–" },
        { week: "d", value: 3, label: "3" },
        { week: "e", value: 4, label: "4" },
      ],
      "x",
    );
    expect(svg.match(/<polyline/g)).toHaveLength(2);
  });
});
