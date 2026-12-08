/** Complete render test: generate a silent voiceover and render video */
import { join, basename } from 'path';
import { getConfig } from './core/config.js';
import { loadIdeaBank, pickBatch, recordIdeaUsage } from './modules/ideas.js';
import { generateBatch } from './modules/script.js';
import { buildShotList } from './modules/visuals.js';
import { generateVoiceover } from './modules/voiceover.js';
import { renderVideo } from './modules/render.js';
import { writeFileSync } from 'fs';

async function test() {
  console.log('=== Full Render Test ===\n');

  const config = getConfig();
  console.log('ffmpeg:', config.ffmpeg);

  // 1. Pick idea
  const bank = loadIdeaBank();
  const [idea] = pickBatch(1);
  console.log('Idea:', idea.title.substring(0, 50));

  // 2. Generate script
  const [script] = await generateBatch([idea], { useLlm: false });
  console.log('Script:', script.id, `${script.wordCount}w`);

  // 3. Build shot list
  const shotList = buildShotList(script);
  console.log('Shots:', shotList.mix);

  // 4. Generate silent voiceover
  const vo = await generateVoiceover(script);
  console.log('Voiceover:', vo.provider, vo.durationSec.toFixed(2) + 's');

  // 5. Copy ASS to project root as simple filename
  const assPath = join(config.paths.output_dir, 'captions', script.id + '.ass');

  // Use relative path for FFmpeg
  const renderResult = await renderVideo({ script, shotList, voiceover: vo });

  if (renderResult.ok) {
    console.log('✓ Render succeeded!');
    console.log('  Size:', (renderResult.sizeBytes / 1e6).toFixed(2) + ' MB');
    console.log('  Duration:', renderResult.durationSec.toFixed(2) + 's');
    console.log('  Path:', renderResult.path);
    console.log('  Caption:', renderResult.captionFile);
  } else {
    console.log('✗ Render failed:', renderResult.error || renderResult.code);
  }

  console.log('\n=== Test complete ===');
}

test().catch(e => { console.error('Error:', e); process.exit(1); });