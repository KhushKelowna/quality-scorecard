/**
 * Writes the week's executive summary with Claude (REQ-SUM-001 to REQ-SUM-003).
 * `npm run summarize -- [--week 2026-W51]`. Needs CLAUDE_CODE_OAUTH_TOKEN; skips without it.
 */
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { checkModelEnv, claudeArgs, parseClaudeOutput } from "../src/lib/summary/claude-cli.ts";
import { summaryProblem, SYSTEM_PROMPT, type StoredSummary } from "../src/lib/summary/summary.ts";
import { loadWeek, SUMMARY_DIR } from "./report-model.ts";

const MODEL = process.env.SUMMARY_MODEL ?? "sonnet";
const TIMEOUT_MS = 180_000;

function run(args: string[], prompt: string, cwd: string): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.CLAUDE_BIN ?? "claude", args, { cwd, env: process.env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), TIMEOUT_MS);
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", () => {
      clearTimeout(timer);
      resolve({ stdout, stderr });
    });
    child.stdin.end(prompt);
  });
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { week: { type: "string" } } });
  const env = checkModelEnv(process.env);
  if (!env.ok) {
    if (process.env.ANTHROPIC_API_KEY) throw new Error(env.message);
    console.log(`Skipped: ${env.message}`);
    return;
  }

  const model = await loadWeek(values.week, new Date());
  const prompt = `Here are this week's facts. Write the summary.\n\n${model.facts}`;
  // An empty folder, so no CLAUDE.md or project settings reach the model.
  const cwd = await mkdtemp(join(tmpdir(), "scorecard-summary-"));
  let result;
  try {
    const { stdout, stderr } = await run(claudeArgs({ model: MODEL, systemPrompt: SYSTEM_PROMPT }), prompt, cwd);
    result = parseClaudeOutput(stdout);
    if (!result.ok) throw new Error(`${result.message}${stderr ? ` (stderr: ${stderr.trim().slice(0, 300)})` : ""}`);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }

  const problem = summaryProblem(result.text, model.facts);
  if (problem !== null) {
    console.error(`${model.week}: ${problem}\n\n${result.text}`);
    process.exitCode = 1;
    return;
  }
  const stored: StoredSummary = { week: model.week, createdAt: new Date().toISOString(), modelUsed: result.modelUsed, facts: model.facts, text: result.text };
  await mkdir(SUMMARY_DIR, { recursive: true });
  await writeFile(`${SUMMARY_DIR}/${model.week}.json`, `${JSON.stringify(stored, null, 2)}\n`);
  console.log(`${model.week}: summary written by ${result.modelUsed ?? MODEL}\n\n${result.text}`);
}

await main();
