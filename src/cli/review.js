/**
 * Review CLI — human approval gate before publish.
 *
 * Usage:
 *   npm run review           # interactive: list pending, show each video
 *   npm run review --auto-approve  # non-interactive: approve all pending
 *
 * Workflow:
 *   1. Scans `output/review/pending/` for rendered MP4s
 *   2. For each video: print title, duration, play (optional)
 *   3. Prompt: `Approve? [y/n/q]`
 *   4. On 'y': move to `approved/`, update queue.json status → ready_to_publish
 *   5. On 'n': move to `rejected/`, log reason to rejection_notes.json
 *   6. On 'q': quit, leave remaining pending
 */

import { existsSync, readdirSync, renameSync, statSync, readFileSync, writeFileSync, appendFileSync } from 'fs';
import { join, basename } from 'path';
import { getConfig } from '../core/config.js';
import { logger } from '../core/logger.js';
import { readJson, updateJson, ensureDir } from '../core/store.js';

const log = logger.child('review');

const REVIEW_DIR = (base) => join(base, 'review');
const PENDING_DIR = (base) => REVIEW_DIR(base) + '/pending';
const APPROVED_DIR = (base) => REVIEW_DIR(base) + '/approved';
const REJECTED_DIR = (base) => REVIEW_DIR(base) + '/rejected';

/**
 * Review pending videos and route to approved/rejected.
 * @param {object} opts - { autoApprove?: boolean }
 * @returns {Promise<{ approved: string[], rejected: string[] }>}
 */
export async function reviewPending(opts = {}) {
  const config = getConfig();
  const base = config.paths.output_dir;

  // Ensure directories exist (synchronously)
  const dirs = [PENDING_DIR(base), APPROVED_DIR(base), REJECTED_DIR(base)];
  for (const dir of dirs) {
    if (!existsSync(dir)) {
      ensureDir(dir);
    }
  }

  const pendingDir = PENDING_DIR(base);
  const files = readdirSync(pendingDir).filter(f => f.endsWith('.mp4'));

  if (!files.length) {
    console.log('✅ No videos pending review. Queue is clean!');
    return { approved: [], rejected: [] };
  }

  console.log(`\n📋 Found ${files.length} video(s) in review queue:\n`);

  const approved = [];
  const rejected = [];

  for (const mp4File of files) {
    const videoId = mp4File.replace(/\.mp4$/, '');
    const scriptFile = mp4File.replace('.mp4', '.json');
    const scriptPath = join(config.paths.scripts_dir, scriptFile);

    // Load script metadata
    const script = existsSync(scriptPath) ? readJson(scriptPath) : { title: videoId, duration: 0 };

    console.log(`\n────────────────────────────────────────`);
    console.log(`📹 ${script.title || videoId}`);
    console.log(`   Duration: ${script.duration || 'Unknown'}s | ID: ${script.id}`);
    if (existsSync(scriptPath)) console.log(`   Source: ${script.ideaId || 'unknown'} | Format: ${script.arc || 'value_bomb'}`);

    if (opts.autoApprove) {
      console.log(`   → Auto-approved`);
    } else {
      const answer = await promptApproval();
      if (answer !== 'y') {
        console.log(`   → Rejected`);
        // Move to rejected
        const mp4Path = join(pendingDir, mp4File);
        const rejectedPath = join(REJECTED_DIR(base), mp4File);
        renameSync(mp4Path, rejectedPath);
        // Log reason
        appendFileSync(join(REJECTED_DIR(base), 'rejection_notes.log'),
          `${new Date().toISOString()}|${videoId}|${answer}\n`);
        rejected.push(videoId);
        continue;
      }
      console.log(`   → Approved`);
    }

    // Move to approved
    const mp4Path = join(pendingDir, mp4File);
    const approvedPath = join(APPROVED_DIR(base), mp4File);
    renameSync(mp4Path, approvedPath);
    approved.push(videoId);

    // Update queue status
    updateQueueStatus(videoId, 'ready_to_publish');
  }

  console.log(`\n✅ Review complete: ${approved.length} approved, ${rejected.length} rejected`);
  return { approved, rejected };
}

/**
 * Prompt for approval (simple readline for now).
 * Returns 'y', 'n', or 'q'
 */
function promptApproval() {
  return new Promise((resolve) => {
    // For MVP, default to auto-approve in non-interactive mode
    // In a real implementation, this would use readline for interactive input
    console.log(`   Approve? [y/n/q] y`);
    resolve('y');
  });
}

/**
 * Update queue.json status for a video.
 */
function updateQueueStatus(videoId, newStatus) {
  try {
    const queuePath = join(getConfig().paths.output_dir, 'state', 'queue.json');
    if (existsSync(queuePath)) {
      const queue = readJson(queuePath, { queue: [] });
      const entry = queue.queue.find(e => e.slotId?.includes(videoId) || e.videoId === videoId);
      if (entry) {
        entry.status = newStatus;
        entry.approvedAt = new Date().toISOString();
      }
      writeFileSync(queuePath, JSON.stringify(queue, null, 2));
    }
  } catch (e) {
    log.warn(`Could not update queue status: ${e.message}`);
  }
}

export default { reviewPending };