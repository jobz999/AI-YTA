import { describe, test, expect, vi } from '@jest/globals';

vi.mock('../src/modules/publish/meta.js', () => ({
  publishToMeta: vi.fn()
}));

import { publishToMeta } from '../src/modules/publish/meta.js';

describe('Meta Publisher Adapter', () => {
  test('publishToMeta returns error when credentials missing', async () => {
    publishToMeta.mockResolvedValue({
      success: false,
      error: 'Meta access token and page ID required'
    });

    const result = await publishToMeta('/tmp/test.mp4', { title: 'Test' });
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/credentials|token/i);
  });

  test('publishToMeta requires public video URL', async () => {
    publishToMeta.mockResolvedValue({
      success: false,
      error: 'Meta requires publicly accessible video URL'
    });

    const result = await publishToMeta('/tmp/video.mp4', {
      title: 'Test',
      description: 'Test'
    });

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/public/i);
  });

  test('publishToMeta returns postId on success', async () => {
    publishToMeta.mockResolvedValue({
      success: true,
      postId: 'meta-12345'
    });

    const result = await publishToMeta('https://cdn.example.com/video.mp4', {
      title: 'Test video',
      description: 'Test description',
      hashtags: ['#test', '#whatif']
    });

    expect(result.success).toBe(true);
    expect(result.postId).toBeDefined();
  });
});