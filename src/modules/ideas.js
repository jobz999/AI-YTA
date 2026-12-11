/**
 * Ideas module — the content bank.
 *
 * Sources:
 *   1. `200_VIRAL_SHORTS_IDEAS.md` — parsed into structured records
 *   2. `src/config/settings.yaml`  — hook archetypes + pillars for scoring
 *
 * Each idea record:
 *   { id, rank, tier, title, hook, value, share, execution, score,
 *     format, why, script, visual, pillar, cluster, usedCount }
 *
 * The scoring weights come from the ranking methodology in the vault:
 *   score = hook×1.5 + value×1.2 + share×1.3 + execution×1.0  (max 50)
 */

import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { getConfig } from '../core/config.js';
import { logger } from '../core/logger.js';
import { readJson, updateJson } from '../core/store.js';

const log = logger.child('ideas');

// ---------------------------------------------------------------------------
// Topic clusters (from SHORTS_ANALYTICS_OPTIMIZATION.md §2.1)
// ---------------------------------------------------------------------------
const CLUSTER_KEYWORDS = {
  'free-alternatives': ['free', 'alternative', 'instead of', 'replaced', 'replace'],
  'writing-tools': ['writing', 'writer', 'copywriting', 'essay', 'blog', 'email'],
  'image-generation': ['midjourney', 'image', 'photo', 'art', 'design', 'logo'],
  'video-editing': ['video', 'editing', 'edit', 'capcut', 'premiere', 'subtitle'],
  'coding-tools': ['coding', 'code', 'cursor', 'copilot', 'programming', 'developer'],
  'agents-automation': ['agent', 'automate', 'automation', 'workflow', 'bot', 'no-code'],
  'prompt-engineering': ['prompt', 'framework', 'chatgpt', 'gpt', 'formula'],
  'meetings-notes': ['meeting', 'notes', 'note-taking', 'transcri', 'summary', 'pdf'],
  'presentation-docs': ['presentation', 'slide', 'powerpoint', 'deck', 'docs'],
  'study-learning': ['study', 'learn', 'student', 'exam', 'research', 'language'],
  // What-If Doom clusters:
  'space': ['space', 'moon', 'stars', 'planet', 'orbit', 'galaxy', 'universe'],
  'body': ['body', 'heart', 'brain', 'sleep', 'death', 'illness', 'organs'],
  'mind': ['mind', 'thought', 'memory', 'fear', 'curiosity', 'illusion'],
  'history': ['history', 'ancient', 'century', 'empire', 'war', 'legend'],
  'physics': ['physics', 'gravity', 'time', 'space', 'energy', 'matter'],
  'tech': ['tech', 'robot', 'AI', 'computer', 'algorithm', 'software'],
};

/** Map an idea's text to a topic cluster by keyword hits. */
function detectCluster(text) {
  const lower = text.toLowerCase();
  let best = 'misc';
  let bestHits = 0;
  for (const [cluster, keywords] of Object.entries(CLUSTER_KEYWORDS)) {
    const hits = keywords.filter((k) => lower.includes(k)).length;
    if (hits > bestHits) {
      best = cluster;
      bestHits = hits;
    }
  }
  return best;
}

/** Assign a content pillar by idea shape (4-pillar mix from settings.yaml). */
function detectPillar(title, why) {
  const t = title.toLowerCase();
  const w = (why || '').toLowerCase();
  if (/pov|meme|trend|nobody noticed|just dropped|insane/.test(t + w)) return 'trend_sided';
  if (/q&a|question|asked|comment|you asked|answer/.test(t + w)) return 'community';
  if (/stop|wrong|no longer|dead|overrated|stop using|mistake|replaced/.test(t)) return 'hook_driven';
  return 'value_bomb';
}

// ---------------------------------------------------------------------------
// Vault parser — extracts the structured idea blocks from the markdown
// ---------------------------------------------------------------------------
export function parseIdeasVault(vaultPath) {
  if (!existsSync(vaultPath)) {
    log.warn(`Ideas vault not found: ${vaultPath}`);
    return [];
  }
  const md = readFileSync(vaultPath, 'utf8');

  const ideas = [];
  // Blocks look like:
  // ### 12. "Title"
  // - **Score: 45** | Hook: 9 | Value: 10 | Share: 9 | Exec: 7
  // - **Format:** ...
  // - **Why it works:** ...
  // - **Script:** "..."
  // - **Visual:** ...
  const blockRe = /^###\s+(\d+)\.\s+"([^"]+)"\s*\n([\s\S]*?)(?=\n###\s+\d+\.|\n##\s|\n---\s*\n## |$(?![\s\S]))/gm;

  let match;
  while ((match = blockRe.exec(md)) !== null) {
    const [, rankStr, title, body] = match;
    const rank = parseInt(rankStr, 10);

    const scoreLine = body.match(/\*\*Score:\s*(\d+)\*\*\s*\|[^|]*\|[^|]*\|[^|]*\|[^|]*\|?/);
    const hook = body.match(/Hook:\s*(\d+)/);
    const value = body.match(/Value:\s*(\d+)/);
    const share = body.match(/Share:\s*(\d+)/);
    const execution = body.match(/Exec:\s*(\d+)/);
    // What-If vault blocks: no score line — score 5 if all four dimension lines exist
    const hasDimensionScores = hook || value || share || execution;

    const format = body.match(/\*\*Format:\*\*\s*(.+)/);
    const why = body.match(/\*\*Why it works:\*\*\s*(.+)/);
    const script = body.match(/\*\*Script:\*\*\s*"([^"]*)"/);
    const visual = body.match(/\*\*Visual:\*\*\s*(.+)/);
    const facts = body.match(/\*\*Facts:\*\*\s*(.+)/);
    const sources = body.match(/\*\*Sources:\*\*\s*(.+)/);

    // What-If vault blocks carry Facts/Sources instead of a Score line — accept them
    const hasWhatIfFields = /\*\*Facts:\*\*/.test(body) && /\*\*Sources:\*\*/.test(body);
    if (!scoreLine && !hasWhatIfFields) continue; // skip malformed blocks

    const h = hook ? parseInt(hook[1], 10) : 5;
    const v = value ? parseInt(value[1], 10) : 5;
    const s = share ? parseInt(share[1], 10) : 5;
    const e = execution ? parseInt(execution[1], 10) : 5;

    // Reinterpret labels: curiosity→hook, dread→value, mirror→share, producibility→exec
    // New weights applied in scoreIdea via SCORE_WEIGHTS below
    ideas.push({
      id: `idea-${String(rank).padStart(3, '0')}`,
      rank,
      title: title.trim(),
      scores: { hook: h, value: v, share: s, execution: e },
      composite: scoreLine ? parseInt(scoreLine[1], 10) : 0,
      format: format ? format[1].trim() : '',
      why: why ? why[1].trim() : '',
      scriptSeed: script ? script[1].trim() : '',
      visual: visual ? visual[1].trim() : '',
      facts: facts
        ? facts[1].trim().split(/[;|]/).map(f => f.trim()).filter(Boolean)
        : [], // pre-approved fact chain
      sources: sources
        ? sources[1].trim().split(/[;|]/).map(s => s.trim()).filter(Boolean)
        : [], // source URLs or citations
      cluster: detectCluster(`${title} ${format ? format[1] : ''}`),
      pillar: detectPillar(title, why ? why[1] : ''),
      usedCount: 0,
    });
  }

  log.info(`Parsed ${ideas.length} ideas from vault`);
  return ideas;
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------
export const SCORE_WEIGHTS = { hook: 1.5, value: 1.2, share: 1.3, execution: 1.0 };
/*
 * SCORE_WEIGHTS labels reinterpreted from Hook/Value/Share/Exec to:
 *   hook → curiosity (how intriguing the question)
 *   value → dread potential (how escalating/comforting the facts are)
 *   share → mirror strength (how compelling the viewer-facing flip)
 *   execution → producibility (how cheaply/easily produced)
 *
 * Actual scores (hook/value/share/execution) are kept as-is from the vault;
 * these weights just determine the composite formula. The plan reinterprets
 * them conceptually; the numeric formula stays unchanged so the parser regex
 * stays the same (see test expectations).
 */

export function scoreIdea(idea, weights = SCORE_WEIGHTS) {
  const { hook, value, share, execution } = idea.scores;
  return +(hook * weights.hook + value * weights.value + share * weights.share + execution * weights.execution).toFixed(1);
}

export function tierOf(composite) {
  if (composite >= 42) return 1; // Viral monsters
  if (composite >= 35) return 2; // Strong performers
  return 3; // Supporting cast
}

// ---------------------------------------------------------------------------
// Selection engine
// ---------------------------------------------------------------------------

/**
 * Pick the next N ideas to produce.
 *
 * Strategy (mirrors SHORTS_ANALYTICS_OPTIMIZATION.md):
 *  - Weight by composite score, but penalize recently-used ideas
 *  - Enforce cluster diversity: max 2 per cluster in one batch
 *  - Enforce pillar mix: target the settings.yaml percentages ±1 slot
 *
 * @param {Array} ideas     full scored bank
 * @param {number} count    how many to select
 * @param {object} opts     { history: {ideaId: usedCount}, pillarTargets?: {} }
 * @returns {Array} selected ideas
 */
export function selectIdeas(ideas, count = 3, opts = {}) {
  const history = opts.history || {};
  const pillarTargets = opts.pillarTargets || { hook_driven: 0.3, value_bomb: 0.35, trend_sided: 0.25, community: 0.1 };

  // Score = composite − usage penalty; usedCount favors freshness
  const pool = ideas
    .map((idea) => {
      const used = history[idea.id] || idea.usedCount || 0;
      return { ...idea, effectiveScore: idea.composite - used * 3, used };
    })
    .sort((a, b) => b.effectiveScore - a.effectiveScore);

  const perCluster = {};
  const perPillar = {};
  const targets = Object.fromEntries(
    Object.entries(pillarTargets).map(([p, share]) => [p, Math.round(share * count)])
  );
  // Fix rounding drift so targets sum to `count`
  let assigned = Object.values(targets).reduce((a, b) => a + b, 0);
  const pillarOrder = Object.keys(targets);
  let pi = 0;
  while (assigned < count) {
    targets[pillarOrder[pi % pillarOrder.length]] += 1;
    assigned += 1;
    pi += 1;
  }

  const selected = [];

  // Pass 1: fill pillar quotas with the best unused idea per pillar
  for (const pillar of pillarOrder) {
    let need = targets[pillar] || 0;
    for (const idea of pool) {
      if (need <= 0) break;
      if (selected.includes(idea)) continue;
      if (idea.pillar !== pillar) continue;
      perCluster[idea.cluster] = (perCluster[idea.cluster] || 0) + 1;
      if (perCluster[idea.cluster] > Math.max(2, Math.ceil(count / 3))) continue;
      selected.push(idea);
      perPillar[pillar] = (perPillar[pillar] || 0) + 1;
      need -= 1;
    }
  }

  // Pass 2: fill any remaining slots with the highest-scoring leftovers
  for (const idea of pool) {
    if (selected.length >= count) break;
    if (selected.includes(idea)) continue;
    selected.push(idea);
  }

  return selected.slice(0, count);
}

// ---------------------------------------------------------------------------
// Module API
// ---------------------------------------------------------------------------

/** Load the full idea bank (parses vault + applies usage history). */
export function loadIdeaBank() {
  const config = getConfig();
  const vaultPath = config.paths.ideas || join(config.paths.output_dir, '..', '200_VIRAL_SHORTS_IDEAS.md');
  const ideas = parseIdeasVault(vaultPath);
  return ideas.map((idea) => ({ ...idea, composite: idea.composite || scoreIdea(idea), tier: tierOf(idea.composite || scoreIdea(idea)) }));
}

/** CLI entry: list top ideas, optionally filtered. */
export function listIdeas({ limit = 25, tier = null, cluster = null, format = 'table' } = {}) {
  let ideas = loadIdeaBank();
  if (tier) ideas = ideas.filter((i) => i.tier === tier);
  if (cluster) ideas = ideas.filter((i) => i.cluster === cluster);
  ideas.sort((a, b) => b.composite - a.composite);
  const shown = ideas.slice(0, limit);

  if (format === 'json') {
    return shown;
  }
  console.log(`\n💡 Idea bank — ${ideas.length} matching (showing ${shown.length})\n`);
  console.log('ID       SCORE TIER PILLAR       CLUSTER              TITLE');
  console.log('─'.repeat(100));
  for (const i of shown) {
    console.log(
      `${i.id}  ${String(i.composite).padStart(4)}  ${String(i.tier).padStart(3)}  ${i.pillar.padEnd(12)} ${i.cluster.padEnd(20)} ${i.title.slice(0, 46)}`
    );
  }
  return shown;
}

export function getUsage() {
  const config = getConfig();
  const usagePath = join(config.paths.output_dir, 'state', 'usage.json');
  return readJson(usagePath, {});
}

export function recordIdeaUsage(ids) {
  const config = getConfig();
  const usagePath = join(config.paths.output_dir, 'state', 'usage.json');
  updateJson(usagePath, {}, (data) => {
    if (!data || typeof data !== 'object') data = {};
    for (const id of ids) {
      data[id] = (data[id] || 0) + 1;
    }
    return data;
  });
}

/** CLI entry: select the next batch to produce. */
export function pickBatch(count = 3, opts = {}) {
  const bank = loadIdeaBank();
  const history = opts.history || getUsage();
  return selectIdeas(bank, count, { ...opts, history });
}
