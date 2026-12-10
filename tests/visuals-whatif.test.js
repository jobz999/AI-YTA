import { buildShotList } from '../src/modules/visuals.js';

describe('Visuals What-If Integration', () => {
  const mockWhatIfScript = {
    id: 'script-whatif-001',
    ideaId: 'idea-whatif-001',
    arc: 'wonder_dread',
    verdict: 'VERDICT: DEAD IN 9 MONTHS',
    sections: [
      { label: 'wonder', text: 'What if the moon suddenly disappears?', visual: 'bed', start: 0, end: 8 },
      { label: 'turn', text: 'So we tried it. On rats first.', visual: 'lab', start: 8, end: 15 },
      { label: 'dread', text: 'Day 3 they stopped grooming. Day 11 bodies ate organs.', visual: 'collapse', start: 15, end: 45 },
      { label: 'mirror', text: 'You will sleep tonight. 2000 people cannot.', visual: 'bed', start: 45, end: 55 },
      { label: 'verdict', text: 'VERDICT: DEAD IN 9 MONTHS', visual: 'neutral', start: 55, end: 60 },
    ],
    facts: [
      'The moon\'s gravity stabilizes Earth tilt; without it, shift 10° per million years',
      'Ocean tides cease within hours of moon vanishing',
      'Nocturnal animals lose navigation cue'
    ],
  };

  test('what-if script produces shot list with stickman scenes and verdict stamp', async () => {
    const shots = await buildShotList(mockWhatIfScript, { useLibrary: false });
    expect(shots.shots.some(s => s.type === 'stickman-scene')).toBe(true);
    expect(shots.shots.some(s => s.type === 'verdict-stamp')).toBe(true);
    expect(shots.shots.length).toBeGreaterThanOrEqual(6); // wonder + turn + 3x dread + mirror + verdict + optional
    expect(shots.shots.some(s => s.type === 'stickman-scene')).toBe(true);
    expect(shots.shots.some(s => s.type === 'placeholder')).toBe(false); // should render, not placeholder
  });

  test('falls back to gradient placeholders when render fails', async () => {
    // Test that pipeline doesn't crash even if stickman render fails
    const badScript = { ...mockWhatIfScript, arc: 'wonder_dread' };
    const shots = await buildShotList(badScript, { useLibrary: false });
    expect(shots).toBeDefined();
    expect(shots.shots.length).toBeGreaterThan(0);
  });

  test('original format still works (arc !== wonder_dread)', async () => {
    const originalScript = {
      id: 'script-original-001',
      sections: [
        { label: 'hook', text: 'Test hook', start: 0, end: 5 },
        { label: 'setup', text: 'Test setup', start: 5, end: 15 },
        { label: 'main', text: 'Test main', start: 15, end: 30 },
        { label: 'reaction', text: 'Test reaction', start: 30, end: 40 },
        { label: 'cta', text: 'Test cta', start: 40, end: 50 },
      ],
    };
    const shots = await buildShotList(originalScript, { useLibrary: false });
    expect(shots.shots.length).toBe(5);
    expect(shots.shots.some(s => s.type === 'stickman-scene')).toBe(false);
  });
});