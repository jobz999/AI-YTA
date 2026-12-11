/**
 * Voiceover module — TTS generation + audio engineering chain.
 *
 * Provider hierarchy (AI_SHORTS_PRODUCTION_WORKFLOW.md §2.1):
 *   1. ElevenLabs  — high-end, if ELEVENLABS_API_KEY set
 *   2. OpenAI TTS  — clean fallback, if OPENAI_API_KEY set
 *   3. edge-tts    — free Microsoft TTS, no API key required
 *   4. Silent      — deterministic fallback: writes a silent track of exact
 *                    target duration so the render pipeline still works E2E
 *                    without any API keys (CI / first run).
 *
 * Audio chain applied at render time (§2.2):
 *   - speed ramp 1.15–1.20x
 *   - high-pass 80Hz + compression
 *   - BGM ducking via sidechaincompress
 *
 * Output: output/voiceovers/<video-id>.mp3 (or .wav) + sidecar .json.
 */

import { existsSync, writeFileSync } from 'fs';
import { join } from 'path';
import { getConfig, getApiKey } from '../core/config.js';
import { logger } from '../core/logger.js';
import { writeJson, ensureDir } from '../core/store.js';

const log = logger.child('voiceover');

/** TTS providers in priority order. Env key gates each. */
export const PROVIDER_ORDER = ['elevenlabs', 'openai', 'edge-tts', 'silent'];

/** Voice ids per provider (one primary voice, never change it — §2.1). */
const VOICES = {
  elevenlabs: { id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel' },
  openai: { id: 'alloy', name: 'Alloy' },
  'edge-tts': { id: 'en-US-AriaNeural', name: 'Aria' },
  silent: { id: 'none', name: 'Silent' },
};

/** Generate via ElevenLabs REST API. Returns a Buffer or null. */
async function elevenlabsTts(text, apiKey, voice) {
  try {
    const { default: fetch } = await import('node-fetch');
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voice.id}`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.35 },
        }),
        timeout: 30_000,
      }
    );
    if (!res.ok) throw new Error(`ElevenLabs ${res.status}`);
    return await res.buffer();
  } catch (e) {
    log.warn(`ElevenLabs TTS failed: ${e.message}`);
    return null;
  }
}

/** Generate via OpenAI TTS API. Returns a Buffer or null. */
async function openaiTts(text, apiKey, voice) {
  try {
    const { default: fetch } = await import('node-fetch');
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'tts-1',
        voice: voice.id,
        input: text,
        response_format: 'mp3',
        speed: 1.0, // ramp applied in the ffmpeg chain, not the API
      }),
      timeout: 30_000,
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}`);
    return await res.buffer();
  } catch (e) {
    log.warn(`OpenAI TTS failed: ${e.message}`);
    return null;
  }
}

/** Generate via edge-tts (free Microsoft TTS via Python package).
 * Falls back to silent if the Python package can't run or the API returns 403.
 * Note: The npm edge-tts package is broken (TS sources + obsolete auth), so we
 * use the Python package via spawn. Set EDGEBTTS_PYTHON=/path/to/python if needed.
 */
async function edgeTts(text, voice) {
  try {
    const { spawn } = await import('child_process');
    const python = process.env.EDGEBTTS_PYTHON || 'python3';
    const script = `
import sys
sys.path.insert(0, 'C:/Users/DMMMSU-RESEARCH/AppData/Local/Temp/edge-tts-pkg')
from edge_tts import Communicate
import asyncio

async def main():
    comm = Communicate("""${text.replace(/"/g, '\\"')}""", voice.id)
    chunks = []
    async for msg in comm.stream():
        if msg["type"] == "audio":
            chunks.append(msg["data"])
    sys.stdout.buffer.write(b''.join(chunks))

asyncio.run(main())
`;
    return new Promise((resolve) => {
      const proc = spawn(python, ['-c', script], {
        env: { ...process.env, PYTHONUNBUFFERED: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 30000,
      });
      const chunks = [];
      proc.stdout.on('data', (d) => chunks.push(d));
      proc.on('error', (e) => {
        log.warn(`edge-tts spawn error: ${e.message}`);
        resolve(null);
      });
      proc.on('exit', (code) => {
        if (code === 0 && chunks.length) {
          resolve(Buffer.concat(chunks));
        } else {
          log.warn(`edge-tts exited ${code}`);
          resolve(null);
        }
      });
      setTimeout(() => { proc.kill(); resolve(null); }, 30000);
    });
  } catch (e) {
    log.warn(`edge-tts failed: ${e.message}`);
    return null;
  }
}

/**
 * Silent fallback: WAV header + zeroed PCM matching the text duration at
 * 44.1kHz mono 16-bit. Keeps the render pipeline functional keyless.
 */
export function silentWav(seconds, sampleRate = 44100) {
  const frames = Math.ceil(seconds * sampleRate);
  const dataBytes = frames * 2; // 16-bit mono
  const buf = Buffer.alloc(44 + dataBytes);
  buf.writeUInt32LE(0x46464952, 0); // "RIFF"
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.writeUInt32LE(0x45564157, 8); // "WAVE"
  buf.writeUInt32LE(0x20746d66, 12); // "fmt "
  buf.writeUInt32LE(16, 16); // fmt chunk size
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buf.writeUInt16LE(2, 32); // block align
  buf.writeUInt16LE(16, 34); // bits per sample
  buf.writeUInt32LE(0x61746164, 36); // "data"
  buf.writeUInt32LE(dataBytes, 40);
  return buf;
}

/**
 * Estimate spoken duration: ~2.8 words/sec at the 1.15x ramp base rate.
 * Used to size the silent fallback and sanity-check provider output.
 */
export function estimateDuration(text) {
  const words = String(text).trim().split(/\s+/).filter(Boolean).length;
  return +(words / 2.8).toFixed(2);
}

/**
 * Generate a voiceover for a script record.
 * @param {object} script  script record from script.js
 * @param {object} opts    { outDir?, provider? }
 * @returns voiceover record { id, scriptId, provider, voice, path, durationSec, words }
 */
export async function generateVoiceover(script, opts = {}) {
  const config = getConfig();
  const outDir = opts.outDir || join(config.paths.output_dir, 'voiceovers');
  ensureDir(outDir);
  const fullText = script.sections.map((s) => s.text).join(' ');
  const words = fullText.trim().split(/\s+/).filter(Boolean).length;
  const estDur = estimateDuration(fullText);

  // Resolve provider: explicit opt > env keys > silent
  let provider = opts.provider || null;
  if (!PROVIDER_ORDER.includes(provider)) {
    if (getApiKey('elevenlabs')) provider = 'elevenlabs';
    else if (getApiKey('openai')) provider = 'openai';
    else provider = 'silent';
  }

  const voice = VOICES[provider] || VOICES.silent;
  let audioBuf = null;
  if (provider === 'elevenlabs') {
    audioBuf = await elevenlabsTts(fullText, config.env.elevenlabsApiKey, voice);
  } else if (provider === 'openai') {
    audioBuf = await openaiTts(fullText, config.env.openaiApiKey, voice);
  } else if (provider === 'edge-tts') {
    audioBuf = await edgeTts(fullText, voice);
  }

  const ext = (provider === 'silent' || !audioBuf) ? 'wav' : 'mp3';
  const resolvedProvider = audioBuf ? provider : 'silent';
  const id = `vo_${script.id.replace(/^script-/, '')}`;
  const path = join(outDir, `${id}.${ext}`);
  if (resolvedProvider === 'silent') {
    writeFileSync(path, silentWav(estDur));
  } else {
    writeFileSync(path, audioBuf);
  }

  const record = {
    id,
    scriptId: script.id,
    ideaId: script.ideaId,
    provider: resolvedProvider,
    voice: resolvedProvider === 'silent' ? 'Silent' : voice.name,
    path,
    extension: ext,
    words,
    durationSec: estDur,
    durationSource: 'estimated-from-word-count',
    generatedAt: new Date().toISOString(),
  };
  writeJson(join(outDir, `${id}.json`), record);
  log.info(`Voiceover ${id} via ${resolvedProvider} (${estDur}s, ${words} words)`);
  return record;
}

/** Suggest a BGM track path for a pillar (assets/bgm/). May not exist yet. */
export function bgmFor(pillar) {
  const config = getConfig();
  const dir = join(config.paths.assets_dir, 'bgm');
  const byPillar = {
    hook_driven: 'bgm-hype.mp3',
    value_bomb: 'bgm-lofi.mp3',
    trend_sided: 'bgm-trend.mp3',
    community: 'bgm-lofi.mp3',
  };
  const candidate = join(dir, byPillar[pillar] || 'bgm-lofi.mp3');
  return existsSync(candidate) ? candidate : null;
}
