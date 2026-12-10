### Task 4: New What-If Idea Vault + Scoring

**Files:**
- Create: `WHATIF_IDEAS.md` (100+ questions in same block format as `200_VIRAL_SHORTS_IDEAS.md`)
- Modify: `src/modules/ideas.js` (add what-if clusters, reinterpret scoring weights)
- Test: `tests/ideas-whatif.test.js`

**Interfaces:**
- Consumes: `WHATIF_IDEAS.md` path
- Produces: Idea records with `cluster` in `{space, body, mind, history, physics, tech}`, scores for `hook`(curiosity), `value`(dread potential), `share`(mirror strength), `execution`(producibility), `facts[]` with `sources[]`

- [ ] **Step 1: Write the failing test**

```javascript
import { parseIdeasVault } from '../src/modules/ideas.js';

test('parses WHATIF_IDEAS.md and detects new clusters', () => {
  const ideas = parseIdeasVault('WHATIF_IDEAS.md');
  const spaceIdea = ideas.find(i => i.cluster === 'space');
  expect(spaceIdea).toBeDefined();
  expect(spaceIdea.facts).toBeInstanceOf(Array);
  expect(spaceIdea.facts[0].sources).toBeInstanceOf(Array);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/ideas-whatif.test.js -v`
Expected: FAIL — vault not created, clusters not added

- [ ] **Step 3: Create vault and update ideas.js**

Create `WHATIF_IDEAS.md` with 100+ questions (drafted by assistant, user-approved). Each block includes `**Facts:**` and `**Sources:**` lines.
In `ideas.js`: add `CLUSTER_KEYWORDS` for `space`, `body`, `mind`, `history`, `physics`, `tech`.
Keep `SCORE_WEIGHTS` labels (hook/value/share/execution) but change numbers per design doc.
Parser regex already extracts custom fields — add `facts` and `sources` extraction.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add WHATIF_IDEAS.md src/modules/ideas.js tests/ideas-whatif.test.js
git commit -m "feat(ideas): add what-if vault with fact chains and new clusters"
```