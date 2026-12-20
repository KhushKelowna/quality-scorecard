import { describe, expect, it } from "vitest";
import { extractRequirements } from "./requirements.ts";

describe("extractRequirements", () => {
  it("REQ-RPT-002: joins each requirement's wrapped lines and stops at the next item", () => {
    const md = [
      "## DORA",
      "",
      "- **REQ-DORA-001:** A **deployment** is a pull request merged",
      "  into a repo's default branch.",
      "- **REQ-DORA-002:** **Lead time** is short.",
      "",
      "Some prose.",
    ].join("\n");
    expect(extractRequirements(md)).toEqual({
      "REQ-DORA-001": "A **deployment** is a pull request merged into a repo's default branch.",
      "REQ-DORA-002": "**Lead time** is short.",
    });
  });
});
