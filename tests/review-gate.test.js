import { reviewPending } from '../src/cli/review.js';

describe('Review Gate CLI', () => {
  test('reviewPending returns empty arrays when no pending videos', async () => {
    // With autoApprove true and no files, should return empty arrays
    const result = await reviewPending({ autoApprove: true });
    expect(result.approved).toBeDefined();
    expect(result.rejected).toBeDefined();
    expect(Array.isArray(result.approved)).toBe(true);
    expect(Array.isArray(result.rejected)).toBe(true);
  });

  test('autoApprove mode processes without error', async () => {
    const result = await reviewPending({ autoApprove: true });
    expect(result).toHaveProperty('approved');
    expect(result).toHaveProperty('rejected');
  });
});