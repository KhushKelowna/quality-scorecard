import { describe, expect, it } from "vitest";
import { parseQuarter, parseWeek, quarterElapsed, weekEnd, weekOf, weekStart, weeksBetween } from "./week.ts";

describe("weeks", () => {
  it("finds the ISO week of a date", () => {
    expect(weekOf(new Date("2026-12-17T12:00:00Z"))).toBe("2026-W51");
    expect(weekOf(new Date("2026-12-14T00:00:00Z"))).toBe("2026-W51");
    expect(weekOf(new Date("2026-12-13T23:59:59Z"))).toBe("2026-W50");
  });

  it("puts the days around new year in the right ISO year", () => {
    // 2026 starts on a Thursday, so it has 53 weeks and 2027-01-03 is still in 2026-W53.
    expect(weekOf(new Date("2027-01-03T10:00:00Z"))).toBe("2026-W53");
    expect(weekOf(new Date("2027-01-04T00:00:00Z"))).toBe("2027-W01");
    expect(weekOf(new Date("2025-12-29T00:00:00Z"))).toBe("2026-W01");
  });

  it("starts a week on Monday 00:00 UTC and ends it 7 days later", () => {
    expect(weekStart("2026-W51").toISOString()).toBe("2026-12-14T00:00:00.000Z");
    expect(weekEnd("2026-W51").toISOString()).toBe("2026-12-21T00:00:00.000Z");
    expect(weekStart("2027-W01").toISOString()).toBe("2027-01-04T00:00:00.000Z");
  });

  it("rejects weeks that do not exist", () => {
    expect(parseWeek("2026-W53")).toEqual({ year: 2026, week: 53 });
    expect(parseWeek("2027-W53")).toBeNull();
    expect(parseWeek("2026-W00")).toBeNull();
    expect(parseWeek("2026-51")).toBeNull();
    expect(() => weekStart("2027-W53")).toThrow(/not an ISO week/);
  });

  it("lists the weeks between two weeks, both included", () => {
    expect(weeksBetween("2026-W52", "2027-W02")).toEqual(["2026-W52", "2026-W53", "2027-W01", "2027-W02"]);
    expect(weeksBetween("2026-W51", "2026-W51")).toEqual(["2026-W51"]);
    expect(weeksBetween("2027-W02", "2026-W51")).toEqual([]);
  });
});

describe("quarters", () => {
  it("parses a quarter into its calendar months in UTC", () => {
    const q = parseQuarter("2027-Q1");
    expect(q?.start.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(q?.end.toISOString()).toBe("2027-04-01T00:00:00.000Z");
    expect(parseQuarter("2027-Q4")?.end.toISOString()).toBe("2028-01-01T00:00:00.000Z");
    expect(parseQuarter("2027-Q5")).toBeNull();
  });

  it("REQ-OKR-005: measures how much of the quarter has passed, between 0 and 1", () => {
    expect(quarterElapsed("2027-Q1", new Date("2026-12-20T00:00:00Z"))).toBe(0);
    expect(quarterElapsed("2027-Q1", new Date("2027-01-01T00:00:00Z"))).toBe(0);
    expect(quarterElapsed("2027-Q1", new Date("2027-02-15T00:00:00Z"))).toBeCloseTo(45 / 90);
    expect(quarterElapsed("2027-Q1", new Date("2027-05-01T00:00:00Z"))).toBe(1);
  });
});
