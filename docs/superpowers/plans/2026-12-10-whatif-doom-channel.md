# What-If Doom Channel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repurpose the AI-YTA pipeline to produce one daily faceless YouTube Short (plus TikTok/Facebook) in the "What-If Doom" format: wonder→dread arc with suffering stickman + verdict stamp, fully automated except for a human review gate before publish.

**Architecture:** Approach A — rewrite the content layer (ideas, script, visuals) in place; keep render/schedule/publish/CLI. Port `theunfinishedco`'s Node render engine (`@resvg/resvg-js` + FFmpeg) for stickman/flat animation. Add TikTok + Meta publisher adapters. Free LLM via user's freellmapi proxy; edge-tts for narration.

**Tech Stack:** Node.js, FFmpeg, `@resvg/resvg-js`, edge-tts (free Microsoft TTS), freellmapi (OpenAI-compatible proxy), YouTube Data API v3, TikTok Content Posting API, Meta Graph API.

**Spec:** `docs/superpowers/specs/2026-12-10-whatif-doom-channel-design.md`

## Global Constraints

- Zero budget: no paid APIs. LLM calls via freellmapi (OpenAI-compatible). TTS via edge-tts. No ElevenLabs, OpenAI billing, Runway, etc.
- Platform: Windows 11, Node ≥20, FFmpeg in PATH.
- Daily cadence: 1 video/day triggered by user running `npm run daily`.
- Human review gate: user watches rendered MP4, approves/rejects; approved auto-publishes to YouTube + TikTok + Facebook.
- Niche format enforced: wonder→turn→dread→mirror→verdict arc; suffering stickman in every body scene; verdict stamp on end card.
- All secrets via `.env` (no hardcoded keys). OAuth interactive setup for all three platforms.

## Review Focus

1. **Fact accuracy** — a hallucinated "real fact" in the dread beat destroys channel credibility. Test: each vault question's `facts[]` must have `sources[]` (URL or citation); QA blocks if missing.
2. **Arc structure** — script missing the turn line, dread not escalating, mirror not pointing at viewer. Test: QA checks arc markers present and ordered.
3. **Stickman identity** — episode rendered without stickman in body scenes. Test: visual stage asserts `scenes.some(s => s.characters?.includes('stickman'))` for each body scene.
4. **Verdict consistency** — verdict stamp text doesn't match the story outcome. Test: QA compares verdict to last fact.
5. **Publish metadata** — video uploaded with old AI-tools description/hashtags. Test: publisher reads channel config from settings.yaml; integration test verifies new copy appears.

---

### Task 1: Add edge-tts to Voiceover Module

**Files:**
- Modify: `src/modules/voiceover.js`
- Test: `tests/voiceover-edge-tts.test.js`

**Interfaces:**
- Consumes: `getApiKey('edgeTts')` (optional, edge-tts needs no key), text string, duration target
- Produces: `Buffer` (MP3 audio) or `null` on failure

- [ ] **Step 1: Write the failing test**

```javascript
import { generateVoiceover } from '../src/modules/voiceover.js';

test('edge-tts provider generates audio buffer for short text', async () => {
  const audio = await generateVoiceover('Hello world', { provider: 'edge-tts', voice: 'en-US-AriaNeural' });
  expect(audio).toBeInstanceOf(Buffer);
  expect(audio.length).toBeGreaterThan(1000);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/voiceover-edge-tts.test.js -v`
Expected: FAIL — edge-tts not implemented

- [ ] **Step 3: Implement edge-tts provider in `src/modules/voiceover.js`**

Add to `PROVIDER_ORDER`: `['elevenlabs', 'openai', 'edge-tts', 'silent']`.
Add `VOICES.edge-tts = { id: 'en-US-AriaNeural', name: 'Aria' }` (configurable via settings.yaml).
Implement `async function edgeTts(text, voice)` using `edge-tts` npm package or direct Microsoft endpoint call.
Fallback chain: elevenlabs → openai → edge-tts → silent.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/voiceover.js tests/voiceover-edge-tts.test.js
git commit -m "feat(voiceover): add edge-tts as free TTS provider"
```

---

### Task 2: Port theunfinishedco Render Engine (Stickman/Flat Animation)

**Files:**
- Create: `src/modules/visuals/stickman-render.mjs` (port of theunfinishedco `render.mjs`)
- Create: `src/modules/visuals/stickman-scenes/` (scene templates, character SVG definitions)
- Create: `src/modules/visuals/svg-assets/` (backgrounds, props, gradients from theunfinishedco)
- Modify: `src/modules/visuals.js` (integrate new render path)
- Test: `tests/stickman-render.test.js`

**Interfaces:**
- Consumes: `sceneJson` (theunfinishedco schema: hook/plant/premise/turn/climax/twist scenes, each with characters, sets, props, motion splines, text bubbles, safe-zone metadata)
- Produces: `Buffer` (MP4 video) + sidecar JSON with shot timings

- [ ] **Step 1: Write the failing test**

```javascript
import { renderStickmanScene } from '../src/modules/visuals/stickman-render.mjs';

test('renders a minimal 5-second stickman scene to MP4', async () => {
  const sceneJson = { /* minimal valid theunfinishedco scene */ };
  const mp4 = await renderStickmanScene(sceneJson, { style: 'stick', duration: 5 });
  expect(mp4).toBeInstanceOf(Buffer);
  expect(mp4.length).toBeGreaterThan(50000);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/stickman-render.test.js -v`
Expected: FAIL — module not created

- [ ] **Step 3: Port theunfinishedco render engine**

Copy `theunfinishedco/src/render.mjs` → `src/modules/visuals/stickman-render.mjs`.
Fix all absolute paths (`/Users/hussain/dev/...`) to relative/project-root paths using `import.meta.url` or `PROJECT_ROOT` from config.
Copy `whatif-kit/` and `whatif-brand/` asset folders → `src/modules/visuals/svg-assets/`.
Ensure `@resvg/resvg-js`, `ffmpeg-static`, `canvas` (if used) are in dependencies.
Export `renderStickmanScene(sceneJson, opts)` that returns MP4 Buffer.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/visuals/stickman-render.mjs src/modules/visuals/svg-assets/
git commit -m "feat(visuals): port theunfinishedco stickman/flat render engine"
```

---

### Task 3: Script-to-Scene JSON Mapper

**Files:**
- Create: `src/modules/visuals/script-to-scene.js`
- Test: `tests/script-to-scene.test.js`

**Interfaces:**
- Consumes: `script` record (with sections: wonder, turn, dread, mirror, verdict; each has `text`, `visual` hint, `start`, `end`)
- Produces: `sceneJson` (theunfinishedco schema) — one scene per script section; dread section expands to 3–5 sub-scenes (one per fact)

- [ ] **Step 1: Write the failing test**

```javascript
import { scriptToSceneJson } from '../src/modules/visuals/script-to-scene.js';

test('maps wonder→dread script to theunfinishedco scene JSON with 5+ scenes', () => {
  const script = { /* mock script with 5 sections, dread has 3 facts */ };
  const sceneJson = scriptToSceneJson(script);
  expect(sceneJson.scenes.length).toBeGreaterThanOrEqual(6); // wonder, turn, 3x dread, mirror, verdict
  expect(sceneJson.scenes[0].type).toBe('hook');
  expect(sceneJson.scenes.some(s => s.characters?.includes('stickman'))).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/script-to-scene.test.js -v`
Expected: FAIL — module not created

- [ ] **Step 3: Implement mapper**

For each script section, create a theunfinishedco scene:
- `wonder` → hook scene: stickman in neutral pose, question text bubble, Kurzgesagt background
- `turn` → plant scene: stickman reacts, "So we tried it..." text
- `dread` (each fact) → premise/turn/climax scenes: escalating stickman suffering poses, fact text bubbles
- `mirror` → twist scene: stickman safe, viewer-facing text
- `verdict` → end-card scene: frozen frame + stamp overlay (no stickman animation)

Map `section.visual` hints (e.g., `bed`, `lab`, `space`, `collapse`) to `sets` and `props` in scene JSON.
Stickman character: round head, simple body, consistent across scenes.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/visuals/script-to-scene.js tests/script-to-scene.test.js
git commit -m "feat(visuals): add script-to-scene mapper for theunfinishedco format"
```

---

### Task 4: New What-If Idea Vault + Scoring

**Files:**
- Create: `WHATIF_IDEAS.md` (100+ questions in same block format as `200_VIRAL_SHORTS_IDEAS.md`)
- Modify: `src/modules/ideas.js` (add what-if clusters, reinterpret scoring weights)
- Test: `tests/ideas-whatif.test.js`

**Interfaces:**
- Consumes: `WHATIF_IDEAS.md` path
- Produces: Idea records with `cluster` in `{space, body, mind, history, physics, tech}`, scores for `hook`(curiosity), `value`(dread potential), `share`(mirror strength), `execution`(producibility), `facts[]` with `sources[]`

- [ ] **Step 1: Write the failing test**

```javascript
import { parseIdeasVault } from '../src/modules/ideas.js';

test('parses WHATIF_IDEAS.md and detects new clusters', () => {
  const ideas = parseIdeasVault('WHATIF_IDEAS.md');
  const spaceIdea = ideas.find(i => i.cluster === 'space');
  expect(spaceIdea).toBeDefined();
  expect(spaceIdea.facts).toBeInstanceOf(Array);
  expect(spaceIdea.facts[0].sources).toBeInstanceOf(Array);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/ideas-whatif.test.js -v`
Expected: FAIL — vault not created, clusters not added

- [ ] **Step 3: Create vault and update ideas.js**

Create `WHATIF_IDEAS.md` with 100+ questions (drafted by assistant, user-approved). Each block includes `**Facts:**` and `**Sources:**` lines.
In `ideas.js`: add `CLUSTER_KEYWORDS` for `space`, `body`, `mind`, `history`, `physics`, `tech`.
Keep `SCORE_WEIGHTS` labels (hook/value/share/execution) but change numbers per design doc.
Parser regex already extracts custom fields — add `facts` and `sources` extraction.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add WHATIF_IDEAS.md src/modules/ideas.js tests/ideas-whatif.test.js
git commit -m "feat(ideas): add what-if vault with fact chains and new clusters"
```

---

### Task 5: Wonder→Dread Script Generator

**Files:**
- Modify: `src/modules/script.js` (new hook patterns, section weights, LLM system prompt, verdict generation)
- Test: `tests/script-whatif.test.js`

**Interfaces:**
- Consumes: `idea` record (from Task 4), `opts: { duration?, useLlm? }`
- Produces: `script` record with sections `wonder, turn, dread, mirror, verdict`, `verdict` string, `arc: 'wonder_dread'`

- [ ] **Step 1: Write the failing test**

```javascript
import { buildScript } from '../src/modules/script.js';

test('generates wonder-dread arc script with verdict', async () => {
  const idea = { /* mock what-if idea with facts[] */ };
  const script = await buildScript(idea, { duration: 60, useLlm: false });
  expect(script.sections.map(s => s.label)).toEqual(['wonder', 'turn', 'dread', 'mirror', 'verdict']);
  expect(script.verdict).toMatch(/^VERDICT:/);
  expect(script.arc).toBe('wonder_dread');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/script-whatif.test.js -v`
Expected: FAIL — new arc not implemented

- [ ] **Step 3: Implement wonder-dread generator**

Add `WHATIF_HOOK_PATTERNS` (question-led, ≤12 words).
Replace `SECTION_WEIGHTS` with `[wonder:0.12, turn:0.10, dread:0.55, mirror:0.10, verdict:0.13]`.
In `templateBody`: assemble sections from idea's `facts[]` — wonder = question, turn = reframe line, dread = escalating facts, mirror = viewer flip, verdict = stamp text.
LLM system prompt: enforce arc structure, dread escalation, mirror points at viewer, verdict matches outcome.
Template mode must produce valid arc (keyless CI path).

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/script.js tests/script-whatif.test.js
git commit -m "feat(script): add wonder-dread arc generator with verdict"
```

---

### Task 6: Visuals Module Integration (Stickman Path)

**Files:**
- Modify: `src/modules/visuals.js` (new `buildShotList` path for what-if: script → scene JSON → stickman render → shot list)
- Test: `tests/visuals-whatif.test.js`

**Interfaces:**
- Consumes: `script` record (from Task 5)
- Produces: Shot list record with `shots[]` including `stickman-scene` and `verdict-stamp` types; each shot has `asset` (MP4 from stickman render) or `placeholder` gradient

- [ ] **Step 1: Write the failing test**

```javascript
import { buildShotList } from '../src/modules/visuals.js';

test('what-if script produces shot list with stickman scenes and verdict stamp', () => {
  const script = { /* mock wonder-dread script */ };
  const shots = buildShotList(script, { useLibrary: false });
  expect(shots.shots.some(s => s.type === 'stickman-scene')).toBe(true);
  expect(shots.shots.some(s => s.type === 'verdict-stamp')).toBe(true);
  expect(shots.shots.length).toBeGreaterThanOrEqual(7);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/visuals-whatif.test.js -v`
Expected: FAIL — integration not done

- [ ] **Step 3: Wire the pipeline**

In `buildShotList`: detect what-if script (`script.arc === 'wonder_dread'`).
Call `scriptToSceneJson(script)` → `renderStickmanScene(sceneJson)` for each scene → collect MP4 Buffers.
Write MP4s to `output/visuals/assets/<shot-id>.mp4`.
Build shot list with `asset` pointing to rendered MP4s, `type: 'stickman-scene'` or `'verdict-stamp'`.
Fallback: if render fails, use gradient placeholder (keeps pipeline runnable).

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/visuals.js tests/visuals-whatif.test.js
git commit -m "feat(visuals): integrate stickman render path for what-if format"
```

---

### Task 7: QA Agent (Automated Format Checks)

**Files:**
- Create: `src/modules/qa.js`
- Test: `tests/qa.test.js`

**Interfaces:**
- Consumes: `script` record, `shotList` record, `renderedMp4` (Buffer, optional)
- Produces: `{ passed: boolean, issues: string[] }` — blocks publish if `passed === false`

- [ ] **Step 1: Write the failing test**

```javascript
import { qaCheck } from '../src/modules/qa.js';

test('blocks script missing turn line or non-escalating dread', () => {
  const badScript = { /* script missing turn, flat dread */ };
  const result = qaCheck(badScript, {});
  expect(result.passed).toBe(false);
  expect(result.issues.some(i => i.includes('turn'))).toBe(true);
});

test('passes valid wonder-dread script with sources', () => {
  const goodScript = { /* valid script with facts.sources */ };
  const result = qaCheck(goodScript, {});
  expect(result.passed).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/qa.test.js -v`
Expected: FAIL — module not created

- [ ] **Step 3: Implement checks**

Mechanical checks (no LLM):
- Arc structure: sections labels exactly `['wonder','turn','dread','mirror','verdict']`
- Turn line present (index 1, text contains reframe keyword)
- Dread escalation: ≥3 facts in dread section, each with `sources[]` non-empty
- Mirror points at viewer: text contains "you" or "your" in mirror section
- Verdict format: starts with `VERDICT:`
- Stickman in body scenes: shot list has `stickman-scene` for each dread sub-scene
- Verdict matches last fact (string similarity check)

Optional LLM review pass (if freellmapi available): single prompt verifying tone/escalation.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/qa.js tests/qa.test.js
git commit -m "feat(qa): add automated format/arc/fact checks"
```

---

### Task 8: Human Review Gate (CLI)

**Files:**
- Create: `src/cli/review.js`
- Modify: `src/cli/index.js` (add `review` command)
- Test: `tests/review-gate.test.js`

**Interfaces:**
- Consumes: `output/review/pending/` directory (rendered MP4s + script JSON)
- Produces: Moves approved to `output/review/approved/`, rejected to `output/review/rejected/`; updates `queue.json` status

- [ ] **Step 1: Write the failing test**

```javascript
import { reviewPending } from '../src/cli/review.js';

test('review command lists pending videos and accepts approve input', async () => {
  // Mock stdin/stdout
  const result = await reviewPending({ autoApprove: true });
  expect(result.approved.length).toBeGreaterThan(0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/review-gate.test.js -v`
Expected: FAIL — command not created

- [ ] **Step 3: Implement review CLI**

`npm run review` (or `node bin/cli.js review`):
1. Scan `output/review/pending/` for `*.mp4` + `*.json`
2. For each: print title, duration, play video (spawn `ffplay` or open default player), prompt `Approve? [y/n/q]`
3. On `y`: move to `approved/`, update `queue.json` status → `ready_to_publish`
4. On `n`: move to `rejected/`, log reason
5. On `q`: quit, leave rest pending

Simple, no web UI needed for launch.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/cli/review.js src/cli/index.js tests/review-gate.test.js
git commit -m "feat(cli): add human review gate command"
```

---

### Task 9: TikTok Publisher Adapter

**Files:**
- Create: `src/modules/publish/tiktok.js`
- Modify: `src/modules/publish.js` (multi-platform dispatch)
- Test: `tests/publish-tiktok.test.js`

**Interfaces:**
- Consumes: `videoPath` (MP4), `metadata` (title, description, hashtags from settings.yaml), `credentials` (from `.env`: `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_ACCESS_TOKEN`)
- Produces: `{ success: boolean, postId?: string, error?: string }`

- [ ] **Step 1: Write the failing test**

```javascript
import { publishToTikTok } from '../src/modules/publish/tiktok.js';

test('publishToTikTok returns error when credentials missing', async () => {
  const result = await publishToTikTok('/tmp/test.mp4', { title: 'Test' });
  expect(result.success).toBe(false);
  expect(result.error).toMatch(/credentials|token/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/publish-tiktok.test.js -v`
Expected: FAIL — module not created

- [ ] **Step 3: Implement TikTok Content Posting API**

Follow TikTok Content Posting API v2:
1. OAuth 2.0 client credentials flow (or user auth if required) → access token
2. `POST /v2/video/init/` → upload URL
3. Upload MP4 to URL
4. `POST /v2/video/publish/` with title, description, hashtags, privacy_level
5. Handle rate limits, token refresh

Read credentials from `.env` (user provides after developer app approval).
Description/hashtags from `settings.yaml` channel config (not hardcoded).

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2 (mock HTTP for unit test)
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/publish/tiktok.js src/modules/publish.js tests/publish-tiktok.test.js
git commit -m "feat(publish): add TikTok Content Posting API adapter"
```

---

### Task 10: Meta (Facebook/Instagram Reels) Publisher Adapter

**Files:**
- Create: `src/modules/publish/meta.js`
- Modify: `src/modules/publish.js` (dispatch)
- Test: `tests/publish-meta.test.js`

**Interfaces:**
- Consumes: `videoPath`, `metadata`, `credentials` (`.env`: `META_APP_ID`, `META_APP_SECRET`, `META_ACCESS_TOKEN`, `META_PAGE_ID` or `INSTAGRAM_BUSINESS_ID`)
- Produces: `{ success: boolean, postId?: string, error?: string }`

- [ ] **Step 1: Write the failing test**

```javascript
import { publishToMeta } from '../src/modules/publish/meta.js';

test('publishToMeta returns error when credentials missing', async () => {
  const result = await publishToMeta('/tmp/test.mp4', { title: 'Test' });
  expect(result.success).toBe(false);
  expect(result.error).toMatch(/credentials|token/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/publish-meta.test.js -v`
Expected: FAIL — module not created

- [ ] **Step 3: Implement Meta Graph API for Reels**

1. Get long-lived user access token → exchange for page/IG business token
2. `POST /{ig-user-id}/media` with `video_url` (must be publicly accessible) or upload via `POST /{page-id}/video_reels`
3. `POST /{ig-user-id}/media_publish` with `creation_id`
4. Or use Facebook Reels: `POST /{page-id}/video_reels` with `access_token`

Credentials from `.env`. Metadata from `settings.yaml`.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2 (mock HTTP)
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/publish/meta.js src/modules/publish.js tests/publish-meta.test.js
git commit -m "feat(publish): add Meta Graph API adapter for Reels"
```

---

### Task 11: Daily Run Orchestrator + Settings

**Files:**
- Modify: `src/cli/index.js` (add `daily` command)
- Modify: `src/modules/schedule.js` (1/day slot config)
- Modify: `src/config/settings.yaml` (channel config, platform credentials refs, schedule)
- Create: `.env.example` additions (TikTok, Meta, freellmapi keys)
- Test: `tests/daily.test.js`

**Interfaces:**
- Consumes: none (reads vault, runs pipeline)
- Produces: One rendered+QA-passed video in `output/review/pending/`

- [ ] **Step 1: Write the failing test**

```javascript
import { runDaily } from '../src/cli/daily.js';

test('daily command picks idea, generates script, renders, QA, queues for review', async () => {
  const result = await runDaily({ dryRun: true });
  expect(result.stage).toBe('review_pending');
  expect(result.videoPath).toMatch(/\.mp4$/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/daily.test.js -v`
Expected: FAIL — command not created

- [ ] **Step 3: Implement daily orchestrator**

`npm run daily` does:
1. `pickBatch(1)` from what-if vault (freshness + score)
2. `buildScript(idea)` → script
3. `buildShotList(script)` → triggers stickman render
4. `generateVoiceover(script)` → audio
5. `renderVideo(shots, audio)` → final MP4
6. `qaCheck(script, shots, mp4)` → if fail, log and stop
7. Write MP4 + script JSON to `output/review/pending/`
8. Update `queue.json` with slot status `rendered`

Schedule config in `settings.yaml`:
```yaml
weekly_schedule:
  - day: "*"
    slots:
      - time: "18:00"
        type: "whatif"
        count: 1
```

Channel config in `settings.yaml`:
```yaml
channel:
  name: "What If Doom"
  promise: "the channel where a little guy keeps volunteering for doom so you don't have to"
  description: "..."
  hashtags: ["whatif", "science", "history", "stickman"]
  tags: ["what if", "hypothetical", "science facts", "history facts"]
```

`.env.example` adds:
```
FREELLM_API_BASE=https://your-proxy.com/v1
FREELLM_API_KEY=sk-xxx
TIKTOK_CLIENT_KEY=
TIKTOK_CLIENT_SECRET=
TIKTOK_ACCESS_TOKEN=
META_APP_ID=
META_APP_SECRET=
META_ACCESS_TOKEN=
META_PAGE_ID=
EDGE_TTS_VOICE=en-US-AriaNeural
```

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/cli/index.js src/modules/schedule.js src/config/settings.yaml .env.example tests/daily.test.js
git commit -m "feat(cli): add daily orchestrator and channel config"
```

---

### Task 12: OAuth Setup Walkthrough Scripts

**Files:**
- Create: `src/setup/oauth-youtube.js`
- Create: `src/setup/oauth-tiktok.js`
- Create: `src/setup/oauth-meta.js`
- Create: `src/setup/index.js` (main entry: `npm run setup`)
- Test: (manual only — interactive)

**Interfaces:**
- Consumes: `.env` (client IDs/secrets), user interaction
- Produces: `.env` updated with refresh tokens / access tokens

- [ ] **Step 1: Implement YouTube OAuth (existing pattern)**

Use existing `modern-auth.js` / `oauth-server.js` pattern. Interactive: prints auth URL, user pastes code, saves refresh token to `.env`.

- [ ] **Step 2: Implement TikTok OAuth**

TikTok Login Kit → Content Posting API scope. Print auth URL, user authorizes, callback to local server → save access token to `.env`.

- [ ] **Step 3: Implement Meta OAuth**

Meta Login → Instagram Graph API + Pages permissions. Print auth URL, user authorizes, callback → exchange for long-lived token → save to `.env`.

- [ ] **Step 4: Wire `npm run setup`**

Menu: `1) YouTube  2) TikTok  3) Meta  4) All`. Runs selected setup.

- [ ] **Step 5: Commit**

```bash
git add src/setup/ src/cli/index.js
git commit -m "feat(setup): add interactive OAuth setup for all three platforms"
```

---

### Task 13: End-to-End Integration Test (Smoke)

**Files:**
- Test: `tests/e2e-smoke.test.js`

- [ ] **Step 1: Write the failing test**

```javascript
import { runDaily } from '../src/cli/daily.js';

test('full pipeline: idea → script → stickman render → voiceover → render → QA → review queue', async () => {
  const result = await runDaily({ dryRun: true, limit: 1 });
  expect(result.videoPath).toMatch(/output\/review\/pending\/.*\.mp4$/);
  expect(result.qaPassed).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/e2e-smoke.test.js -v --testTimeout=120000`
Expected: FAIL — pieces not wired

- [ ] **Step 3: Run after all prior tasks complete**

No new code — this test passes when Tasks 1–12 are done and wired.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add tests/e2e-smoke.test.js
git commit -m "test: add end-to-end smoke test for daily pipeline"
```

---

## Plan Complete

Saved to `docs/superpowers/plans/2026-12-10-whatif-doom-channel.md`.

**Execution approach recommendation:** **Subagent-driven** — 13 tasks with tight interfaces between them (script→scene mapper depends on script format; visuals depends on stickman render; daily orchestrator depends on all). Independent reviewer per task catches interface mismatches early. A whole-branch review at the end verifies the full loop.

**Please review the plan. Does it capture what you want, and which approach should we use?**