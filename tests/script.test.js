/** @jest-environment node */
/**
 * tests/script.test.js — template script generation (no LLM, no network).
 */

import { generateBatch } from '../src/modules/script.js';
import { loadIdeaBank, listIdeas, pickBatch } from '../src/modules/ideas.js';

describe('script generation (template mode)', () => {
  test('produces a valid script for each idea', async () => {
    const ideas = listIdeas({ limit: 3 });
    expect(ideas.length).toBeGreaterThan(0);

    const scripts = await generateBatch(ideas, { useLlm: false });
    expect(scripts).toHaveLength(ideas.length);

    for (const s of scripts) {
      expect(s.id).toBeTruthy();
      expect(s.ideaId).toBeTruthy();
      expect(s.title).toBeTruthy();
      expect(['llm', 'template']).toContain(s.source);
      expect(Array.isArray(s.sections)).toBe(true);
      expect(s.sections.length).toBeGreaterThan(0);
      expect(typeof s.wordCount).toBe('number');
      expect(Array.isArray(s.captions?.highlights)).toBe(true);
      expect(Array.isArray(s.broll)).toBe(true);
    }
  });

  test('sections are timed and non-overlapping', async () => {
    const ideas = listIdeas({ limit: 2 });
    const scripts = await generateBatch(ideas, { useLlm: false });
    for (const s of scripts) {
      let prevEnd = 0;
      for (const sec of s.sections) {
        expect(sec.start).toBeGreaterThanOrEqual(prevEnd);
        expect(sec.end).toBeGreaterThan(sec.start);
        prevEnd = sec.end;
      }
      // total duration should not exceed 60s (YouTube Shorts max)
      expect(prevEnd).toBeLessThanOrEqual(60);
    }
  });

  test('wordCount is computed', async () => {
    const [idea] = pickBatch(1);
    const [script] = await generateBatch([idea], { useLlm: false });
    expect(script.wordCount).toBeGreaterThan(0);
    // wordCount is the actual count; inBudget checks if within 45-75 word range
    expect(script.wordCount).toBeGreaterThan(40);
  });
});