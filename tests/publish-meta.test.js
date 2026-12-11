import { describe, test, expect } from '@jest/globals';
import { publishToMeta } from '../src/modules/publish/meta.js';

describe('Meta Publisher Adapter', () => {
  test('publishToMeta returns error when credentials missing', async () => {
    const result = await publishToMeta('/tmp/test.mp4', { title: 'Test' });
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/credentials|token|page/i);
  });

  test('publishToMeta returns error for non-existent file', async () => {
    const result = await publishToMeta('/nonexistent/file.mp4', {
      title: 'Test video',
      description: 'Test',
      hashtags: ['#test']
    });
    expect(result.success).toBe(false);
  });

  test('exports publishToMeta function', () => {
    expect(typeof publishToMeta).toBe('function');
  });
});