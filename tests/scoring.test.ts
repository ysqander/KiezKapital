import { describe, expect, it } from "vitest";
import seed from "../data.json" with { type: "json" };
import { fallbackStructureAsk } from "../src/llm/structureAsk.js";
import { rankAskMatches, rankStartups } from "../src/scoring.js";
import { lexicalRetrieve } from "../src/search/embeddingIndex.js";
import { rerankCandidates } from "../src/search/rerank.js";
import type { Ask, DataFile } from "../src/types.js";

const data = seed as DataFile;

describe("deterministic startup ranking", () => {
  it("ranks Kuehl first for Lena's capital intent", () => {
    const intent = data.intents.find((item) => item.personId === data.currentUserId);
    expect(intent).toBeDefined();

    const [top] = rankStartups(intent!, data.startups);

    expect(top?.startup.id).toBe("startup_kuhl");
    expect(top?.score).toBeGreaterThanOrEqual(90);
    expect(top?.reasons).toContain("they need your marketing");
  });
});

describe("deterministic ask matching", () => {
  it("ranks Lena first for the Kreuzberg building-manager ask with a chat citation", () => {
    const ask = data.asks.find((item) => item.id === "ask_kuhl_kreuzberg_intro");
    expect(ask).toBeDefined();

    const [top] = rankAskMatches({
      ask: ask!,
      people: data.people,
      intents: data.intents,
      knowledgeNodes: data.knowledgeNodes,
      now: new Date("2026-05-30T12:00:00.000Z"),
    });

    expect(top?.personId).toBe("person_lena");
    expect(top?.score).toBeGreaterThan(90);
    expect(top?.reasons[0]).toMatchObject({
      source: "circle_chat",
      sourceRef: "msg_lena_1",
    });
  });

  it("ships a demo-scale graph with varied synthetic Berlin evidence", () => {
    expect(data.people.length).toBeGreaterThanOrEqual(220);
    expect(data.knowledgeNodes.length).toBeGreaterThanOrEqual(700);
    expect(data.asks.length).toBeGreaterThanOrEqual(30);
    expect(data.knowledgeNodes.every((node) => node.source && node.sourceRef && node.object)).toBe(true);
  });

  it.each([
    ["ask_nessa_steuerberater", "person_jonas"],
    ["ask_veo_ibb_grants", "person_markus"],
    ["ask_kuhl_neukoelln_rooftops", "person_petra"],
    ["ask_nessa_arabic_community", "person_samira"],
  ])("routes %s to %s instead of always Lena", (askId, expectedPersonId) => {
    const ask = data.asks.find((item) => item.id === askId);
    expect(ask).toBeDefined();

    const [top] = rankAskMatches({
      ask: ask as Ask,
      people: data.people,
      intents: data.intents,
      knowledgeNodes: data.knowledgeNodes,
      now: new Date("2026-05-30T12:00:00.000Z"),
    });

    expect(top?.personId).toBe(expectedPersonId);
    expect(top?.reasons[0]?.sourceRef).toBeTruthy();
  });

  it("structures arbitrary founder text and reranks evidence without API keys", () => {
    const structuredAsk = fallbackStructureAsk("Need an Arabic-speaking therapy community pilot in Wedding for newcomer families.");
    const hits = lexicalRetrieve(structuredAsk, data.knowledgeNodes, 40);
    const { matches } = rerankCandidates({
      askId: "test_ask",
      structuredAsk,
      hits,
      people: data.people,
      intents: data.intents,
    });

    expect(structuredAsk.tags).toContain("arabic");
    expect(hits.length).toBeGreaterThan(0);
    expect(matches[0]?.personId).toBe("person_samira");
    expect(matches[0]?.reasons[0]?.sourceRef).toBeTruthy();
  });
});
