/**
 * Daily orchestrator — runs the full what-if pipeline for one day.
 *
 * Usage:
 *   npm run daily [--count N] [--arc value_bomb|wonder_dread]
 *
 * Steps:
 *   1. Pick next ideas from vault (freshness + score)
 *   2. Build scripts (wonder→dread or legacy)
 *   3. Build shot lists (triggers stickman render)
 *   4. Generate voiceovers
 *   5. Render videos (ffmpeg)
 *   6. QA check (arc, facts, stickman, verdict)
 *   7. Write to output/review/pending/
 *   8. Update queue.json status
 */

import { getConfig } from '../core/config.js';
import { logger } from '../core/logger.js';
import { pickBatch, recordIdeaUsage, loadIdeaBank } from '../modules/ideas.js';
import { buildScript } from '../modules/script.js';
import { buildShotList } from '../modules/visuals.js';
import { generateVoiceover } from '../modules/voiceover.js';
import { renderVideo } from '../modules/render.js';
import { qaCheck } from '../modules/qa.js';
import { setStatus } from '../modules/schedule.js';
import { join } from 'path';
import { writeJson, ensureDir } from '../core/store.js';

const log = logger.child('daily');

/**
 * Run the daily pipeline for N videos.
 * @param {object} opts - { count?: number, arc?: 'value_bomb'|'wonder_dread', dryRun?: boolean, limit?: number }
 * @returns {Promise<{ generated: number, videos: Array }>}
 */
export async function runDaily(opts = {}) {
  const config = getConfig();
  const count = opts.count || 1;
  const arc = opts.arc || 'wonder_dread';
  const dryRun = opts.dryRun || false;
  const limit = opts.limit || count;

  log.info(`Starting daily pipeline: count=${count}, arc=${arc}, dryRun=${dryRun}`);

  // 1. Pick ideas from vault
  const bank = loadIdeaBank();
  const ideas = pickBatch(count, { history: await import('../modules/ideas.js').then(m => m.getUsage()) });
  if (!ideas.length) {
    log.warn('No ideas available — check vault');
    return { generated: 0, videos: [] };
  }

  log.info(`Picked ${ideas.length} ideas: ${ideas.map(i => i.id).join(', ')}`);

  // 2. Generate scripts
  const scripts = [];
  for (const idea of ideas) {
    const script = await buildScript(idea, { duration: 60, useLlm: false, arc });
    scripts.push(script);
    log.info(`Scripted ${idea.id} → ${script.id} [${script.formula}/${script.hookArchetype}] ${script.wordCount}w`);
  }

  // 3. Build shot lists (triggers stickman render)
  const shotLists = [];
  for (const script of scripts) {
    const shots = await buildShotList(script, { useLibrary: true });
    shotLists.push(shots);
    log.info(`Shot list ${shots.id}: ${shots.shots.length} shots (${shots.shots.filter(s => s.type === 'stickman-scene').length} stickman)`);
  }

  // 4. Generate voiceovers
  const voiceovers = [];
  for (const script of scripts) {
    const vo = await generateVoiceover(script, { provider: 'edge-tts' });
    voiceovers.push(vo);
    log.info(`Voiceover ${vo.id} via ${vo.provider} (${vo.durationSec}s, ${vo.words} words)`);
  }

  // 5. Render videos
  const videos = [];
  const renderedPaths = [];

  for (let i = 0; i < scripts.length; i++) {
    const script = scripts[i];
    const shots = shotLists[i];
    const voiceover = voiceovers[i];

    if (dryRun) {
      log.info(`[dry-run] Would render ${script.id} with ${shots.shots.length} shots, ${voiceover.durationSec}s audio`);
      videos.push({ scriptId: script.id, dryRun: true });
      continue;
    }

    try {
      const record = await renderVideo({ script, shotList: shots, voiceover });
      if (record.ok) {
        videos.push(record);
        renderedPaths.push({ videoId: record.id, path: record.path, scriptId: script.id, arc });
        log.info(`✅ Rendered ${record.id} (${(record.sizeBytes / 1e6).toFixed(1)} MB, ${record.durationSec}s)`);
      } else {
        log.warn(`❌ Render failed for ${script.id}: ${record.error}`);
      }
    } catch (e) {
      log.error(`Render error for ${script.id}: ${e.message}`);
    }
  }

  // 6. QA check (only if not dry run)
  if (!dryRun) {
    for (const video of videos) {
      const script = scripts.find(s => s.id === video.scriptId);
      const shots = shotLists.find(s => s.id === `shots-${script.id.replace('script-', '')}`);
      if (script && shots) {
        const qa = qaCheck(script, shots);
        if (!qa.passed) {
          log.warn(`QA failed for ${video.id}: ${qa.issues.join('; ')}`);
        } else {
          log.info(`QA passed for ${video.id}`);
        }
      }
    }
  }

  // 7. Write to review pending directory (skip for dry runs — no rendered file)
  if (!dryRun) {
    for (const video of videos) {
      if (!video.path) continue;
      const reviewDir = join(config.paths.output_dir, 'review', 'pending');
      ensureDir(reviewDir);

      // Copy MP4 to review/pending
      const reviewMp4 = join(reviewDir, `${video.id}.mp4`);
      const { copyFileSync } = await import('fs');
      copyFileSync(video.path, reviewMp4);

      // Copy script JSON for review
      const script = scripts.find(s => s.id === video.scriptId);
      if (script) {
        const reviewJson = join(reviewDir, `${video.id}.json`);
        writeJson(reviewJson, { video: { ...video }, script });
      }
    }
  }

  // 8. Update queue status
  for (const v of videos) {
    setStatus(v.id, 'rendered', { videoId: v.id });
  }

  recordIdeaUsage(scripts.map(s => s.ideaId));

  log.info(`Daily pipeline complete: ${videos.length} videos ready for review`);
  return { generated: videos.length, videos };
}

/**
 * CLI entry point
 */
export async function main(opts = {}) {
  await runDaily(opts);
}

export default { runDaily };