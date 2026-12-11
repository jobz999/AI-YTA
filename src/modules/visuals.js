/**
 * Visuals module — B-roll shot planning + asset resolution.
 *
 * Visual mix (AI_SHORTS_PRODUCTION_WORKFLOW.md §3.1):
 *   60% screen recording / product UI
 *   20% result graphics (stat cards, before/after)
 *   20% kinetic text / pattern interrupts
 *
 * Every shot must prove the claim — no generic stock footage.
 *
 * Asset resolution order per shot:
 *   1. assets/visuals/<cluster>/<label>.(mp4|png|jpg|jpeg|webm)
 *   2. assets/visuals/shared/<label>.(...)
 *   3. placeholder (renderer generates a gradient card via ffmpeg lavfi)
 *
 * Output: output/visuals/<video-id>.json shot list consumed by the renderer.
 */

import { existsSync } from 'fs';
import { join } from 'path';
import { getConfig } from '../core/config.js';
import { logger } from '../core/logger.js';
import { scriptToSceneJson, hasStickmanInBodyScenes } from '../modules/visuals/script-to-scene.js';
import { renderStickmanScene } from '../modules/visuals/stickman-render.mjs';
import { writeJson, ensureDir } from '../core/store.js';

const log = logger.child('visuals');

/** Directory name per topic cluster under assets/visuals/. */
export const CLUSTER_DIRS = {
  'free-alternatives': 'free-alternatives',
  'writing-tools': 'writing-tools',
  'image-generation': 'image-generation',
  'video-editing': 'video-editing',
  'coding-tools': 'coding-tools',
  'agents-automation': 'agents-automation',
  'prompt-engineering': 'prompt-engineering',
  'meetings-notes': 'meetings-notes',
  'presentation-docs': 'presentation-docs',
  'study-learning': 'study-learning',
  misc: 'shared',
};

/** Target visual mix (§3.1). */
export const VISUAL_MIX = { screen: 0.6, graphics: 0.2, kinetic: 0.2 };

const ASSET_EXTENSIONS = ['.mp4', '.png', '.jpg', '.jpeg', '.webm'];

/**
 * Assign a shot type to each script section, honoring the 60/20/20 mix.
 * Base rule: hook+cta = kinetic pattern interrupt, setup/main = screen demo,
 * reaction = result graphic. Adjusts only when the mix drifts too far.
 * @param {Array} sections [{label, start, end, ...}]
 * @returns {string[]} one type per section: 'screen' | 'graphics' | 'kinetic'
 */
export function assignShotTypes(sections) {
  const n = sections.length;
  if (!n) return [];
  const byLabel = {
    hook: 'kinetic',
    setup: 'screen',
    main: 'screen',
    reaction: 'graphics',
    cta: 'kinetic',
  };
  const types = sections.map((s) => byLabel[s.label] || 'screen');

  // Keep screen share ≤ 75%: convert the first screen shot to graphics
  const count = (t) => types.filter((x) => x === t).length;
  if (count('screen') / n > 0.75) {
    const idx = types.indexOf('screen');
    if (idx >= 0) types[idx] = 'graphics';
  }
  // Guarantee at least one kinetic interrupt when the video has 3+ shots
  if (count('kinetic') === 0 && n >= 3) {
    types[types.length - 1] = 'kinetic';
  }
  return types;
}

/**
 * Find a curated asset for one shot. Null → placeholder.
 * @param {string} cluster  topic cluster key
 * @param {string} label    section label (hook/setup/main/reaction/cta)
 */
export function resolveAsset(cluster, label) {
  const config = getConfig();
  const dirs = [CLUSTER_DIRS[cluster] || 'shared', 'shared'];
  for (const dir of dirs) {
    const base = join(config.paths.assets_dir, 'visuals', dir);
    if (!existsSync(base)) continue;
    for (const ext of ASSET_EXTENSIONS) {
      const p = join(base, `${label}${ext}`);
      if (existsSync(p)) return p;
    }
  }
  return null;
}

/** Deterministic gradient pair for placeholder cards, from settings colors. */
export function pickGradient(seed) {
  const config = getConfig();
  const primary = config.colors?.primary || ['#FFD700', '#FF4500'];
  const background = config.colors?.background || ['#000000', '#1A1A1A'];
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return [primary[h % primary.length], background[(h >> 3) % background.length]];
}

/** Overlay text for a placeholder card, by section label. */
function placeholderText(label, script) {
  switch (label) {
    case 'hook':
      return script.hook?.text || script.title;
    case 'cta':
      return 'Follow for daily AI tools';
    case 'reaction':
      return 'FREE vs PAID — the result';
    default:
      return script.title;
  }
}

/**
 * Build the shot list record for a script (pure — writes the JSON file too).
 * @param {object} script  script record from script.js
 * @param {object} opts    { useLibrary?: boolean, outDir? }
 * @returns {object} { id, scriptId, mix, shots[] }
 *
 * Shot shape: { label, start, end, durSec, type, asset, placeholder,
 *               gradient, text, visual }
 */
export async function buildShotList(script, opts = {}) {
  const config = getConfig();

  // What-if wonder→dread path (Task 6): if arc === 'wonder_dread', map script → scenes → stickman render
  if (script.arc === 'wonder_dread') {
    const sceneJson = scriptToSceneJson(script);
    if (!hasStickmanInBodyScenes(sceneJson)) {
      log.warn('What-if script missing stickman in body scenes; falling back to gradient placeholders');
    }

    const shots = [];
    const secPerScene = 4;
    let t = 0;

    for (const scene of sceneJson.scenes || []) {
      const durSec = scene.duration || secPerScene;

      // Endcard scenes become verdict-stamp shots; body scenes attempt stickman render
      if (scene.type === 'endcard') {
        shots.push({
          label: 'verdict',
          start: t,
          end: t + durSec,
          durSec,
          type: 'verdict-stamp',
          asset: null,
          placeholder: true,
          gradient: pickGradient(`${script.id}:verdict`),
          text: scene.verdict || script.verdict || 'VERDICT: COMPLETE',
          visual: 'VERDICT: ' + (scene.verdict || script.verdict || 'COMPLETE'),
        });
        t += durSec;
        continue;
      }

      let asset = null;
      if (opts.renderAssets) {
        try {
          const result = await renderStickmanScene(
            { scenes: [scene] },
            { style: sceneJson.style || 'stick', duration: durSec, fps: 15 }
          );
          if (result.mp4 && result.mp4.length > 50000) {
            asset = result.mp4;
          }
        } catch (e) {
          log.warn(`Stickman render failed for ${scene.type}: ${e.message} — using placeholder`);
        }
      }

      const gradient = !asset ? pickGradient(`${script.id}:${scene.type}`) : null;

      shots.push({
        label: scene.type,
        start: t,
        end: t + durSec,
        durSec,
        type: asset ? 'stickman-scene' : 'stickman-scene',
        asset,
        placeholder: !asset,
        gradient,
        text: scene.bubbles?.[0]?.text || '',
        visual: scene.set || '',
      });
      t += durSec;
    }

    // Build the full shot list record
    const mix = {
      stickman: shots.filter((s) => s.type === 'stickman-scene').length,
      verdict: shots.filter((s) => s.type === 'verdict-stamp').length,
      placeholder: shots.filter((s) => s.placeholder).length,
    };

    const record = {
      id: script.id.replace(/^script-/, 'shots-'),
      scriptId: script.id,
      ideaId: script.ideaId,
      cluster: script.cluster,
      duration: script.duration || (sceneJson.duration || shots.length * 4),
      mix,
      shots,
      createdAt: new Date().toISOString(),
    };

    const outDir = opts.outDir || join(config.paths.output_dir, 'visuals');
    ensureDir(outDir);
    const outPath = join(outDir, `${record.id}.json`);
    writeJson(outPath, record);
    log.info(`Shot list ${record.id}: ${shots.length} shots (stickman ${mix.stickman} / verdict ${mix.verdict} / placeholder ${mix.placeholder})`);
    return record;
  }

  // Original path (unchanged)
  const types = assignShotTypes(script.sections);
  const shots = script.sections.map((s, i) => {
    const type = types[i];
    let asset = null;
    if (opts.useLibrary !== false) {
      asset = resolveAsset(script.cluster, s.label);
    }
    const placeholder = !asset;
    const gradient = placeholder ? pickGradient(`${script.id}:${s.label}`) : null;
    return {
      label: s.label,
      start: s.start,
      end: s.end,
      durSec: +(s.end - s.start).toFixed(2),
      type,
      asset,
      placeholder,
      gradient,
      text: placeholder ? placeholderText(s.label, script) : '',
      visual: s.visual || '',
    };
  });

  const mix = {
    screen: shots.filter((s) => s.type === 'screen').length,
    graphics: shots.filter((s) => s.type === 'graphics').length,
    kinetic: shots.filter((s) => s.type === 'kinetic').length,
  };

  const record = {
    id: script.id.replace(/^script-/, 'shots-'),
    scriptId: script.id,
    ideaId: script.ideaId,
    cluster: script.cluster,
    duration: script.duration,
    mix,
    shots,
    createdAt: new Date().toISOString(),
  };

  const outDir = opts.outDir || join(config.paths.output_dir, 'visuals');
  ensureDir(outDir);
  const outPath = join(outDir, `${record.id}.json`);
  writeJson(outPath, record);
  log.info(`Shot list ${record.id}: ${shots.length} shots (screen ${mix.screen} / graphics ${mix.graphics} / kinetic ${mix.kinetic}, ${shots.filter((s) => s.placeholder).length} placeholders)`);
  return record;
}
