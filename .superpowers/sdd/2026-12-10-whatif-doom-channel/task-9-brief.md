### Task 9: TikTok Publisher Adapter

**Files:**
- Create: `src/modules/publish/tiktok.js`
- Modify: `src/modules/publish.js` (multi-platform dispatch)
- Test: `tests/publish-tiktok.test.js`

**Interfaces:**
- Consumes: `videoPath` (MP4), `metadata` (title, description, hashtags from settings.yaml), `credentials` (from `.env`: `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_ACCESS_TOKEN`)
- Produces: `{ success: boolean, postId?: string, error?: string }`

- [ ] **Step 1: Write the failing test**

```javascript
import { publishToTikTok } from '../src/modules/publish/tiktok.js';

test('publishToTikTok returns error when credentials missing', async () => {
  const result = await publishToTikTok('/tmp/test.mp4', { title: 'Test' });
  expect(result.success).toBe(false);
  expect(result.error).toMatch(/credentials|token/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js tests/publish-tiktok.test.js -v`
Expected: FAIL — module not created

- [ ] **Step 3: Implement TikTok Content Posting API**

Follow TikTok Content Posting API v2:
1. OAuth 2.0 client credentials flow (or user auth if required) → access token
2. `POST /v2/video/init/` → upload URL
3. Upload MP4 to URL
4. `POST /v2/video/publish/` with title, description, hashtags, privacy_level
5. Handle rate limits, token refresh

Read credentials from `.env` (user provides after developer app approval).
Description/hashtags from `settings.yaml` channel config (not hardcoded).

- [ ] **Step 4: Run test to verify it passes**

Run: same as Step 2 (mock HTTP for unit test)
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/publish/tiktok.js src/modules/publish.js tests/publish-tiktok.test.js
git commit -m "feat(publish): add TikTok Content Posting API adapter"
```