# KiezKapital

KiezKapital is a hackathon demo for a civic capital router for Berlin startups.
Citizens back local companies from their interests and skills, then the platform
routes founder asks to the right people in the funding circle.

## Demo

- Main app: `http://localhost:5173/`
- Backup static mock: `http://localhost:5173/kiezkapital-demo.html`

The right-side founder panel can route arbitrary founder asks through:

1. Claude ask structuring
2. OpenAI embedding retrieval over synthetic Berlin personas
3. deterministic reranking
4. Claude grounded match reasoning with cited evidence

If live APIs fail, the deterministic fallback still returns cited matches.

## Setup

```bash
npm install
cp .env.example .env
```

Add keys to `.env`:

```bash
ANTHROPIC_API_KEY=...
OPENAI_API_KEY=...
```

For a fast stage demo, warm the embedding cache before presenting:

```bash
npm run warm:embeddings
```

`data.embeddings.json` is generated locally and ignored by git.

## Run

```bash
PORT=5173 npm run dev
```

## Quality Checks

```bash
npm run typecheck
npm run test
```

## Project Shape

- `public/index.html` and `public/app.js`: live demo UI
- `src/server.ts`: Hono server and API/SSE routes
- `src/llm`: Claude structuring, extraction, and grounded reasoning
- `src/search`: embedding retrieval and reranking
- `src/scoring.ts`: deterministic fallback ranking
- `data.json`: synthetic Berlin demo graph
- `scripts/`: data generation and embedding warmup

All demo data is synthetic.
