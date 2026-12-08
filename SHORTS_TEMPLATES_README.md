# Shorts Templates Kit

Production templates for a faceless YouTube Shorts channel — designed to plug directly into the `youtube-automation-agent` repo (`C:\AI-YTA\youtube-automation-agent`).

## Directory Structure

```
shorts-templates/
├── hooks.json                  # 4 hook templates with visual requirements
├── script-formats.json         # Script structures by duration (10s / 15s / 30s / 45s)
├── viral-formulas.json         # 5 proven Shorts formulas + audio + color palette
├── analytics-dashboard.json    # KPI thresholds and alert actions
├── weekly-content-calendar.json# Day-by-day themes, slots, publishing windows
└── shorts-daily-pipeline.js    # Automated daily schedule/script generator
```

## Quick Start

### Option A — Manual workflow (you produce, agent assists)

1. Pick today's slot from `weekly-content-calendar.json`.
2. Pick a hook from `hooks.json` matching the slot's content type.
3. Draft the script with the matching format in `script-formats.json`.
4. Render with the agent (see below) and publish in the slot's window.

### Option B — Automated daily pipeline

```powershell
node shorts-templates/shorts-daily-pipeline.js
```

Outputs to `schedules/output/`:
- `daily-schedule.json` — today's slots (times, content types, topics)
- `scripts.json` — draft scripts per slot
- `video-settings.json` — render settings per video

### Option C — Agent integration

```powershell
cd youtube-automation-agent
node mcp/server.js generate-short --template=value-bomb --duration=30
```

Also see `schedules/daily-automation.js` in the repo and `npm run demo` for a zero-API-key sandbox test.

## Content Pillars

| Pillar | Share | Purpose | Target metric |
|---|---|---|---|
| Hook-Driven | 30% | Algorithm bait for discovery | CTR 12%+, 70%+ retention @3s |
| Value-Bomb | 35% | Education for retention | 65%+ avg view duration, 3+ shares/1K |
| Trend-Sided | 25% | Trends & memes for reach | 5K+ views first hour, 8%+ engagement |
| Community | 10% | Q&A for loyalty | 10+ comments/video, 5+ subs/1K |

## The 5 Viral Formulas (`viral-formulas.json`)

1. **The 7-Second Rule Breaker** — contrarian statement + immediate proof. Best for debunking.
2. **The Micro-Tutorial** — quick tip with visual demo. Best for software tips.
3. **The Before/After Hook** — transformation in fast motion. Best for results content.
4. **The Single Fact Reveal** — one surprising fact with evidence. Best for did-you-know.
5. **The Challenge** — "I bet you can't…" interactive. Best for engagement drives.

## Production Settings

- **Resolution:** 1080×1920 (9:16)
- **Duration:** ≤60s (sweet spot 15–30s)
- **Captions:** `kinetic-pop` (active-word highlight, bottom-third safe zone, ≥72px bold sans-serif, max 3 lines)
- **Motion:** FFmpeg Ken Burns on stills, `xfade` transitions
- **Audio:** BGM auto-ducked via `sidechaincompress`; hook SFX 0:00–0:01, transition whooshes, CTA sound bite
- **Palette:** Gold `#FFD700` / Orange-Red `#FF4500` / Cyan `#00FFFF` on dark `#121212` backgrounds

## Publishing Windows (EST)

- **Morning:** 9–11 AM (commute scroll)
- **Midday:** 12–2 PM (lunch scroll)
- **Evening:** 6–9 PM (prime time)

3–5 Shorts/day, 72-hour algorithm window — review analytics 48h after publish and double down on winners.

## Analytics Alerts (`analytics-dashboard.json`)

| KPI | Good | Warning | Alert action |
|---|---|---|---|
| CTR | ≥8% | 5–8% | Rewrite hook, change first frame |
| Avg view duration | ≥55% | 40–55% | Cut script length 25%, front-load value |
| Likes/views | ≥4% | 2–4% | Stronger reaction trigger at 0:25 |
| Subs/1K views | ≥5 | 2–5 | Add explicit subscribe CTA + channel promise |
