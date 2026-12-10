### Task 8: Human Review Gate (CLI)

**Files:**
- Create: `src/cli/review.js`
- Modify: `src/cli/index.js` (add `review` command)
- Test: `tests/review-gate.test.js`

**Interfaces:**
- Consumes: `output/review/pending/` directory (rendered MP4s + script JSON)
- Produces: Moves approved to `output/review/approved/`, rejected to `output/review/rejected/`; updates `queue.json` status

- [ ] **Step 1: Write the failing test**

```javascript
import { reviewPending } from '../src/cli/review.js';

test('review command lists pending videos and accepts approve input', async () => {
  const result = await reviewPending({ autoApprove: true });
  expect(result.approved).toBeDefined();
  expect(Array.isArray(result.approved)).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/review-gate.test.js -v`
Expected: FAIL — command not created

- [ ] **Step 3: Implement review CLI**

`npm run review` (or `node bin/cli.js review`):
1. Scan `output/review/pending/` for `*.mp4` + `*.json`
2. For each: print title, duration, play video (optional - just list for now)
3. Prompt `Approve? [y/n/q]`
4. On `y`: move to `approved/`, update `queue.json` status → `ready_to_publish`
5. On `n`: move to `rejected/`, log reason
6. On `q`: quit, leave rest pending

**Note:** Full playback via ffplay or default player requires additional dev setup. For MVP, we'll start with autoApprove mode (for testing), then add CLI interaction.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/cli/review.js src/cli/index.js tests/review-gate.test.js
git commit -m "feat(cli): add human review gate command"
```