/**
 * TikTok Publisher Adapter — Content Posting API v2
 *
 * Implements TikTok's Content Posting API for video uploads.
 * Requires TikTok Developer app with Content Posting API approval.
 *
 * Flow:
 * 1. Get access token (OAuth 2.0 client credentials or user auth)
 * 2. POST /v2/video/init/ → get upload URL
 * 3. Upload MP4 to URL
 * 4. POST /v2/video/publish/ with metadata
 */

import { readFileSync, statSync } from 'fs';
import { getConfig } from '../../core/config.js';
import { logger } from '../../core/logger.js';

const log = logger.child('tiktok');

const TIKTOK_API_BASE = 'https://open.tiktokapis.com/v2';

/**
 * Get access token using client credentials or refresh token
 * @returns {Promise<string|null>} access token or null if credentials missing
 */
async function getAccessToken(config) {
  const { tiktokClientKey, tiktokClientSecret, tiktokAccessToken, tiktokRefreshToken } = config.env;

  if (!tiktokClientKey || !tiktokClientSecret) {
    log.warn('TikTok client credentials missing');
    return null;
  }

  // If we have a refresh token, use it
  if (tiktokRefreshToken) {
    const { default: fetch } = await import('node-fetch');
    const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key: tiktokClientKey,
        client_secret: tiktokClientSecret,
        grant_type: 'refresh_token',
        refresh_token: tiktokRefreshToken,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      return data.access_token;
    }
  }

  // Fallback: use existing access token if provided
  if (tiktokAccessToken) {
    return tiktokAccessToken;
  }

  // Client credentials flow (if supported)
  const { default: fetch } = await import('node-fetch');
  const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_key: tiktokClientKey,
      client_secret: tiktokClientSecret,
      grant_type: 'client_credentials',
    }),
  });
  if (res.ok) {
    const data = await res.json();
    return data.access_token;
  }

  log.warn('TikTok token exchange failed');
  return null;
}

/**
 * Initialize video upload - get upload URL
 * @param {string} accessToken - TikTok access token
 * @param {number} videoSize - Video file size in bytes
 * @returns {Promise<{upload_url: string, video_id: string}|null>}
 */
async function initVideoUpload(accessToken, videoSize) {
  const { default: fetch } = await import('node-fetch');
  const res = await fetch(`${TIKTOK_API_BASE}/video/init/`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      source_info: {
        source: 'FILE_UPLOAD',
        video_size: videoSize,
        chunk_size: videoSize,
        total_chunk_count: 1,
      },
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`TikTok init upload failed: ${res.status} ${err}`);
  }

  const data = await res.json();
  return data.data; // { upload_url, video_id }
}

/**
 * Upload video to TikTok
 * @param {string} uploadUrl - URL from initVideoUpload
 * @param {string} videoPath - Local video file path
 * @returns {Promise<boolean>}
 */
async function uploadVideo(uploadUrl, videoPath) {
  const videoBuffer = readFileSync(videoPath);
  const { default: fetch } = await import('node-fetch');

  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Range': `bytes 0-${videoBuffer.length - 1}/${videoBuffer.length}`,
    },
    body: videoBuffer,
  });

  return res.ok;
}

/**
 * Publish video to TikTok
 * @param {string} accessToken - TikTok access token
 * @param {string} videoId - Video ID from initVideoUpload
 * @param {object} metadata - { title, description, hashtags, privacy_level }
 * @returns {Promise<{success: boolean, postId?: string, error?: string}>}
 */
async function publishVideo(accessToken, videoId, metadata) {
  const { default: fetch } = await import('node-fetch');
  const res = await fetch(`${TIKTOK_API_BASE}/video/publish/`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      video_id: videoId,
      title: metadata.title,
      description: metadata.description,
      hashtag_list: metadata.hashtags?.map(h => h.replace('#', '')) || [],
      privacy_level: metadata.privacyLevel || 'PUBLIC',
      disable_comment: false,
      disable_duet: false,
      disable_stitch: false,
      brand_content_toggle: false,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    return { success: false, error: `TikTok publish failed: ${res.status} ${err}` };
  }

  const data = await res.json();
  return { success: true, postId: data.data?.publish_id || data.data?.video_id };
}

/**
 * Main publish function for TikTok
 * @param {string} videoPath - Path to MP4 file
 * @param {object} metadata - { title, description, hashtags, privacyLevel }
 * @param {object} opts - { credentials? }
 * @returns {Promise<{success: boolean, postId?: string, error?: string}>}
 */
export async function publishToTikTok(videoPath, metadata = {}, opts = {}) {
  const config = getConfig();

  // Get credentials from opts or config.env
  const credentials = opts.credentials || {};
  const clientKey = credentials.clientKey || config.env.tiktokClientKey;
  const clientSecret = credentials.clientSecret || config.env.tiktokClientSecret;
  const accessToken = credentials.accessToken || config.env.tiktokAccessToken;
  const refreshToken = credentials.refreshToken || config.env.tiktokRefreshToken;

  if (!clientKey || !clientSecret) {
    return { success: false, error: 'TikTok client credentials not configured (TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET)' };
  }

  // Validate video file
  if (!statSync(videoPath).size) {
    return { success: false, error: 'Video file not found or empty' };
  }
  const videoSize = statSync(videoPath).size;

  try {
    // Step 1: Get access token
    let token = accessToken;
    if (!token || token.length < 20) {
      // Need to get token via credentials
      token = await getAccessToken(config);
    }
    if (!token) {
      return { success: false, error: 'Could not obtain TikTok access token' };
    }

    // Step 2: Initialize upload
    const { upload_url, video_id } = await initVideoUpload(token, videoSize);

    // Step 3: Upload video
    const uploaded = await uploadVideo(upload_url, videoPath);
    if (!uploaded) {
      return { success: false, error: 'Video upload to TikTok failed' };
    }

    // Step 4: Publish
    const publishMetadata = {
      title: metadata.title || 'What If Doom Short',
      description: metadata.description || '',
      hashtags: metadata.hashtags || [],
      privacyLevel: metadata.privacyLevel || 'PUBLIC',
    };

    const result = await publishVideo(token, video_id, publishMetadata);
    return result;
  } catch (error) {
    log.error(`TikTok publish error: ${error.message}`);
    return { success: false, error: error.message };
  }
}

export default { publishToTikTok };