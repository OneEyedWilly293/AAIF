import "server-only";
import { claudeCodeJson, findClaudeBinary } from "./claudeCode";
import type { ProviderMode } from "./types";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface Provider {
  mode: ProviderMode;
  model: string;
}

export function getProvider(): Provider {
  const forced = (process.env.LLM_PROVIDER || "").toLowerCase();
  const hasAzure = Boolean(process.env.AZURE_API_KEY && process.env.AZURE_ENDPOINT);
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY);
  if (forced === "demo") return { mode: "demo", model: "keyword heuristic" };
  if (forced === "claude-code") {
    if (!findClaudeBinary()) {
      throw new Error("LLM_PROVIDER=claude-code but no Claude Code binary was found. Set CLAUDE_CODE_BIN in .env.local.");
    }
    return { mode: "claude-code", model: process.env.CLAUDE_CODE_MODEL || "subscription default" };
  }
  if ((forced === "azure" || !forced) && hasAzure) return { mode: "azure", model: process.env.AZURE_DEPLOYMENT || "gpt-6-luna" };
  if ((forced === "openai" || !forced) && hasOpenAI) return { mode: "openai", model: process.env.OPENAI_MODEL || "gpt-6-luna" };
  if (forced && forced !== "azure" && forced !== "openai") {
    throw new Error(`Unknown LLM_PROVIDER=${forced}. Use azure, openai, claude-code or demo.`);
  }
  if (forced === "azure" || forced === "openai") {
    throw new Error(`LLM_PROVIDER=${forced} but its key is not set in .env.local.`);
  }
  return { mode: "demo", model: "keyword heuristic" };
}

function endpointFor(provider: Provider): { url: string; headers: Record<string, string> } {
  if (provider.mode === "azure") {
    const base = process.env.AZURE_ENDPOINT!.replace(/\/+$/, "");
    const version = process.env.AZURE_API_VERSION || "2025-03-01-preview";
    return {
      url: `${base}/openai/deployments/${encodeURIComponent(provider.model)}/chat/completions?api-version=${version}`,
      headers: { "api-key": process.env.AZURE_API_KEY! },
    };
  }
  const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  return { url: `${base}/chat/completions`, headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` } };
}

/** One chat completion that must return a JSON object. Temperature 0 as the blueprint asks. */
export async function chatJson<T = unknown>(provider: Provider, messages: ChatMessage[]): Promise<T> {
  if (provider.mode === "claude-code") return parseJsonObject<T>(await claudeCodeJson(messages));
  const { url, headers } = endpointFor(provider);
  const body: Record<string, unknown> = {
    messages,
    temperature: 0,
    response_format: { type: "json_object" },
  };
  if (provider.mode === "openai") body.model = provider.model;

  const send = async (payload: Record<string, unknown>) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(120_000),
      cache: "no-store",
    });

  let res = await send(body);
  if (res.status === 400) {
    // Some reasoning models reject a temperature setting; retry once without it.
    const text = await res.text();
    if (/temperature/i.test(text)) {
      delete body.temperature;
      res = await send(body);
    } else {
      throw new Error(`Model request failed (400): ${text.slice(0, 300)}`);
    }
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Model request failed (${res.status}): ${text.slice(0, 300)}`);
  }
  const data = await res.json();
  return parseJsonObject<T>(data?.choices?.[0]?.message?.content ?? "");
}

/** Parse the model's reply as a JSON object, tolerating a code fence or text around it. */
export function parseJsonObject<T>(content: string): T {
  try {
    return JSON.parse(content) as T;
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]) as T;
    throw new Error("The model did not return JSON.");
  }
}
