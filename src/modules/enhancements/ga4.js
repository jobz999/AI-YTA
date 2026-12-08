/**
 * Google Analytics 4 — website/landing-page traffic for published videos.
 *
 * Complements YouTube's own analytics with what happens AFTER the click:
 * link-in-bio traffic, tool-page visits, affiliate clicks. Uses the GA4
 * Data API via a service-account JWT (no googleapis dependency — the REST
 * token exchange is small and keeps the project lean).
 *
 * Env keys (all optional):
 *   GA4_PROPERTY_ID     "properties/123456" or bare "123456"
 *   GA4_CLIENT_EMAIL    service-account email
 *   GA4_PRIVATE_KEY     service-account private key (\n escapes allowed)
 *   GA4_OAUTH_TOKEN     alternative: pre-minted access token (dev/testing)
 *
 * Improvement: ties Shorts performance to real site behavior — which videos
 * drive tool-page visits and affiliate clicks, not just views.
 */

import { createSign } from 'crypto';
import { getConfig } from '../../core/config.js';
import { logger } from '../../core/logger.js';
import { apiRequest } from './api-client.js';

const log = logger.child('ga4');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DATA_API = 'https://analyticsdata.googleapis.com/v1beta';
const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';

let cachedToken = null; // { token, exp }

/** Run the GA4 report runReport for pagePath/pageTitle metrics. */
export async function runReport({ startDate = '7daysAgo', endDate = 'today', dimensions = ['pagePath'], metrics = ['screenPageViews', 'sessions', 'conversions'] } = {}) {
  const propertyId = normalizeProperty(getConfig().env.ga4PropertyId);
  const token = await getAccessToken();
  if (!propertyId || !token) return null;

  try {
    const res = await apiRequest({
      url: `${DATA_API}/properties/${propertyId}:runReport`,
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: {
        dateRanges: [{ startDate, endDate }],
        dimensions: dimensions.map((name) => ({ name })),
        metrics: metrics.map((name) => ({ name })),
        limit: 50,
      },
    });
    if (!res.ok) throw new Error(`runReport ${res.status}`);
    log.info(`GA4 report fetched (${res.data?.rowCount ?? 0} rows)`);
    return res.data;
  } catch (e) {
    log.warn(`GA4 report skipped: ${e.message}`);
    return null;
  }
}

/**
 * Compact report → rows [{ path, views, sessions, conversions }].
 * Returns [] when unconfigured — callers treat as "no site data".
 */
export async function topPages(opts = {}) {
  const report = await runReport(opts);
  if (!report?.rows) return [];
  const dimCount = (report.dimensionHeaders || []).length;
  return report.rows.map((row) => ({
    path: row.dimensionValues?.[0]?.value || '',
    views: Number(row.metricValues?.[0]?.value || 0),
    sessions: Number(row.metricValues?.[1]?.value || 0),
    conversions: Number(row.metricValues?.[2]?.value || 0),
    ...(dimCount > 1 ? { extra: row.dimensionValues?.slice(1).map((d) => d.value) } : {}),
  }));
}

// ---------------------------------------------------------------------------
// Service-account JWT → access token
// ---------------------------------------------------------------------------

async function getAccessToken() {
  // Pre-minted token (dev/testing convenience)
  if (process.env.GA4_OAUTH_TOKEN) return process.env.GA4_OAUTH_TOKEN;

  const { ga4ClientEmail, ga4PrivateKey } = getConfig().env;
  if (!ga4ClientEmail || !ga4PrivateKey) return null;

  if (cachedToken && cachedToken.exp > Date.now() / 1000 + 60) return cachedToken.token;

  try {
    const iat = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', typ: 'JWT' };
    const claims = {
      iss: ga4ClientEmail,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat,
      exp: iat + 3600,
    };
    const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
    const unsigned = `${b64(header)}.${b64(claims)}`;
    const key = ga4PrivateKey.replace(/\\n/g, '\n');
    const signer = createSign('RSA-SHA256');
    signer.update(unsigned);
    const signature = signer.sign(key).toString('base64url');
    const assertion = `${unsigned}.${signature}`;

    const res = await apiRequest({
      url: TOKEN_URL,
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
    });
    if (!res.ok) throw new Error(`token exchange ${res.status}`);
    cachedToken = { token: res.data?.access_token, exp: iat + (res.data?.expires_in || 3600) };
    return cachedToken.token;
  } catch (e) {
    log.warn(`GA4 auth failed: ${e.message}`);
    return null;
  }
}

function normalizeProperty(id) {
  if (!id) return null;
  const m = String(id).match(/(\d+)/);
  return m ? m[1] : null;
}
