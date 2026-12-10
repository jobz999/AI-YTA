### Task 7: QA Agent (Automated Format Checks)

**Files:**
- Create: `src/modules/qa.js`
- Test: `tests/qa.test.js`

**Interfaces:**
- Consumes: `script` record, `shotList` record, `renderedMp4` (Buffer, optional)
- Produces: `{ passed: boolean, issues: string[] }` — blocks publish if `passed === false`

- [ ] **Step 1: Write the failing test**

```javascript
import { qaCheck } from '../src/modules/qa.js';

test('blocks script missing turn line or non-escalating dread', () => {
  const badScript = { /* script missing turn, flat dread */ };
  const result = qaCheck(badScript, {});
  expect(result.passed).toBe(false);
  expect(result.issues.some(i => i.includes('turn'))).toBe(true);
});

test('passes valid wonder-dread script with sources', () => {
  const goodScript = { /* valid script with facts.sources */ };
  const result = qaCheck(goodScript, {});
  expect(result.passed).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/qa.test.js -v`
Expected: FAIL — module not created

- [ ] **Step 3: Implement checks**

Mechanical checks (no LLM):
- Arc structure: sections labels exactly `['wonder','turn','dread','mirror','verdict']`
- Turn line present (index 1, text contains reframe keyword)
- Dread escalation: ≥3 facts in dread section, each with `sources[]` non-empty
- Mirror points at viewer: text contains "you" or "your" in mirror section
- Verdict format: starts with `VERDICT:`
- Stickman in body scenes: shot list has `stickman-scene` for each dread sub-scene
- Verdict matches last fact (string similarity check)

Optional LLM review pass (if freellmapi available): single prompt verifying tone/escalation.

- [ ] **Step 3: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/modules/qa.js tests/qa.test.js
git commit -m "feat(qa): add automated format/arc/fact checks"
```