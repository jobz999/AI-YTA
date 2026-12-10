### Task 2: Port theunfinishedco Render Engine (Stickman/Flat Animation)

**Files:**
- Create: `src/modules/visuals/stickman-render.mjs` (port of theunfinishedco `render.mjs`)
- Create: `src/modules/visuals/stickman-scenes/` (scene templates, character SVG definitions)
- Create: `src/modules/visuals/svg-assets/` (backgrounds, props, gradients from theunfinishedco)
- Modify: `src/modules/visuals.js` (integrate new render path)
- Test: `tests/stickman-render.test.js`

**Interfaces:**
- Consumes: `sceneJson` (theunfinishedco schema: hook/plant/premise/turn/climax/twist scenes, each with characters, sets, props, motion splines, text bubbles, safe-zone metadata)
- Produces: `Buffer` (MP4 video) + sidecar JSON with shot timings

- [ ] **Step 1: Write the failing test**

```javascript
import { renderStickmanScene } from '../src/modules/visuals/stickman-render.mjs';

test('renders a minimal 5-second stickman scene to MP4', async () => {
  const sceneJson = { /* minimal valid theunfinishedco scene */ };
  const mp4 = await renderStickmanScene(sceneJson, { style: 'stick', duration: 5 });
  expect(mp4).toBeInstanceOf(Buffer);
  expect(mp4.length).toBeGreaterThan(50000);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/stickman-render.test.js -v`
Expected: FAIL — module not created

- [ ] **Step 3: Port theunfinishedco render engine**

Copy `theunfinishedco/src/render.mjs` → `src/modules/visuals/stickman-render.mjs`.
Fix all absolute paths (`/Users/hussain/dev/...`) to relative/project-root paths using `import.meta.url` or `PROJECT_ROOT` from config.
Copy `whatif-kit/` and `whatif-brand/` asset folders → `src/modules/visuals/svg-assets/`.
Ensure `@resvg/resvg-js`, `ffmpeg-static`, `canvas` (if used) are in dependencies.
Export `renderStickmanScene(sceneJson, opts)` that returns MP4 Buffer.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/visuals/stickman-render.mjs src/modules/visuals/svg-assets/
git commit -m "feat(visuals): port theunfinishedco stickman/flat render engine"
```