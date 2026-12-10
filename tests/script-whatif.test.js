import { buildScript } from '../src/modules/script.js';

describe('Wonder→Dread Script Generator', () => {
  const mockWhatIfIdea = {
    id: 'idea-whatif-001',
    title: 'What if the moon suddenly disappeared?',
    cluster: 'space',
    facts: [
      'The moon's gravity stabilizes Earth tilt; without it, shift 10° per million years',
      'Ocean tides cease within hours of moon vanishing',
      'Nocturnal animals lose navigation cue'
    ],
    verdict: 'VERDICT: DEAD IN 9 MONTHS',
  };

  test('generates wonder-dread arc script with verdict', async () => {
    const script = await buildScript(mockWhatIfIdea, { duration: 60, useLlm: false, arc: 'wonder_dread' });
    expect(script.sections.map(s => s.label)).toEqual(['wonder', 'turn', 'dread', 'mirror', 'verdict']);
    expect(script.verdict).toMatch(/^VERDICT:/);
    expect(script.arc).toBe('wonder_dread');
    expect(script.sections.length).toBe(5);
  });

  test('wonder section contains question', () => {
    const script = await buildScript(mockWhatIfIdea, { duration: 60, useLlm: false, arc: 'wonder_dread' });
    const wonderSection = script.sections.find(s => s.label === 'wonder');
    expect(wonderSection.text).toContain('What if');
    expect(wonderSection.text).toMatch(/\?$/);
  });

  test('dread section contains escalating facts', () => {
    const script = await buildScript(mockWhatIfIdea, { duration: 60, useLlm: false, arc: 'wonder_dread' });
    const dreadSection = script.sections.find(s => s.label === 'dread');
    expect(dreadSection.text).toContain('mild');
    expect(dreadSection.text).toContain('severe');
    expect(dreadSection.text).toContain('deadly');
  });

  test('mirror section points at viewer', () => {
    const script = await buildScript(mockWhatIfIdea, { duration: 60, useLlm: false, arc: 'wonder_dread' });
    const mirrorSection = script.sections.find(s => s.label === 'mirror');
    expect(mirrorSection.text).toMatch(/you/i) || expect(mirrorSection.text).toMatch(/fine/i);
  });

  test('verdict starts with VERDICT:', () => {
    const script = await buildScript(mockWhatIfIdea, { duration: 60, useLlm: false, arc: 'wonder_dread' });
    expect(script.verdict).toMatch(/^VERDICT:/);
  });

  test('generates original template script (arc not wonder_dread)', async () => {
    const script = await buildScript(mockWhatIfIdea, { duration: 25, useLlm: false, arc: 'value_bomb' });
    expect(script.sections.map(s => s.label)).toEqual(['hook', 'setup', 'main', 'reaction', 'cta']);
    expect(script.verdict).toBeDefined();
  });

  test('arc defaults to value_bomb when not specified', async () => {
    const script = await buildScript(mockWhatIfIdea, { duration: 60, useLlm: false });
    expect(script.arc).toBe('value_bomb');
  });
});