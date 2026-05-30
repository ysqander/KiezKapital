import { z } from "zod";
import type { Ask, AskKind } from "../types.js";
import { getAnthropicClient, parseJsonFromText, reasoningModel, textFromAnthropicContent, timeoutSignal } from "./anthropic.js";

export interface StructuredAsk {
  kind: AskKind;
  summary: string;
  tags: string[];
  bezirk: string;
  entities: string[];
  mustHave: string[];
  niceToHave: string[];
  urgency: "low" | "medium" | "high";
}

const structuredAskSchema = z.object({
  kind: z.enum(["intro", "knowhow", "pilot", "call"]),
  summary: z.string().min(5),
  tags: z.array(z.string().min(2)).min(1),
  bezirk: z.string().min(2),
  entities: z.array(z.string()).default([]),
  mustHave: z.array(z.string()).default([]),
  niceToHave: z.array(z.string()).default([]),
  urgency: z.enum(["low", "medium", "high"]).default("medium"),
});

const knownBezirke = [
  "kreuzberg",
  "neukölln",
  "wedding",
  "mitte",
  "moabit",
  "charlottenburg",
  "prenzlauer berg",
  "friedrichshain",
  "tempelhof",
  "pankow",
  "spandau",
];

const keywordTags: Array<[string, string[]]> = [
  ["steuerberater", ["steuerberater", "saas gmbh", "payouts", "vat", "finance ops"]],
  ["gmbh", ["saas gmbh", "finance ops"]],
  ["ibb", ["ibb", "berlin partner", "grant", "funding"]],
  ["berlin partner", ["ibb", "berlin partner", "grant", "funding"]],
  ["grant", ["grant", "funding"]],
  ["rooftop", ["rooftops", "commercial real estate", "pilot"]],
  ["roof", ["rooftops", "commercial real estate", "pilot"]],
  ["building manager", ["building management", "real estate", "rooftops", "intro"]],
  ["arabic", ["arabic", "therapy", "newcomers", "community", "mental health"]],
  ["therap", ["therapy", "mental health", "clinical validation"]],
  ["hospital", ["hospital procurement", "clinical validation", "medtech"]],
  ["charité", ["hospital procurement", "charité pilot", "clinical validation"]],
  ["school", ["school procurement", "berlin schools", "edtech"]],
  ["bvg", ["bvg", "mobility", "public transport"]],
  ["db", ["db", "mobility", "public transport"]],
  ["gdpr", ["gdpr", "privacy", "legal"]],
  ["hardware", ["hardware lab", "prototyping", "manufacturing"]],
  ["creator", ["creator intros", "instagram", "influencer"]],
  ["influencer", ["creator intros", "instagram", "influencer"]],
  ["retail", ["retail pilot", "späti", "consumer"]],
  ["energy", ["energy utility", "grid", "clean energy"]],
  ["grid", ["energy utility", "grid", "clean energy"]],
  ["turkish", ["turkish community", "consumer research", "neukölln"]],
  ["ukrainian", ["ukrainian community", "refugees", "mental health"]],
  ["hire", ["hiring", "talent", "recruiting"]],
  ["recruit", ["hiring", "talent", "recruiting"]],
  ["cyber", ["cybersecurity", "iso27001", "enterprise sales"]],
  ["iso", ["cybersecurity", "iso27001", "compliance"]],
];

export function fallbackStructureAsk(rawText: string, partial?: Partial<Ask>): StructuredAsk {
  const text = rawText.toLowerCase();
  const tags = new Set<string>(partial?.tags ?? []);
  const entities = new Set<string>();

  for (const [needle, matchedTags] of keywordTags) {
    if (text.includes(needle)) {
      matchedTags.forEach((tag) => tags.add(tag));
      entities.add(needle);
    }
  }

  const bezirk = knownBezirke.find((item) => text.includes(item)) ?? partial?.bezirk ?? "Berlin";
  if (bezirk !== "Berlin") {
    tags.add(bezirk);
  }

  const kind: AskKind = text.includes("intro")
    ? "intro"
    : text.includes("pilot")
      ? "pilot"
      : text.includes("call") || text.includes("minutes")
        ? "call"
        : "knowhow";

  if (tags.size === 0) {
    rawText
      .split(/\W+/)
      .filter((word) => word.length > 3)
      .slice(0, 8)
      .forEach((word) => tags.add(word.toLowerCase()));
  }

  return {
    kind: partial?.kind ?? kind,
    summary: rawText,
    tags: [...tags].map((tag) => tag.toLowerCase()),
    bezirk: titleCaseBezirk(bezirk),
    entities: [...entities],
    mustHave: [...tags].slice(0, 4),
    niceToHave: [...tags].slice(4, 8),
    urgency: text.includes("this week") || text.includes("urgent") || text.includes("summer") ? "high" : "medium",
  };
}

export async function structureAsk(rawText: string, partial?: Partial<Ask>): Promise<{ structured: StructuredAsk; usedFallback: boolean }> {
  const fallback = fallbackStructureAsk(rawText, partial);
  const client = getAnthropicClient();
  if (!client) {
    return { structured: fallback, usedFallback: true };
  }

  try {
    const response = await client.messages.create(
      {
        model: reasoningModel,
        max_tokens: 800,
        temperature: 0,
        messages: [
          {
            role: "user",
            content: [
              "Structure this Berlin startup founder ask for retrieval.",
              "Return only JSON matching this schema:",
              "{kind, summary, tags, bezirk, entities, mustHave, niceToHave, urgency}",
              "kind must be intro, knowhow, pilot, or call. urgency must be low, medium, or high.",
              `Ask: ${rawText}`,
            ].join("\n"),
          },
        ],
      },
      { signal: timeoutSignal() },
    );
    return {
      structured: structuredAskSchema.parse(parseJsonFromText(textFromAnthropicContent(response.content))),
      usedFallback: false,
    };
  } catch {
    return { structured: fallback, usedFallback: true };
  }
}

function titleCaseBezirk(value: string): string {
  if (value === "Berlin") return value;
  return value
    .split(" ")
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}
