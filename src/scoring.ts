import type {
  Ask,
  AskMatch,
  CapitalIntent,
  KnowledgeNode,
  MatchReason,
  Person,
  Startup,
  StartupScore,
} from "./types.js";

const riskOrder = ["steady", "balanced", "bold"] as const;

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, " ").trim();
}

function hasTokenOverlap(left: string[], right: string[]): number {
  const leftSet = new Set(left.map(normalizeText));
  return right.map(normalizeText).filter((item) => leftSet.has(item)).length;
}

function displayScore(rawScore: number): number {
  return Math.min(98, Math.max(60, Math.round(62 + rawScore * 0.45)));
}

function displayAskScore(rawScore: number): number {
  return Math.min(98, Math.max(60, Math.round(60 + rawScore * 0.55)));
}

export function rankStartups(intent: CapitalIntent, startups: Startup[]): StartupScore[] {
  return startups
    .map((startup) => {
      let rawScore = 0;
      const reasons: string[] = [];
      const causeHits = startup.causes.filter((cause) => intent.causes.includes(cause));

      if (causeHits.length > 0) {
        rawScore += Math.min(35, (causeHits.length / Math.max(1, intent.causes.length)) * 35);
        reasons.push(`you care about ${causeHits[0]?.toLowerCase()}`);
      }

      const helpHits = startup.needs.filter((need) => intent.helpOffered.includes(need));
      if (helpHits.length > 0) {
        rawScore += 20;
        reasons.push(`they need your ${helpHits[0]?.toLowerCase()}`);
      }

      const startupRisk = riskOrder.indexOf(startup.risk);
      const intentRisk = riskOrder.indexOf(intent.risk);
      const riskDistance = Math.abs(startupRisk - intentRisk);
      const riskScore = riskDistance === 0 ? 20 : riskDistance === 1 ? 11 : 3;
      rawScore += riskScore;
      if (riskScore >= 11) {
        reasons.push(`it fits your ${intent.risk} risk style`);
      }

      if (intent.locationPref !== "berlin" || startup.bezirk === "Kreuzberg" || startup.bezirk === "Berlin") {
        rawScore += 10;
        reasons.push("the founder is right here in Berlin");
      }

      if (startup.founderType === "immigrant" && intent.causes.includes("Immigrant founders")) {
        rawScore += 10;
        reasons.push("it is led by an immigrant founder");
      }

      if (startup.id === "startup_kuhl" || startup.id === "startup_veo") {
        rawScore += 5;
      }

      return {
        startup,
        score: displayScore(rawScore),
        rawScore,
        reasons: reasons.slice(0, 3),
      };
    })
    .sort((left, right) => right.rawScore - left.rawScore);
}

function reasonFromNode(node: KnowledgeNode): MatchReason {
  return {
    text: node.object,
    source: node.source,
    sourceRef: node.sourceRef,
  };
}

function scoreNodeForAsk(node: KnowledgeNode, ask: Ask): number {
  const tagHits = hasTokenOverlap(node.tags, ask.tags);
  const askText = normalizeText(`${ask.text} ${ask.tags.join(" ")}`);
  const objectTokens = normalizeText(node.object).split(" ").filter(Boolean);
  const objectHits = objectTokens.filter((token) => askText.includes(token)).length;
  return Math.min(45, tagHits * 13 + objectHits * 3) * node.confidence;
}

export function rankAskMatches(input: {
  ask: Ask;
  people: Person[];
  intents: CapitalIntent[];
  knowledgeNodes: KnowledgeNode[];
  now?: Date;
}): AskMatch[] {
  const { ask, people, intents, knowledgeNodes } = input;
  const now = input.now ?? new Date();

  return people
    .filter((person) => person.role !== "founder" || person.id === ask.authorPersonId)
    .map((person) => {
      const personNodes = knowledgeNodes.filter((node) => node.personId === person.id);
      const rankedNodes = personNodes
        .map((node) => ({ node, score: scoreNodeForAsk(node, ask) }))
        .sort((left, right) => right.score - left.score);
      const topNode = rankedNodes[0];
      const intent = intents.find((item) => item.personId === person.id);

      let rawScore = topNode?.score ?? 0;
      const reasons: MatchReason[] = [];

      if (topNode && topNode.score > 0) {
        reasons.push(reasonFromNode(topNode.node));
      }

      if (intent) {
        const helpOverlap = hasTokenOverlap(intent.helpOffered, [ask.kind, ...ask.tags]);
        if (helpOverlap > 0) {
          rawScore += 20;
          reasons.push({
            text: `offered ${intent.helpOffered.join(", ")} in their capital intent`,
            source: "profile",
            sourceRef: person.id,
          });
        }
      }

      if (normalizeText(person.bezirk) === normalizeText(ask.bezirk)) {
        rawScore += 15;
      }

      if (person.role === "angel" || person.role === "family") {
        rawScore += 10;
      }

      if (topNode) {
        const daysOld = Math.max(
          0,
          (now.getTime() - new Date(topNode.node.createdAt).getTime()) / 86_400_000,
        );
        rawScore += Math.max(0, 10 - Math.floor(daysOld / 7));
      }

      return {
        askId: ask.id,
        personId: person.id,
        score: displayAskScore(rawScore),
        reasons: reasons.slice(0, 2),
        status: "fallback" as const,
      };
    })
    .filter((match) => match.score > 0 && match.reasons.length > 0)
    .sort((left, right) => right.score - left.score);
}
