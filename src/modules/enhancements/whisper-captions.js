/**
 * Whisper captions — audio-transcribed caption timing (optional upgrade).
 *
 * The render engine already burns .ass captions from the script text with
 * per-word timing. When a real voiceover exists (ElevenLabs/OpenAI TTS),
 * speech timing drifts from text timing. Whisper transcribes the actual
 * audio with word timestamps, producing caption cards that land exactly on
 * the spoken words.
 *
 * Env: uses OPENAI_API_KEY (already wired). No new key needed.
 * Skip when: silent voiceover (nothing to transcribe) → returns null and
 * render keeps its script-derived captions.
 *
 * Improvement: on voiced renders, caption sync is the #1 watch-through
 * factor — mistimed captions read as amateur within 2 seconds.
 */

import { readFile, writeFile } from 'fs/promises';
import { basename } from 'path';
import { getConfig } from '../../core/config.js';
import { logger } from '../../core/logger.js';
import { apiRequest } from './api-client.js';

const log = logger.child('whisper');

const TRANSCRIBE_URL = 'https://api.openai.com/v1/audio/transcriptions';

/**
 * Transcribe a voiceover file with word timestamps.
 * @param {string} audioPath path to mp3/wav voiceover
 * @returns {Promise<{words: Array<{word, start, end}>, text: string}|null>}
 */
export async function transcribeWords(audioPath) {
  const key = getConfig().env.openaiApiKey;
  if (!key) return null;

  try {
    const { default: fetch } = await import('node-fetch');
    const buf = await readFile(audioPath);
    const form = new FormData();
    form.append('file', new Blob([buf]), basename(audioPath));
    form.append('model', 'whisper-1');
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'word');

    const res = await fetch(TRANSCRIBE_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
    if (!res.ok) throw new Error(`whisper ${res.status}`);
    const data = await res.json();
    const words = (data.words || []).map((w) => ({ word: w.word, start: w.start, end: w.end }));
    log.info(`Whisper transcribed ${words.length} words from ${basename(audioPath)}`);
    return { words, text: data.text || '' };
  } catch (e) {
    log.warn(`Whisper transcription skipped: ${e.message}`);
    return null;
  }
}

/**
 * Convert Whisper word timings into .ass caption events (≤4 words per card),
 * matching render.js's kinetic-pop card structure.
 * @param {object} transcription result of transcribeWords
 * @param {number} [maxWords=4]
 * @returns {Array<{start, end, text}>} card events in seconds
 */
export function whisperToCards(transcription, maxWords = 4) {
  if (!transcription?.words?.length) return [];
  const cards = [];
  let current = [];
  for (const w of transcription.words) {
    current.push(w);
    if (current.length >= maxWords || /[.!?]$/.test(w.word)) {
      cards.push({
        start: current[0].start,
        end: current[current.length - 1].end,
        text: current.map((c) => c.word).join(' '),
      });
      current = [];
    }
  }
  if (current.length) {
    cards.push({
      start: current[0].start,
      end: current[current.length - 1].end + 0.3,
      text: current.map((c) => c.word).join(' '),
    });
  }
  return cards;
}

/** Persist transcription alongside the voiceover for reuse at render time. */
export async function saveTranscription(audioPath, transcription) {
  if (!transcription) return null;
  const config = getConfig();
  const out = `${audioPath.replace(/\.(mp3|wav)$/i, '')}.whisper.json`;
  await writeFile(out, JSON.stringify(transcription, null, 2), 'utf8');
  return out;
}
