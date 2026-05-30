import { existsSync, readFileSync, writeFileSync } from "node:fs";
import OpenAI from "openai";
import "dotenv/config";
import type { KnowledgeNode } from "../types.js";
import type { StructuredAsk } from "../llm/structureAsk.js";

interface EmbeddingCache {
  model: string;
  dimensions: number;
  vectors: Record<string, number[]>;
}

export interface EvidenceHit {
  node: KnowledgeNode;
  similarity: number;
}

const cachePath = "data.embeddings.json";
const model = process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small";
const dimensions = Number(process.env.OPENAI_EMBEDDING_DIMENSIONS ?? 256);
let memoryCache: EmbeddingCache | undefined;

function loadCache(): EmbeddingCache {
  if (memoryCache) return memoryCache;
  if (existsSync(cachePath)) {
    memoryCache = JSON.parse(readFileSync(cachePath, "utf8")) as EmbeddingCache;
    if (memoryCache.model === model && memoryCache.dimensions === dimensions) {
      return memoryCache;
    }
  }
  memoryCache = { model, dimensions, vectors: {} };
  return memoryCache;
}

function saveCache(cache: EmbeddingCache): void {
  writeFileSync(cachePath, `${JSON.stringify(cache, null, 2)}\n`);
}

function textForNode(node: KnowledgeNode): string {
  return `${node.object}. Tags: ${node.tags.join(", ")}. Source: ${node.source}.`;
}

function textForAsk(ask: StructuredAsk): string {
  return `${ask.summary}. Tags: ${ask.tags.join(", ")}. Must have: ${ask.mustHave.join(", ")}. Entities: ${ask.entities.join(", ")}. Bezirk: ${ask.bezirk}.`;
}

export async function embedText(text: string): Promise<number[] | undefined> {
  if (!process.env.OPENAI_API_KEY) {
    return undefined;
  }
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await client.embeddings.create({
    model,
    input: text,
    dimensions,
  });
  return response.data[0]?.embedding;
}

export async function retrieveEvidence(input: {
  structuredAsk: StructuredAsk;
  knowledgeNodes: KnowledgeNode[];
  limit?: number;
}): Promise<{ hits: EvidenceHit[]; usedEmbeddings: boolean; searched: number }> {
  const cache = loadCache();
  const missing = input.knowledgeNodes.filter((node) => !cache.vectors[node.id]);
  if (missing.length > 0) {
    return {
      hits: lexicalRetrieve(input.structuredAsk, input.knowledgeNodes, input.limit ?? 40),
      usedEmbeddings: false,
      searched: input.knowledgeNodes.length,
    };
  }

  const queryEmbedding = await embedText(textForAsk(input.structuredAsk)).catch(() => undefined);
  if (!queryEmbedding) {
    return {
      hits: lexicalRetrieve(input.structuredAsk, input.knowledgeNodes, input.limit ?? 40),
      usedEmbeddings: false,
      searched: input.knowledgeNodes.length,
    };
  }

  const nodeVectors = new Map<string, number[]>();

  input.knowledgeNodes.forEach((node) => {
    const vector = cache.vectors[node.id];
    if (vector) nodeVectors.set(node.id, vector);
  });

  const vectorHits = input.knowledgeNodes
    .map((node): EvidenceHit => ({ node, similarity: dot(queryEmbedding, nodeVectors.get(node.id) ?? []) }))
    .filter((hit) => hit.similarity > 0)
    .sort((left, right) => right.similarity - left.similarity)
    .slice(0, input.limit ?? 40);

  const lexicalHits = lexicalRetrieve(input.structuredAsk, input.knowledgeNodes, input.limit ?? 40);
  const byNode = new Map<string, EvidenceHit>();
  for (const hit of [...vectorHits, ...lexicalHits]) {
    const existing = byNode.get(hit.node.id);
    byNode.set(hit.node.id, existing && existing.similarity > hit.similarity ? existing : hit);
  }

  return {
    hits: [...byNode.values()].sort((left, right) => right.similarity - left.similarity).slice(0, input.limit ?? 40),
    usedEmbeddings: true,
    searched: input.knowledgeNodes.length,
  };
}

export async function warmEmbeddingCache(knowledgeNodes: KnowledgeNode[]): Promise<{ embedded: number; skipped: boolean }> {
  if (!process.env.OPENAI_API_KEY) {
    return { embedded: 0, skipped: true };
  }
  const cache = loadCache();
  const missing = knowledgeNodes.filter((node) => !cache.vectors[node.id]);
  if (missing.length === 0) {
    return { embedded: knowledgeNodes.length, skipped: false };
  }
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const batchSize = 96;
  for (let index = 0; index < missing.length; index += batchSize) {
    const batch = missing.slice(index, index + batchSize);
    const response = await client.embeddings.create({
      model,
      input: batch.map(textForNode),
      dimensions,
    });
    response.data.forEach((item, responseIndex) => {
      const node = batch[responseIndex];
      if (node) cache.vectors[node.id] = item.embedding;
    });
    saveCache(cache);
  }
  return { embedded: knowledgeNodes.length, skipped: false };
}

export function lexicalRetrieve(ask: StructuredAsk, nodes: KnowledgeNode[], limit = 40): EvidenceHit[] {
  const terms = new Set([...ask.tags, ...ask.mustHave, ...ask.entities, ask.bezirk].map(normalize).filter(Boolean));
  const askText = normalize(`${ask.summary} ${[...terms].join(" ")}`);
  return nodes
    .map((node) => {
      const nodeTerms = node.tags.map(normalize);
      const tagHits = nodeTerms.filter((tag) => terms.has(tag)).length;
      const objectHits = normalize(node.object)
        .split(" ")
        .filter((token) => token.length > 3 && askText.includes(token)).length;
      const similarity = (tagHits * 0.18 + objectHits * 0.025) * node.confidence;
      return { node, similarity };
    })
    .filter((hit) => hit.similarity > 0)
    .sort((left, right) => right.similarity - left.similarity)
    .slice(0, limit);
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, " ").trim();
}

function dot(left: number[], right: number[]): number {
  if (left.length === 0 || right.length === 0) return 0;
  return left.reduce((sum, value, index) => sum + value * (right[index] ?? 0), 0);
}
