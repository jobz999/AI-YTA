import { describe, test, expect, beforeAll } from '@jest/globals';
import { renderStickmanScene } from '../src/modules/visuals/stickman-render.mjs';

describe('Stickman Render Engine', () => {
  const minimalScene = {
    set: 'neutral',
    pose: 'idle',
    duration: 1,
    bubbles: [
      { text: 'Test bubble', x: 540, y: 200 }
    ]
  };

  test('renders a minimal 1-second stickman scene to MP4', async () => {
    const result = await renderStickmanScene(minimalScene, {
      style: 'stick',
      duration: 1,
      fps: 10 // Low fps for fast test
    });

    expect(result).toBeDefined();
    expect(result.mp4).toBeInstanceOf(Buffer);
    expect(result.mp4.length).toBeGreaterThan(1000);
    expect(result.duration).toBe(1);
    expect(result.style).toBe('stick');
  });

  test('renders flat style scene', async () => {
    const result = await renderStickmanScene(minimalScene, {
      style: 'flat',
      duration: 1,
      fps: 10
    });

    expect(result).toBeDefined();
    expect(result.mp4).toBeInstanceOf(Buffer);
    expect(result.style).toBe('flat');
  });

  test('includes verdict stamp when provided', async () => {
    const sceneWithVerdict = {
      ...minimalScene,
      verdict: 'VERDICT: TEST PASSED'
    };

    const result = await renderStickmanScene(sceneWithVerdict, {
      style: 'stick',
      duration: 1,
      fps: 10
    });

    expect(result).toBeDefined();
    expect(result.mp4).toBeInstanceOf(Buffer);
  });

  test('supports suffering pose', async () => {
    const sufferingScene = {
      ...minimalScene,
      pose: 'suffering'
    };

    const result = await renderStickmanScene(sufferingScene, {
      style: 'stick',
      duration: 1,
      fps: 10
    });

    expect(result).toBeDefined();
    expect(result.mp4).toBeInstanceOf(Buffer);
  });
});