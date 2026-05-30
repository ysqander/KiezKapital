# KiezKapital Live Skeleton Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the static KiezKapital mock into a Hono-served TypeScript app with typed seed data, deterministic scoring, and API/LLM skeletons ready for the live demo.

**Architecture:** Keep `kiezkapital-demo.html` unchanged as the fallback mock. Serve a copied `public/index.html` from a Hono server and expose JSON API routes backed by an in-memory store loaded from `data.json`. The deterministic ranking functions are pure and unit-tested; Anthropic/Codex integration sits behind server-side modules and degrades to fallback output.

**Tech Stack:** Node.js, TypeScript strict mode, Hono, `@hono/node-server`, Zod, Anthropic SDK, Vitest, TSX.

---

### Task 1: Project Skeleton

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.gitignore`
- Create: `.env.example`
- Copy: `public/index.html` from `kiezkapital-demo.html`

- [x] Add scripts for `dev`, `typecheck`, and `test`.
- [x] Ignore secrets, dependencies, build output, and macOS metadata.
- [x] Preserve `kiezkapital-demo.html` as the static fallback.

### Task 2: Domain Data And Store

**Files:**
- Create: `src/types.ts`
- Create: `data.json`
- Create: `src/store.ts`

- [x] Model people, intents, startups, rounds, backings, chat messages, knowledge nodes, asks, ask matches, and contributions.
- [x] Load seed data into memory at boot.
- [x] Expose reset and mutation helpers for demo-safe state.

### Task 3: Deterministic Scoring

**Files:**
- Create: `src/scoring.ts`
- Create: `tests/scoring.test.ts`

- [x] Implement startup intent ranking.
- [x] Implement ask-to-person ranking with cited source reasons.
- [x] Verify fallback ranking keeps Lena first for the Kreuzberg building-manager ask.

### Task 4: Server And API Routes

**Files:**
- Create: `src/server.ts`

- [x] Serve static files from `public`.
- [x] Add `/api/reset`, `/api/circle/:roundId`, `/api/me`, `/api/intent`, `/api/backings`, `/api/asks`, `/api/asks/:id/matches`, `/api/asks/:id/respond`, `/api/contributions/:id/verify`, and `/api/chat`.
- [x] Keep all mutations in memory for the demo.

### Task 5: LLM Skeleton

**Files:**
- Create: `src/llm/anthropic.ts`
- Create: `src/llm/prompts.ts`
- Create: `src/llm/extract.ts`
- Create: `src/llm/matchAsk.ts`

- [x] Centralize the Anthropic client and model names.
- [x] Return deterministic fallback output when `ANTHROPIC_API_KEY` is absent.
- [x] Validate structured LLM output with Zod before exposing it to routes.

### Task 6: Verification

- [x] Run `npm install`.
- [x] Run `npm run typecheck`.
- [x] Run `npm run test`.
- [x] Start the local dev server and confirm the mock is served from Hono.
