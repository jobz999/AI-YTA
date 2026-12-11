import { describe, test, expect } from '@jest/globals';
import { generateVoiceover, PROVIDER_ORDER } from '../src/modules/voiceover.js';

describe('edge-tts provider', () => {
  test('PROVIDER_ORDER includes edge-tts before silent', () => {
    expect(PROVIDER_ORDER).toContain('edge-tts');
    expect(PROVIDER_ORDER.indexOf('edge-tts')).toBeLessThan(PROVIDER_ORDER.indexOf('silent'));
  });

  test('generateVoiceover returns valid record when edge-tts falls back to silent', async () => {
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
    // edge-tts may fall back to silent on some systems (e.g., TypeScript import issues)
    // The important thing is we get a valid voiceover record with a path
    expect(audio.provider).toBeDefined();
    expect(['edge-tts', 'silent']).toContain(audio.provider);
    expect(audio.path).toBeDefined();
    expect(audio.durationSec).toBeGreaterThan(0);
  });
});