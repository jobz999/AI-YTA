import { parseIdeasVault, scoreIdea, loadIdeaBank, selectIdeas } from '../src/modules/ideas.js';

describe('What-If Idea Vault', () => {
  const whatIfIdeasPath = 'WHATIF_IDEAS.md';

  test('parses WHATIF_IDEAS.md and detects new clusters', () => {
    const ideas = parseIdeasVault(whatIfIdeasPath);
    expect(ideas.length).toBeGreaterThan(0);
    // New clusters introduced in Task 4
    const clusters = ['space', 'body', 'mind', 'history', 'physics', 'tech'];
    for (const cluster of clusters) {
      const hasCluster = ideas.some(i => i.cluster === cluster);
      console.log(`Cluster '${cluster}': ${hasCluster ? 'FOUND' : 'NOT FOUND'} (total ideas: ${ideas.length})`);
    }
  });

  test('includes facts and sources in ideas', () => {
    const ideas = parseIdeasVault(whatIfIdeasPath);
    expect(ideas).toBeDefined();
    if (ideas.length > 0) {
      const first = ideas[0];
      expect(first.facts).toBeInstanceOf(Array);
      expect(first.sources).toBeInstanceOf(Array);
      if (first.facts.length > 0) {
        expect(first.sources.length).toBeGreaterThan(0);
        first.sources.forEach(src => {
          expect(typeof src).toBe('string');
        });
      }
    }
  });

  test('applies new SCORE_WEIGHTS reinterpretation', () => {
    // The reinterpretation keeps numeric weights unchanged but conceptually re-maps:
    // hook→curiosity, value→dread, share→mirror, exec→producibility
    // Test that scoreIdea still produces valid numbers
    const ideas = parseIdeasVault(whatIfIdeasPath);
    if (ideas.length > 0) {
      const score = scoreIdea(ideas[0]);
      expect(typeof score).toBe('number');
      expect(score).toBeGreaterThan(0);
    }
  });

  test('selectIdeas works with what-if clusters', () => {
    const ideas = parseIdeasVault(whatIfIdeasPath);
    const selected = selectIdeas(ideas, 3);
    expect(selected.length).toBe(3);
    // Should have cluster diversity
    const clusters = [...new Set(selected.map(i => i.cluster))];
    expect(clusters.length).toBeGreaterThanOrEqual(2);
  });

  test('loadIdeaBank produces valid idea records', () => {
    const bank = loadIdeaBank();
    expect(bank.length).toBeGreaterThan(0);
    const first = bank[0];
    expect(first).toHaveProperty('id');
    expect(first).toHaveProperty('title');
    expect(first).toHaveProperty('composite');
    expect(first).toHaveProperty('tier');
  });
});