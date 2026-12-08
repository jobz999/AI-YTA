/**
 * Central configuration loader for YT Shorts OS.
 *
 * Loads `src/config/settings.yaml` once, resolves derived values
 * (paths, ffmpeg binary), and exposes a frozen config object.
 * Environment overrides via .env (OPENAI_API_KEY, ELEVENLABS_API_KEY, ...).
 */

import { readFileSync, existsSync } from 'fs';
import { join, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { parse } from 'yaml';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = resolve(__dirname, '..', '..');

const CONFIG_PATH = join(PROJECT_ROOT, 'src', 'config', 'settings.yaml');

function loadYaml() {
  if (!existsSync(CONFIG_PATH)) {
    throw new Error(`Config not found: ${CONFIG_PATH}`);
  }
  const raw = readFileSync(CONFIG_PATH, 'utf8');
  const parsed = parse(raw);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`Config is empty or invalid: ${CONFIG_PATH}`);
  }
  return parsed;
}

/** Resolve absolute paths from the config's relative path block. */
function resolvePaths(pathsBlock = {}) {
  const resolved = {};
  for (const [key, value] of Object.entries(pathsBlock)) {
    if (typeof value === 'string' && value && !value.includes('\\') && !/^[A-Za-z]:/.test(value)) {
      resolved[key] = join(PROJECT_ROOT, value);
    } else {
      resolved[key] = value;
    }
  }
  // Guaranteed output dirs (used by every module)
  resolved.output_dir = resolve(pathsBlock.output_dir || join(PROJECT_ROOT, 'output'));
  resolved.renders_dir = resolve(pathsBlock.renders_dir || join(resolved.output_dir, 'renders'));
  resolved.logs_dir = resolve(pathsBlock.logs_dir || join(resolved.output_dir, 'logs'));
  resolved.analytics_dir = resolve(pathsBlock.analytics_dir || join(resolved.output_dir, 'analytics'));
  resolved.scripts_dir = resolve(pathsBlock.scripts_dir || join(resolved.output_dir, 'scripts'));
  resolved.assets_dir = resolve(pathsBlock.assets_dir || join(PROJECT_ROOT, 'assets'));
  return resolved;
}

/** Locate ffmpeg: explicit config > local ffmpeg-static > PATH. */
function resolveFfmpeg(pathsBlock = {}) {
  if (pathsBlock.ffmpeg_binary && existsSync(pathsBlock.ffmpeg_binary)) {
    return pathsBlock.ffmpeg_binary;
  }
  // ffmpeg-static ships a platform binary after npm install
  const staticCandidates = [
    join(PROJECT_ROOT, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe'),
    join(PROJECT_ROOT, 'node_modules', 'ffmpeg-static', 'ffmpeg'),
    // Reuse the binary bundled with the legacy agent if present (pre-install bootstrap)
    join(PROJECT_ROOT, 'youtube-automation-agent', 'node_modules', 'ffmpeg-static', 'ffmpeg.exe'),
  ];
  for (const candidate of staticCandidates) {
    if (existsSync(candidate)) return candidate;
  }
  return 'ffmpeg'; // hope it's on PATH
}

let _config = null;

/**
 * Get (and memoize) the full config object.
 * @returns {object} frozen config with `paths` absolutized
 */
export function getConfig() {
  if (_config) return _config;
  const parsed = loadYaml();
  const paths = resolvePaths(parsed.paths || {});
  const config = {
    ...parsed,
    paths,
    env: {
      openaiApiKey: process.env.OPENAI_API_KEY || '',
      elevenlabsApiKey: process.env.ELEVENLABS_API_KEY || '',
      youtubeClientId: process.env.YT_CLIENT_ID || '',
      youtubeClientSecret: process.env.YT_CLIENT_SECRET || '',
      youtubeRefreshToken: process.env.YT_REFRESH_TOKEN || '',
      // Enhancement tools (all optional — modules degrade gracefully)
      canvaApiKey: process.env.CANVA_API_KEY || '',
      surferApiKey: process.env.SURFER_API_KEY || '',
      runwayApiToken: process.env.RUNWAY_API_TOKEN || '',
      replicateApiToken: process.env.REPLICATE_API_TOKEN || '',
      socialBladeApiKey: process.env.SOCIALBLADE_API_KEY || '',
      vidoolyApiKey: process.env.VIDOLLY_API_KEY || '',
      ga4PropertyId: process.env.GA4_PROPERTY_ID || '',
      ga4ClientEmail: process.env.GA4_CLIENT_EMAIL || '',
      ga4PrivateKey: process.env.GA4_PRIVATE_KEY || '',
    },
    ffmpeg: resolveFfmpeg(parsed.paths || {}),
    ffprobe: resolveFfmpeg(parsed.paths || {}).replace(/ffmpeg(\.exe)?$/, (m) =>
      m.includes('.exe') ? 'ffprobe.exe' : 'ffprobe'
    ),
  };
  _config = Object.freeze(config);
  return _config;
}

/** Force a reload (used by tests). */
export function resetConfig() {
  _config = null;
}

/**
 * Read the AI tools' API key for a provider, or null if absent.
 * Modules should degrade gracefully (template mode) when keys are missing.
 */
export function getApiKey(provider) {
  const { env } = getConfig();
  const map = {
    openai: env.openaiApiKey,
    elevenlabs: env.elevenlabsApiKey,
    canva: env.canvaApiKey,
    surfer: env.surferApiKey,
    runway: env.runwayApiToken,
    replicate: env.replicateApiToken,
    socialblade: env.socialBladeApiKey,
    vidooly: env.vidoolyApiKey,
  };
  return map[provider] || null;
}

/**
 * True when at least one LLM provider key is configured.
 * Without it, every generator falls back to deterministic templates.
 */
export function hasLlmKey() {
  return Boolean(getApiKey('openai') || process.env.GEMINI_API_KEY);
}
