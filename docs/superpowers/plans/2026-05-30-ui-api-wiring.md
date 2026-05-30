# KiezKapital UI API Wiring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Convert the served live UI from hardcoded demo data to a thin API client while keeping `kiezkapital-demo.html` untouched as the stage backup.

**Architecture:** Keep the validated HTML/CSS composition intact. Move only the live copy at `public/index.html` toward API-backed state by adding a small external `public/app.js` client and calling the Hono routes built in the skeleton. If an API call fails, render the current hardcoded data so the demo never blanks.

**Tech Stack:** Existing static HTML/CSS, browser `fetch`, EventSource for SSE, Hono API, TypeScript server.

---

### Task 1: Split Live Client From Backup Mock

**Files:**
- Modify: `public/index.html`
- Create: `public/app.js`
- Do not modify: `kiezkapital-demo.html`

- [x] **Step 1: Preserve the backup**

Run:

```bash
cmp -s kiezkapital-demo.html public/index.html && echo "live copy currently matches backup"
```

Expected before edits: prints `live copy currently matches backup`.

- [x] **Step 2: Move the live JavaScript**

In `public/index.html`, leave all markup and styles intact. Replace the inline `<script>...</script>` block at the end with:

```html
<script src="/app.js"></script>
```

Copy the old inline script body into `public/app.js` first, so the UI behavior remains identical before API changes.

- [x] **Step 3: Verify unchanged UI behavior**

Run:

```bash
npm run typecheck
npm run test
```

Expected: both pass. Then open `http://localhost:5173/` and click through welcome → matches → circle.

### Task 2: Add A Small API Client Layer

**Files:**
- Modify: `public/app.js`

- [x] **Step 1: Add fetch helpers at the top of `public/app.js`**

Add:

```js
const API = {
  async get(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`${path} failed: ${res.status}`);
    return res.json();
  },
  async post(path, body = {}) {
    const res = await fetch(path, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`${path} failed: ${res.status}`);
    return res.json();
  }
};

const live = {
  circle: null,
  me: null,
  matchTrace: [],
  apiReady: false
};
```

- [x] **Step 2: Hydrate app state on startup**

After `buildIntent(); setStep(0);`, replace with:

```js
async function boot() {
  buildIntent();
  setStep(0);
  try {
    await API.post('/api/reset');
    live.circle = await API.get('/api/circle/round_kuhl_seed');
    live.me = await API.get('/api/me');
    live.apiReady = true;
  } catch (err) {
    console.warn('KiezKapital API unavailable; static fallback remains active', err);
  }
}

boot();
```

- [x] **Step 3: Verify fallback is non-destructive**

Stop the server, open `public/index.html` through any static server, and confirm the old hardcoded flow still works. Then restart Hono.

### Task 3: Wire Sign-Up Mutations

**Files:**
- Modify: `public/app.js`

- [x] **Step 1: Send the capital intent to the API**

In `primary()`, when `step===1`, call:

```js
const intentPayload = {
  causes: Array.from(state.causes),
  ticketCents: state.amount * 100,
  risk: {low: 'steady', med: 'balanced', high: 'bold'}[state.risk],
  helpOffered: Array.from(state.help),
  locationPref: state.loc
};
```

Then try `POST /api/intent`. If it succeeds, adapt returned matches into the existing `matched` rendering format. If it fails, use existing `buildMatches()`.

- [x] **Step 2: Persist the backing**

When confirming interest on `step===4`, before `buildDone(); setStep(5);`, call:

```js
await API.post('/api/backings', {
  roundId: 'round_kuhl_seed',
  amountCents: state.amount * 100
});
live.me = await API.get('/api/me');
```

If this fails, continue to the receipt screen using the existing static state.

- [x] **Step 3: Verify ledger mutation**

Run:

```bash
curl -sS -X POST http://localhost:5173/api/reset >/dev/null
curl -sS -X POST http://localhost:5173/api/backings \
  -H 'content-type: application/json' \
  -d '{"roundId":"round_kuhl_seed","amountCents":30000}' | jq '.ledger.investments.totalCents'
```

Expected: `30000`.

### Task 4: Wire The Wow Moment

**Files:**
- Modify: `public/index.html`
- Modify: `public/app.js`

- [x] **Step 1: Add a live ask composer to the Kiez Board**

In `v-board`, above the open asks list, add a compact input block using existing styles:

```html
<div class="card" style="margin-top:14px">
  <div class="sec" style="margin:0 0 10px">Create a live founder ask</div>
  <textarea id="new-ask-text" rows="3">Need a Kreuzberg building manager for 6 rooftop pilots this summer.</textarea>
  <button class="btn sage" style="margin-top:10px" onclick="createLiveAsk()">Match this ask live</button>
  <div class="tiny" id="live-ask-status" style="margin-top:8px"></div>
</div>
```

- [x] **Step 2: Add `createLiveAsk()`**

In `public/app.js`, add:

```js
async function createLiveAsk() {
  const text = document.getElementById('new-ask-text').value.trim();
  const status = document.getElementById('live-ask-status');
  if (!text) return;
  status.textContent = 'Creating ask...';
  try {
    const { ask } = await API.post('/api/asks', {
      text,
      kind: 'intro',
      bezirk: 'Kreuzberg',
      tags: ['building management', 'kreuzberg', 'rooftops', 'intro']
    });
    status.textContent = 'Streaming grounded matches...';
    await openLiveAsk(ask.id);
  } catch (err) {
    status.textContent = 'Live API unavailable. Static ask remains ready.';
    console.warn(err);
  }
}
```

- [x] **Step 3: Add SSE match streaming**

Add:

```js
async function openLiveAsk(askId) {
  live.matchTrace = [];
  const events = new EventSource(`/api/asks/${askId}/matches?stream=1`);
  events.addEventListener('trace', (event) => {
    live.matchTrace.push(JSON.parse(event.data).text);
    document.getElementById('live-ask-status').textContent = live.matchTrace.join(' · ');
  });
  events.addEventListener('matches', (event) => {
    events.close();
    const result = JSON.parse(event.data);
    renderApiMatches(result.matches);
  });
}
```

Implement `renderApiMatches(matches)` by mapping person IDs to the existing ask detail card structure. If this is too slow, render the top 3 as simple `.person` rows in `#ask-people` and show `v-ask`.

- [x] **Step 4: Verify live ask path**

Run Hono, open `http://localhost:5173/`, enter the app, open Kiez Board, type a new ask, and confirm trace text plus ranked people appear.

### Task 5: Wire Chat Extraction And Ledger

**Files:**
- Modify: `public/index.html`
- Modify: `public/app.js`

- [x] **Step 1: Add a chat input to the Circle tab**

Below the seed chat feed in `v-circle`, add:

```html
<textarea id="chat-text" rows="2">I know a building manager named Tobias near Görlitzer Park who can talk rooftops.</textarea>
<button class="btn sage" style="margin-top:10px" onclick="postLiveChat()">Post and extract knowledge</button>
<div class="tiny" id="chat-status" style="margin-top:8px"></div>
```

- [x] **Step 2: Add `postLiveChat()`**

In `public/app.js`, add:

```js
async function postLiveChat() {
  const text = document.getElementById('chat-text').value.trim();
  const status = document.getElementById('chat-status');
  if (!text) return;
  status.textContent = 'Extracting knowledge...';
  try {
    const result = await API.post('/api/chat', { roundId: 'round_kuhl_seed', text });
    status.textContent = result.nodes.length
      ? `KiezKapital learned: ${result.nodes[0].object}`
      : 'No durable knowledge found in this message.';
    live.me = await API.get('/api/me');
  } catch (err) {
    status.textContent = 'Extraction unavailable. Seed insight remains visible.';
    console.warn(err);
  }
}
```

- [x] **Step 3: Verify extraction path**

Run:

```bash
curl -sS -X POST http://localhost:5173/api/chat \
  -H 'content-type: application/json' \
  -d '{"text":"I know a building manager named Tobias near Görlitzer Park who can talk rooftops."}' | jq '.nodes[0].source'
```

Expected: `"circle_chat"`.

### Task 6: Demo Verification

**Files:**
- No code files unless fixing bugs found during verification.

- [x] **Step 1: Run automated checks**

Run:

```bash
npm run typecheck
npm run test
```

Expected: both pass.

- [x] **Step 2: Run smoke checks**

Run:

```bash
curl -sS http://localhost:5173/api/health
curl -sS http://localhost:5173/api/asks/ask_kuhl_kreuzberg_intro/matches | jq '.matches[0].personId'
curl -sS -o /tmp/kiez-backup.html -w '%{http_code}\n' http://localhost:5173/kiezkapital-demo.html
```

Expected:

```text
{"ok":true}
"person_lena"
200
```

- [x] **Step 3: Manual 90-second dry run**

Run the golden path:

1. Welcome → intent → matches.
2. Back Kühl.
3. Enter circle.
4. Post chat and show learned node.
5. Create a brand-new ask from the Kiez Board.
6. Show streamed trace and ranked matches with source pills.
7. Respond and verify ledger updates.

If live API/LLM behavior fails, use `http://localhost:5173/kiezkapital-demo.html` as the visual backup.
