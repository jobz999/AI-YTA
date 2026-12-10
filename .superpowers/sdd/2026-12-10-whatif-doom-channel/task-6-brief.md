### Task 6: Visuals Module Integration (Stickman Path)

**Files:**
- Modify: `src/modules/visuals.js` (integrate new what-if path into buildShotList)
- Test: `tests/visuals-whatif.test.js`

**Interfaces:**
- Consumes: `script` record (from Task 5, with arc === 'wonder_dread', sections with wonder/turn/dread/mirror/verdict labels, `facts[]` and `verdict`)
- Produces: Shot list record with `shots[]` including `stickman-scene` and `verdict-stamp` types; each shot has `asset` (MP4 from stickman render) or `placeholder` gradient

- [ ] **Step 1: Write the failing test**

```javascript
import { buildShotList } from '../src/modules/visuals.js';

test('what-if script produces shot list with stickman scenes and verdict stamp', () => {
  const script = { /* mock wonder-dread script */ };
  const shots = buildShotList(script, { useLibrary: false });
  expect(shots.shots.some(s => s.type === 'stickman-scene')).toBe(true);
  expect(shots.shots.some(s => s.type === 'verdict-stamp')).toBe(true);
  expect(shots.shots.length).toBeGreaterThanOrEqual(7);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/visuals-whatif.test.js -v`
Expected: FAIL — integration not done

- [ ] **Step 3: Wire the pipeline**

In `buildShotList`: detect what-if script (`script.arc === 'wonder_dread'`).
Call `scriptToSceneJson(script)` → `renderStickmanScene(sceneJson)` for each scene → collect MP4 Buffers.
Write MP4s to `output/visuals/assets/<shot-id>.mp4`.
Build shot list with `asset` pointing to rendered MP4s, `type: 'stickman-scene'` or `'verdict-stamp'`.
Fallback: if render fails, use gradient placeholder (keeps pipeline runnable).

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/visuals.js tests/visuals-whatif.test.js
git commit -m "feat(visuals): integrate stickman render path for what-if format"
```