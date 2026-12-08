/**
 * Social Blade — competitor/friend channel statistics.
 *
 * Fetches channel-level stats (subs, views, grade) for benchmark channels so
 * the weekly digest can compare our growth against the niche's leaders.
 *
 * Env keys (all optional):
 *   SOCIALBLADE_API_KEY    Social Blade API key
 *   SOCIALBLADE_WALLET     wallet/token header value (Social Blade's API uses
 *                          a key + wallet pairing — see their docs)
 *
 * Improvement: knowing where competitor channels are (sub velocity, view
 * velocity, grade) calibrates our KPI targets in settings.yaml.
 */

import { getConfig } from '../../core/config.js';
import { logger } from '../../core/logger.js';
import { apiRequest } from './api-client.js';

const log = logger.child('socialblade');

const API = 'https://api.socialbladeapp.com/v2';

/**
 * Fetch stats for one YouTube channel (or handle).
 * @param {string} handleOrId channel handle (@name) or UC... channel id
 * @returns {Promise<{handle, subs, views, uploads, grade, growth?}|null>}
 */
export async function getChannelStats(handleOrId) {
  const key = getConfig().env.socialBladeApiKey;
  if (!key) return null;

  try {
    const isId = /^UC[\w-]{22}$/.test(handleOrId);
    const query = isId ? `user=${encodeURIComponent(handleOrId)}` : `query=${encodeURIComponent(handleOrId)}`;
    const res = await apiRequest({
      url: `${API}/youtube?${query}`,
      headers: {
        Authorization: `Bearer ${key}`,
        ...((process.env.SOCIALBLADE_WALLET && { sagirus: process.env.SOCIALBLADE_WALLET }) || {}),
      },
    });
    if (!res.ok) throw new Error(`socialblade ${res.status}`);
    const d = res.data?.data || {};
    const stats = {
      handle: handleOrId,
      subs: num(d.statistics?.total?.subscribers),
      views: num(d.statistics?.total?.views),
      uploads: num(d.statistics?.total?.uploads),
      grade: d.grade || null,
      growth: {
        subs30d: num(d.statistics?.monthly?.subscribers),
        views30d: num(d.statistics?.monthly?.views),
      },
    };
    log.info(`Social Blade stats fetched for ${handleOrId}`);
    return stats;
  } catch (e) {
    log.warn(`Social Blade fetch skipped: ${e.message}`);
    return null;
  }
}

/**
 * Fetch stats for a list of benchmark channels (competitors).
 * @param {string[]} channels
 * @returns {Promise<Array>} stats rows; failed/unconfigured → [] entries skipped
 */
export async function getCompetitorStats(channels = []) {
  const key = getConfig().env.socialBladeApiKey;
  if (!key || !channels.length) return [];
  const rows = await Promise.all(channels.map((c) => getChannelStats(c)));
  return rows.filter(Boolean);
}

/** Benchmark helper: compare our KPIs against competitor medians.
 * @param {object[]} competitors  rows from getCompetitorStats
 * @param {object}   ours         { subs, views }
 */
export function benchmark(competitors, ours) {
  if (!competitors.length) return null;
  const median = (arr) => {
    const s = [...arr].filter((v) => v !== null).sort((a, b) => a - b);
    if (!s.length) return null;
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  };
  const compSubs = median(competitors.map((c) => c.subs));
  const compViews = median(competitors.map((c) => c.views));
  return {
    subsMedian: compSubs,
    viewsMedian: compViews,
    subsGap: ours?.subs != null && compSubs ? ours.subs - compSubs : null,
    viewsGap: ours?.views != null && compViews ? ours.views - compViews : null,
  };
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
