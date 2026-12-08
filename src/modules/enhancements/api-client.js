/**
 * Shared REST client for enhancement-tool APIs that have no official SDK.
 * Thin wrapper over node-fetch with JSON parsing and error normalization.
 */

import { getConfig } from '../../core/config.js';

/**
 * Perform a JSON API request.
 * @param {object} opts { url, method?, headers?, body?, timeoutMs? }
 * @returns {Promise<{ok: boolean, status: number, data: object|string}>}
 */
export async function apiRequest(opts) {
  const { default: fetch } = await import('node-fetch');
  const { url, method = 'GET', headers = {}, body = null, timeoutMs = 30_000 } = opts;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body === null ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const text = await res.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {
      /* non-JSON response — return raw text */
    }
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    clearTimeout(timer);
    return { ok: false, status: 0, data: { error: e.message } };
  }
}

/** True when a key for the given provider exists in config. */
export function hasKey(provider) {
  return Boolean(getConfig().env[`${provider}ApiKey`] || getConfig().env[`${provider}ApiToken`]);
}
