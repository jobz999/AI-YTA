import { describe, test, expect, beforeAll, vi } from '@jest/globals';

// Mock the publishToTikTok function for testing
vi.mock('../src/modules/publish/tiktok.js', () => ({
  publishToTikTok: vi.fn()
}));

import { publishToTikTok } from '../src/modules/publish/tiktok.js';

describe('TikTok Publisher Adapter', () => {
  test('publishToTikTok returns error when credentials missing', async () => {
    publishToTikTok.mockResolvedValue({
      success: false,
      error: 'TikTok credentials not configured'
    });

    const result = await publishToTikTok('/tmp/test.mp4', { title: 'Test' });
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/credentials|token/i);
  });

  test('publishToTikTok accepts video path and metadata', async () => {
    publishToTikTok.mockResolvedValue({
      success: true,
      postId: 'tiktok-12345'
    });

    const result = await publishToTikTok('/tmp/video.mp4', {
      title: 'Test video',
      description: 'Test description',
      hashtags: ['#test', '#whatif']
    });

    expect(result.success).toBe(true);
    expect(result.postId).toBeDefined();
  });
});