/**
 * Scheduler module — weekly content calendar + production queue.
 *
 * State:
 *   output/state/queue.json      { queue: [{ slotId, date, time, pillar, status, videoId? }] }
 *   output/state/published.json  { published: [{ videoId, publishedAt, platforms }] }
 *   output/state/usage.json      { usage: { ideaId: usedCount } }
 *
 * Slot rules (weekly-content-calendar.json + settings.yaml weekly_schedule):
 *   - 7 days × 2–4 slots/day, each slot carries a pillar + count
 *   - Slots are filled with ideas matching the slot's pillar
 *   - publishing_windows refine the exact post times
 */

import { join } from 'path';
import { getConfig } from '../core/config.js';
import { logger } from '../core/logger.js';
import { readJson, writeJson, updateJson, ensureDir, shortId } from '../core/store.js';
import { pickBatch } from './ideas.js';

const log = logger.child('schedule');

const STATE_DIR = () => join(getConfig().paths.output_dir, 'state');
const QUEUE_PATH = () => join(STATE_DIR(), 'queue.json');
const USAGE_PATH = () => join(STATE_DIR(), 'usage.json');

// ---------------------------------------------------------------------------
// Usage tracking (feeds the freshness penalty in ideas.selectIdeas)
// ---------------------------------------------------------------------------

export function recordIdeaUsage(ideaIds) {
  return updateJson(USAGE_PATH(), { usage: {} }, (state) => {
    if (!state.usage) state.usage = {};
    for (const id of ideaIds) state.usage[id] = (state.usage[id] || 0) + 1;
    return state;
  }).usage;
}

export function getUsage() {
  return readJson(USAGE_PATH(), { usage: {} }).usage || {};
}

// ---------------------------------------------------------------------------
// Week planning
// ---------------------------------------------------------------------------

/** Get the weekly schedule block from settings (fallback: 1 slot/day at 09:00). */
export function getWeeklySchedule() {
  const config = getConfig();
  return config.weekly_schedule || null;
}

/**
 * Enumerate slots for the next `weeks` weeks starting at `startDate`.
 * @returns [{ slotId, date (YYYY-MM-DD), weekday, time, type (pillar), count }]
 */
export function planWeek({ startDate = new Date(), weeks = 1 } = {}) {
  const schedule = getWeeklySchedule();
  if (!schedule) return [];

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const slots = [];
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);

  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const day = new Date(start);
      day.setDate(start.getDate() + w * 7 + d);
      const dayName = dayNames[day.getDay()];
      const daySlots = schedule[dayName]?.slots || [];
      for (const slot of daySlots) {
        for (let c = 0; c < (slot.count || 1); c++) {
          slots.push({
            slotId: `slot-${day.toISOString().slice(0, 10)}-${slot.time}-${slot.type}-${c + 1}`,
            date: day.toISOString().slice(0, 10),
            weekday: dayName,
            time: slot.time,
            type: slot.type,
            count: 1,
          });
        }
      }
    }
  }
  return slots;
}

// ---------------------------------------------------------------------------
// Queue management
// ---------------------------------------------------------------------------

export function loadQueue() {
  return readJson(QUEUE_PATH(), { queue: [], updatedAt: null });
}

export function saveQueue(state) {
  state.updatedAt = new Date().toISOString();
  return writeJson(QUEUE_PATH(), state);
}

/**
 * Fill empty future slots with new scripts.
 * @param {number} weeks  how many weeks ahead to fill
 * @param {object} opts   { perSlot?: ignore count; scripts generated per open slot }
 */
export async function fillQueue({ weeks = 1, generate = true } = {}) {
  const config = getConfig();
  const state = loadQueue();
  const planned = planWeek({ weeks });
  const usage = getUsage();

  // Index existing queue entries by slotId
  const existing = new Map(state.queue.map((q) => [q.slotId, q]));
  const newEntries = [];

  // Idea selection happens in pillar batches so quotas hold
  const byPillar = {};
  for (const slot of planned) {
    if (existing.has(slot.slotId)) continue;
    byPillar[slot.type] = (byPillar[slot.type] || 0) + 1;
  }

  const ideaPools = {};
  for (const [pillar, n] of Object.entries(byPillar)) {
    ideaPools[pillar] = pickBatch(n, { history: usage, pillarTargets: null });
    // pillarTargets null → default percentages; slots already encode the mix
  }

  const poolCursor = Object.fromEntries(Object.keys(ideaPools).map((p) => [p, 0]));

  for (const slot of planned) {
    if (existing.has(slot.slotId)) continue;
    const pool = ideaPools[slot.type] || [];
    const idea = pool[poolCursor[slot.type] || 0] || null;
    if (poolCursor[slot.type] !== undefined) poolCursor[slot.type] += 1;
    if (!idea) continue;

    newEntries.push({
      slotId: slot.slotId,
      date: slot.date,
      time: slot.time,
      pillar: slot.type,
      weekday: slot.weekday,
      ideaId: idea.id,
      ideaTitle: idea.title,
      status: 'planned', // planned → scripted → rendered → published
      videoId: null,
    });
  }

  if (newEntries.length) {
    state.queue.push(...newEntries);
    state.queue.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    saveQueue(state);
    recordIdeaUsage(newEntries.map((e) => e.ideaId));
    log.info(`Queued ${newEntries.length} slots (weeks=${weeks})`);
  } else {
    log.info('Queue already full — nothing to add');
  }

  // Optionally generate scripts for newly planned entries
  if (generate && newEntries.length) {
    const { generateBatch } = await import('./script.js');
    const ideasForScripts = newEntries.map((e) => {
      const pool = ideaPools[e.pillar] || [];
      return pool.find((i) => i.id === e.ideaId);
    }).filter(Boolean);
    const scripts = await generateBatch(ideasForScripts);
    // Link scripts back to queue entries by ideaId
    const byIdea = new Map(scripts.map((s) => [s.ideaId, s]));
    for (const entry of state.queue) {
      const script = byIdea.get(entry.ideaId);
      if (script && entry.status === 'planned') {
        entry.status = 'scripted';
        entry.scriptId = script.id;
      }
    }
    saveQueue(state);
  }

  return state;
}

/** Advance a queue entry's status. */
export function setStatus(slotId, status, patch = {}) {
  return updateJson(QUEUE_PATH(), { queue: [], updatedAt: null }, (state) => {
    const entry = state.queue.find((q) => q.slotId === slotId);
    if (entry) {
      entry.status = status;
      Object.assign(entry, patch);
    }
    return state;
  });
}

/** Queue entries pending render (scripted but no video yet). */
export function pendingRender(limit = 10) {
  return loadQueue().queue.filter((q) => q.status === 'scripted').slice(0, limit);
}

/** Today's entries (local date), in time order. */
export function todaysQueue() {
  const today = new Date().toISOString().slice(0, 10);
  return loadQueue().queue
    .filter((q) => q.date === today)
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** Print a human-readable queue table. */
export function printQueue(entries) {
  console.log('\n📅 Production queue\n');
  console.log('DATE       TIME  PILLAR        STATUS     IDEA');
  console.log('─'.repeat(95));
  for (const q of entries) {
    console.log(
      `${q.date}  ${q.time}  ${String(q.pillar).padEnd(13)} ${String(q.status).padEnd(10)} ${String(q.ideaTitle).slice(0, 52)}`
    );
  }
  console.log(`\n${entries.length} entries`);
}
