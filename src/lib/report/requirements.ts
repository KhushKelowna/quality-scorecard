/** Pulls each requirement's text out of docs/requirements.md, for the definitions page (REQ-RPT-002). */
export function extractRequirements(markdown: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = markdown.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const match = /^- \*\*(REQ-[A-Z]+-\d{3}):\*\*\s*(.*)$/.exec(lines[i] ?? "");
    if (!match?.[1]) continue;
    const parts = [match[2] ?? ""];
    while (i + 1 < lines.length && /^ {2}\S/.test(lines[i + 1] ?? "")) parts.push((lines[++i] ?? "").trim());
    result[match[1]] = parts.join(" ").trim();
  }
  return result;
}
