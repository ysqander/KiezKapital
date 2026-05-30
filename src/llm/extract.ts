import { z } from "zod";
import type { ChatMessage, KnowledgeNode, Person } from "../types.js";
import { extractionModel, getAnthropicClient, parseJsonFromText, textFromAnthropicContent, timeoutSignal } from "./anthropic.js";
import { extractionPrompt } from "./prompts.js";

const extractedNodeSchema = z.object({
  predicate: z.enum(["knows_person", "knows_place", "has_skill", "has_experience", "offers_help"]),
  object: z.string().min(3),
  tags: z.array(z.string().min(2)).min(1),
  confidence: z.number().min(0).max(1),
});

const extractionSchema = z.object({
  nodes: z.array(extractedNodeSchema),
});

function fallbackExtract(message: ChatMessage, author: Person): KnowledgeNode[] {
  const text = message.text.toLowerCase();
  if (!text.includes("tobias") && !text.includes("building")) {
    return [];
  }

  return [
    {
      id: `kn_${message.id}_building_manager`,
      personId: author.id,
      predicate: "knows_person",
      object: "building manager in Kreuzberg, cousin Tobias near Görlitzer Park",
      tags: ["building management", "kreuzberg", "real estate", "rooftops"],
      source: "circle_chat",
      sourceRef: message.id,
      confidence: 0.9,
      visibility: "private",
      createdAt: new Date().toISOString(),
    },
  ];
}

export async function extractKnowledgeNodes(input: {
  message: ChatMessage;
  author: Person;
}): Promise<{ nodes: KnowledgeNode[]; usedFallback: boolean }> {
  const client = getAnthropicClient();
  if (!client) {
    return { nodes: fallbackExtract(input.message, input.author), usedFallback: true };
  }

  try {
    const response = await client.messages.create(
      {
        model: extractionModel,
        max_tokens: 700,
        temperature: 0,
        messages: [
          {
            role: "user",
            content: extractionPrompt(input.message.text, input.author.name),
          },
        ],
      },
      { signal: timeoutSignal() },
    );
    const parsed = extractionSchema.parse(parseJsonFromText(textFromAnthropicContent(response.content)));
    const now = new Date().toISOString();
    return {
      usedFallback: false,
      nodes: parsed.nodes.map((node, index) => ({
        id: `kn_${input.message.id}_${index}`,
        personId: input.author.id,
        predicate: node.predicate,
        object: node.object,
        tags: node.tags.map((tag) => tag.toLowerCase()),
        source: "circle_chat",
        sourceRef: input.message.id,
        confidence: node.confidence,
        visibility: "private",
        createdAt: now,
      })),
    };
  } catch {
    return { nodes: fallbackExtract(input.message, input.author), usedFallback: true };
  }
}
