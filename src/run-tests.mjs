/** Simple inline tests for script module */
import { generateBatch } from './modules/script.js';
import { loadIdeaBank, listIdeas, pickBatch } from './modules/ideas.js';

let passed = 0, failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`✓ ${name}`);
    passed++;
  } catch (e) {
    console.log(`✗ ${name}`);
    console.log(`  ${e.message}`);
    failed++;
  }
}

async function main() {
  console.log('Running tests...\n');

  await test('listIdeas returns array with .id and .composite', () => {
    const ideas = listIdeas({ limit: 3 });
    if (!Array.isArray(ideas)) throw new Error('ideas not array');
    ideas.forEach(i => {
      if (!i.id) throw new Error('missing id');
      if (typeof i.composite !== 'number') throw new Error('missing composite');
    });
  });

  await test('generateBatch produces valid scripts', async () => {
    const ideas = listIdeas({ limit: 2 });
    const scripts = await generateBatch(ideas, { useLlm: false });
    if (scripts.length !== 2) throw new Error(`expected 2 scripts, got ${scripts.length}`);
    scripts.forEach(s => {
      if (!s.id.startsWith('script-')) throw new Error('invalid id');
      if (!Array.isArray(s.sections)) throw new Error('no sections');
      if (typeof s.wordCount !== 'number') throw new Error('no wordCount');
    });
  });

  await test('sections are timed sequentially', async () => {
    const ideas = listIdeas({ limit: 1 });
    const scripts = await generateBatch(ideas, { useLlm: false });
    let prevEnd = 0;
    for (const sec of scripts[0].sections) {
      if (sec.start < prevEnd) throw new Error(`overlap at ${sec.label}`);
      if (sec.end <= sec.start) throw new Error(`end <= start at ${sec.label}`);
      prevEnd = sec.end;
    }
    if (prevEnd > 60) throw new Error(`duration ${prevEnd}s > 60s`);
  });

  await test('pickBatch returns ideas with cluster/pillar', () => {
    const ideas = pickBatch(1);
    if (!ideas[0].cluster) throw new Error('missing cluster');
    if (!ideas[0].pillar) throw new Error('missing pillar');
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });