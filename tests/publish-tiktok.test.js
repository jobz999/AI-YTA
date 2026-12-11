import { describe, test, expect } from '@jest/globals';
import { publishToTikTok } from '../src/modules/publish/tiktok.js';

describe('TikTok Publisher Adapter', () => {
  test('publishToTikTok returns error when credentials missing', async () => {
    const result = await publishToTikTok('/tmp/test.mp4', { title: 'Test' });
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/credentials|token/i);
  });

  test('publishToTikTok returns error for non-existent file', async () => {
    const result = await publishToTikTok('/nonexistent/file.mp4', {
      title: 'Test video',
      description: 'Test',
      hashtags: ['#test']
    });
    expect(result.success).toBe(false);
  });

  test('exports publishToTikTok function', () => {
    expect(typeof publishToTikTok).toBe('function');
  });
});