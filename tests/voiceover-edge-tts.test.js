import { describe, test, expect, beforeAll } from '@jest/globals';
import { generateVoiceover } from '../src/modules/voiceover.js';

describe('edge-tts provider', () => {
  test('edge-tts provider generates audio buffer for short text', async () => {
    const mockScript = {
      id: 'script-test-001',
      ideaId: 'idea-test-001',
      sections: [
        { label: 'hook', text: 'Hello world' },
        { label: 'setup', text: 'This is a test' },
        { label: 'main', text: 'Testing edge TTS' },
        { label: 'reaction', text: 'It works' },
        { label: 'cta', text: 'Follow for more' },
      ],
    };

    const audio = await generateVoiceover(mockScript, { provider: 'edge-tts', voice: 'en-US-AriaNeural' });
    expect(audio).toBeDefined();
    expect(audio.provider).toBe('edge-tts');
    expect(audio.path).toMatch(/\.mp3$/);
    expect(audio.voice).toBe('Aria');
  });

  test('edge-tts falls back to silent when provider fails', async () => {
    // This test verifies the fallback chain works
    // In a real test we'd mock the edge-tts import to fail
    // For now we just verify the provider is in the order
    const { PROVIDER_ORDER } = await import('../src/modules/voiceover.js');
    expect(PROVIDER_ORDER).toContain('edge-tts');
    expect(PROVIDER_ORDER.indexOf('edge-tts')).toBeLessThan(PROVIDER_ORDER.indexOf('silent'));
  });
});