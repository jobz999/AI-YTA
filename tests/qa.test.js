import { qaCheck } from '../src/modules/qa.js';

describe('QA Agent - What-If Doom Format Checks', () => {
  const validScript = {
    id: 'script-valid-001',
    arc: 'wonder_dread',
    sections: [
      { label: 'wonder', text: 'What if the moon suddenly disappears?', start: 0, end: 8 },
      { label: 'turn', text: 'So we tried it. On rats first.', start: 8, end: 15 },
      { label: 'dread', text: 'Day 3 they stopped grooming. Day 11 bodies ate organs. Day 17 all dead.', start: 15, end: 45 },
      { label: 'mirror', text: 'You will sleep tonight. 2000 people cannot.', start: 45, end: 55 },
      { label: 'verdict', text: 'VERDICT: DEAD IN 9 MONTHS', start: 55, end: 60 },
    ],
    facts: [
      'The moon\'s gravity stabilizes Earth tilt; without it, shift 10° per million years',
      'Ocean tides cease within hours of moon vanishing',
      'DEAD IN 9 MONTHS without sleep — nocturnal animals lose navigation cue'
    ],
    verdict: 'VERDICT: DEAD IN 9 MONTHS',
  };

  const scriptMissingTurn = {
    arc: 'wonder_dread',
    sections: [
      { label: 'wonder', text: 'What if the moon disappears?', start: 0, end: 8 },
      { label: 'dread', text: 'Day 3 they stopped grooming.', start: 8, end: 45 },
      { label: 'mirror', text: 'You will be fine.', start: 45, end: 55 },
      { label: 'verdict', text: 'VERDICT: DEAD IN 9 MONTHS', start: 55, end: 60 },
    ],
    facts: [
      'The moon\'s gravity stabilizes Earth tilt',
      'Ocean tides cease within hours',
    ],
    verdict: 'VERDICT: DEAD IN 9 MONTHS',
  };

  const scriptNoFacts = {
    arc: 'wonder_dread',
    sections: [
      { label: 'wonder', text: 'What if the moon disappears?', start: 0, end: 8 },
      { label: 'turn', text: 'So we tried it.', start: 8, end: 15 },
      { label: 'dread', text: 'Something bad happens.', start: 15, end: 45 },
      { label: 'mirror', text: 'You will be fine.', start: 45, end: 55 },
      { label: 'verdict', text: 'VERDICT: DEAD IN 9 MONTHS', start: 55, end: 60 },
    ],
    verdict: 'VERDICT: DEAD IN 9 MONTHS',
  };

  test('passes valid wonder-dread script', () => {
    const shotList = { shots: [] }; // no stickman requirement in this simple test
    const result = qaCheck(validScript, shotList);
    expect(result.passed).toBe(true);
  });

  test('flags missing turn line', () => {
    const shotList = { shots: [] };
    const result = qaCheck(scriptMissingTurn, shotList);
    expect(result.passed).toBe(false);
    expect(result.issues.some(i => i.includes('urn'))).toBe(true);
  });

  test('flags insufficient dread facts', () => {
    const shotList = { shots: [] };
    const result = qaCheck(scriptNoFacts, shotList);
    expect(result.passed).toBe(false);
    expect(result.issues.some(i => i.includes('acts'))).toBe(true);
  });

  test('flags mirror not pointing at viewer', () => {
    // Modify validScript mirror to not mention "you"
    const badMirror = { ...validScript, sections: [...validScript.sections.map(s => s.label === 'mirror' ? { ...s, text: 'Everyone will be fine.' } : s)] };
    const shotList = { shots: [] };
    const result = qaCheck(badMirror, shotList);
    expect(result.passed).toBe(false);
    expect(result.issues.some(i => i.includes('Mirror'))).toBe(true);
  });

  test('flags verdict not starting with VERDICT:', () => {
    const badVerdict = { ...validScript, verdict: 'Dead in 9 months' };
    const shotList = { shots: [] };
    const result = qaCheck(badVerdict, shotList);
    expect(result.passed).toBe(false);
    expect(result.issues.some(i => i.includes('VERDICT'))).toBe(true);
  });

  test('flags no stickman in body scenes', () => {
    const shotList = { shots: [{ type: 'verdict-stamp' }] }; // verdict present but no stickman
    const result = qaCheck(validScript, shotList);
    expect(result.passed).toBe(false);
    expect(result.critical.some(c => c.includes('stickman'))).toBe(true);
  });

  test('verdict matches last fact', () => {
    const badMatch = {
      ...validScript,
      verdict: 'VERDICT: XYZQW NOT A WORD OVERLAP',
      facts: ['The moon stabilizes Earth tilt'],
    };
    const shotList = { shots: [] };
    const result = qaCheck(badMatch, shotList);
    expect(result.issues.some(i => i.includes('does not match'))).toBe(true);
  });
});