### Task 5: Wonder→Dread Script Generator

**Files:**
- Modify: `src/modules/script.js` (new hook patterns, section weights, LLM system prompt, verdict generation)
- Test: `tests/script-whatif.test.js`

**Interfaces:**
- Consumes: `idea` record (from Task 4), `opts: { duration?, useLlm? }`
- Produces: `script` record with sections `wonder, turn, dread, mirror, verdict`, `verdict` string, `arc: 'wonder_dread'`

- [ ] **Step 1: Write the failing test**

```javascript
import { buildScript } from '../src/modules/script.js';

test('generates wonder-dread arc script with verdict', async () => {
  const idea = { /* mock what-if idea with facts[] */ };
  const script = await buildScript(idea, { duration: 60, useLlm: false });
  expect(script.sections.map(s => s.label)).toEqual(['wonder', 'turn', 'dread', 'mirror', 'verdict']);
  expect(script.verdict).toMatch(/^VERDICT:/);
  expect(script.arc).toBe('wonder_dread');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/script-whatif.test.js -v`
Expected: FAIL — new arc not implemented

- [ ] **Step 3: Implement wonder-dread generator**

Add `WHATIF_HOOK_PATTERNS` (question-led, ≤12 words).
Replace `SECTION_WEIGHTS` with `[wonder:0.12, turn:0.10, dread:0.55, mirror:0.10, verdict:0.13]`.
In `templateBody`: assemble sections from idea's `facts[]` — wonder = question, turn = reframe line, dread = escalating facts, mirror = viewer flip, verdict = stamp text.
LLM system prompt: enforce arc structure, dread escalation, mirror points at viewer, verdict matches outcome.
Template mode must produce valid arc (keyless CI path).

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/script.js tests/script-whatif.test.js
git commit -m "feat(script): add wonder-dread arc generator with verdict"
```