import { describe, expect, it } from "vitest";
import { formatValue } from "./format.ts";

describe("formatValue", () => {
  it("formats each unit the way the report shows it", () => {
    expect(formatValue("ratio", 0.3231)).toBe("32.3%");
    expect(formatValue("ratio", 1)).toBe("100%");
    expect(formatValue("hours", 8)).toBe("8.0 h");
    expect(formatValue("hours", 30.26)).toBe("30.3 h");
    expect(formatValue("count", 53)).toBe("53");
    expect(formatValue("score", 0.26)).toBe("0.26");
  });

  it("REQ-QM-006: shows a missing value as a dash, never as 0", () => {
    expect(formatValue("ratio", null)).toBe("–");
  });
});
