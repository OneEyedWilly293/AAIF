import "server-only";
import { execFile } from "child_process";
import { existsSync, readdirSync } from "fs";
import os from "os";
import path from "path";
import type { ChatMessage } from "./llm";

/**
 * Local-only provider: runs the Claude Code CLI in print mode (`claude -p`) on this machine,
 * so model calls use the signed-in Claude subscription instead of an API key.
 * For a local proof of concept on your own machine; it is not a deployable backend.
 *
 * The call runs with no tools, no MCP servers, no slash commands and its own system prompt,
 * so an email can only influence the text that comes back, which the routing checks then verify.
 */

let cachedBin: string | null | undefined;

/** CLAUDE_CODE_BIN, then `claude` on PATH, then the usual install folders, then the newest VS Code / Cursor extension binary. */
export function findClaudeBinary(): string | null {
  if (cachedBin !== undefined) return cachedBin;
  const home = os.homedir();
  const candidates: string[] = [];
  if (process.env.CLAUDE_CODE_BIN) candidates.push(process.env.CLAUDE_CODE_BIN);
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) if (dir) candidates.push(path.join(dir, "claude"));
  candidates.push(path.join(home, ".local", "bin", "claude"), path.join(home, ".claude", "local", "claude"));
  for (const editor of [".vscode", ".cursor"]) {
    const extDir = path.join(home, editor, "extensions");
    let entries: string[] = [];
    try {
      entries = readdirSync(extDir).filter((d) => d.startsWith("anthropic.claude-code-"));
    } catch {
      /* editor not installed */
    }
    entries
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .forEach((d) => candidates.push(path.join(extDir, d, "resources", "native-binary", "claude")));
  }
  cachedBin = candidates.find((c) => existsSync(c)) ?? null;
  return cachedBin;
}

/** Send the messages to Claude Code and return the text of its reply. */
export function claudeCodeJson(messages: ChatMessage[]): Promise<string> {
  const bin = findClaudeBinary();
  if (!bin) return Promise.reject(new Error("No Claude Code binary found. Set CLAUDE_CODE_BIN in .env.local."));

  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const prompt = messages.filter((m) => m.role !== "system").map((m) => m.content).join("\n\n");

  const args = [
    "-p",
    "--output-format", "json",
    "--system-prompt", `${system}\n\nReply with one JSON object only, no other text.`,
    "--tools", "",
    "--strict-mcp-config",
    "--setting-sources", "",
    "--disable-slash-commands",
    "--no-session-persistence",
    "--effort", process.env.CLAUDE_CODE_EFFORT || "medium",
  ];
  if (process.env.CLAUDE_CODE_MODEL) args.push("--model", process.env.CLAUDE_CODE_MODEL);

  // Use the subscription login: an API key in .env.local would otherwise take precedence.
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.CLAUDECODE;

  return new Promise((resolve, reject) => {
    const child = execFile(
      bin,
      args,
      { cwd: os.tmpdir(), env, timeout: 180_000, maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        let out: { result?: string; is_error?: boolean } | undefined;
        try {
          out = JSON.parse(stdout);
        } catch {
          /* fall through to the error below */
        }
        if (out && !out.is_error && typeof out.result === "string") return resolve(out.result);
        const detail = (out?.result || stderr || error?.message || "no output").toString().trim().slice(0, 300);
        reject(new Error(`Claude Code call failed: ${detail}`));
      },
    );
    // The email goes in through stdin, so it never appears in the process list.
    child.stdin?.end(prompt);
  });
}
