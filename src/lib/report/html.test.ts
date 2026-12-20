import { describe, expect, it } from "vitest";
import { escapeHtml, inlineMarkdown } from "./html.ts";

describe("escapeHtml", () => {
  it("escapes the five HTML special characters", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;");
  });
});

describe("inlineMarkdown", () => {
  it("renders bold and code in escaped text only", () => {
    expect(inlineMarkdown(escapeHtml("**Lead time** uses `ci.yml` <b>"))).toBe("<strong>Lead time</strong> uses <code>ci.yml</code> &lt;b&gt;");
  });
});
