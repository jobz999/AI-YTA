/**
 * Analytics module — KPI evaluation vs thresholds (analytics-dashboard.json).
 *
 * Metrics state: output/analytics/metrics.json
 *   { videos: { videoId: { views, likes, comments, shares, subs, avdSeconds, impressions, ... } } }
 *
 * KPI model (settings.yaml kpi_thresholds):
 *   ctr good ≥8 / warning ≥5 / alert ≥3
 *   avg_view_duration_pct good ≥55 / warning ≥40 / alert ≥30
 *   likes_per_view_pct good ≥4 / warning ≥2 / alert ≥1
 *   subscribers_per_1k_views good ≥5 / warning ≥2 / alert ≥1
 *
 * Verdicts (SHORTS_ANALYTICS_OPTIMIZATION.md): scale / improve / kill.
 */

import { join } from 'path';
import { getConfig } from '../core/config.js';
import { logger } from '../core/logger.js';
import { readJson, writeJson, updateJson } from '../core/store.js';

const log = logger.child('analytics');

const METRICS_PATH = () => join(getConfig().paths.analytics_dir, 'metrics.json');

// ---------------------------------------------------------------------------
// Metric ingestion
// ---------------------------------------------------------------------------

/**
 * Record (or update) performance numbers for a video.
 * @param {string} videoId
 * @param {object} data  raw counts: { views, likes, comments, shares, subs,
 *                       impressions?, avgViewSeconds?, durationSec? }
 */
export function recordMetrics(videoId, data) {
  const config = getConfig();
  const durationSec = data.durationSec || config.video?.target_duration_seconds || 25;
  return updateJson(METRICS_PATH(), { videos: {} }, (state) => {
    const prev = state.videos[videoId] || {};
    state.videos[videoId] = {
      ...prev,
      ...data,
      durationSec,
      updatedAt: new Date().toISOString(),
    };
    return state;
  }).videos[videoId];
}

export function getMetrics(videoId = null) {
  const state = readJson(METRICS_PATH(), { videos: {} });
  return videoId ? state.videos[videoId] || null : state.videos;
}

// ---------------------------------------------------------------------------
// Derived KPIs
// ---------------------------------------------------------------------------

/** Compute all derived KPIs from raw counts. Pure. */
export function computeKpis(m, pillarTargets = {}) {
  const views = m.views || 0;
  const impressions = m.impressions || views; // fall back when CTR data is absent
  const kpis = {
    views,
    impressions,
    ctrPct: impressions ? +(((m.clicks ?? views) / impressions) * 100).toFixed(1) : null,
    avdPct: m.avgViewSeconds && m.durationSec ? +((m.avgViewSeconds / m.durationSec) * 100).toFixed(1) : null,
    likesPerViewPct: views ? +(((m.likes || 0) / views) * 100).toFixed(2) : null,
    commentsPer1k: views ? +(((m.comments || 0) / views) * 1000).toFixed(1) : null,
    sharesPer1k: views ? +(((m.shares || 0) / views) * 1000).toFixed(1) : null,
    subsPer1k: views ? +(((m.subs || 0) / views) * 1000).toFixed(1) : null,
  };
  if (pillarTargets.ctr) kpis.pillarCtrTarget = pillarTargets.ctr;
  return kpis;
}

/** Compare a KPI value against a good/warning/alert ladder. */
function verdictFor(value, t) {
  if (value === null || value === undefined || !t) return 'unknown';
  if (value >= t.good) return 'good';
  if (value >= t.warning) return 'warning';
  return 'alert';
}

/**
 * Full KPI report for one video: derived metrics + per-KPI verdicts + action.
 * Action rules (SHORTS_ANALYTICS_OPTIMIZATION.md):
 *   scale   — majority good
 *   improve — mixed, mostly warning
 *   kill    — majority alert after ≥2s impressions window
 */
export function evaluateVideo(videoId) {
  const config = getConfig();
  const m = getMetrics(videoId);
  if (!m) return { videoId, ok: false, reason: 'no metrics recorded' };

  const pillar = m.pillar || 'value_bomb';
  const pillarCfg = config.pillars?.[pillar] || {};
  const t = config.kpi_thresholds || {};

  const kpis = computeKpis(m, pillarCfg);
  const verdicts = {
    ctr: verdictFor(kpis.ctrPct, t.ctr),
    avd: verdictFor(kpis.avdPct, t.avg_view_duration_pct),
    likes: verdictFor(kpis.likesPerViewPct, t.likes_per_view_pct),
    subs: verdictFor(kpis.subsPer1k, t.subscribers_per_1k_views),
  };

  const counts = { good: 0, warning: 0, alert: 0, unknown: 0 };
  for (const v of Object.values(verdicts)) counts[v] += 1;

  let action = 'improve';
  if (counts.good >= 3) action = 'scale';
  else if (counts.alert >= 3) action = 'kill';

  return { videoId, pillar, kpis, verdicts, counts, action, ok: true };
}

/** Evaluate all videos with metrics; returns report rows. */
export function evaluateAll() {
  const all = getMetrics();
  return Object.keys(all)
    .map((id) => evaluateVideo(id))
    .filter((r) => r.ok);
}

/** Print the analytics report table. */
export function printReport(rows) {
  console.log('\n📊 Analytics report\n');
  console.log('VIDEO ID                       VIEWS    CTR%   AVD%   SUBS/1K  ACTION');
  console.log('─'.repeat(80));
  for (const r of rows) {
    const k = r.kpis;
    console.log(
      `${String(r.videoId).padEnd(30)} ${String(k.views).padStart(7)}  ${kpCell(k.ctrPct, r.verdicts.ctr)} ${kpCell(k.avdPct, r.verdicts.avd)}  ${kpCell(k.subsPer1k, r.verdicts.subs, 7)}  ${r.action.toUpperCase()}`
    );
  }
  console.log(`\n${rows.length} videos evaluated`);
}

function kpCell(value, verdict, width = 6) {
  const mark = verdict === 'good' ? '✓' : verdict === 'warning' ? '~' : verdict === 'alert' ? '✗' : ' ';
  return `${String(value ?? '—').padStart(width - 1)}${mark}`;
}

// ---------------------------------------------------------------------------
// Weekly digest
// ---------------------------------------------------------------------------

/**
 * Weekly digest across all videos: totals, best/worst performer,
 * pillar-level rollup, and the recommended focus for next week.
 */
export function weeklyDigest() {
  const rows = evaluateAll();
  if (!rows.length) {
    return { totals: null, message: 'No metrics yet — record some with `recordMetrics()` or the CLI.' };
  }

  const totals = rows.reduce(
    (acc, r) => {
      acc.views += r.kpis.views;
      acc.likes += (r.kpis.likesPerViewPct / 100) * r.kpis.views;
      acc.comments += (r.kpis.commentsPer1k / 1000) * r.kpis.views;
      acc.subs += (r.kpis.subsPer1k / 1000) * r.kpis.views;
      return acc;
    },
    { views: 0, likes: 0, comments: 0, subs: 0 }
  );

  const sorted = [...rows].sort((a, b) => b.kpis.views - a.kpis.views);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];

  // Rollup per pillar: average CTR + AVD
  const byPillar = {};
  for (const r of rows) {
    byPillar[r.pillar] = byPillar[r.pillar] || { n: 0, ctr: 0, avd: 0 };
    const p = byPillar[r.pillar];
    p.n += 1;
    p.ctr += r.kpis.ctrPct || 0;
    p.avd += r.kpis.avdPct || 0;
  }
  for (const p of Object.values(byPillar)) {
    if (p.n) {
      p.ctr = +(p.ctr / p.n).toFixed(1);
      p.avd = +(p.avd / p.n).toFixed(1);
    }
  }

  // Focus recommendation: the weakest KPI across the board
  const avg = (k) => {
    const vals = rows.map((r) => r.kpis[k]).filter((v) => v !== null);
    return vals.length ? +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : null;
  };
  const board = { ctrPct: avg('ctrPct'), avdPct: avg('avdPct'), subsPer1k: avg('subsPer1k'), sharesPer1k: avg('sharesPer1k') };
  const thresholds = getConfig().kpi_thresholds || {};
  const focusCandidates = [
    ['ctr', board.ctrPct, thresholds.ctr],
    ['avd', board.avdPct, thresholds.avg_view_duration_pct],
    ['subs', board.subsPer1k, thresholds.subscribers_per_1k_views],
  ].filter(([, v, t]) => v !== null && t);
  focusCandidates.sort((a, b) => a[1] / a[2].good - b[1] / b[2].good);
  const focus = focusCandidates[0]
    ? `Channel-wide ${focusCandidates[0][0]} is the weakest KPI (${focusCandidates[0][1]} vs good ≥${focusCandidates[0][2].good}) — rework hooks this week.`
    : 'Metrics incomplete — record impressions/AVD data to unlock focus recommendations.';

  return { totals, best, worst, byPillar, board, focus, n: rows.length };
}

/** Kill list: videos the model says to stop iterating on. */
export function killList() {
  return evaluateAll().filter((r) => r.action === 'kill');
}

// ---------------------------------------------------------------------------
// External analytics sources (optional enhancement tools)
// ---------------------------------------------------------------------------

/**
 * Pull external stats for one video from the optional enhancement tools and
 * merge them into the metrics record. Each source degrades independently:
 *   - Vidooly      → cross-platform views (TikTok/IG) when VIDOLLY_API_KEY set
 *   - Social Blade → channel benchmark when SOCIALBLADE_API_KEY set
 *   - GA4          → landing-page traffic when GA4 credentials set
 * Missing keys skip silently; the core metrics record is untouched.
 * @param {string} videoId our internal video id
 * @param {object} [opts]  { youtubeId?, channelHandle? }
 */
export async function pullExternalStats(videoId, opts = {}) {
  const m = getMetrics(videoId);
  if (!m) return { videoId, updated: false, reason: 'no local metrics' };

  const updates = {};

  const vid = await import('./enhancements/vidooly.js').catch(() => null);
  if (vid) {
    const cross = await vid.getCrossPlatformStats(opts.youtubeId || m.youtubeId || videoId);
    if (cross) updates.crossPlatform = vid.mergeIntoMetrics({}, cross).crossPlatform;
  }

  const sb = await import('./enhancements/social-blade.js').catch(() => null);
  if (sb && opts.channelHandle) {
    updates.competitorBenchmark = await sb.getChannelStats(opts.channelHandle);
  }

  const ga = await import('./enhancements/ga4.js').catch(() => null);
  if (ga) {
    const pages = await ga.topPages();
    if (pages.length) updates.siteTraffic = pages.slice(0, 5);
  }

  if (!Object.keys(updates).length) {
    return { videoId, updated: false, reason: 'no external sources configured' };
  }

  recordMetrics(videoId, updates);
  return { videoId, updated: true, sources: Object.keys(updates) };
}

/** Pull external stats for every video in the metrics store. */
export async function pullAllExternal(opts = {}) {
  const all = getMetrics();
  const results = [];
  for (const id of Object.keys(all)) {
    results.push(await pullExternalStats(id, opts));
  }
  return results;
}
