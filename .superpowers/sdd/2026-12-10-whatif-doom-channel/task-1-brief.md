### Task 1: Add edge-tts to Voiceover Module

**Files:**
- Modify: `src/modules/voiceover.js`
- Test: `tests/voiceover-edge-tts.test.js`

**Interfaces:**
- Consumes: `getApiKey('edgeTts')` (optional, edge-tts needs no key), text string, duration target
- Produces: `Buffer` (MP3 audio) or `null` on failure

- [ ] **Step 1: Write the failing test**

```javascript
import { generateVoiceover } from '../src/modules/voiceover.js';

test('edge-tts provider generates audio buffer for short text', async () => {
  const audio = await generateVoiceover('Hello world', { provider: 'edge-tts', voice: 'en-US-AriaNeural' });
  expect(audio).toBeInstanceOf(Buffer);
  expect(audio.length).toBeGreaterThan(1000);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/voiceover-edge-tts.test.js -v`
Expected: FAIL — edge-tts not implemented

- [ ] **Step 3: Implement edge-tts provider in `src/modules/voiceover.js`**

Add to `PROVIDER_ORDER`: `['elevenlabs', 'openai', 'edge-tts', 'silent']`.
Add `VOICES.edge-tts = { id: 'en-US-AriaNeural', name: 'Aria' }` (configurable via settings.yaml).
Implement `async function edgeTts(text, voice)` using `edge-tts` npm package or direct Microsoft endpoint call.
Fallback chain: elevenlabs → openai → edge-tts → silent.

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/voiceover.js tests/voiceover-edge-tts.test.js
git commit -m "feat(voiceover): add edge-tts as free TTS provider"
```