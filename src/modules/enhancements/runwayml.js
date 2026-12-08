/**
 * RunwayML — optional post-render AI video enhancement.
 *
 * Takes a rendered MP4 and asks Runway for an enhanced version (upscale,
 * denoise/stabilize). Runs only when RUNWAY_API_TOKEN is set; otherwise the
 * original render passes through unchanged, so the pipeline stays keyless.
 *
 * Env keys (all optional):
 *   RUNWAY_API_TOKEN   Runway API token (dev.runwayml.com)
 *   RUNWAY_MODEL       model id for enhancement (default gen4_turbo upscale)
 *
 * Improvement: cleaner, sharper output raises perceived production value —
 * one of the top retention factors for Shorts.
 */

import { createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import { join } from 'path';
import { getConfig } from '../../core/config.js';
import { logger } from '../../core/logger.js';
import { ensureDir } from '../../core/store.js';
import { apiRequest } from './api-client.js';

const log = logger.child('runway');

const API = 'https://api.dev.runwayml.com/v1';
const DEFAULT_MODEL = 'gen4_turbo';

/**
 * Enhance a rendered video.
 * @param {object} video render record (needs .path, .id)
 * @param {object} [opts] { prompt?, model? }
 * @returns {Promise<{path: string, taskId: string}|null>} enhanced file path,
 *          or null when unconfigured/failed (caller keeps the original).
 */
export async function enhanceVideo(video, opts = {}) {
  const token = getConfig().env.runwayApiToken;
  if (!token) return null;

  try {
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Runway-Version': '2024-11-06',
    };
    const model = opts.model || process.env.RUNWAY_MODEL || DEFAULT_MODEL;

    // 1) Start a generation task.
    //    Runway's API is prompt-driven; the rendered file is attached via
    //    a public URL or asset upload. For local files we upload first.
    const asset = await uploadAsset(video.path, headers);
    const task = await apiRequest({
      url: `${API}/image_to_video`,
      method: 'POST',
      headers,
      timeoutMs: 60_000,
      body: {
        model,
        promptText: opts.prompt || 'Enhance clarity, sharpness and color while preserving motion.',
        promptImage: asset.url,
        ratio: '720:1280', // 9:16 vertical
        duration: 5,
      },
    });
    if (!task.ok) throw new Error(`task create failed: ${task.status}`);
    const taskId = task.data?.id;
    if (!taskId) throw new Error('no task id');

    // 2) Poll until done (tasks usually take 30–120s)
    const result = await pollTask(taskId, headers);

    // 3) Download the enhanced MP4
    const outPath = enhancedPath(video);
    ensureDir(join(outPath, '..'));
    const ok = await downloadFile(result, outPath);
    if (!ok) throw new Error('download failed');
    log.info(`Runway enhancement complete → ${outPath}`);
    return { path: outPath, taskId };
  } catch (e) {
    log.warn(`Runway enhancement skipped: ${e.message}`);
    return null;
  }
}

/** Upload the local MP4 as a Runway asset; returns { id, url }. */
async function uploadAsset(filePath, headers) {
  const { readFileSync } = await import('fs');
  const { basename } = await import('path');
  const buf = readFileSync(filePath);
  const create = await apiRequest({
    url: `${API}/assets`,
    method: 'POST',
    headers,
    body: { name: basename(filePath), contentType: 'video/mp4' },
  });
  if (!create.ok) throw new Error(`asset create failed: ${create.status}`);
  const { uploadUrl, id } = create.data || {};
  if (!uploadUrl) throw new Error('no upload url');

  const { default: fetch } = await import('node-fetch');
  const put = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'video/mp4' },
    body: buf,
  });
  if (!put.ok) throw new Error(`asset upload failed: ${put.status}`);
  return { id, url: create.data?.downloadUrl || null };
}

/** Poll a Runway task until SUCCEEDED; returns the output url. */
async function pollTask(taskId, headers) {
  for (let i = 0; i < 40; i++) {
    await sleep(3000);
    const poll = await apiRequest({ url: `${API}/tasks/${taskId}`, headers });
    if (!poll.ok) throw new Error(`task poll failed: ${poll.status}`);
    const { status, output } = poll.data || {};
    if (status === 'SUCCEEDED') return output?.[0] || null;
    if (status === 'FAILED') throw new Error(poll.data?.failure || 'task failed');
  }
  throw new Error('task timed out');
}

/** Stream a remote file to disk. */
async function downloadFile(url, outPath) {
  if (!url) return false;
  const { default: fetch } = await import('node-fetch');
  const res = await fetch(url);
  if (!res.ok) return false;
  await pipeline(res.body, createWriteStream(outPath));
  return true;
}

function enhancedPath(video) {
  const config = getConfig();
  const id = (video.id || 'video').replace(/[^a-z0-9_-]/gi, '_');
  return join(config.paths.renders_dir, 'enhanced', `${id}.enhanced.mp4`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
