# Enhancement Tools Integration - Design Document

**Date:** 2026-12-08
**Author:** Claude Code
**Status:** Implemented (2026-12-08) — all 8 tools integrated, keyless degradation verified, jest 3/3 passing. See §8 Implementation Notes for deviations from this draft.

## 1. Intent and Why

Integrate 8 external AI/media tools into AI-YTA to enhance content creation, optimization, and analytics. This enables:
- Professional auto-generated captions/subtitles (Whisper/Rev)
- AI-generated thumbnails (Canva API)  
- Content SEO optimization (Surfer SEO)
- Premium TTS voiceovers (ElevenLabs)
- AI video effects/enhancement (RunwayML)
- Multi-platform analytics aggregation (Social Blade, Vidooly, GA4)

## 2. Goals, Non-Goals, Anti-Goals

### Goals
- Install and integrate all 8 enhancement tools with graceful degradation
- Each tool follows the established pattern: env-var key handling, graceful "key not set" fallback
- Tools are wired at appropriate pipeline points
- Updated `setup` command reports key status for all tools
- Document how each tool improves output

### Non-Goals
- Building a dashboard UI (Phase 2+3 - deferred)
- Creating API endpoints (future work)
- Modifying existing module APIs beyond adding tool hooks

### Anti-Goals
- Hardcoded API keys anywhere
- Breaking existing functionality when keys are missing
- Vendor lock-in - all tools must be optional

## 3. Constraints

- Node.js ES-modules only (no CommonJS)
- Must maintain keyless test mode for all existing tests
- Environment variables must follow existing `config.env.*` pattern
- Error handling must match existing `log.warn` patterns
- FFmpeg command injection protection (per ECC security rules)

## 4. Tool Integration Plan

### 4.1 Already Installed / Available

| Tool | Status | Integration Point |
|------|--------|-------------------|
| Google Analytics 4 (`googleapis`) | ✅ Installed in package.json | `analytics.js` - fetch GA4 metrics |
| ElevenLabs | ✅ Integrated in `voiceover.js` | Already gated by `ELEVENLABS_API_KEY` env var |
| OpenAI | ✅ Installed, integrated | TTS, GPT script generation |

### 4.2 Tools to Install & Integrate

#### Caption (Whisper-based transcripts)
- **Package:** `whisper-speech-to-text` or use OpenAI Whisper API
- **Env Key:** `OPENAI_API_KEY` (already used)
- **Integration:** `render.js` - enhance caption generation
- **Improvement:** Automatic, accurate captions improve accessibility and retention

#### Canva API (Thumbnail Generation)
- **Package:** `canva-api` or `canvas` (npm canvas)
- **Env Keys:** `CANVA_API_KEY`
- **Integration:** New `src/modules/thumbnail.js` module
- **Improvement:** Professional AI-generated thumbnails increase click-through rate

#### Surfer SEO API (Content Optimization)
- **Package:** REST API client (no official npm package)
- **Env Key:** `SURFER_API_KEY`
- **Integration:** `script.js` - optimize script during generation
- **Improvement:** SEO-optimized scripts rank higher in search

#### RunwayML (AI Video Effects)
- **Package:** `replicate` (already installed!)
- **Env Key:** `RUNWAY_API_TOKEN` or `REPLICATE_API_TOKEN`
- **Integration:** `render.js` - post-process rendered videos
- **Improvement:** Professional video effects (background removal, interpolation, style transfer)

#### Social Blade API (Competitor Analytics)
- **Package:** REST API client
- **Env Key:** `SOCIALBLADE_API_KEY`
- **Integration:** `analytics.js` - fetch competitor data
- **Improvement:** Competitive benchmarking and content strategy

#### Vidooly (Multi-Platform Analytics)
- **Package:** REST API client
- **Env Key:** `VIDOLLY_API_KEY`
- **Integration:** `analytics.js` - cross-platform metrics
- **Improvement:** Unified dashboard across TikTok, Shorts, Reels

## 5. Integration Module Structure

```
src/
├── modules/
│   ├── annotations.js      # Caption/Whisper integration
│   ├── thumbnail.js          # Canva API integration
│   ├── surfer-seo.js         # Surfer SEO API integration
│   ├── runwayml.js           # RunwayML/Replicate integration
│   ├── social-blade.js       # Social Blade API integration
│   ├── vidooly.js            # Vidooly API integration
│   ├── ga4.js                # Google Analytics 4 API (enhance existing)
│   └── index.js              # Export all module integratins
├── core/
│   └── config.js             # Add new env vars
└── cli/
    └── index.js              # Update setup command
```

## 6. Configuration Changes

Add to `.env` example template:
```bash
# Enhancement tools
CANVA_API_KEY=
SURFER_API_KEY=
RUNWAY_API_TOKEN=
REPLICATE_API_TOKEN=
SOCIALBLADE_API_KEY=
VIDOLLY_API_KEY=
```

Add to `config.js`:
```javascript
env: {
  // ... existing keys
  canvaApiKey: process.env.CANVA_API_KEY || '',
  surferApiKey: process.env.SURFER_API_KEY || '',
  runwayApiToken: process.env.RUNWAY_API_TOKEN || '',
  replicateApiToken: process.env.REPLICATE_API_TOKEN || '',
  socialBladeApiKey: process.env.SOCIALBLADE_API_KEY || '',
  vidoolyApiKey: process.env.VIDOLLY_API_KEY || '',
}
```

## 7. Pipeline Integration Points

| Tool | Pipeline Stage | Use Case |
|------|----------------|----------|
| Whisper Captions | render() | Generate accurate subtitles |
| Canva Thumbnails | publish() | Create eye-catching thumbnails |
| Surfer SEO | generate() | Optimize scripts for keywords |
| ElevenLabs | voiceover() | Premium voice generation |
| RunwayML | render() | AI video enhancement |
| Social Blade | analytics() | Competitor analysis |
| GA4 | analytics() | Enhanced metrics |
| Vidooly | analytics() | Cross-platform metrics |

## 8. Implementation Order

1. Update `config.js` with new env vars
2. Update `setup` command to report all keys
3. Install required npm packages
4. Create `src/modules/thumbnail.js` (Canva)
5. Create `src/modules/surfer-seo.js`
6. Create `src/modules/runwayml.js`
7. Create `src/modules/social-blade.js`
8. Create `src/modules/vidooly.js`
9. Enhance `analytics.js` with GA4 integration
10. Enhance `render.js` with Whisper captions
11. Create `.env.example` template
12. Document each tool's benefit

## 9. Error Handling Pattern

Each module follows:
```javascript
export async function callTool(params) {
  const config = getConfig();
  const apiKey = config.env.toolApiKey; // or getApiKey('tool')
  
  if (!apiKey) {
    log.warn('Tool X not configured — using fallback');
    return fallbackResult;
  }
  
  try {
    // API call
    return result;
  } catch (e) {
    log.warn(`Tool X failed: ${e.message} — using fallback`);
    return fallbackResult;
  }
}
```

## 10. Testing Strategy

- Unit tests for each module (mock API responses)
- Integration tests for pipeline with keys enabled
- Keyless mode tests (all fallbacks work)
- Use `nock` for HTTP mocking

## 11. Implementation Notes (2026-12-08)

Deviations from this draft, as actually shipped:

- **Module location:** all new modules live in `src/modules/enhancements/` (not `src/modules/` root): `api-client.js`, `canva.js`, `surfer-seo.js`, `runwayml.js`, `social-blade.js`, `ga4.js`, `vidooly.js`, `whisper-captions.js`, `index.js` (barrel).
- **Zero new npm packages.** The draft's `googleapis` / `canva-api` / `canvas` / `replicate` installs were all unnecessary:
  - GA4 uses a service-account JWT signed with node `crypto` + OAuth2 token exchange — no SDK.
  - Canva, Surfer, Runway, Social Blade, Vidooly are plain REST clients on the existing `node-fetch` via shared `apiRequest()` in `api-client.js`.
  - Whisper uses the existing OpenAI key/SDK (`transcribeWords` → `whisperToCards` for caption timing).
- **Wiring points:** Surfer → `generateBatch()` in `script.js`; Canva → `publishVideo()` in `publish.js`; Runway → CLI render flow in `cli/index.js` (post-render, original passes through unchanged without key); Social Blade + GA4 + Vidooly → external-ingest helper in `analytics.js`, triggered by new CLI option `analytics --pull-external`; Whisper → standalone, ready to upgrade caption timing at render.
- **Config:** all keys live in `config.env.*` per the existing pattern (canvaApiKey, surferApiKey, runwayApiToken, socialBladeApiKey, vidoolyApiKey, ga4PropertyId, ga4ClientEmail); `getApiKey()` map extended; `setup` command reports all 8 tools.
- **Testing:** jest 3/3 passing via `npm test` (requires `--experimental-vm-modules`, already in the `test` script — invoking `npx jest` directly bypasses the flag and fails with `Cannot use import statement outside a module`). Keyless smoke test: all 7 new tool functions degrade to `null`/`[]` with keys blank.