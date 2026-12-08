/**
 * setup.js — environment bootstrap for YT Shorts OS.
 *
 * Delegates to the CLI's built-in `setup` command (src/cli/index.js), which:
 *   - creates output/, renders/, logs/, analytics/, scripts/, assets/ trees
 *   - reports ffmpeg resolution (ffmpeg-static vs fallback)
 *   - reports which API keys are present (OPENAI_API_KEY, ELEVENLABS_API_KEY,
 *     YOUTUBE_REFRESH_TOKEN)
 *
 * Usage: npm run setup  (or node scripts/setup.js)
 */
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const cli = join(here, '..', 'src', 'cli', 'index.js');

const result = spawnSync(process.execPath, [cli, 'setup'], {
  stdio: 'inherit',
  cwd: join(here, '..'),
});

process.exit(result.status ?? 1);
