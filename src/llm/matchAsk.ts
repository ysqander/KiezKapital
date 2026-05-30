import { rankAskMatches } from "../scoring.js";
import { retrieveEvidence } from "../search/embeddingIndex.js";
import { rerankCandidates, type RerankedCandidate } from "../search/rerank.js";
import type { Ask, AskMatch, CapitalIntent, KnowledgeNode, Person } from "../types.js";
import { reasonMatches } from "./reasonMatches.js";
import { fallbackStructureAsk, type StructuredAsk } from "./structureAsk.js";

export interface MatchTraceEvent {
  text: string;
}

export interface AgenticMatchResult {
  matches: AskMatch[];
  usedFallback: boolean;
  structuredAsk: StructuredAsk;
  trace: MatchTraceEvent[];
  diagnostics: {
    usedAskFallback: boolean;
    usedEmbeddings: boolean;
    searchedNodes: number;
    retrievedNodes: number;
    rerankedPeople: number;
    llmReasoningUsed: boolean;
  };
}

export async function matchAskWithReasoning(input: {
  ask: Ask;
  people: Person[];
  intents: CapitalIntent[];
  knowledgeNodes: KnowledgeNode[];
}): Promise<AgenticMatchResult> {
  const trace: MatchTraceEvent[] = [];
  const fallback = rankAskMatches(input).slice(0, 5);

  const structuredAsk = fallbackStructureAsk(input.ask.text, input.ask);
  const askStructure = { structured: structuredAsk, usedFallback: false };
  trace.push({
    text: `Parsed ask into ${askStructure.structured.tags.slice(0, 5).join(", ")}${askStructure.usedFallback ? " (fallback parser)" : ""}`,
  });

  const retrieval = await retrieveEvidence({
    structuredAsk: askStructure.structured,
    knowledgeNodes: input.knowledgeNodes,
    limit: 40,
  });
  trace.push({
    text: retrieval.usedEmbeddings
      ? `Embedded query with OpenAI and searched ${retrieval.searched} knowledge nodes`
      : `OpenAI embeddings unavailable; lexical retrieval searched ${retrieval.searched} knowledge nodes`,
  });
  trace.push({
    text: `Retrieved ${retrieval.hits.length} evidence nodes from ${retrieval.searched}`,
  });

  const reranked = rerankCandidates({
    askId: input.ask.id,
    structuredAsk: askStructure.structured,
    hits: retrieval.hits,
    people: input.people,
    intents: input.intents,
    limit: 5,
  });
  trace.push({
    text: `Reranked ${countPeople(retrieval.hits.map((hit) => hit.node.personId))} people into top ${reranked.matches.length}`,
  });

  const fallbackMatches = reranked.matches.length > 0 ? reranked.matches : fallback;
  const llm = await reasonMatches({
    askId: input.ask.id,
    structuredAsk: askStructure.structured,
    candidates: reranked.candidates,
    fallbackMatches,
  });
  trace.push({
    text: llm.usedFallback ? "Claude reasoning unavailable; using deterministic cited ranking" : "Claude validated cited explanations",
  });

  return {
    matches: ensureMatches(llm.matches, fallbackMatches, reranked.candidates),
    usedFallback: askStructure.usedFallback || !retrieval.usedEmbeddings || llm.usedFallback,
    structuredAsk: askStructure.structured,
    trace,
    diagnostics: {
      usedAskFallback: askStructure.usedFallback,
      usedEmbeddings: retrieval.usedEmbeddings,
      searchedNodes: retrieval.searched,
      retrievedNodes: retrieval.hits.length,
      rerankedPeople: countPeople(retrieval.hits.map((hit) => hit.node.personId)),
      llmReasoningUsed: !llm.usedFallback,
    },
  };
}

function countPeople(personIds: string[]): number {
  return new Set(personIds).size;
}

function ensureMatches(matches: AskMatch[], fallbackMatches: AskMatch[], candidates: RerankedCandidate[]): AskMatch[] {
  if (matches.length > 0) return matches.slice(0, 5);
  if (fallbackMatches.length > 0) return fallbackMatches.slice(0, 5);
  return candidates.slice(0, 5).map((candidate) => ({
    askId: "unknown",
    personId: candidate.person.id,
    score: candidate.score,
    reasons: candidate.reasons,
    status: "fallback",
  }));
}
