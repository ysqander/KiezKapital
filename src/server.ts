import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import "dotenv/config";
import { matchAskWithReasoning } from "./llm/matchAsk.js";
import { extractKnowledgeNodes } from "./llm/extract.js";
import { structureAsk } from "./llm/structureAsk.js";
import { rankStartups } from "./scoring.js";
import {
  addKnowledgeNodes,
  createAsk,
  createBacking,
  createChatMessage,
  createContribution,
  getCircle,
  getCurrentUser,
  getMeLedger,
  getState,
  resetStore,
  verifyContribution,
} from "./store.js";

const app = new Hono();

app.get("/kiezkapital-demo.html", serveStatic({ path: "./kiezkapital-demo.html" }));
app.use("/*", serveStatic({ root: "./public" }));

app.get("/", serveStatic({ path: "./public/index.html" }));

app.get("/api/health", (c) => {
  return c.json({ ok: true });
});

app.post("/api/reset", (c) => {
  return c.json(resetStore());
});

app.get("/api/circle/:roundId", (c) => {
  const circle = getCircle(c.req.param("roundId"));
  if (!circle) {
    return c.json({ error: "Round not found" }, 404);
  }
  return c.json(circle);
});

app.get("/api/me", (c) => {
  return c.json(getMeLedger());
});

app.post("/api/intent", async (c) => {
  const body = await c.req.json<{
    personId?: string;
    causes?: string[];
    ticketCents?: number;
    risk?: "steady" | "balanced" | "bold";
    helpOffered?: string[];
    locationPref?: "berlin" | "germany" | "europe";
  }>();
  const state = getState();
  const existingIntent = state.intents.find((intent) => intent.personId === (body.personId ?? state.currentUserId));
  const intent = {
    personId: body.personId ?? existingIntent?.personId ?? state.currentUserId,
    causes: body.causes ?? existingIntent?.causes ?? [],
    ticketCents: body.ticketCents ?? existingIntent?.ticketCents ?? 30000,
    risk: body.risk ?? existingIntent?.risk ?? "balanced",
    helpOffered: body.helpOffered ?? existingIntent?.helpOffered ?? [],
    locationPref: body.locationPref ?? existingIntent?.locationPref ?? "berlin",
  };

  return c.json({ matches: rankStartups(intent, state.startups) });
});

app.post("/api/backings", async (c) => {
  const body = await c.req.json<{ roundId: string; amountCents?: number; personId?: string }>();
  const backing = createBacking({
    personId: body.personId ?? getCurrentUser().id,
    roundId: body.roundId,
    amountCents: body.amountCents ?? 30000,
  });
  return c.json({ backing, ledger: getMeLedger() }, 201);
});

app.post("/api/asks", async (c) => {
  const body = await c.req.json<{
    startupId?: string;
    roundId?: string;
    kind?: "intro" | "knowhow" | "pilot" | "call";
    text: string;
    tags?: string[];
    bezirk?: string;
  }>();
  const partialAsk: Parameters<typeof structureAsk>[1] = {};
  if (body.kind) partialAsk.kind = body.kind;
  if (body.tags) partialAsk.tags = body.tags;
  if (body.bezirk) partialAsk.bezirk = body.bezirk;
  const structured = await structureAsk(body.text, partialAsk);
  const ask = createAsk({
    startupId: body.startupId ?? "startup_kuhl",
    roundId: body.roundId ?? "round_kuhl_seed",
    kind: structured.structured.kind,
    text: body.text,
    tags: structured.structured.tags,
    bezirk: structured.structured.bezirk,
  });
  return c.json({ ask, structuredAsk: structured.structured, usedFallback: structured.usedFallback }, 201);
});

app.get("/api/asks/:id/matches", async (c) => {
  const state = getState();
  const ask = state.asks.find((item) => item.id === c.req.param("id"));
  if (!ask) {
    return c.json({ error: "Ask not found" }, 404);
  }

  if (c.req.query("stream") !== "1") {
    const result = await matchAskWithReasoning({
      ask,
      people: state.people,
      intents: state.intents,
      knowledgeNodes: state.knowledgeNodes,
    });
    return c.json({ ...result, people: peopleForMatches(result.matches) });
  }

  return streamSSE(c, async (stream) => {
    await stream.writeSSE({
      event: "trace",
      data: JSON.stringify({ text: "Received founder ask; starting agentic routing pipeline" }),
    });
    const result = await matchAskWithReasoning({
      ask,
      people: state.people,
      intents: state.intents,
      knowledgeNodes: state.knowledgeNodes,
    });
    for (const event of result.trace) {
      await stream.writeSSE({
        event: "trace",
        data: JSON.stringify(event),
      });
    }
    await stream.writeSSE({
      event: "matches",
      data: JSON.stringify({ ...result, people: peopleForMatches(result.matches) }),
    });
  });
});

function peopleForMatches(matches: Array<{ personId: string }>) {
  const state = getState();
  const ids = new Set(matches.map((match) => match.personId));
  return state.people.filter((person) => ids.has(person.id));
}

app.post("/api/asks/:id/respond", async (c) => {
  const body = await c.req.json<{ note?: string; type?: string; rewardCreditCents?: number }>();
  const contribution = createContribution({
    personId: getCurrentUser().id,
    askId: c.req.param("id"),
    type: body.type ?? "warm intro",
    description: body.note ?? "Intro for Kuehl logged",
    effort: "1 intro",
    valuationCents: body.rewardCreditCents ?? 15000,
    rewardCreditCents: body.rewardCreditCents ?? 15000,
  });
  return c.json({ contribution, ledger: getMeLedger() }, 201);
});

app.post("/api/contributions/:id/verify", async (c) => {
  const contribution = verifyContribution(c.req.param("id"), "person_amira");
  if (!contribution) {
    return c.json({ error: "Contribution not found" }, 404);
  }
  return c.json({ contribution, ledger: getMeLedger() });
});

app.post("/api/chat", async (c) => {
  const body = await c.req.json<{ roundId?: string; personId?: string; text: string }>();
  const personId = body.personId ?? getCurrentUser().id;
  const author = getState().people.find((person) => person.id === personId);
  if (!author) {
    return c.json({ error: "Author not found" }, 404);
  }

  const message = createChatMessage({
    roundId: body.roundId ?? "round_kuhl_seed",
    personId,
    text: body.text,
  });
  const extraction = await extractKnowledgeNodes({ message, author });
  addKnowledgeNodes(extraction.nodes);

  return c.json({ message, ...extraction }, 201);
});

const port = Number(process.env.PORT ?? 3000);

serve(
  {
    fetch: app.fetch,
    port,
  },
  (info) => {
    console.log(`KiezKapital listening on http://localhost:${info.port}`);
  },
);
