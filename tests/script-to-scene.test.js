import { describe, test, expect } from '@jest/globals';
import { scriptToSceneJson, hasStickmanInBodyScenes } from '../src/modules/visuals/script-to-scene.js';

describe('Script-to-Scene Mapper', () => {
  const mockScript = {
    id: 'script-whatif-001',
    ideaId: 'idea-whatif-001',
    arc: 'wonder_dread',
    verdict: 'VERDICT: DEAD IN 9 MONTHS',
    sections: [
      { label: 'wonder', text: 'What if you never slept again?', visual: 'bed', start: 0, end: 8 },
      { label: 'turn', text: 'So we tried it. On rats first.', visual: 'lab', start: 8, end: 15 },
      { label: 'dread', text: 'Day 3 they stopped grooming. Day 11 bodies ate organs. Day 17 all dead.', visual: 'collapse', start: 15, end: 45 },
      { label: 'mirror', text: 'You will sleep tonight. 2000 people cannot.', visual: 'bed', start: 45, end: 55 },
      { label: 'verdict', text: 'VERDICT: DEAD IN 9 MONTHS', visual: 'neutral', start: 55, end: 60 },
    ],
    facts: [
      'Day 3 they stopped grooming.',
      'Day 11 bodies ate their own organs.',
      'Day 17 all dead.',
    ],
  };

  test('maps wonder→dread script to theunfinishedco scene JSON with 5+ scenes', () => {
    const sceneJson = scriptToSceneJson(mockScript);
    expect(sceneJson.scenes.length).toBeGreaterThanOrEqual(6); // wonder, turn, 3x dread, mirror, verdict
    expect(sceneJson.scenes[0].type).toBe('hook');
    expect(sceneJson.scenes.some(s => s.characters?.includes('stickman'))).toBe(true);
  });

  test('dread section expands to one scene per fact', () => {
    const sceneJson = scriptToSceneJson(mockScript);
    const dreadScenes = sceneJson.scenes.filter(s => s.type === 'climax');
    expect(dreadScenes.length).toBe(3); // 3 facts
    expect(dreadScenes[0].escalationLevel).toBe(1);
    expect(dreadScenes[2].escalationLevel).toBe(3);
  });

  test('verdict scene is an endcard with no stickman', () => {
    const sceneJson = scriptToSceneJson(mockScript);
    const endcard = sceneJson.scenes.find(s => s.type === 'endcard');
    expect(endcard).toBeDefined();
    expect(endcard.verdict).toBe('VERDICT: DEAD IN 9 MONTHS');
    expect(endcard.characters).toEqual([]);
  });

  test('infers set from visual hint', () => {
    const sceneJson = scriptToSceneJson(mockScript);
    const wonderScene = sceneJson.scenes[0];
    expect(wonderScene.set).toBe('bed');
    const turnScene = sceneJson.scenes[1];
    expect(turnScene.set).toBe('lab');
  });

  test('stickman appears in every body scene (not endcard)', () => {
    const sceneJson = scriptToSceneJson(mockScript);
    expect(hasStickmanInBodyScenes(sceneJson)).toBe(true);
    const bodyScenes = sceneJson.scenes.filter(s => s.type !== 'endcard');
    expect(bodyScenes.every(s => s.characters.includes('stickman'))).toBe(true);
  });

  test('handles script without facts array (splits dread text)', () => {
    const scriptNoFacts = { ...mockScript, facts: undefined };
    const sceneJson = scriptToSceneJson(scriptNoFacts);
    const dreadScenes = sceneJson.scenes.filter(s => s.type === 'climax');
    expect(dreadScenes.length).toBeGreaterThanOrEqual(2); // Sentence splitting fallback
  });

  test('includes metadata with scriptId and arc', () => {
    const sceneJson = scriptToSceneJson(mockScript);
    expect(sceneJson.metadata.scriptId).toBe('script-whatif-001');
    expect(sceneJson.metadata.arc).toBe('wonder_dread');
  });

  test('default style is stick', () => {
    const sceneJson = scriptToSceneJson(mockScript);
    expect(sceneJson.style).toBe('stick');
  });
});