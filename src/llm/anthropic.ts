import Anthropic from "@anthropic-ai/sdk";
import "dotenv/config";

export const extractionModel = process.env.ANTHROPIC_EXTRACTION_MODEL ?? "claude-haiku-4-5-20251001";
export const reasoningModel = process.env.ANTHROPIC_REASONING_MODEL ?? "claude-sonnet-4-6";
export const llmTimeoutMs = Number(process.env.ANTHROPIC_TIMEOUT_MS ?? 4500);

let client: Anthropic | undefined;

export function hasAnthropicKey(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export function getAnthropicClient(): Anthropic | undefined {
  if (!hasAnthropicKey()) {
    return undefined;
  }

  client ??= new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
  });

  return client;
}

export function textFromAnthropicContent(content: unknown): string {
  if (!Array.isArray(content)) {
    return "";
  }

  return content
    .map((block) => {
      if (
        typeof block === "object" &&
        block !== null &&
        "type" in block &&
        block.type === "text" &&
        "text" in block &&
        typeof block.text === "string"
      ) {
        return block.text;
      }
      return "";
    })
    .join("\n")
    .trim();
}

export function parseJsonFromText(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return JSON.parse(trimmed);
  }
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return JSON.parse(fenced[1].trim());
  }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return JSON.parse(trimmed.slice(start, end + 1));
  }
  throw new Error("No JSON object found in model response");
}

export function timeoutSignal(): AbortSignal {
  return AbortSignal.timeout(llmTimeoutMs);
}
