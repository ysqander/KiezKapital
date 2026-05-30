# KiezKapital — Product & Engine Spec

This is the detailed reference for the build. CLAUDE.md handles *how to work in the repo*; this file
handles *what to build*. Section numbers are referenced from CLAUDE.md.

---

## 1. Vision

> **Put your money and your skills behind the city you believe in.**

Private capital from ordinary people doesn't reach early-stage Berlin startups, because the networks
that connect founders to backers and mentors are closed and relationship-based. KiezKapital opens a
new channel that does not depend on warm intros:

1. Citizens declare a **Capital Intent** (causes, ticket size, risk, how they want to help, location).
2. The platform **matches** them to startups and explains *why*, in plain language.
3. They **back** a startup with a one-off ticket as part of a **funding circle** (citizens + angels +
   family businesses + a lead investor), and get **tax relief** on the investment.
4. After investing, they stay in the **Kiez** — a community layer where founders post Berlin-specific
   **asks**, and the platform matches those asks to the *right circle members* using a **knowledge
   graph** it builds from profiles and circle conversations.
5. Helping is rewarded with **Kiez Credit** — city-funded vouchers, valued at fair market rates, that
   can only be spent backing more startups. This turns expertise into capital and pulls citizens up a
   ladder from first-time backer toward co-investing angel.

**The civic thesis (say this to judges):** the *city* is the market-maker. It pays — in tax relief on
cash, and in Kiez Credit for verified expertise — to route private capital and skills into startups.
Credit only flows back into more backing, so it's a closed civic-capital loop, not charity.

---

## 2. Glossary

- **Kiez** — Berlin word for neighbourhood. Here, the community/asks layer that lives across the app.
- **Capital Intent** — a citizen's profile of causes, ticket, risk, help offered, location.
- **Funding Card** — a startup's transparent round profile (mission, traction, use of funds, asks).
- **Funding circle** — everyone backing one startup's round; the home for chat + asks afterward.
- **Ask** — a founder's Berlin-specific request (intro / know-how / pilot user / short call).
- **Knowledge node** — a single structured, provenance-tagged fact about a person.
- **Kiez Credit** — city-funded voucher earned for verified contributions; spendable only on backing.
- **Tax relief** — city/state relief on a citizen's cash investment (config rate, default 30%).
- **Assist / contribution** — an act of help (intro, feedback, mentoring, knowledge share).

---

## 3. Domain model (entities)

Mirror these in `/types` and `prisma/schema.prisma`. Money is stored in **euro cents (int)**.

**Person** — `id, name, role (citizen|angel|family|founder), bezirk, languages[], bio`.
**CapitalIntent** — `personId, causes[], ticketCents, risk (steady|balanced|bold), helpOffered[],
  locationPref (berlin|germany|europe)`. (For citizens.)
**Startup** — `id, name, oneLiner, mission, causes[], founderType (immigrant?), bezirk, risk,
  traction (json), useOfFunds (json), needs[] (help types), minTicketCents`.
**Round** — `id, startupId, targetCents, committedCents, status, tiers (json: citizen/angel/family/lead
  amounts & counts)`. See §6.
**Backing** — `id, personId, roundId, amountCents, status (interested|committed), createdAt`.
**KnowledgeNode** — see §4.2: `id, personId, predicate, object, tags[], source, sourceRef, confidence
  (0–1), visibility (private default), createdAt`.
**Ask** — `id, startupId, authorPersonId, kind (intro|knowhow|pilot|call), text, tags[], bezirk,
  deadline, status (open|matched|solved)`.
**AskMatch** — `id, askId, personId, score, reasons (json: {text, source, sourceRef}[]), status`.
**Contribution** — `id, personId, askId?, type, description, effort (e.g. "2h"), valuationCents,
  verifiedByPersonId?, rewardCreditCents, createdAt`. See §4.4.
**LedgerEntry** — normalized money/credit movements; or derive the three "You" sections from
  `Backing` (investments), `Contribution` (contributions), and computed incentives (§4.4).

---

## 4. The engines

> **Deterministic-first rule (critical).** Every engine produces a complete, correct result with
> *pure functions only* (`/lib/scoring`, no network, no LLM). The LLM is an optional enrichment layer
> that rewrites/clarifies the human-readable reasons. If the API key is missing or a call fails, the
> deterministic output must render unchanged. The stage demo must never depend on a live call.

### 4.1 Intent Matching (citizen → startups)

Input: a `CapitalIntent`. Output: startups ranked by `score`, each with up to 3 `reasons`.

```
score = causeOverlap   (max 35)   // proportion of citizen causes the startup matches
      + needsHelpOverlap (max 20)  // startup needs ∩ citizen helpOffered
      + riskFit          (max 20)  // exact = 20, adjacent = 11, far = 3
      + locationFit      (max 10)  // berlin↔berlin, or citizen pref wider than berlin
      + founderStoryFit  (max 10)  // e.g. immigrant founder ∩ "Immigrant founders" cause
      + urgency          (max 5)   // round closing / time-sensitive
normalize → display as 60–98% so demos look strong (keep raw score for sorting)
```

For each contributing factor, push a reason string: *"you care about climate resilience"*, *"they
need your marketing"*, *"the founder is right here in Berlin"*. Compose the top 3 into the
"matched because …" sentence. (This matches the mockup's logic — reuse it.)

### 4.2 Knowledge Graph (the hidden-network IP)

A person-centric **entity-attribute store with provenance**. Each fact is one node:

```
KnowledgeNode {
  personId
  predicate: 'knows_person' | 'knows_place' | 'has_skill' | 'has_experience' | 'offers_help'
  object:    free text, e.g. "building manager in Kreuzberg (cousin Tobias, Görlitzer Park)"
  tags:      normalized keywords, e.g. ["building management","kreuzberg","real estate"]
  source:    'profile' | 'circle_chat' | 'past_ask'
  sourceRef: id of the message / profile field / ask it came from
  confidence: 0–1
  visibility: 'private'   // used only for matching; never shown publicly to others
}
```

**Extraction pipeline (`/lib/llm/extractors.ts`):** when a circle-chat message is posted (or on a
batch over seed messages), send it to **Haiku** with a strict prompt: *"Extract any durable facts
about the author that could help match them to founder needs. Return JSON array of
{predicate, object, tags, confidence}. Only facts the message clearly supports. No speculation."*
Validate with Zod, attach `source='circle_chat'` + `sourceRef=messageId`, store. Profile fields
seed nodes directly with `source='profile'`. This is the **"KiezKapital learned something"** moment.

**Privacy:** nodes are `private`; they power matching and produce a reason for the *owner* ("you
mentioned …"), but are never exposed to other users as raw data. Owner can view/delete their nodes
(the "What the Kiez knows about you" panel).

### 4.3 Ask Matching (founder ask → people) — *the standout demo*

Reverse of 4.1. Input: an `Ask`. Output: ranked people, each with reasons that **cite their source**.

1. **Candidate retrieval** — gather people in the startup's circle whose `KnowledgeNode.tags` or
   `helpOffered` overlap the ask's `tags`/`kind`. (Deterministic: tag/keyword overlap. Upgrade:
   embed the ask text and node objects, cosine-rank with `pgvector`.)
2. **Scoring** (`/lib/scoring`):
```
score = knowledgeMatch (max 45)  // strength of node↔ask overlap (tag hits × confidence)
      + helpFit         (max 20)  // person offered exactly this kind of help
      + locationFit      (max 15)  // person in the ask's bezirk
      + roleBoost        (max 10)  // angel/family/founder can sometimes help more
      + recency          (max 10)  // node freshness
```
3. **Explainability with provenance** — for the top node behind each person, emit
   `{text: "knows a building manager in Kreuzberg", source: "circle_chat", sourceRef: msgId}`.
   The UI renders the reason **and** a source pill (circle chat / profile / past ask). This is the
   trust unlock — never show a match without it.
4. LLM enrichment (Sonnet, optional): rewrite the reason into one warm sentence; deterministic string
   stays as fallback.

### 4.4 Incentive Ledger — three clean sections

The "You" tab separates three concepts that must **not** be mixed (this was a deliberate fix):

**1 · Financial investments** — `Backing` records. One-off tickets per round. Total invested.
Flagged as tax-advantaged (relief computed in section 3 below).

**2 · Contributions** — `Contribution` records. In-kind help, valued at **fair market rates** (not
token amounts): e.g. a 2-hour go-to-market review ≈ €200; a high-value warm intro ≈ €150. The
**city funds** a matching **Kiez Credit** reward (`rewardCreditCents`). Contributions should be
**verified** by the founder who received them (`verifiedByPersonId`) before credit is granted —
this is the anti-abuse story; surface a "verified ✓" marker. Total Kiez Credit earned.

**3 · How the city backs you (incentives)** — *benefits, not impact*:
- **Kiez Credit balance** = Σ rewardCredit − credit spent on backings. Spendable only on backing.
- **Tax relief** = `investedCents × reliefRate` (config, default 0.30).
Both are **city-funded incentives**; model them as config-driven values, not live integrations.

**Anti-abuse (have an answer ready):** per-person credit cap per period; credit only on verified
contributions; valuations from a fixed rate card, not self-reported. Keep these as config constants.

---

## 5. API surface (route handlers under `/app/api`)

```
POST /api/intent            save CapitalIntent → returns ranked matches (4.1)
GET  /api/startups/:id      Funding Card
POST /api/backings          create a backing (status=interested) → updates Round.committed
GET  /api/circle/:roundId   members, chat messages, open asks
POST /api/chat              post a message → triggers extraction (4.2) → returns any new nodes
GET  /api/asks/:id/matches  ranked people + reasons + sources (4.3)
POST /api/asks/:id/respond  log a Contribution (status pending verification)
POST /api/contributions/:id/verify   founder confirms → grants Kiez Credit
GET  /api/me                profile, knowledge nodes, the three ledger sections (4.4)
```

LLM endpoints (extraction, enrichment) are called *server-side from these handlers*, never the client.

---

## 6. Rounds & cap table

A round is composed of tiers; citizens are the broad base, big checks layer on top. Default
proportions (tune per startup): **citizens 10% · angels 23% · family businesses 27% · lead 40%**.
Counts derive from amounts (citizens ≈ tierCents / €300; angels ≈ tierCents / €25k; family 2; lead 1).
Example — Kühl seed: target €1.5M, committed €1.1M (73%):

| Tier | Who | Amount |
|---|---|---|
| Citizens | ~500 × €300 (incl. Lena) | €150k |
| Angels | ~14 | €345k |
| Family businesses | 2 | €405k |
| Lead investor | 1 | €600k |

Render as a stacked bar + legend (mockup already does this). A `Backing` adds to `committedCents`.

---

## 7. Screens & flows

Rebuild from `/design/kiezkapital-demo.html` (the validated mockup). Two phases:

**Sign-up (linear):** Welcome → Capital Intent quiz → Matches (with reasons) → Funding Card →
Funding circle (cap-table breakdown + signal) → "You're in" → **Enter your circle**.

**In-app (tabbed): Circle · Kiez Board · You.**
- **Circle:** members + round summary + live chat (where extraction happens — show the "learned"
  insight card) + the ask that needs you.
- **Kiez Board:** open asks across founders; the one the user matches is highlighted.
- **Ask detail:** the ask + ranked people with reasons **and source pills** (the hero).
- **Respond:** why-you (cites the source) + how-to-help options (each shows the city reward) + note.
- **Confirmation:** founder thanks + "learned something new" + credit granted + ladder nudge.
- **You:** the three ledger sections (4.4) + "What the Kiez knows about you" (4.2) + citizen→angel ladder.

---

## 8. Design tokens (match the mockup exactly)

Warm editorial "civic finance" — not fintech purple. Fonts: **Fraunces** (display, 500–600) +
**Hanken Grotesk** (body). Background is paper/cream, never white.

```css
--cream:#F4ECDD; --paper:#FFFDF8; --paper-2:#FBF5E9;
--ink:#231D16; --ink-soft:#6A6155; --ink-faint:#9A9082;
--heart:#E2502E; --heart-deep:#B83A1E; --heart-wash:#FBE4DC;   /* citizens / primary actions */
--sage:#3F7355; --sage-wash:#E4EFE5;                            /* founders / growth / explainability */
--gold:#B5832A; --gold-wash:#F4E9D0;                            /* angels / family biz / incentives */
```
Rounded cards (16–22px), soft shadows, staggered fade-up on entry, render in a phone frame on desktop.
Role colour mapping is load-bearing: citizen=heart, angel=gold, family=sage, founder=ink.

---

## 9. Seed data (the demo circle)

Seed enough that the engines have something real to chew on:
- **People:** Lena (citizen, Kreuzberg, B2B SaaS marketing — current user), Amira (founder, Kühl),
  Markus (angel, ex-proptech), Sofia (citizen, Neukölln, "intros & network"), Petra (family business,
  Neukölln roofs), Yusuf (founder, Nessa), Jonas (citizen, fintech ops).
- **Startups/Rounds:** Kühl (€1.5M, climate rooftops), Nessa (€900k, multilingual therapy), Veo
  (€2.5M, on-device grid AI).
- **Circle chat (Kühl):** Amira asks for Kreuzberg building managers → **Lena replies she knows one
  (cousin Tobias near Görli)** → this message is the one extraction turns into a knowledge node.
- **Asks:** Kühl "intro to a building-management firm in Kreuzberg" (Lena is match #1), Nessa
  "Steuerberater for SaaS GmbHs", Veo "15 min with an IBB/Berlin Partner grant winner", Kühl
  "2 pilot rooftops in Neukölln".
- **Knowledge nodes:** seed a few from profiles; let the extractor produce Lena's Kreuzberg node live.

---

## 10. Golden-path demo script (target ≤ 90s)

1. **Sign up as Lena** — pick causes (Climate, Immigrant founders, European AI), €300 one-off,
   Balanced, Marketing, Berlin. → matched to **Kühl 95%** with a reason. Back it. "You're in."
2. **Enter the circle** — scroll the chat; Lena's "I know a building manager" message turns into a
   **knowledge node** in front of the judges ("KiezKapital learned something").
3. **Open Kühl's ask** ("intro to a building-management firm in Kreuzberg") — engine ranks **Lena #1**
   with the reason *and source* ("knows a building manager in Kreuzberg · circle chat").
4. **Respond** → "I'll make the intro" (city reward €150) → confirmation: credit granted, the Kiez got
   smarter (1,412 → 1,413), ladder nudge.
5. **You tab** — three clean sections: invested €300 · contributions worth €350 in city-funded Kiez
   Credit · incentives (€350 balance + €90 tax relief). Close on the civic-loop one-liner.

Provide `?demo=1` to preload this state so the presenter can jump to any beat.

---

## 11. Out of scope (stub, don't build)

Real payments/escrow; KYC/AML; securities & crowdfunding compliance; accreditation; live tax-authority
or city-treasury integration; production auth (hardcode Lena for the demo). Backings are "confirm
interest" records. Tax relief and Kiez Credit are config-driven ledger values. State this on the
relevant screens so it's clearly intentional.

---

## 12. LLM usage notes

- Server-side only via `@anthropic-ai/sdk`; key in `.env.local`. Never call the API from the browser.
- **Extraction:** `claude-haiku-4-5-20251001` (fast/cheap, high volume). Strict JSON, Zod-validated,
  low temperature. Prompt for facts the text clearly supports; drop low-confidence nodes.
- **Reasoning/enrichment:** `claude-sonnet-4-6` for one-sentence reason rewrites and optional
  founder-card parsing from a pasted deck. Always keep the deterministic string as fallback.
- Consider tool-use / structured output for stricter JSON. Log token usage; cache extraction results
  on the message so re-runs are free during the demo.
