/**
 * Render module — the FFmpeg assembly engine.
 *
 * Pipeline (AI_SHORTS_PRODUCTION_WORKFLOW.md §4):
 *   shots (assets / gradient placeholders, Ken Burns motion)
 *     → concat → burn .ass kinetic-pop captions
 *     → voiceover (speed ramp + highpass + compressor)
 *     → optional BGM with sidechain ducking
 *     → 1080×1920, 30fps, libx264 fast, 8M video / AAC 128k audio
 *
 * Caption spec (§4.1): Montserrat-Bold 84px, white body, black stroke 3,
 * gold #FFD700 active-word highlight, bottom-third, ≤4 words per card.
 *
 * Runs fully keyless: placeholder shots + silent voiceover still produce a
 * valid MP4, so the pipeline is testable end to end without API keys.
 */

import { spawn } from 'child_process';
import { existsSync, writeFileSync, statSync, unlinkSync } from 'fs';
import { join, basename } from 'path';
import { getConfig, PROJECT_ROOT } from '../core/config.js';
import { logger } from '../core/logger.js';
import { writeJson, ensureDir } from '../core/store.js';

const log = logger.child('render');

// ---------------------------------------------------------------------------
// .ass caption generation
// ---------------------------------------------------------------------------

/** Seconds → ASS timestamp H:MM:SS.CC */
export function assTime(sec) {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n, w = 2) => String(Math.floor(n)).padStart(w, '0');
  return `${h}:${pad(m)}:${pad(ss)}.${pad((ss % 1) * 100)}`;
}

const ASS_GOLD = '&H00D700FF&'; // #FFD700 in ASS BGR
const ASS_WHITE = '&H00FFFFFF&';

function assEscape(text) {
  return String(text).replace(/[{}]/g, '').replace(/\n/g, '\\N').trim();
}

/** Split a section's text into cards of ≤4 words (2 lines max). */
export function chunkIntoCards(text, maxWords = 4) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  const cards = [];
  for (let i = 0; i < words.length; i += maxWords) {
    cards.push(words.slice(i, i + maxWords));
  }
  return cards;
}

/**
 * Build caption events: every word of the script, timed within its section,
 * grouped into cards, with the active word highlighted in gold.
 * @returns [{ start, end, card: string[], activeIndex }]
 */
export function buildCaptionEvents(script, config) {
  const maxWords = config?.captions?.max_words_per_card || 4;
  const highlights = new Set((script.captions?.highlights || []).map((w) => w.toLowerCase().replace(/[.,;:!?]+$/, '')));

  const events = [];
  for (const section of script.sections) {
    const words = String(section.text).trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    const cards = chunkIntoCards(section.text, maxWords);
    const perCard = words.length / cards.length;
    const span = (section.end - section.start) / cards.length;
    let wordCursor = 0;
    cards.forEach((card, ci) => {
      const start = section.start + ci * span;
      const end = start + span;
      events.push({
        start: +start.toFixed(2),
        end: +end.toFixed(2),
        card,
        wordStart: section.start + (wordCursor / words.length) * (section.end - section.start),
        wordSpan: span / card.length,
        activeIndex: card.findIndex((w) => highlights.has(w.toLowerCase().replace(/[.,;:!?]+$/, ''))),
      });
      wordCursor += card.length;
    });
  }
  return events;
}

/**
 * Render the full .ass subtitle file for a script.
 * Active-word highlight: one Dialogue event per word slot showing the whole
 * card with the active word in gold.
 */
export function buildAss(script, config) {
  const cap = config?.captions || {};
  const fontSize = cap.font_size || 84;
  const strokeW = cap.stroke_width || 3;
  const marginV = (cap.safe_zone_margin || 150) * 2; // sit in the bottom third
  const font = cap.font || 'Montserrat-Bold';

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    'PlayResX: 1080',
    'PlayResY: 1920',
    'WrapStyle: 2',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Kinetic,${font},${fontSize},&H00FFFFFF,&H000000FF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,${strokeW},1,2,60,60,${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events = buildCaptionEvents(script, config);
  const lines = [];
  for (const ev of events) {
    for (let i = 0; i < ev.card.length; i++) {
      const start = ev.start + i * ev.wordSpan;
      const end = start + ev.wordSpan;
      const text = ev.card
        .map((w, wi) => {
          const clean = assEscape(w);
          if (wi === i && ev.activeIndex === wi) return `{\\c${ASS_GOLD}\\b1}${clean}{\\c${ASS_WHITE}\\b0}`;
          if (ev.activeIndex === wi) return `{\\c${ASS_GOLD}}${clean}{\\c${ASS_WHITE}}`;
          return clean;
        })
        .join(' ');
      lines.push(`Dialogue: 0,${assTime(start)},${assTime(end)},Kinetic,,0,0,0,,${text}`);
    }
  }
  return header.join('\n') + '\n' + lines.join('\n') + '\n';
}

/** Write the .ass file for a script; returns its path. */
export function writeCaptions(script, outDir, config) {
  ensureDir(outDir);
  const path = join(outDir, `${script.id}.ass`);
  writeFileSync(path, buildAss(script, config), 'utf8');
  return path;
}

// ---------------------------------------------------------------------------
// FFmpeg argument builder
// ---------------------------------------------------------------------------

/** Ken Burns zoompan expression. Alternates zoom-in / pan for variety. */
export function zoompanExpr(index, durSec, motion) {
  const fps = 30;
  const frames = Math.max(1, Math.round(durSec * fps));
  const zoomMax = motion?.zoom_range?.[1] ?? 1.12;
  const pan = motion?.pan_range?.[1] ?? 0.05;
  if (index % 2 === 0) {
    // slow centered zoom-in
    return `zoompan=z='min(1+${(zoomMax - 1).toFixed(3)}*on/${frames},1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps}`;
  }
  // lateral drift (pan) with slight zoom
  return `zoompan=z='min(1.06+0.03*on/${frames},1.12)':x='(iw-iw/zoom)*min(0.5+${pan}*on/${frames},0.55)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps}`;
}

/** Build the ffmpeg input + filter wiring for one shot. Returns {args, filter, label}. */
function shotToInput(shot, index, motion) {
  const args = [];
  let filter;
  if (shot.asset && existsSync(shot.asset)) {
    const isVideo = /\.(mp4|webm|mov)$/i.test(shot.asset);
    if (isVideo) {
      args.push('-ss', '0', '-t', String(shot.durSec), '-i', shot.asset);
      filter = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1`;
    } else {
      // image: zoompan generates the motion frames from the still
      args.push('-i', shot.asset);
      filter = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,${zoompanExpr(index, shot.durSec, motion)},setsar=1,format=yuv420p`;
    }
  } else {
    // placeholder: animated gradient card from the palette
    const gradient = shot.gradient || ['#FFD700', '#1A1A1A'];
    const c0 = (gradient[0] || '#FFD700').replace('#', '');
    const c1 = (gradient[1] || '#1A1A1A').replace('#', '');
    args.push(
      '-f', 'lavfi',
      '-t', String(shot.durSec),
      '-i', `gradients=s=1080x1920:c0=0x${c0}:c1=0x${c1}:speed=0.03`
    );
    filter = `fps=30,setsar=1,format=yuv420p`;
  }
  return { args, filter: `[${index}:v]${filter}[v${index}]` };
}

/** Audio processing chain for the voiceover (§2.2). */
export function voiceoverFilter(ramp = 1.15) {
  return `atempo=${ramp},highpass=f=80,acompressor=threshold=-18dB:ratio=3:attack=5:release=80,loudnorm=I=-14:TP=-1.5:LRA=11`;
}

/**
 * Build the complete ffmpeg argv for a render. Exported for tests / dry-run.
 * @returns string[] argv (without the ffmpeg binary itself)
 */
export function buildRenderArgs({ shotList, voiceover, assPath, outPath, config, hasBgm }) {
  const args = ['-y'];
  const filters = [];
  let inputCount = 0;

  // Compute a relative path for FFmpeg subtitles filter (Windows drive letter issues)
  // FFmpeg on Windows has issues with absolute paths starting with drive letters
  // Use relative path from current working directory (project root)
  const normalizedPath = assPath.replace(/\\/g, '/');
  // Replace the project root prefix with empty string to get relative path
  // PROJECT_ROOT is typically C:/AI-YTA (forward slashes for consistency)
  const projectRoot = PROJECT_ROOT.replace(/\\/g, '/');
  let assPathRel = normalizedPath;

  if (normalizedPath.startsWith(projectRoot + '/')) {
    assPathRel = normalizedPath.substring(projectRoot.length + 1);
  } else if (normalizedPath.startsWith(projectRoot)) {
    assPathRel = normalizedPath.substring(projectRoot.length);
    if (assPathRel.startsWith('/')) {
      assPathRel = assPathRel.slice(1);
    }
  }

  for (const shot of shotList.shots) {
    const { args: shotArgs, filter } = shotToInput(shot, inputCount, config?.motion);
    args.push(...shotArgs);
    filters.push(filter);
    inputCount += 1;
  }

  // voiceover input
  args.push('-i', voiceover.path);
  const voIdx = inputCount;
  inputCount += 1;

  // optional BGM input
  let bgmIdx = -1;
  if (hasBgm) {
    args.push('-i', hasBgm);
    bgmIdx = inputCount;
    inputCount += 1;
  }

  // video concat + captions
  const labels = shotList.shots.map((_, i) => `[v${i}]`).join('');
  const totalDur = shotList.shots.reduce((a, s) => a + s.durSec, 0);
  filters.push(`${labels}concat=n=${shotList.shots.length}:v=1:a=0[vc]`);
  // FFmpeg subtitles filter: use relative path to avoid Windows drive letter issues
  // Use double quotes escaped for shell - spawn passes them literally
  filters.push(`[vc]subtitles=${assPathRel}[vout]`);

  // audio chain
  if (bgmIdx >= 0) {
    filters.push(`[${voIdx}:a]${voiceoverFilter()},asplit=2[vo1][vo2]`);
    filters.push(`[${bgmIdx}:a]volume=0.35,atrim=0:${totalDur.toFixed(2)}[bgm]`);
    filters.push(`[bgm][vo1]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=300[bgmDucked]`);
    filters.push(`[vo2][bgmDucked]amix=inputs=2:duration=first:normalize=0,apad=whole_dur=${totalDur.toFixed(2)},atrim=0:${totalDur.toFixed(2)},aresample=44100[aout]`);
  } else {
    filters.push(`[${voIdx}:a]${voiceoverFilter()},apad=whole_dur=${totalDur.toFixed(2)},atrim=0:${totalDur.toFixed(2)},aresample=44100[aout]`);
  }

  args.push('-filter_complex', filters.join(';'));
  args.push('-map', '[vout]', '-map', '[aout]');
  const v = config?.video || {};
  args.push(
    '-c:v', v.codec || 'libx264',
    '-preset', v.preset || 'fast',
    '-b:v', v.bitrate || '8M',
    '-maxrate', v.bitrate || '8M',
    '-bufsize', '16M',
    '-r', String(v.fps || 30),
    '-pix_fmt', 'yuv420p',
    '-c:a', v.audio_codec || 'aac',
    '-b:a', v.audio_bitrate || '128k',
    '-ar', '44100',
    '-movflags', '+faststart',
    '-t', totalDur.toFixed(2),
    outPath
  );
  return args;
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

function runFfmpeg(ffmpegPath, args, timeoutMs = 300_000) {
  return new Promise((resolvePromise) => {
    const child = spawn(ffmpegPath, args, { windowsHide: true, cwd: PROJECT_ROOT });
    let stderr = '';
    child.stderr.on('data', (d) => {
      stderr += d.toString();
      if (stderr.length > 20_000) stderr = stderr.slice(-10_000);
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolvePromise({ code, stderr });
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      resolvePromise({ code: -1, stderr: `${stderr}\n${e.message}` });
    });
  });
}

/**
 * Render one video end to end.
 * @param {object} parts { script, shotList, voiceover }
 * @param {object} opts  { dryRun?, bgm?, outName? }
 * @returns render record { id, path, sizeBytes, ok, ... }
 */
export async function renderVideo({ script, shotList, voiceover }, opts = {}) {
  const config = getConfig();
  const rendersDir = config.paths.renders_dir;
  ensureDir(rendersDir);

  const outName = opts.outName || `${script.id.replace(/^script-/, 'video-')}.mp4`;
  const outPath = join(rendersDir, outName);
  const assPath = writeCaptions(script, join(config.paths.output_dir, 'captions'), config);
  const bgm = opts.bgm !== undefined ? opts.bgm : null;

  const args = buildRenderArgs({ shotList, voiceover, assPath, outPath, config, hasBgm: bgm });

  if (opts.dryRun) {
    return { dryRun: true, ffmpeg: config.ffmpeg, args, outPath };
  }

  log.info(`Rendering ${basename(outPath)} (${shotList.shots.length} shots, ${voiceover.provider} voice)…`);
  const { code, stderr } = await runFfmpeg(config.ffmpeg, args);
  const ok = code === 0 && existsSync(outPath) && statSync(outPath).size > 10_000;
  if (!ok) {
    const tail = stderr.split('\n').slice(-8).join('\n');
    log.error(`Render failed (exit ${code}):\n${tail}`);
    return { ok: false, path: outPath, code, error: tail };
  }

  const record = {
    id: outName.replace(/\.mp4$/, ''),
    scriptId: script.id,
    ideaId: script.ideaId,
    path: outPath,
    sizeBytes: statSync(outPath).size,
    durationSec: shotList.shots.reduce((a, s) => a + s.durSec, 0),
    resolution: config.video?.resolution || '1080x1920',
    codec: config.video?.codec || 'libx264',
    voiceoverProvider: voiceover.provider,
    captionFile: assPath,
    renderedAt: new Date().toISOString(),
    ok: true,
  };
  writeJson(join(config.paths.output_dir, 'renders', `${record.id}.json`), record);
  log.info(`Rendered ${record.id} (${(record.sizeBytes / 1e6).toFixed(1)} MB, ${record.durationSec}s)`);
  return record;
}

/** Delete a failed render's partial output. */
export function cleanupPartial(path) {
  try {
    if (existsSync(path)) unlinkSync(path);
  } catch {
    /* best effort */
  }
}
