import { describe, test, expect } from '@jest/globals';

import { runDaily } from '../src/cli/daily.js';
import { buildScript } from '../src/modules/script.js';
import { buildShotList } from '../src/modules/visuals.js';
import { generateVoiceover } from '../src/modules/voiceover.js';
import { qaCheck } from '../src/modules/qa.js';
import { publishToAll } from '../src/modules/publish.js';

describe('End-to-End Smoke Test', () => {
  const mockWhatIfIdea = {
    id: 'idea-whatif-e2e-001',
    title: 'What if the moon suddenly disappeared?',
    cluster: 'space',
    facts: [
      'The moon\'s gravity stabilizes Earth tilt; without it, shift 10° per million years',
      'Ocean tides cease within hours of moon vanishing',
      'Nocturnal animals lose navigation cue'
    ],
    verdict: 'VERDICT: DEAD IN 9 MONTHS',
  };

  test('full pipeline: idea → script → stickman render → voiceover → render → QA', async () => {
    // 1. Script generation
    const script = await buildScript(mockWhatIfIdea, { duration: 60, useLlm: false, arc: 'wonder_dread' });
    expect(script.arc).toBe('wonder_dread');
    expect(script.verdict).toMatch(/^VERDICT:/);
    expect(script.sections.map(s => s.label)).toEqual(['wonder', 'turn', 'dread', 'mirror', 'verdict']);

    // 2. Shot list generation (stickman render path)
    const shots = await buildShotList(script, { useLibrary: false });
    expect(shots.shots.some(s => s.type === 'stickman-scene')).toBe(true);
    expect(shots.shots.some(s => s.type === 'verdict-stamp')).toBe(true);

    // 3. Voiceover generation (edge-tts path, falls back to silent if not installed)
    const voiceover = await generateVoiceover(script, { provider: 'edge-tts' });
    expect(voiceover).toBeDefined();
    expect(voiceover.provider).toBeDefined();

    // 4. QA check
    const qa = qaCheck(script, shots);
    expect(qa.passed).toBe(true);

    // 5. Multi-platform publish (mocked - no real credentials)
    const mockVideo = {
      id: 'video-e2e-001',
      path: 'output/renders/test.mp4',
      scriptId: script.id,
    };
    const publishResults = await publishToAll(mockVideo, {
      script: mockWhatIfIdea,
      platforms: ['youtube'], // only YouTube has minimal creds requirement
    });
    expect(publishResults).toBeDefined();
  });

  test('daily orchestrator runs without errors', async () => {
    const result = await runDaily({ count: 1, dryRun: true, arc: 'wonder_dread' });
    expect(result.generated).toBe(1);
    expect(result.videos.length).toBe(1);
  });
});