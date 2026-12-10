/**
 * Publish module — YouTube upload + metadata preparation.
 *
 * YouTube upload uses the Data API v3 `videos.insert` with OAuth2 refresh
 * token flow (plain REST, no SDK). Missing credentials degrade to a
 * "prepared" state: metadata file written, video queued for manual upload.
 *
 * State:
 *   output/state/published.json          { published: [...] }
 *   output/publish/<videoId>.meta.json   prepared title/description/tags
 */

import { existsSync, statSync, readFileSync } from 'fs';
import { join } from 'path';
import { getConfig } from '../core/config.js';
import { logger } from '../core/logger.js';
import { readJson, writeJson, updateJson, ensureDir } from '../core/store.js';
import { publishToTikTok } from './publish/tiktok.js';
import { publishToMeta } from './publish/meta.js';

const log = logger.child('publish');

const PUBLISHED_PATH = () => join(getConfig().paths.output_dir, 'state', 'published.json');

const TITLE_CAP = 90; // YouTube truncates ~100 chars

/** Build #shorts-optimized metadata from a script record. */
export function buildMetadata(script) {
  const clusterTag = String(script.cluster || 'ai').replace(/[^a-z0-9]/gi, '') || 'ai';
  const hashtags = ['#shorts', '#aitools', `#${clusterTag}`];
  const title = String(script.title).replace(/["“”]/g, '').slice(0, TITLE_CAP);
  const description = [
    script.hook?.text || '',
    '',
    script.cta || '',
    '',
    'I test every AI tool so you don\'t waste money or time.',
    '',
    hashtags.join(' '),
  ].join('\n');

  return {
    title,
    description,
    tags: ['ai tools', 'free ai tools', 'productivity', script.cluster, script.pillar].filter(Boolean),
    categoryId: '27', // Education
    privacyStatus: 'public',
  };
}

// ---------------------------------------------------------------------------
// OAuth2 refresh-token exchange
// ---------------------------------------------------------------------------

async function getAccessToken(config) {
  const { youtubeClientId, youtubeClientSecret, youtubeRefreshToken } = config.env;
  if (!youtubeClientId || !youtubeClientSecret || !youtubeRefreshToken) return null;
  const { default: fetch } = await import('node-fetch');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: youtubeClientId,
      client_secret: youtubeClientSecret,
      refresh_token: youtubeRefreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new Error(`token exchange failed: ${res.status}`);
  const data = await res.json();
  return data.access_token;
}

// ---------------------------------------------------------------------------
// Resumable upload
// ---------------------------------------------------------------------------

async function createUploadSession(accessToken, meta, sizeBytes) {
  const { default: fetch } = await import('node-fetch');
  const res = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?part=snippet,status&uploadType=resumable',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Upload-Content-Type': 'video/mp4',
        'X-Upload-Content-Length': String(sizeBytes),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        snippet: {
          title: meta.title,
          description: meta.description,
          tags: meta.tags,
          categoryId: meta.categoryId,
        },
        status: { privacyStatus: meta.privacyStatus, selfDeclaredMadeForKids: false },
      }),
    }
  );
  if (!res.ok) throw new Error(`upload session failed: ${res.status}`);
  return res.headers.get('location');
}

async function uploadBytes(sessionUrl, videoPath) {
  const { default: fetch } = await import('node-fetch');
  const body = readFileSync(videoPath);
  const res = await fetch(sessionUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(body.length) },
    body,
  });
  if (!res.ok) throw new Error(`upload failed: ${res.status}`);
  const data = await res.json();
  return data.id;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Publish (or prepare) one rendered video.
 * @param {object} video render record from render.js (needs .path, .id)
 * @param {object} opts  { script?, meta?, privacy? }
 * @returns publish record
 */
export async function publishVideo(video, opts = {}) {
  const config = getConfig();
  const script = opts.script || { title: video.id, hook: { text: '' }, cta: '', cluster: 'ai', pillar: '' };
  const meta = opts.meta || buildMetadata(script);
  if (opts.privacy) meta.privacyStatus = opts.privacy;

  if (!existsSync(video.path)) {
    return { ok: false, status: 'error', reason: 'render file missing' };
  }

  const publishDir = join(config.paths.output_dir, 'publish');
  ensureDir(publishDir);
  const metaPath = join(publishDir, `${video.id}.meta.json`);
  writeJson(metaPath, meta);

  // Optional: Create Canva thumbnail if CANVA_API_KEY is set
  const { createThumbnail } = await import('./enhancements/canva.js');
  const thumbnail = await createThumbnail(script, { outPath: join(publishDir, `${video.id}.png`) });
  if (thumbnail) meta.thumbnailPath = thumbnail.path;

  // Graceful degradation without YouTube credentials
  if (!config.env.youtubeRefreshToken) {
    log.warn('No YouTube credentials — metadata written, upload skipped (manual).');
    return { ok: true, status: 'prepared', internalId: video.id, metaPath, meta };
  }

  try {
    const token = await getAccessToken(config);
    const sizeBytes = statSync(video.path).size;
    const session = await createUploadSession(token, meta, sizeBytes);
    const youtubeId = await uploadBytes(session, video.path);
    const record = {
      ok: true,
      status: 'published',
      internalId: video.id,
      youtubeId,
      url: `https://youtube.com/shorts/${youtubeId}`,
      publishedAt: new Date().toISOString(),
      privacy: meta.privacyStatus,
      ...(meta.thumbnailPath && { thumbnail: meta.thumbnailPath }),
    };
    updateJson(PUBLISHED_PATH(), { published: [] }, (state) => {
      state.published.push(record);
      return state;
    });
    log.info(`Published ${video.id} → ${record.url}`);
    return record;
  } catch (e) {
    log.warn(`Upload failed: ${e.message} — marked prepared for manual upload`);
    return { ok: false, status: 'prepared', internalId: video.id, reason: e.message, metaPath };
  }
}

/** List all published videos. */
export function listPublished() {
  return readJson(PUBLISHED_PATH(), { published: [] }).published || [];
}

/**
 * Multi-platform publish dispatcher.
 * @param {object} video - render record from render.js
 * @param {object} opts - { script?, platforms?: string[] }
 * @returns {Promise<object>} results per platform
 */
export async function publishToAll(video, opts = {}) {
  const platforms = opts.platforms || ['youtube']; // default to YouTube only for now
  const results = {};

  // YouTube (existing logic)
  if (platforms.includes('youtube')) {
    results.youtube = await publishVideo(video, { ...opts, platform: 'youtube' });
  }

  // TikTok
  if (platforms.includes('tiktok')) {
    const meta = buildMetadata(opts.script || { title: video.id, hook: { text: '' }, cta: '', cluster: 'ai', pillar: '' });
    const tikTokMeta = {
      title: meta.title,
      description: meta.description,
      hashtags: meta.tags?.filter(t => t.startsWith('#')) || ['#shorts', '#whatif'],
    };
    results.tiktok = await publishToTikTok(video.path, tikTokMeta);
  }

  // Meta (Facebook/Instagram Reels)
  if (platforms.includes('meta') || platforms.includes('facebook') || platforms.includes('instagram')) {
    const meta = buildMetadata(opts.script || { title: video.id, hook: { text: '' }, cta: '', cluster: 'ai', pillar: '' });
    const metaMeta = {
      title: meta.title,
      description: meta.description,
      hashtags: meta.tags?.filter(t => t.startsWith('#')) || ['#shorts', '#whatif'],
      videoUrl: meta.videoUrl || video.path, // must be public URL
    };
    const { publishToMeta } = await import('./publish/meta.js');
    results.meta = await publishToMeta(video.path, metaMeta);
  }

  return results;
}

export default { publishVideo, publishToAll, listPublished, buildMetadata };
