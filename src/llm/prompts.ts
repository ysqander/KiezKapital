import type { Ask, KnowledgeNode, Person } from "../types.js";

export function extractionPrompt(messageText: string, authorName: string): string {
  return [
    "Extract durable facts that could help match a Berlin startup founder ask to this circle member.",
    "Return only JSON with a top-level nodes array.",
    "Each node must have predicate, object, tags, and confidence.",
    "Only include facts clearly supported by the message. Do not speculate.",
    "",
    `Author: ${authorName}`,
    `Message: ${messageText}`,
  ].join("\n");
}

export function askMatchPrompt(ask: Ask, people: Person[], graph: KnowledgeNode[]): string {
  return [
    "Rank circle members for this founder ask using only the provided knowledge graph.",
    "Return only JSON with a top-level matches array.",
    "Every reason must cite a source and sourceRef from the provided graph or profile.",
    "",
    `Ask: ${JSON.stringify(ask)}`,
    `People: ${JSON.stringify(people)}`,
    `Knowledge graph: ${JSON.stringify(graph)}`,
  ].join("\n");
}
