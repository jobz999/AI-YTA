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

  const slots = [];
  for (let w = 0; w < weeks; w++) {
    const weekStart = new Date(startDate);
    weekStart.setDate(weekStart.getDate() + w * 7);

    for (let d = 0; d < 7; d++) {
      const date = new Date(weekStart);
      date.setDate(date.getDate() + d);
      const dateStr = date.toISOString().split('T')[0];
      const weekday = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][date.getDay()];

      const daySchedule = schedule[weekday] || schedule['*'] || { slots: [] };

      for (const slot of daySchedule.slots || []) {
        const slotId = `slot-${dateStr}-${slot.time.replace(':', '')}-${slot.type}`;
        slots.push({
          slotId,
          date: dateStr,
          weekday,
          time: slot.time,
          type: slot.type,
          count: slot.count || 1,
        });
      }
    }
  }
  return slots;
}

/**
 * Fill the queue with fresh ideas matching the pillar slots.
 * @returns {Promise<{ queue: [...], generated: number }>}
 */
export async function fillQueue({ weeks = 1, generate = true } = {}) {
  const config = getConfig();
  const slots = planWeek({ weeks });
  if (!slots.length) {
    log.warn('No schedule defined in settings.yaml — queue remains empty');
    return { queue: [], generated: 0 };
  }

  const queue = readJson(QUEUE_PATH(), { queue: [] });
  let generated = 0;

  for (const slot of slots) {
    const existing = queue.queue.find(q => q.slotId === slot.slotId);
    if (existing && existing.status !== 'failed') continue;

    const ideas = pickBatch(slot.count, { history: getUsage() });
    if (!ideas.length) {
      log.warn(`No ideas available for slot ${slot.slotId} (${slot.type})`);
      continue;
    }

    for (const idea of ideas) {
      const entry = {
        slotId: slot.slotId,
        date: slot.date,
        time: slot.time,
        pillar: slot.type,
        ideaId: idea.id,
        status: generate ? 'pending' : 'scheduled',
        createdAt: new Date().toISOString(),
      };
      queue.queue.push(entry);
      generated++;
    }

    if (generate && ideas.length) {
      recordIdeaUsage(ideas.map(i => i.id));
    }
  }

  writeJson(QUEUE_PATH(), queue);
  log.info(`Queue filled: ${generated} entries across ${slots.length} slots`);
  return { queue, generated };
}

/**
 * Get slots ready for next step (render, review, publish).
 * @param {string} status - filter by status
 * @returns {Array}
 */
export function getSlotsByStatus(status) {
  const queue = readJson(QUEUE_PATH(), { queue: [] });
  return queue.queue.filter(q => q.status === status);
}

/**
 * Update slot status and optionally attach videoId.
 */
export function setStatus(slotId, status, extra = {}) {
  return updateJson(QUEUE_PATH(), { queue: [] }, (state) => {
    const idx = state.queue.findIndex(q => q.slotId === slotId);
    if (idx >= 0) {
      state.queue[idx] = { ...state.queue[idx], status, ...extra };
    }
    return state;
  });
}

/**
 * Get next pending slot to render.
 */
export function nextPendingRender() {
  const queue = readJson(QUEUE_PATH(), { queue: [] });
  return queue.queue.find(q => q.status === 'pending' || q.status === 'rendered');
}

/**
 * CLI helper: list queue with optional status filter.
 */
export function printQueue(queueState) {
  const q = queueState?.queue || readJson(QUEUE_PATH(), { queue: [] }).queue;
  console.log('\n📅 Production Queue');
  console.log('─'.repeat(80));
  for (const entry of q) {
    console.log(
      `${entry.slotId} | ${entry.date} ${entry.time} | ${entry.pillar.padEnd(14)} | ${entry.status.padEnd(12)} | ${entry.ideaId || '—'} | ${entry.videoId || '—'}`
    );
  }
}

export function loadQueue() {
  return readJson(QUEUE_PATH(), { queue: [] });
}

export function pendingRender(limit = 3) {
  const queue = readJson(QUEUE_PATH(), { queue: [] });
  return queue.queue
    .filter(q => q.status === 'pending' || q.status === 'rendered')
    .slice(0, limit);
}

export default {
  recordIdeaUsage,
  getUsage,
  getWeeklySchedule,
  planWeek,
  fillQueue,
  getSlotsByStatus,
  setStatus,
  nextPendingRender,
  printQueue,
  loadQueue,
  pendingRender,
};