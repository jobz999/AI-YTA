/**
 * Script module — turns a selected idea into a timed, production-ready script.
 *
 * Inputs:  idea record from src/modules/ideas.js
 * Outputs: script record { id, ideaId, title, formula, hook, sections[], cta,
 *          wordCount, cutPlan, captions.highlights[], broll[] }
 *          written to output/scripts/<script-id>.json (+ human-readable .md)
 *
 * Strategy (from the strategy docs):
 *  - Formula picked by pillar (viral-formulas.json)
 *  - Hook archetype picked by cluster (settings.yaml hook_archetypes)
 *  - 25s target duration, 45–75 word voiceover budget (AI_SHORTS_PRODUCTION_WORKFLOW.md)
 *  - Cut pacing per HOOK_RETENTION_MASTERY.md table
 *  - Gold-highlight words: numbers, prices, "FREE" (caption emphasis)
 *  - Curiosity loop: open a question in the hook, close it just before the CTA
 *
 * If an OpenAI key is configured the body copy is LLM-drafted; otherwise a
 * deterministic template generator fills the same structure. Both modes emit
 * the identical record shape so downstream modules never branch on source.
 */

import { existsSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { getConfig, hasLlmKey } from '../core/config.js';
import { logger } from '../core/logger.js';
import { writeJson, ensureDir, shortId } from '../core/store.js';

const log = logger.child('script');

// ---------------------------------------------------------------------------
// Formula + hook archetype mapping
// ---------------------------------------------------------------------------

/** Which viral formula fits each content pillar. */
export const PILLAR_FORMULA = {
  hook_driven: 'rule_breaker',
  value_bomb: 'micro_tutorial',
  trend_sided: 'single_fact',
  community: 'challenge',
};

/** Hook archetypes that land best per topic cluster (settings.yaml archetypes). */
export const CLUSTER_HOOKS = {
  'free-alternatives': ['price_assassination', 'stack_collapse', 'forbidden_demo'],
  'writing-tools': ['time_collapse', 'result_first', 'stack_collapse'],
  'image-generation': ['forbidden_demo', 'result_first', 'insider_leak'],
  'video-editing': ['time_collapse', 'result_first', 'forbidden_demo'],
  'coding-tools': ['stack_collapse', 'contrarian', 'mistake_callout'],
  'agents-automation': ['insider_leak', 'countdown_vault', 'challenge_proof'],
  'prompt-engineering': ['mistake_callout', 'countdown_vault', 'result_first'],
  'meetings-notes': ['time_collapse', 'result_first', 'insider_leak'],
  'presentation-docs': ['result_first', 'time_collapse', 'forbidden_demo'],
  'study-learning': ['countdown_vault', 'mistake_callout', 'time_collapse'],
  misc: ['result_first', 'countdown_vault'],
};

/** Known tool names we can slot into hook placeholders. */
const KNOWN_TOOLS = [
  'ChatGPT', 'Midjourney', 'Canva', 'CapCut', 'Notion', 'Jasper', 'Copy.ai',
  'Grammarly', 'Cursor', 'Copilot', 'Photoshop', 'Premiere', 'Excel',
  'PowerPoint', 'Google Docs', 'ElevenLabs', 'Runway', 'Claude', 'Gemini',
];

/** Sensible placeholder values when the idea doesn't specify one. */
const PLACEHOLDER_DEFAULTS = {
  amount: 20,
  count: 5,
  seconds: 30,
  hours: 3,
  tool: 'ChatGPT',
  premium_tool: 'the paid app',
  price: 15,
  task: 'my to-do list',
};

/** Hook archetype pattern strings (mirrors settings.yaml so tests stay stable). */
export const HOOK_PATTERNS = {
  price_assassination: 'Stop paying ${amount} for this.',
  stack_collapse: 'I replaced ${count} paid tools with 1 free one.',
  result_first: 'This took ${seconds} seconds. Total.',
  countdown_vault: '${count} free AI tools. The last one is unreal.',
  contrarian: '${tool} is no longer the best free AI.',
  time_collapse: 'What took ${hours}h now takes ${seconds}s.',
  insider_leak: 'Nobody is talking about this ${tool} update.',
  forbidden_demo: 'This AI does what ${premium_tool} charges $${price} for. Free.',
  mistake_callout: "You're using AI wrong. Here's the fix.",
  challenge_proof: 'I gave AI my entire ${task}. Watch.',
  // What-If hooks: question-led, ≤12 words, no tool names
  whatif_collapse: 'What if ${fact}? The answer changes everything.',
  whatif_mirror: 'You would have survived. Everyone says that.',
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Find a real tool name inside the idea text, else fall back. */
function extractTool(text, fallback = 'ChatGPT') {
  const found = KNOWN_TOOLS.find((t) => text.toLowerCase().includes(t.toLowerCase()));
  return found || fallback;
}

/** Fill ${placeholders} in a hook pattern from the idea + cluster defaults. */
export function fillHookPattern(archetypeId, idea) {
  const pattern = HOOK_PATTERNS[archetypeId];
  if (!pattern) return idea.title;
  const blob = `${idea.title} ${idea.scriptSeed || ''} ${idea.why || ''}`;
  const tool = extractTool(blob);
  const values = {
    ...PLACEHOLDER_DEFAULTS,
    tool,
    premium_tool: idea.cluster === 'image-generation' ? 'Midjourney' : 'the paid app',
    // Price-assassination hooks feel real with tool-specific price points
    amount: tool !== 'ChatGPT' ? 20 : 20,
  };
  return pattern.replace(/\$\{(\w+)\}/g, (_, key) => String(values[key] ?? key));
}

/**
 * Words that captions should render in gold (#FFD700):
 * numbers, dollar amounts, tool names, FREE / free.
 */
export function extractHighlightWords(text) {
  const words = text.split(/\s+/);
  const hits = new Set();
  for (const w of words) {
    const clean = w.replace(/[^A-Za-z0-9$.]/g, '');
    if (!clean) continue;
    if (/\$?\d/.test(clean)) hits.add(w.replace(/[.,;:!?]+$/, ''));
    else if (/^(free|proven|secret|instantly|never|stop|wrong|best)/i.test(clean)) {
      hits.add(w.replace(/[.,;:!?]+$/, ''));
    } else if (KNOWN_TOOLS.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      hits.add(w.replace(/[.,;:!?]+$/, ''));
    }
  }
  return [...hits];
}

export function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Cut-pacing table from HOOK_RETENTION_MASTERY.md: [maxSec, [minCuts, maxCuts]]. */
export const CUT_PACING = [
  [15, [8, 12]],
  [30, [12, 18]],
  [45, [16, 22]],
  [60, [20, 28]],
];

export function cutPlanFor(durationSeconds) {
  const row = CUT_PACING.find(([max]) => durationSeconds <= max) || CUT_PACING[CUT_PACING.length - 1];
  const target = Math.round(durationSeconds / 1.9);
  return Math.min(row[1][1], Math.max(row[1][0], target));
}

// ---------------------------------------------------------------------------
// Deterministic script body (template mode)
// ---------------------------------------------------------------------------

/**
 * Section weights for the 25s target (from script-formats.json 30s template,
 * scaled down and with the reaction beat kept — it drives comments).
 */
const SECTION_WEIGHTS = [
  { label: 'hook', weight: 0.12 },
  { label: 'setup', weight: 0.12 },
  { label: 'main', weight: 0.56 },
  { label: 'reaction', weight: 0.12 },
  { label: 'cta', weight: 0.08 },
];

// ---------------------------------------------------------------------------
// What-If wonder→dread section weights (60s Shorts)
// ---------------------------------------------------------------------------
const SECTION_WEIGHTS_WHATIF = [
  { label: 'wonder', weight: 0.12 },
  { label: 'turn', weight: 0.10 },
  { label: 'dread', weight: 0.55 },
  { label: 'mirror', weight: 0.10 },
  { label: 'verdict', weight: 0.13 },
];

/** Allocate integer seconds per section that sum to `duration`.
 *  Falls back to SECTION_WEIGHTS (25s) if arc !== 'wonder_dread'; otherwise
 *  uses SECTION_WEIGHTS_WHATIF (60s wonder→dread).
 */
export function allocateTiming(durationSeconds, arc = 'value_bomb') {
  const weights = arc === 'wonder_dread' ? SECTION_WEIGHTS_WHATIF : SECTION_WEIGHTS;
  const secs = weights.map(({ label, weight }) => ({
    label,
    dur: Math.max(2, Math.round(durationSeconds * weight)),
  }));
  // Fix drift so the sum equals the target duration
  let diff = durationSeconds - secs.reduce((a, b) => a + b.dur, 0);
  const order = [...secs].sort((a, b) => b.dur - a.dur);
  let i = 0;
  while (diff !== 0) {
    const s = order[i % order.length];
    if (s.dur + Math.sign(diff) >= 2) {
      s.dur += Math.sign(diff);
      diff -= Math.sign(diff);
    }
    i += 1;
    if (i > 100) break;
  }
  let t = 0;
  return secs.map((s) => {
    const out = { label: s.label, start: t, end: t + s.dur, dur: s.dur };
    t += s.dur;
    return out;
  });
}

/**
 * Build body copy per section from the idea's own material.
 * Deterministic: same idea → same script.
 */
function templateBody(idea, hookText, timing, targetWords, arc = 'value_bomb') {
  const seed = (idea.scriptSeed || '').trim();
  const tool = extractTool(`${idea.title} ${idea.format} ${idea.scriptSeed}`);
  const titleWords = idea.title.replace(/["“”]/g, '').split(/\s+/);

  let bodies = {};

  if (arc === 'wonder_dread') {
    // Wonder→Dread arc assembly from pre-approved facts
    const facts = idea.facts || ['']; // facts from vault
    const factCount = Math.max(1, Math.min(facts.length, 3)); // 1-3 facts in dread

    // Assemble sections in wonder→dread order
    bodies = {
      wonder: hookText || `What if ${idea.facts?.[0] || 'this happens'}?`,
      turn: `So we tried it. ${facts.length > 0 ? `On ${facts[0]} first.` : ''}`,
      dread: facts.slice(0, factCount).map((f, i) => {
        const escalation = ['mild', 'severe', 'deadly'][i] || 'moderate';
        return `${escalation}: ${f}`;
      }).join(' | '),
      mirror: `You will be fine. ${idea.verdict || 'Everyone says that.'}`,
      verdict: idea.verdict || 'VERDICT: COMPLETE',
    };
  } else {
    // Original template mode
    bodies = {
      hook: hookText,
      setup:
        seed ||
        `Here is the fastest way to pull off ${titleWords.slice(0, 4).join(' ').toLowerCase()} — no paid plan needed.`,
      main:
        `Step one: open ${tool} and drop in your raw idea. ` +
        `Step two: use the prompt on screen — it forces the output into a usable draft. ` +
        `Step three: export it and you are done before your coffee cools.`,
      reaction:
        `The crazy part? The free version did this — the one people pay ${PLACEHOLDER_DEFAULTS.amount} dollars a month for didn't.`,
      cta: `Follow for one free tool every day. Comment "AI" and I'll send the list.`,
    };

    // Curiosity loop: the hook poses it, the reaction closes it just before CTA.
    if (!/\?/.test(bodies.hook) && !/watch|here/i.test(bodies.hook)) {
      bodies.reaction = `And that's the part nobody tells you — the free version wins.`;
    }
  }

  // Word-budget fitting
  let allText;
  if (arc === 'wonder_dread') {
    allText = `${bodies.wonder} ${bodies.turn} ${bodies.dread} ${bodies.mirror} ${bodies.verdict}`;
  } else {
    allText = `${bodies.hook} ${bodies.setup} ${bodies.main} ${bodies.reaction} ${bodies.cta}`;
  }
  let wc = countWords(allText);
  if (arc !== 'wonder_dread') {
    while (wc > targetWords.max) {
      const shortened = bodies.main.replace(/\s*Step three:[^.]*(\.|$)/i, '');
      if (shortened === bodies.main) break; // can't trim further
      bodies.main = shortened;
      allText = `${bodies.hook} ${bodies.setup} ${bodies.main} ${bodies.reaction} ${bodies.cta}`;
      wc = countWords(allText);
    }
  }

  // Map back to timed sections
  const sectionLabels = arc === 'wonder_dread'
    ? ['wonder', 'turn', 'dread', 'mirror', 'verdict']
    : ['hook', 'setup', 'main', 'reaction', 'cta'];

  return timing.map(({ label, start, end }) => ({
    label,
    start,
    end,
    text: arc === 'wonder_dread' ? (
      // Extract the right section's text from the assembled string
      // This is a simplification; full parser would split on delimiters
      bodies[label] || ''
    ) : bodies[label] || '',
    visual: sectionVisual(label, idea),
  }));
}

function sectionVisual(label, idea) {
  const base = idea.visual || 'screen recording of the tool in action';
  switch (label) {
    case 'hook':
      return `HOOK: ${base} — first frame must land the claim on screen`;
    case 'setup':
      return `B-ROLL: ${base}, quick cursor movement to show the problem`;
    case 'main':
      return `DEMO: 3 fast cuts of the workflow — one per step, zoom punches on each`;
    case 'reaction':
      return `PROOF SPLIT: side-by-side free vs paid output`;
    case 'cta':
      return `END CARD: channel promise text + pointing arrow to follow button`;
    default:
      return base;
  }
}

// ---------------------------------------------------------------------------
// LLM mode (optional; falls back to template mode on any failure)
// ---------------------------------------------------------------------------

async function llmBody(idea, hookText, timing, targetWords) {
  const config = getConfig();
  const key = config.env.openaiApiKey;
  if (!key) return null;
  try {
    const { default: fetch } = await import('node-fetch');
    const beats = timing.map((t) => `${t.label} (${t.start}-${t.end}s)`).join(', ');
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      timeout: 20_000,
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.8,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You write YouTube Shorts voiceover scripts for a faceless AI-tools channel. ' +
              `Return JSON: {"sections":[{"label":string,"text":string}]}. ` +
              `Rules: total voiceover ${targetWords.min}-${targetWords.max} words. ` +
              'Hook must be spoken in the first 3 seconds and create a curiosity loop. ' +
              'Close the loop right before the CTA. Plain spoken English, no emojis, no stage directions.',
          },
          {
            role: 'user',
            content:
              `Idea: ${idea.title}\nWhy it works: ${idea.why || 'n/a'}\n` +
              `Seed line: ${idea.scriptSeed || 'n/a'}\nHook (must be used verbatim): ${hookText}\n` +
              `Beats in order: ${beats}\nPillar: ${idea.pillar}`,
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}`);
    const data = await res.json();
    const parsed = JSON.parse(data.choices[0].message.content);
    const byLabel = Object.fromEntries((parsed.sections || []).map((s) => [s.label, s.text]));
    return timing.map((t) => ({ ...t, text: byLabel[t.label] || '', visual: sectionVisual(t.label, idea) }));
  } catch (e) {
    log.warn(`LLM draft failed (${e.message}); using template mode`);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Word budget for the voiceover at a given duration (≈2.8 wps, clamped). */
export function wordBudget(durationSeconds) {
  const ideal = Math.round(durationSeconds * 2.8);
  return { min: Math.max(45, ideal - 15), max: Math.min(75, ideal + 15), ideal };
}

/**
 * Build a full script record for one idea (pure — no fs writes).
 * @param {object} idea       idea record from ideas.js
 * @param {object} opts       { duration?, useLlm?, archetype? }
 */
export async function buildScript(idea, opts = {}) {
  const config = getConfig();
  const duration = opts.duration || config.video?.target_duration_seconds || 25;
  const pillar = idea.pillar || 'value_bomb';
  const formula = PILLAR_FORMULA[pillar] || 'micro_tutorial';
  const clusterHooks = CLUSTER_HOOKS[idea.cluster] || CLUSTER_HOOKS.misc;
  const arc = opts.arc || 'value_bomb';
  const archetype = opts.archetype || (arc === 'wonder_dread' ? 'whatif_question' : clusterHooks[0]);
  const hookText = arc === 'wonder_dread' && !opts.archetype
    ? (idea.title || 'What if this happened?')
    : fillHookPattern(archetype, idea);

  const timing = allocateTiming(duration, opts.arc);
  const budget = wordBudget(duration);

  let sections = null;
  let source = 'template';
  if ((opts.useLlm ?? hasLlmKey()) && config.env.openaiApiKey) {
    sections = await llmBody(idea, hookText, timing, budget);
    if (sections) source = 'openai';
  }
  if (!sections) sections = templateBody(idea, hookText, timing, budget, opts.arc);

  const allText = sections.map((s) => s.text).join(' ');
  const wordCount = countWords(allText);

  const verdict = arc === 'wonder_dread' ? (idea.verdict || 'VERDICT: COMPLETE') : '';

  return {
    id: `script-${shortId(idea.id)}`,
    ideaId: idea.id,
    ideaTitle: idea.title,
    title: idea.title,
    pillar,
    cluster: idea.cluster,
    formula,
    hookArchetype: archetype,
    hook: { text: hookText, archetype, visual: sectionVisual(arc === 'wonder_dread' ? 'wonder' : 'hook', idea) },
    duration,
    wordCount,
    wordBudget: budget,
    inBudget: wordCount >= budget.min && wordCount <= budget.max,
    sections,
    cta: sections.find((s) => s.label === (arc === 'wonder_dread' ? 'verdict' : 'cta'))?.text || '',
    cutPlan: cutPlanFor(duration),
    captions: {
      style: config.captions?.style || 'kinetic-pop',
      highlights: extractHighlightWords(allText),
    },
    broll: sections.map((s) => ({ label: s.label, start: s.start, end: s.end, visual: s.visual })),
    source,
    arc,
    verdict,
    createdAt: new Date().toISOString(),
  };
}

/** Human-readable markdown of a script record (for review/exports). */
export function scriptToMarkdown(script) {
  const lines = [
    `# ${script.title}`,
    ``,
    `- **Idea:** ${script.ideaId}  |  **Pillar:** ${script.pillar}  |  **Cluster:** ${script.cluster}`,
    `- **Formula:** ${script.formula}  |  **Hook archetype:** ${script.hookArchetype}`,
    `- **Duration:** ${script.duration}s  |  **Words:** ${script.wordCount} (budget ${script.wordBudget.min}-${script.wordBudget.max})  |  **Cuts:** ${script.cutPlan}`,
    ``,
    `## Beat sheet`,
    ``,
  ];
  for (const s of script.sections) {
    lines.push(`### ${s.label} (${s.start}–${s.end}s)`);
    lines.push(`> ${s.text}`);
    lines.push(`- Visual: ${s.visual}`);
    lines.push('');
  }
  lines.push(`## Caption highlights (gold)`);
  lines.push(script.captions.highlights.map((w) => `\`${w}\``).join(' · ') || '—');
  return lines.join('\n');
}

/** Generate + persist scripts for a batch of ideas. */
export async function generateBatch(ideas, opts = {}) {
  const config = getConfig();
  const outDir = config.paths.scripts_dir;
  ensureDir(outDir);
  const scripts = [];
  const { refineScript } = await import('./enhancements/surfer-seo.js');
  for (const idea of ideas) {
    const script = await buildScript(idea, opts);
    // Optional Surfer SEO refinement (no-op → null without SURFER_API_KEY)
    await refineScript(script);
    writeJson(join(outDir, `${script.id}.json`), script);
    scripts.push(script);
    log.info(
      `Scripted ${idea.id} → ${script.id} [${script.formula}/${script.hookArchetype}] ` +
        `${script.wordCount}w ${script.inBudget ? '✓' : '⚠ budget'}` +
        (script.seo ? ` [seo:${script.seo.score ?? '?'}]` : '')
    );
  }
  return scripts;
}

/** List generated scripts on disk (newest first). */
export function listScripts(limit = 20) {
  const config = getConfig();
  const dir = config.paths.scripts_dir;
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const p = join(dir, f);
      return { file: f, path: p, mtime: statSync(p).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, limit);
}
