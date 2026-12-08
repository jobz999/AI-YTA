# AI Shorts Production Workflow
## End-to-End Automated & Semi-Automated Production Operating System

**Built for:** AI Tools & Productivity niche · `youtube-automation-agent` ecosystem (Node.js 18+, Ollama/Gemini/OpenAI, FFmpeg, `.ass` captions)  
**Last Updated:** 2026-12-04  
**Companion docs:** `SHORTS_OPERATING_SYSTEM.md` · `200_VIRAL_SHORTS_IDEAS.md` · `HOOK_RETENTION_MASTERY.md` · `shorts-templates/`

---

## 🧭 EXECUTIVE SUMMARY: THE 15-MINUTE SHORT PIPELINE

The goal of this workflow is **leverage**: you are the creative director and editor-in-chief, while AI and your local automation repo do 85% of the mechanical heavy lifting. 

```
[1. Idea & Script (2 min)] → [2. Voiceover (1 min)] → [3. B-Roll & Visuals (3 min)] 
                           → [4. FFmpeg & Kinetic Captions (2 min)] → [5. Multi-Platform Push (2 min)]
```

**Total active human time per Short:** ~10 minutes batch-processed.  
**Weekly target:** 21–35 Shorts distributed across YouTube Shorts, Instagram Reels, TikTok, and Threads without burning out.

---

## 📊 PHASE 1 — Idea Generation & Scripting (Automated)

### 1.1 The Source Material Engine
Never stare at a blank page. Ideas are harvested systematically using your `youtube-automation-agent` outliers finder and the 200 viral ideas vault (`200_VIRAL_SHORTS_IDEAS.md`).

*   **Tool Stack:** `youtube-automation-agent` MCP server (`mcp/server.js`), Ollama (local LLM) or Gemini 1.5 Pro.
*   **Workflow:**
    1. Run weekly outlier scan: `node mcp/server.js scan-outliers --niche="ai-tools"`
    2. Feed top-performing outlier hooks into the script generator.
    3. Select a viral formula from `shorts-templates/viral-formulas.json` (e.g., *The 7-Second Rule Breaker* or *The Micro-Tutorial*).

### 1.2 Automated Script Generation
Scripts are generated using rigid constraints: 45–75 words (for 20–30s duration), front-loaded hook, and mandatory "but/therefore" transitions.

*   **Prompt template sent to local LLM / Agent:**
    > "Act as a viral Shorts scripter. Write a 25-second script for the AI Tools niche using the 'Price Assassination' hook. Constraints: Hook in first 3s containing a number/cost, zero fluff, fast pacing, ends with a seamless loop sentence."
*   **Output storage:** Automatically written to `schedules/output/scripts.json` by `shorts-templates/shorts-daily-pipeline.js`.

---

## 🎙️ PHASE 2 — Voiceover & Audio Engineering (Semi-Automated)

### 2.1 Voice Provider Hierarchy
For faceless AI channels, voice consistency is your channel's face. Choose **one** primary voice and never change it.

| Tier | Tool | Pros | Cons | Setup / Cost |
|---|---|---|---|---|
| **1 (Local / Free)** | **Kokoro-82M / Edge-TTS** | Zero cost, instant, fully local privacy | Robotic if un-tuned | Built into agent repo |
| **2 (Cloud / High-End)** | **ElevenLabs (API / v4)** | Indistinguishable from human, emotional inflection | Paid per character | $5–$22/mo |
| **3 (Fallback)** | **OpenAI TTS (`alloy` or `echo`)** | Extremely clean, consistent | Generic tone | API token cost |

### 2.2 Audio Processing Rules (FFmpeg Chain)
Raw AI voiceovers sound sterile and lack radio-broadcast punch. Your automation pipeline must apply:
1.  **Speed ramp:** 1.15x–1.20x playback speed (faster tempo = higher perceived value and urgency).
2.  **EQ / Compression:** High-pass filter at 80Hz, gentle compression to clamp peaks.
3.  **BGM Auto-ducking:** Background music (upbeat, low-frequency lofi or tech beat at -26dB) ducks automatically via FFmpeg `sidechaincompress` whenever the voice speaks.
4.  **Audio Stems:** 
    *   `0:00–0:01`: Hook SFX (subtle riser or pop).
    *   `Mid-video`: Transition whoosh at section changes.
    *   `End`: Distinctive signature outro note.

---

## 🖼️ PHASE 3 — B-Roll, Screen Recording & Visuals

### 3.1 Asset Assembly Rules
Faceless channels fail when visuals are static or generic stock clips of people typing on laptops. Every visual must prove the claim.

*   **Visual Mix Ratio (per Short):**
    *   **60% Screen Recording / Product UI:** Actual mouse movement inside the AI tool (Loom, Canva, ChatGPT, Midjourney, Claude, ElevenLabs).
    *   **20% Result Graphics:** High-res split screen or before/after stat cards.
    *   **20% Kinetic Text / Meme inserts:** Pattern interrupts.
*   **Generation Stack:**
    *   *AI Images:* Stable Diffusion (local) or GPT Image API with high-contrast cinematic color grade.
    *   *Screen Capture:* OBS Studio or automated Puppeteer scripts for browser tools.
    *   *Motion Effect:* FFmpeg `scale/zoompan` (Ken Burns slow zoom-in at 1.05x–1.12x rate).

---

## ⚡ PHASE 4 — FFmpeg Assembly & Kinetic Subtitles (The Core Engine)

This is where your repository (`youtube-automation-agent`) does the heavy lifting. Instead of editing manually in Premiere or CapCut, the Node pipeline assembles the entire MP4 programmatically.

### 4.1 Subtitle Standard (`kinetic-pop`)
Subtitles are not an afterthought; they are the primary retention anchor.
*   **Format:** `.ass` subtitle files generated via whisper / auto-transcript with custom style overrides.
*   **Styling Specs:**
    *   **Font:** Montserrat Bold or Arial Black, minimum 72px.
    *   **Color:** Pure white `#FFFFFF` body with black outline/drop shadow (`#000000`).
    *   **Keyword Highlight:** Gold `#FFD700` on numbers, prices, and high-stakes words.
    *   **Position:** Bottom third, centered above the YouTube Shorts safe zone (leaving room for the like/comment buttons on the right and title on the bottom).
    *   **Word Count:** Max 3–4 words per card, appearing in exact sync with audio syllables.

### 4.2 Automated Render Command
```powershell
cd youtube-automation-agent
node schedules/daily-automation.js --template=value-bomb --output=render
```
*Behind the scenes:* FFmpeg stitches the voiceover, overlays the Ken Burns B-roll, applies sidechain compression for the BGM, burns the `.ass` kinetic captions, and exports a pristine 1080×1920 MP4 at 8Mbps.

---

## 🚀 PHASE 5 — Multi-Platform Distribution & Publishing

A video produced for YouTube Shorts should never live on YouTube alone. The exact same MP4 file is formatted and distributed across four platforms simultaneously.

### 5.1 Platform-Specific Optimization Matrix

| Platform | Aspect Ratio | Optimal Length | Caption Style | Best Posting Windows (EST) | Unique Metadata Rule |
|---|---|---|---|---|---|
| **YouTube Shorts** | 9:16 (1080x1920) | 25–45s | Kinetic Pop (Gold highlights) | 9-11 AM, 12-2 PM, 6-9 PM | Punchy 50-char title + #Shorts + 2 niche tags |
| **Instagram Reels** | 9:16 (1080x1920) | 20–40s | Auto-captions (Centered dynamic) | 11 AM, 3 PM, 7 PM | Add trending audio track at 5% volume under original VO |
| **TikTok** | 9:16 (1080x1920) | 15–30s | Native TikTok captions (Classic pop) | 7-9 AM, 12 PM, 9 PM | Text overlay on first frame hook + open-ended question caption |
| **Threads / X** | 1:1 or 9:16 + Text | 15–30s | Same video file | 8 AM, 12 PM, 5 PM | Post as a "thread starter" with the text breakdown of the tool |

### 5.2 Automated Publishing Workflow
*   **Tool Stack:** `youtube-automation-agent` publishing module (`content-strategy-agent.js` / YouTube Data API v3).
*   **Schedule:** 3 Shorts per day, staggered by 4 hours to prevent algorithmic cannibalization.
*   **Folder Structure for Multi-Platform Output:**
    ```
    renders/
    ├── 2026-12-04_01_tool-stack/
    │   ├── youtube_ready.mp4
    │   ├── tiktok_ready.mp4
    │   ├── metadata.json
    │   └── captions.srt
    ```

---

## 📈 PHASE 6 — Analytics Review & Iteration Loop

Data feedback must happen within 48 hours of publishing, per your `analytics-dashboard.json`.

### 6.1 The 48-Hour Health Check
1.  **3-Second Retention Rate:**
    *   *Target:* ≥70%. 
    *   *Fix if low:* Hook failed. Change the first frame and re-test with a different hook archetype.
2.  **Average Percentage Viewed:**
    *   *Target:* ≥85% (for a 30s video).
    *   *Fix if low:* Global pacing issue. Cut 30% of dead air in the next batch; increase cut frequency.
3.  **Subscriber Conversion Rate:**
    *   *Target:* 50–200 subs per 10K views.
    *   *Fix if low:* Channel promise is unclear. Tighten the ending CTA to feature an explicit channel value proposition.

---

## 🔄 PHASE 7 — Content Repurposing & Ecosystem Flywheel

When a Short crosses **50K views**, it triggers the repurposing flywheel:

1.  **Long-Form Compilation:** Take 5 related top-performing Shorts on AI tools, stitch them together with smooth transitions, add an expanded intro and outro, and publish as a **8–10 minute Long-Form YouTube Video** (monetized via high CPM ad revenue).
2.  **Carousel / Infographic:** Convert the script points into a LinkedIn / Instagram swipe carousel (using the exact same hook as slide 1).
3.  **Community Post:** Post a poll or text breakdown on YouTube Community tab referencing the video to sustain channel engagement between drops.

---

## 🛠️ THE DAILY PRODUCTION CHECKLIST (15 Minutes)

- [ ] **Minute 0-2:** Run outlier scan / pick 3 ideas from `200_VIRAL_SHORTS_IDEAS.md`.
- [ ] **Minute 2-4:** Generate scripts using local LLM / agent pipeline.
- [ ] **Minute 4-6:** Generate voiceovers (Kokoro / ElevenLabs) and select B-roll clips.
- [ ] **Minute 6-8:** Execute render command (`node schedules/daily-automation.js`).
- [ ] **Minute 8-10:** Review rendered MP4 preview (check caption timing and Ken Burns motion).
- [ ] **Minute 10-15:** Push to YouTube Shorts, Instagram Reels, TikTok, and Threads via scheduler.
