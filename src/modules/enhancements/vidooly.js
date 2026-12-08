/**
 * Vidooly — cross-platform video analytics aggregation.
 *
 * Pulls per-video stats across YouTube/TikTok/Instagram for the same piece
 * of content, so the weekly digest sees total reach, not just YouTube.
 * Vidooly's API is partner-gated REST; endpoints below follow their public
 * docs shape and can be adjusted per account provisioning.
 *
 * Env keys (all optional):
 *   VIDOLLY_API_KEY     Vidooly API key
 *   VIDOLLY_API_URL     override base URL (default https://api.vidooly.com)
 *
 * Improvement: unified cross-platform view of what content travels — a
 * Short that underperforms on YouTube but explodes on TikTok changes the
 * scale/kill verdict.
 */

import { getConfig } from '../../core/config.js';
import { logger } from '../../core/logger.js';
import { apiRequest } from './api-client.js';

const log = logger.child('vidooly');

/**
 * Fetch cross-platform stats for one video id/url.
 * @param {string} videoIdOrUrl youtube id or full url
 * @returns {Promise<{youtube?: object, tiktok?: object, instagram?: object, totalViews: number}|null>}
 */
export async function getCrossPlatformStats(videoIdOrUrl) {
  const key = getConfig().env.vidoolyApiKey;
  if (!key) return null;

  const base = process.env.VIDOLLY_API_URL || 'https://api.vidooly.com';
  try {
    const res = await apiRequest({
      url: `${base}/v1/video/stats?id=${encodeURIComponent(videoIdOrUrl)}`,
      headers: { 'X-Api-Key': key, Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`vidooly ${res.status}`);
    const d = res.data || {};
    const platforms = d.platforms || d.data?.platforms || {};
    const totalViews = Object.values(platforms).reduce((sum, p) => sum + (Number(p?.views) || 0), 0);
    log.info(`Vidooly stats fetched for ${videoIdOrUrl} (${totalViews} total views)`);
    return { ...platforms, totalViews };
  } catch (e) {
    log.warn(`Vidooly fetch skipped: ${e.message}`);
    return null;
  }
}

/**
 * Merge Vidooly cross-platform numbers into our metrics record shape.
 * @param {object} metrics existing record for analytics.recordMetrics
 * @param {object} vidooly  result of getCrossPlatformStats
 * @returns {object} metrics with crossPlatform fields added
 */
export function mergeIntoMetrics(metrics, vidooly) {
  if (!vidooly) return metrics;
  return {
    ...metrics,
    crossPlatform: {
      totalViews: vidooly.totalViews,
      tiktokViews: Number(vidooly.tiktok?.views) || 0,
      instagramViews: Number(vidooly.instagram?.views) || 0,
      fetchedAt: new Date().toISOString(),
    },
  };
}
