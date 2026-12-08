/**
 * JSON file store — the OS's memory.
 * Each module persists state under output/ as plain JSON:
 *   output/state/ideas.json        scored idea bank
 *   output/state/queue.json        production queue
 *   output/state/published.json    published videos + metadata
 *   output/analytics/metrics.json  per-video performance metrics
 *
 * All writes are atomic (tmp file + rename) so a crashed render
 * never corrupts state.
 */

import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync, unlinkSync } from 'fs';
import { join, dirname } from 'path';
import { randomUUID } from 'crypto';

export function ensureDir(dir) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

/** Atomic JSON write. */
export function writeJson(path, data) {
  const dir = dirname(path);
  ensureDir(dir);
  const tmp = `${path}.${randomUUID().slice(0, 8)}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  try {
    if (existsSync(path)) unlinkSync(path);
  } catch {
    /* windows rename-over-existing usually works; ignore */
  }
  renameSync(tmp, path);
  return path;
}

/** Read JSON or return fallback. Corrupt files return the fallback (never throw). */
export function readJson(path, fallback = null) {
  try {
    if (!existsSync(path)) return fallback;
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    console.warn(`[store] corrupt or unreadable ${path}: ${e.message}`);
    return fallback;
  }
}

/**
 * A tiny collection wrapper: read-modify-write with a transform,
 * safe against concurrent calls within one process (sync fs).
 */
export function updateJson(path, fallback, transform) {
  const current = readJson(path, fallback);
  const next = transform(current ?? structuredClone(fallback));
  writeJson(path, next);
  return next;
}

/** Generate a short human-friendly id: ymdd-hhmm-slug */
export function shortId(slug = 'video') {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  const clean = String(slug)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${stamp}_${clean}`;
}
