/**
 * Meta Publisher Adapter — Graph API for Facebook Pages & Instagram Reels
 *
 * Implements Meta Graph API for Reels publishing.
 * Requires Meta Developer app with Instagram Graph API + Pages permissions.
 *
 * Flow:
 * 1. Get page access token (user token → page token)
 * 2. POST /{ig-user-id}/media with video_url (publicly accessible URL)
 * 3. POST /{ig-user-id}/media_publish with creation_id
 * OR Facebook Reels: POST /{page-id}/video_reels
 */

import { statSync } from 'fs';
import { getConfig } from '../../core/config.js';
import { logger } from '../../core/logger.js';

const log = logger.child('meta');

const META_API_BASE = 'https://graph.facebook.com/v19.0';

/**
 * Get page access token from user access token
 * @returns {Promise<string|null>} page access token or null
 */
async function getPageAccessToken(config) {
  const { metaAccessToken, metaPageId } = config.env;

  if (!metaAccessToken || !metaPageId) {
    log.warn('Meta access token or page ID missing');
    return null;
  }

  const { default: fetch } = await import('node-fetch');
  const res = await fetch(`${META_API_BASE}/${metaPageId}?fields=access_token&access_token=${metaAccessToken}`);

  if (!res.ok) {
    const err = await res.text();
    log.warn(`Failed to get page access token: ${res.status} ${err}`);
    return null;
  }

  const data = await res.json();
  return data.access_token;
}

/**
 * Get Instagram Business Account ID from page
 * @returns {Promise<string|null>} Instagram business account ID
 */
async function getInstagramBusinessId(pageAccessToken, pageId) {
  const { default: fetch } = await import('node-fetch');
  const res = await fetch(`${META_API_BASE}/${pageId}?fields=instagram_business_account&access_token=${pageAccessToken}`);

  if (!res.ok) return null;

  const data = await res.json();
  return data.instagram_business_account?.id || null;
}

/**
 * Upload video to Meta (container creation)
 * @returns {Promise<string|null>} container ID
 */
async function createMediaContainer(pageAccessToken, igUserId, videoUrl, metadata) {
  const { default: fetch } = await import('node-fetch');
  const body = new URLSearchParams({
    media_type: 'REELS',
    video_url: videoUrl,
    caption: metadata.caption || '',
    access_token: pageAccessToken,
  });

  const res = await fetch(`${META_API_BASE}/${igUserId}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Meta create media failed: ${res.status} ${err}`);
  }

  const data = await res.json();
  return data.id;
}

/**
 * Check media container status
 * @returns {Promise<string>} status code
 */
async function checkMediaStatus(pageAccessToken, containerId) {
  const { default: fetch } = await import('node-fetch');
  const res = await fetch(`${META_API_BASE}/${containerId}?fields=status_code&access_token=${pageAccessToken}`);

  if (!res.ok) return 'ERROR';

  const data = await res.json();
  return data.status_code;
}

/**
 * Publish the media container
 * @returns {Promise<{success: boolean, postId?: string, error?: string}>}
 */
async function publishMedia(pageAccessToken, igUserId, containerId) {
  const { default: fetch } = await import('node-fetch');
  const body = new URLSearchParams({
    creation_id: containerId,
    access_token: pageAccessToken,
  });

  const res = await fetch(`${META_API_BASE}/${igUserId}/media_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!res.ok) {
    const err = await res.text();
    return { success: false, error: `Meta publish failed: ${res.status} ${err}` };
  }

  const data = await res.json();
  return { success: true, postId: data.id };
}

/**
 * Main publish function for Meta (Facebook/Instagram Reels)
 * @param {string} videoPath - Path to MP4 file (must be publicly accessible URL for Meta)
 * @param {object} metadata - { title, description, hashtags, caption }
 * @param {object} opts - { credentials? }
 * @returns {Promise<{success: boolean, postId?: string, error?: string}>}
 */
export async function publishToMeta(videoPath, metadata = {}, opts = {}) {
  const config = getConfig();

  // Get credentials
  const credentials = opts.credentials || {};
  const appId = credentials.appId || config.env.metaAppId;
  const appSecret = credentials.appSecret || config.env.metaAppSecret;
  const accessToken = credentials.accessToken || config.env.metaAccessToken;
  const pageId = credentials.pageId || config.env.metaPageId;
  const igBusinessId = credentials.igBusinessId || config.env.instagramBusinessId;

  if (!accessToken || !pageId) {
    return { success: false, error: 'Meta access token and page ID required (META_ACCESS_TOKEN, META_PAGE_ID)' };
  }

  // Video must be publicly accessible URL for Meta
  // In production, upload to cloud storage first and get public URL
  const videoUrl = metadata.videoUrl || videoPath;
  if (!videoUrl.startsWith('http')) {
    return { success: false, error: 'Meta requires publicly accessible video URL (upload to S3/CDN first)' };
  }

  try {
    // Step 1: Get page access token
    const pageAccessToken = await getPageAccessToken(config);
    if (!pageAccessToken) {
      return { success: false, error: 'Could not obtain Meta page access token' };
    }

    // Step 2: Get Instagram Business ID
    let igUserId = igBusinessId;
    if (!igUserId) {
      igUserId = await getInstagramBusinessId(pageAccessToken, pageId);
    }
    if (!igUserId) {
      return { success: false, error: 'Instagram Business Account not connected to page' };
    }

    // Step 3: Create media container
    const caption = [
      metadata.title || '',
      '',
      metadata.description || '',
      '',
      (metadata.hashtags || []).join(' '),
    ].filter(Boolean).join('\n');

    const containerId = await createMediaContainer(pageAccessToken, igUserId, videoUrl, {
      caption,
    });

    // Step 4: Wait for processing
    let status = 'IN_PROGRESS';
    let attempts = 0;
    while (status === 'IN_PROGRESS' && attempts < 30) {
      await new Promise(r => setTimeout(r, 5000));
      status = await checkMediaStatus(pageAccessToken, containerId);
      attempts++;
    }

    if (status !== 'FINISHED') {
      return { success: false, error: `Media processing timed out or failed: ${status}` };
    }

    // Step 5: Publish
    const result = await publishMedia(pageAccessToken, igUserId, containerId);
    return result;

  } catch (error) {
    log.error(`Meta publish error: ${error.message}`);
    return { success: false, error: error.message };
  }
}

export default { publishToMeta };