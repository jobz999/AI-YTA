/**
 * Surfer SEO — content scoring + keyword guidance for scripts.
 *
 * Surfer has no official npm SDK, so this is a REST integration. It scores a
 * draft script against a target keyword and, when the score is low, appends
 * top missing NLP terms so the title/description/transcript align with what
 * the keyword ranks for.
 *
 * Env keys (all optional — module returns null and generation continues):
 *   SURFER_API_KEY   Surfer API token (surferseo.com → Integrations → API)
 *   SURFER_KEYWORD   optional default target keyword override
 *
 * Improvement: keyword-aligned titles/tags/bodies lift search discovery on
 * YouTube search, which indexes titles, descriptions and transcripts.
 */

import { getConfig } from '../../core/config.js';
import { logger } from '../../core/logger.js';
import { apiRequest } from './api-client.js';

const log = logger.child('surfer');

const API = 'https://api.surferseo.com/v1';

/**
 * Score + refine a script around a target keyword.
 * @param {object} script script record from script.js
 * @param {object} [opts] { keyword? }
 * @returns {Promise<{score: number|null, terms: string[], script: object}|null>}
 *          the SAME script record (possibly refined) with
 *          `script.seo = { keyword, score, terms }` attached; null when
 *          unconfigured or the API fails.
 */
export async function refineScript(script, opts = {}) {
  const key = getConfig().env.surferApiKey;
  if (!key) return null;

  const keyword = opts.keyword || process.env.SURFER_KEYWORD || deriveKeyword(script);
  if (!keyword) return null;

  try {
    const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
    const content = [
      script.title,
      script.hook?.text || '',
      ...(script.sections || []).map((s) => s.text),
      script.cta || '',
    ].join('\n');

    // 1) Content score for the current draft
    const scored = await apiRequest({
      url: `${API}/content-score`,
      method: 'POST',
      headers,
      body: { keyword, content },
    });
    if (!scored.ok) throw new Error(`content-score failed: ${scored.status}`);
    const score = scored.data?.score ?? null;
    const rawTerms = scored.data?.missing_terms || [];
    const terms = rawTerms.map((t) => (typeof t === 'string' ? t : t.term)).filter(Boolean).slice(0, 12);

    // 2) If the draft scores low, work top missing terms into the CTA text
    if (score !== null && score < 60 && terms.length && script.cta) {
      const inject = terms.slice(0, 3).join(', ');
      script.cta = `${script.cta} (${inject})`;
      const ctaSection = (script.sections || []).find((s) => s.label === 'cta');
      if (ctaSection) ctaSection.text = script.cta;
    }

    script.seo = { keyword, score, terms, source: 'surfer' };
    log.info(`Surfer score ${score ?? '?'} for "${keyword}" (${terms.length} missing terms)`);
    return { score, terms, script };
  } catch (e) {
    log.warn(`Surfer SEO skipped: ${e.message}`);
    return null;
  }
}

/**
 * Derive a target keyword from the script's cluster + title.
 * Title words >3 chars form the keyword; falls back to the cluster name.
 */
function deriveKeyword(script) {
  const cluster = String(script.cluster || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const titleWords = String(script.title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .slice(0, 4);
  const kw = titleWords.join(' ').trim() || cluster;
  return kw || null;
}
