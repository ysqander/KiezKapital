import { z } from "zod";
import type { AskMatch, MatchReason } from "../types.js";
import type { StructuredAsk } from "./structureAsk.js";
import type { RerankedCandidate } from "../search/rerank.js";
import { getAnthropicClient, parseJsonFromText, reasoningModel, textFromAnthropicContent, timeoutSignal } from "./anthropic.js";

const reasonSchema = z.object({
  text: z.string().min(3),
  source: z.enum(["profile", "circle_chat", "past_ask"]),
  sourceRef: z.string().min(1),
});

const matchSchema = z.object({
  personId: z.string().min(1),
  score: z.number().min(0).max(100),
  reasons: z.array(reasonSchema).min(1),
});

const responseSchema = z.object({
  matches: z.array(matchSchema),
});

export async function reasonMatches(input: {
  askId: string;
  structuredAsk: StructuredAsk;
  candidates: RerankedCandidate[];
  fallbackMatches: AskMatch[];
}): Promise<{ matches: AskMatch[]; usedFallback: boolean }> {
  const client = getAnthropicClient();
  if (!client || input.candidates.length === 0) {
    return { matches: input.fallbackMatches, usedFallback: true };
  }

  const allowedRefs = new Set(input.candidates.flatMap((candidate) => candidate.evidence.map((item) => item.node.sourceRef)));
  const allowedPeople = new Set(input.candidates.map((candidate) => candidate.person.id));

  try {
    const response = await client.messages.create(
      {
        model: reasoningModel,
        max_tokens: 1200,
        temperature: 0,
        messages: [
          {
            role: "user",
            content: [
              "You are KiezKapital's grounded match reasoner.",
              "Rank these candidates for the founder ask. Use only provided evidence.",
              "Return JSON only: {\"matches\":[{\"personId\",\"score\",\"reasons\":[{\"text\",\"source\",\"sourceRef\"}]}]}",
              "Never cite a sourceRef that is not in the evidence.",
              `Structured ask: ${JSON.stringify(input.structuredAsk)}`,
              `Candidates: ${JSON.stringify(input.candidates.map((candidate) => ({
                person: candidate.person,
                score: candidate.score,
                evidence: candidate.evidence.map((item) => item.node),
              })))}`,
            ].join("\n"),
          },
        ],
      },
      { signal: timeoutSignal() },
    );

    const parsed = responseSchema.parse(parseJsonFromText(textFromAnthropicContent(response.content)));
    const matches = parsed.matches
      .filter((match) => allowedPeople.has(match.personId))
      .map((match): AskMatch | undefined => {
        const reasons = match.reasons.filter((reason): reason is MatchReason => allowedRefs.has(reason.sourceRef));
        if (reasons.length === 0) return undefined;
        return {
          askId: input.askId,
          personId: match.personId,
          score: Math.round(match.score),
          reasons,
          status: "llm_enriched",
        };
      })
      .filter((match): match is AskMatch => Boolean(match));

    return { matches: matches.length > 0 ? matches : input.fallbackMatches, usedFallback: matches.length === 0 };
  } catch (error) {
    console.warn("Claude match reasoning failed; using deterministic fallback", error);
    return { matches: input.fallbackMatches, usedFallback: true };
  }
}
