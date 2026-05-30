# CLAUDE.md

> Operational guide for building **KiezKapital** in a short hackathon window (~2h of agentic coding).
> Full product detail is in **[SPEC.md](./SPEC.md)**; the validated visual language is in
> **[public/index.html](./public/index.html)** (the existing mockup — keep its look exactly).
>
> **Precedence:** where this file and SPEC.md differ on *stack* or *how the engines are implemented*,
> **this file wins** (SPEC.md was written for a Next.js + pure-scoring version). SPEC.md remains
> authoritative for the **product, domain model, ledger sections (§4.4), design tokens (§8), seed
> data (§9), and demo script (§10)**.

## What this is

KiezKapital is a **civic capital router** for Berlin startups: citizens back founders starting from
what they care about (not who they know), then keep helping between rounds in a community layer where
founders post Berlin-specific **asks** and the platform matches them to the right circle members.

The hackathon goal is to make the **intelligence** real and obviously impressive — not a scoring
formula. See "The technical story" below; protect those features, don't simplify them away.

## The technical story (what makes this impressive — keep it intact)

The matching is **retrieval-augmented LLM reasoning**, not a weighted formula:

1. **Knowledge extraction.** Messy circle-chat messages are sent to Claude, which returns structured,
   provenance-tagged **knowledge nodes** (`extract.ts`). Unstructured → structured, live.
2. **Grounded ask-matching.** Given a founder ask + the circle's knowledge graph, Claude returns
   **ranked people with cited reasons** that point back to the source message/profile (`matchAsk.ts`).
   It **generalizes to asks never seen before** — the headline differentiator vs a formula.
3. **Streaming.** Both stream over SSE so judges watch it think.
4. **Scale story (don't build unless time):** at demo scale the whole graph fits in the prompt, so
   "retrieval" = pass the graph to Claude. The scale answer is vector search (pgvector / Voyage
   embeddings); mention it, don't implement it.

**Deterministic safety net (mandatory):** `scoring.ts` computes a complete, correct fallback ranking
with pure functions, no network. Always compute it first; the LLM *enriches* on top. If the API key is
missing or a call fails, the fallback renders unchanged. The stage demo must never depend on a live call.

## Tech stack (decided — lean, no framework)

- **Node + TypeScript**, **Hono** server. Serves the static HTML mock(s) *and* the API + SSE. (Bun ok.)
- **No React.** The existing mock in `/public` is the UI; its inline JS becomes a thin fetch client.
- **JSON persistence, server-side.** `data.json` is the seed, loaded into an in-memory store at boot.
  Mutations (backings, contributions, new knowledge nodes) update memory; optionally flush to disk.
  A `POST /api/reset` reseeds from `data.json` for clean demo run-throughs.
- **Anthropic SDK** (`@anthropic-ai/sdk`), **server-side only**, key in `.env`. Models:
  `claude-haiku-4-5-20251001` for extraction (fast/cheap); `claude-sonnet-4-6` for match reasoning.
  Use **tool-use / structured output** and **Zod-validate** every result.

## Repo layout (target)

```
/public
  index.html          the mock, served at /  (visual source of truth — match it)
  app.js              thin client: fetch the API, render into the mock's screens
/src
  server.ts           Hono: static files + /api routes + SSE
  store.ts            in-memory store loaded from data.json; mutations; optional fs flush; reset
  scoring.ts          DETERMINISTIC prefilter + baseline ranking (pure, unit-tested) ← demo safety net
  types.ts            shared domain types (mirror SPEC.md §3)
  llm/
    anthropic.ts      SDK client (server-side)
    extract.ts        chat message → knowledge nodes (Haiku, structured, Zod)
    matchAsk.ts       ask + knowledge graph → ranked people + grounded cited reasons (Sonnet, SSE)
    prompts.ts        prompt templates
data.json             seed: people, startups, rounds, circle, chats, asks, knowledge nodes (SPEC.md §9)
.env                  ANTHROPIC_API_KEY=...
CLAUDE.md  SPEC.md
```

## Commands

```bash
npm install
cp .env.example .env        # add ANTHROPIC_API_KEY
npm run dev                 # Hono with watch, serves mock at http://localhost:3000
npm run typecheck
npm run test                # unit tests for scoring.ts (the deterministic fallback)
```

## API surface (Hono route handlers)

```
GET  /                         → public/index.html (the mock)
GET  /api/circle/:roundId      members, round totals, chat messages, open asks
POST /api/chat                 post message → extract.ts → returns new knowledge nodes (SSE optional)
GET  /api/asks/:id/matches     LLM-reasoned ranked people + cited reasons (SSE stream); fallback to scoring.ts
POST /api/asks                 create an ask (powers the "type a brand-new ask live" demo beat)
POST /api/asks/:id/respond     log a Contribution (pending verification)
POST /api/contributions/:id/verify   founder confirms → grant city-funded Kiez Credit
POST /api/backings             create a backing → updates Round.committed
GET  /api/me                   the three ledger sections (SPEC.md §4.4) + this user's knowledge nodes
POST /api/reset                reseed from data.json (run before each demo)
```

All Anthropic calls happen inside these handlers — never from the browser.

## Conventions

- **TypeScript strict**; no `any` in `/src/llm` or `scoring.ts`.
- **Secrets stay server-side.** Key in `.env` only; never shipped to `/public`.
- **Deterministic fallback is non-negotiable.** Compute `scoring.ts` result first, enrich with the LLM,
  degrade gracefully to the fallback on any error. Never let a live call gate what renders.
- **Provenance is mandatory.** Every knowledge node and every match reason carries a
  `source` (`profile | circle_chat | past_ask`) + `sourceRef`. Never show a match without reason + source.
- **Validate all LLM output** with Zod; on parse failure, fall back, don't crash.
- **Match the mock.** Colours/fonts/radii/components come from `/public/index.html` (tokens: SPEC.md §8).
  Role colours are load-bearing: citizen=heart, angel=gold, family=sage, founder=ink.
- Keep the knowledge graph small enough to fit one prompt (demo scale) — that's why no vector DB yet.

## Build plan (~2h, in order; each step demoable on its own)

1. **(~20m) Serve + data.** Hono serves the mock at `/`; lift the mock's hardcoded data into
   `data.json`; `store.ts` loads it; the mock fetches `GET /api/circle/:roundId` instead of hardcoding.
2. **(~30m) Live state.** `POST /api/backings`, `/api/asks/:id/respond`, `/verify` mutate the store so
   round totals and the three-section ledger (`GET /api/me`) update live. `POST /api/reset`.
3. **(~40m) Grounded ask-matching (the wow).** `matchAsk.ts`: deterministic prefilter →
   Claude reasons over the circle's knowledge graph → ranked people + cited reasons, streamed via SSE.
   Wire `GET /api/asks/:id/matches` + a free-text box that `POST /api/asks` so you can type a *new* ask
   live and watch it match. Deterministic fallback wired underneath.
4. **(~20m) Live extraction.** `extract.ts`: posting a chat message produces knowledge node(s) that
   appear in the UI ("KiezKapital learned something").
5. **(~10m) Reset + dry run.** Confirm the golden path (SPEC.md §10) runs clean with `/api/reset`.

## Guardrails / out of scope (stub, don't build)

Real payments/escrow, KYC/AML, securities & crowdfunding compliance, accreditation, live tax-authority
or city-treasury integration, production auth (hardcode the current user = Lena). Backings are "confirm
interest" records; tax relief and Kiez Credit are config-driven ledger values. Say so on the screens.

## Definition of done (for the demo)

Served from one Hono process: sign-up → matched startups with reasons → back one → inside the circle →
a chat message becomes a knowledge node live → open (or **type**) a founder ask → Claude streams ranked
people **with cited sources**, including an ask it has never seen → respond → ledger updates
(contribution → city-funded credit). Golden path runs after `POST /api/reset` and renders even if the
Anthropic API is unavailable (deterministic fallback).

---
Read **SPEC.md** for the product, domain model, ledger logic, design tokens, seed data, and demo script.
