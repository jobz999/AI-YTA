/**
 * Canva Connect API — thumbnail design automation.
 *
 * Creates a 1080x1920 Shorts thumbnail/poster from a script's title + hook,
 * exports it as PNG for use as a video poster frame or social share image.
 *
 * Env keys (all optional — module returns null and publish continues without):
 *   CANVA_API_KEY      Canva Connect OAuth access token
 *                      (https://www.canva.com/developers/api)
 *   CANVA_TEMPLATE_ID  optional brand-template id → autofill route
 *   CANVA_TITLE_FIELD  placeholder name in the template (default "Title")
 *   CANVA_HOOK_FIELD   placeholder name in the template (default "Subtitle")
 *
 * Improvement: a designed poster/thumbnail raises click-through on
 * shared links and gives the dashboard a visual preview per video.
 */

import { writeFile } from 'fs/promises';
import { join, dirname } from 'path';
import { getConfig } from '../../core/config.js';
import { logger } from '../../core/logger.js';
import { ensureDir } from '../../core/store.js';
import { apiRequest } from './api-client.js';

const log = logger.child('canva');

const API = 'https://api.canva.com/rest/v1';
const WIDTH = 1080;
const HEIGHT = 1920;

/**
 * Create (or autofill) a design and export it as PNG.
 * @param {object} script script record (uses .title, .hook.text, .id)
 * @param {object} [opts] { title?, subtitle?, outPath? }
 * @returns {Promise<{path: string, designId: string}|null>} null when unconfigured/failed
 */
export async function createThumbnail(script, opts = {}) {
  const key = getConfig().env.canvaApiKey;
  if (!key) return null; // graceful: not configured

  try {
    const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
    const title = opts.title || script.title || 'AI Tools Short';
    const subtitle = opts.subtitle || script.hook?.text || '';

    let designId;
    const templateId = process.env.CANVA_TEMPLATE_ID || '';
    if (templateId) {
      // Autofill a brand template with the script's title + hook
      const res = await apiRequest({
        url: `${API}/autofills`,
        method: 'POST',
        headers,
        timeoutMs: 45_000,
        body: {
          brand_template_id: templateId,
          data: {
            [process.env.CANVA_TITLE_FIELD || 'Title']: { type: 'text', text: title },
            [process.env.CANVA_HOOK_FIELD || 'Subtitle']: { type: 'text', text: subtitle },
          },
        },
      });
      if (!res.ok) throw new Error(`autofill failed: ${res.status}`);
      designId = res.data?.autofill_context?.design_id;
    } else {
      // Blank design at Shorts dimensions (text added in Canva if desired)
      const res = await apiRequest({
        url: `${API}/designs`,
        method: 'POST',
        headers,
        body: { pages: [{ dimensions: { width: WIDTH, height: HEIGHT } }] },
      });
      if (!res.ok) throw new Error(`design create failed: ${res.status}`);
      designId = res.data?.design?.id;
    }
    if (!designId) throw new Error('no design id in response');

    const url = await exportPng(designId, headers);
    if (!url) throw new Error('export produced no download url');

    const outPath = opts.outPath || thumbnailPath(script);
    const buf = await download(url);
    ensureDir(dirname(outPath));
    await writeFile(outPath, buf);
    log.info(`Thumbnail exported → ${outPath}`);
    return { path: outPath, designId };
  } catch (e) {
    log.warn(`Canva thumbnail skipped: ${e.message}`);
    return null;
  }
}

/** Export a design as PNG and wait for the async export job. */
async function exportPng(designId, headers) {
  const start = await apiRequest({
    url: `${API}/exports`,
    method: 'POST',
    headers,
    timeoutMs: 45_000,
    body: { design_id: designId, format: { type: 'png', export_quality: 'standard' } },
  });
  if (!start.ok) throw new Error(`export start failed: ${start.status}`);
  const jobId = start.data?.job?.id;
  if (!jobId) throw new Error('no export job id');

  // Export jobs typically finish in a few seconds; poll up to ~45s
  for (let i = 0; i < 15; i++) {
    await sleep(3000);
    const poll = await apiRequest({ url: `${API}/exports/${jobId}`, headers });
    if (!poll.ok) throw new Error(`export poll failed: ${poll.status}`);
    const job = poll.data?.job;
    if (job?.status === 'success') return job.download_urls?.[0] || null;
    if (job?.status === 'failed') throw new Error('export job failed');
  }
  throw new Error('export timed out');
}

/** Download binary content (api-client parses JSON, so fetch directly). */
async function download(url) {
  const { default: fetch } = await import('node-fetch');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed: ${res.status}`);
  return res.buffer();
}

function thumbnailPath(script) {
  const config = getConfig();
  const id = (script.id || 'script').replace(/[^a-z0-9_-]/gi, '_');
  return join(config.paths.output_dir, 'publish', 'thumbnails', `${id}.png`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
