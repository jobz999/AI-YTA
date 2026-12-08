# Shorts Analytics Optimization
## Complete Dashboard, Weekly Review System & Scale/Improve/Kill Framework

**Built for:** AI Tools & Productivity niche (faceless) · `youtube-automation-agent` ecosystem  
**Last Updated:** 2026-12-04  
**Companion docs:** `SHORTS_OPERATING_SYSTEM.md` · `HOOK_RETENTION_MASTERY.md` · `AI_SHORTS_PRODUCTION_WORKFLOW.md` · `SHORTS_GROWTH_ALGORITHM_STRATEGY.md` · `shorts-templates/analytics-dashboard.json`

---

## 🎯 THE OPERATING PRINCIPLE

Feelings don't scale channels — data does. Every Short is an experiment; every week is a dataset. This system tells you **what to SCALE, what to IMPROVE, and what to DISCONTINUE**, using only the metrics YouTube Studio actually gives you on Shorts.

**The cadence:** 48-hour per-video health check (built into `analytics-dashboard.json`) + 45-minute Sunday weekly review + 30-minute monthly deep-dive.

---

## 📊 PART 1 — The Core KPI Dashboard

### 1.1 KPI Reference Table (the 6 metrics that matter)

| # | KPI | What it measures | 🟢 Good | 🟡 Watch | 🔴 Alert | Where to find it |
|---|---|---|---|---|---|---|
| 1 | **3-Second Retention** | Hook strength — % still watching at 0:03 | ≥70% | 60–70% | <60% | Retention curve, read the value at 0:03 |
| 2 | **Average % Viewed (APV)** | Pacing strength — avg fraction of the video watched | ≥85% (sub-30s) | 70–85% | <70% | Overview → Avg view duration ÷ video length |
| 3 | **Replay Rate** | Loop strength — watch time vs video length | >100% | 90–100% | <90% | Avg view duration exceeds video length = loopers |
| 4 | **Engagement Rate** | Likes + comments + shares ÷ views | ≥6% | 3–6% | <3% | Engagement tab |
| 5 | **Subscriber Conversion** | New subs per 1K views | ≥5 | 2–5 | <2 | Audience tab → "Subscribers" per video |
| 6 | **72h View Velocity** | Algorithm push strength — views in first 72 hours | >5K | 1K–5K | <1K | Sort videos by date, compare day-3 totals |

### 1.2 The Composite Health Score (one number per video)
Score each video 0–100 to sort the week's batch:

```
Health = (3s Ret% × 0.35) + (APV% × 0.30) + (min(Replay%,120) × 0.10)
       + (Engagement% × 10 × 0.10) + (Subs/1K × 5 × 0.10) + (min(Views@72h, 10000)/100 × 0.05)
```
- **75+** → SCALE candidate (clone its DNA)
- **50–74** → IMPROVE candidate (one fixable weakness)
- **<50** → DISCONTINUE candidate (pattern goes on the kill list)

### 1.3 KPI interlocks (why one number lies alone)
- **High APV + low views@72h** → retention is fine; the *first frame/hook* failed the swipe test. Fix packaging, not pacing.
- **High views + low subs/1K** → content entertains but the *channel promise* is invisible. Fix the ending CTA.
- **High 3s retention + sagging APV** → great hook, weak middle. Fix pacing (see `HOOK_RETENTION_MASTERY.md` Part 9).
- **Replay >100% + low engagement** → loopers enjoy but don't act. Add the one-line debatable-claim ending.

---

## 🗺️ PART 2 — The Dashboard Layout (spreadsheet structure)

Build one Google Sheet (or Notion database) with two tabs:

### 2.1 Tab A — `VIDEO LOG` (one row per Short, rolling 8 weeks)

| Column | Source | Used for |
|---|---|---|
| Date / Title / Video ID | manual | linking back to Studio |
| Pillar (hook/value/trend/community) | planned in calendar | pillar-mix analysis |
| Hook archetype (1–10) | from `HOOK_RETENTION_MASTERY.md` §2.4 | archetype medians |
| Topic cluster (writing / image / video / coding / agents / prompts) | planned | cluster fatigue detection |
| Length (s) | render | normalizing APV |
| Views @72h | Studio | velocity |
| 3s Ret % / APV % / Replay % | Studio retention graph | core trio |
| Likes+comments+shares / views % | Studio | engagement |
| Subs /1K views | Studio audience tab | conversion |
| Health Score | formula §1.2 | sorting |
| Verdict | SCALE / IMPROVE / KILL | weekly output |

### 2.2 Tab B — `WEEKLY ROLLUP` (one row per week)

| Metric | Formula |
|---|---|
| Videos published | count |
| Total views / net subs | sum |
| **Median** 3s Ret / APV / Subs-1K | median of the week's rows (median, not mean — virality outliers distort means) |
| 🟢 / 🟡 / 🔴 counts | per §1.1 thresholds |
| Best & worst video | by Health Score |
| Scale / Improve / Kill lists | filled during Sunday review |

### 2.3 The at-a-glance channel dashboard (top of the sheet)
```
CHANNEL PULSE — week of ____
Views this wk: ____ (vs last: ▲/▼ __%)
Net subs: ____ (running total: ____)
Median 3s Ret: __%  (target ≥70)
Median APV: __%     (target ≥85)
Median Subs/1K: __  (target ≥5)
🟢 __ | 🟡 __ | 🔴 __
One-line read: "Retention healthy, conversion weak → ending CTA fix this week"
```

---

## ⏱️ PART 3 — The 48-Hour Per-Video Health Check (5 min each)

Run for every Short 48h after publishing (matches the alert actions already defined in `shorts-templates/analytics-dashboard.json`):

| Check | Threshold | If failed → |
|---|---|---|
| 3s retention | ≥70% | Hook failed → rewrite hook with number/cost/contradiction; re-test in next batch (never mid-batch) |
| Retention graph shape | No cliff >10% in one beat | Diagnose the cliff beat per `HOOK_RETENTION_MASTERY.md` §9 table |
| APV | ≥85% | Trim dead air 25–30% in next video; raise cut frequency |
| Subs/1K | ≥5 | Ending CTA not converting → tighten to explicit channel promise |
| Views trajectory | Still climbing at 48h? | If yes → queue 2 follow-up variations NOW (the 3x Scaling Rule window is open) |

---

## 🔍 PART 4 — Content Trend Detection

### 4.1 The pattern log (from Tab A)
Every Sunday, compute **medians by dimension** across the rolling 8 weeks:
- **By hook archetype (1–10):** which archetype holds the highest median APV and 3s retention?
- **By pillar:** is any pillar over-performing its scheduled share? If Value-Bomb produces >40% of your top-10 Health Scores but only gets 35% of slots, shift next week's mix toward it.
- **By topic cluster:** which cluster is *fatiguing* — declining median APV over 3+ consecutive outings? (e.g., "free ChatGPT tricks" saturating → rotate into "AI agents")
- **By format:** countdowns ("3 tools") vs single-tool deep-dives vs before/after stories — which structure holds viewers best this month?

### 4.2 The five trend questions (ask every week)
1. Which hook archetype wins on median APV — and did it *change* vs last week?
2. Are money hooks ($ saved) or time hooks (hours saved) converting better?
3. Which cluster is fatiguing and needs rotation out within 2 weeks?
4. Do ranked-countdowns or single-tool stories hold better right now?
5. Did any video punch above its Health Score on subs/1K? (That's your channel-promise working — clone its ending.)

### 4.3 External trend sweep (10 min, part of Sunday review)
- Scan the Shorts shelf for your niche's search terms; log any *new* format gaining traction
- Check your `youtube-automation-agent` outlier scan (`node mcp/server.js scan-outliers`) for emerging AI-tool topics before they saturate
- Rule: **trend-sided content has a 2-week shelf life** — calendar it, ship it, move on

---

## 📅 PART 5 — The Weekly Review System (45 min, every Sunday)

### 5.1 The 5-step Sunday ritual
1. **PULL (10 min):** Update Tab A with the week's stats from YouTube Studio. (Automation hook: the repo's `analytics-optimization-agent.js` can assist with stat pulls; `node shorts-templates/shorts-daily-pipeline.js` generates next week's schedule.)
2. **SCORE (10 min):** Compute Health Scores; tag each video 🟢/🟡/🔴; update Tab B rollup.
3. **DIAGNOSE (10 min):** Answer the five trend questions (§4.2). Pull retention graphs for the 2 worst and 2 best videos; note the specific beats where graphs diverge.
4. **DECIDE (10 min):** Fill the three lists — SCALE / IMPROVE / DISCONTINUE (Part 6).
5. **SCHEDULE (5 min):** Feed decisions into next week's calendar via the daily pipeline — winning archetype becomes default, fatiguing cluster rotated out, 2 follow-ups queued for any breakout.

### 5.2 The Sunday review's one question
*"If I could only change ONE thing about next week's videos to lift median APV, what would it be?"* — The IMPROVE list must answer this in a single sentence.

---

## 📤 PART 6 — The Weekly Output: 3 Lists That Drive Next Week

### 6.1 SCALE (protect and multiply)
- **Top 2 videos by Health Score** → make 3 variations of each via the 3x Scaling Rule (`SHORTS_GROWTH_ALGORITHM_STRATEGY.md` §5.2): direct sequel, cross-cluster bridge, deep-dive repurpose
- Best hook archetype → becomes next week's default
- Best first-frame style and ending pattern → become next week's defaults
- Any video still climbing at 72h → priority follow-ups within 48h while the algorithm window is hot

### 6.2 IMPROVE (fix exactly one systemic weakness per week)
- Worst single cliff across the week's retention graphs → re-cut that *beat type* in all next scripts
- Weakest KPI in the rollup → one targeted fix (hook, pacing, CTA, or capture)
- **One fix per week only.** Changing five things at once means you can't attribute the improvement — this is an experiment discipline, not a limitation.

### 6.3 DISCONTINUE (kill without mercy)
- Hook archetypes with median 3s retention <55% across 4+ outings → archived
- Topic clusters declining 3 consecutive outings → rotated out
- Formats that bore *you* to make — boredom reads through the edit and shows up in APV
- Dead rules: never "kill" a video mid-climb, never kill a pillar entirely (rebalance share instead)

---

## 🌙 PART 7 — The Monthly Deep-Dive (first Sunday, +30 min)

1. **Quarter-median audit:** recompute median Health Score by pillar × archetype × cluster across the full 8-week window; rebuild next month's pillar mix from the actuals
2. **Funnel audit:** which funnel entry converts best — bio link vs pinned comment vs verbal CTA? Shift link placement accordingly
3. **Threshold tightening:** as the channel matures, tighten alert bands (a 1K-sub channel's 🟢 is a 100K-sub channel's 🔴) — update `shorts-templates/analytics-dashboard.json` to match
4. **Monetization checkpoint:** cross-reference `SHORTS_MONETIZATION_BLUEPRINT.md` phases — are we on schedule to activate the next revenue stream?
5. **Kill-file review:** confirm archived archetypes/clusters stay dead; re-test one killed pattern only if shelf-scan evidence suggests the audience moved

---

## 📋 MASTER WEEKLY SCORECARD (copy into your tracker)

```
WEEK OF: ______
Videos published: __   Total views: __ (vs last wk ▲/▼ __%)
Net subs: __           Running total: __
Median 3s Ret: __%     Median APV: __%     Median Subs/1K: __
🟢 __  |  🟡 __  |  🔴 __

SCALE:    top 2 videos → 3 variations each: ______________
          new defaults (archetype / first frame / ending): ______________
IMPROVE:  the ONE systemic fix this week: ______________
DISCONTINUE: archetype(s) killed: ______________
          cluster(s) rotated out: ______________
TREND NOTE: (one sentence on what the audience is moving toward)
```

**The loop in one line:** Publish → 48h check → Sunday score → SCALE the winners, IMPROVE one thing, DISCONTINUE the dead → next week's pipeline inherits the decisions → repeat.
