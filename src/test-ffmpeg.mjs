import { spawn } from 'child_process';
import { join, basename } from 'path';
import { getConfig } from './core/config.js';
import { writeFileSync, existsSync, mkdirSync } from 'fs';

async function test() {
  const config = getConfig();
  const ffmpeg = config.ffmpeg;

  // Create a simple test ASS file
  const assPath = join(config.paths.output_dir, 'captions', 'test.ass');
  const assContent = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:00:05.00,Kinetic,,0,0,0,,Test caption`;
  writeFileSync(assPath, assContent);

  console.log('ASS path:', assPath);

  // Try different approaches
  const approaches = [
    // Approach 1: No quotes, forward slashes
    ['-f', 'lavfi', '-i', 'color=c=black:s=1080x1920:d=3:r=30', '-vf', `subtitles=${assPath.replace(/\\/g, '/')}`, '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-y', join(config.paths.renders_dir, 'test-v1.mp4')],

    // Approach 2: Using file: prefix
    ['-f', 'lavfi', '-i', 'color=c=black:s=1080x1920:d=3:r=30', '-vf', `subtitles=file:${assPath.replace(/\\/g, '/')}`, '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-y', join(config.paths.renders_dir, 'test-v2.mp4')],

    // Approach 3: Make path relative to cwd
    ['-f', 'lavfi', '-i', 'color=c=black:s=1080x1920:d=3:r=30', '-vf', `subtitles=./output/captions/test.ass`, '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-y', join(config.paths.renders_dir, 'test-v3.mp4')],

    // Approach 4: Use ASS as input
    ['-f', 'lavfi', '-i', 'color=c=black:s=1080x1920:d=3:r=30', '-f', 'lavfi', '-i', `subtitles=${assPath.replace(/\\/g, '/')}`, '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-y', join(config.paths.renders_dir, 'test-v4.mp4')],
  ];

  for (let i = 0; i < approaches.length; i++) {
    const args = approaches[i];
    const outPath = args[args.length - 1];
    console.log(`\nTrying approach ${i + 1}: ${outPath}`);

    await new Promise(resolve => {
      const proc = spawn(ffmpeg, args, { windowsHide: true });
      let stderr = '';
      proc.stderr.on('data', d => stderr += d.toString());
      proc.on('close', code => {
        if (code === 0 && existsSync(outPath)) {
          console.log(`  ✓ Success!`);
          resolve(true);
        } else {
          console.log(`  ✗ Failed (code ${code})`);
          if (stderr.includes('Unable to parse')) console.log('    parse error');
          resolve(false);
        }
      });
    });
  }
}

test().catch(e => { console.error(e); process.exit(1); });