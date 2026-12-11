/**
 * Stickman/Flat Animation Render Engine
 * Ported from theunfinishedco (MIT License)
 * Renders JSON scenes → layered SVG → resvg → PNG frames → FFmpeg → MP4
 */

import { Resvg } from '@resvg/resvg-js';
import { spawn } from 'child_process';
import { writeFileSync, mkdirSync, existsSync, rmSync, readFile } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import ffmpegStatic from 'ffmpeg-static';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '..', '..', '..');

// Resolve ffmpeg binary: prefer FFMPEG_BIN env, then bundled ffmpeg-static, then PATH
const FFMPEG_BIN = process.env.FFMPEG_BIN || ffmpegStatic || 'ffmpeg';

// Character SVG definitions - stickman and flat styles
const CHARACTER_SVGS = {
  stickman: {
    // White round head, simple body, ink limbs
    idle: `
      <g class="character stickman" transform="translate(0,0)">
        <!-- Head -->
        <circle cx="0" cy="-120" r="24" fill="white" stroke="black" stroke-width="3"/>
        <!-- Body -->
        <line x1="0" y1="-96" x2="0" y2="-20" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <!-- Arms -->
        <line x1="0" y1="-80" x2="-35" y2="-40" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-80" x2="35" y2="-40" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <!-- Legs -->
        <line x1="0" y1="-20" x2="-20" y2="30" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-20" x2="20" y2="30" stroke="black" stroke-width="4" stroke-linecap="round"/>
      </g>
    `,
    walking: `
      <g class="character stickman" transform="translate(0,0)">
        <circle cx="0" cy="-120" r="24" fill="white" stroke="black" stroke-width="3"/>
        <line x1="0" y1="-96" x2="0" y2="-20" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-80" x2="-40" y2="-45" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-80" x2="30" y2="-35" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-20" x2="-25" y2="35" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-20" x2="15" y2="25" stroke="black" stroke-width="4" stroke-linecap="round"/>
      </g>
    `,
    suffering: `
      <g class="character stickman" transform="translate(0,0)">
        <circle cx="0" cy="-120" r="24" fill="white" stroke="black" stroke-width="3"/>
        <line x1="0" y1="-96" x2="0" y2="-20" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-80" x2="-45" y2="-30" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-80" x2="45" y2="-30" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-20" x2="-20" y2="30" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-20" x2="20" y2="30" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <!-- Distress lines -->
        <line x1="-35" y1="-150" x2="-25" y2="-160" stroke="red" stroke-width="2"/>
        <line x1="35" y1="-150" x2="25" y2="-160" stroke="red" stroke-width="2"/>
      </g>
    `,
    safe: `
      <g class="character stickman" transform="translate(0,0)">
        <circle cx="0" cy="-120" r="24" fill="white" stroke="black" stroke-width="3"/>
        <!-- Happy eyes -->
        <circle cx="-8" cy="-125" r="3" fill="black"/>
        <circle cx="8" cy="-125" r="3" fill="black"/>
        <line x1="0" y1="-96" x2="0" y2="-20" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-80" x2="-35" y2="-40" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-80" x2="35" y2="-40" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-20" x2="-20" y2="30" stroke="black" stroke-width="4" stroke-linecap="round"/>
        <line x1="0" y1="-20" x2="20" y2="30" stroke="black" stroke-width="4" stroke-linecap="round"/>
      </g>
    `,
  },
  flat: {
    // Saturated flat vector style (Kurzgesagt-like)
    idle: `
      <g class="character flat" transform="translate(0,0)">
        <circle cx="0" cy="-120" r="28" fill="#FFD700" stroke="#B8860B" stroke-width="2"/>
        <circle cx="0" cy="-96" r="8" fill="#FFD700"/>
        <rect x="-24" y="-96" width="48" height="76" rx="12" fill="#FF6B6B" stroke="#C0392B" stroke-width="2"/>
        <rect x="-36" y="-80" width="20" height="40" rx="8" fill="#FF6B6B" stroke="#C0392B" stroke-width="2"/>
        <rect x="16" y="-80" width="20" height="40" rx="8" fill="#FF6B6B" stroke="#C0392B" stroke-width="2"/>
        <rect x="-20" y="-20" width="18" height="50" rx="6" fill="#2C3E50" stroke="#1A252F" stroke-width="2"/>
        <rect x="2" y="-20" width="18" height="50" rx="6" fill="#2C3E50" stroke="#1A252F" stroke-width="2"/>
      </g>
    `,
    walking: `
      <g class="character flat" transform="translate(0,0)">
        <circle cx="0" cy="-120" r="28" fill="#FFD700" stroke="#B8860B" stroke-width="2"/>
        <circle cx="0" cy="-96" r="8" fill="#FFD700"/>
        <rect x="-24" y="-96" width="48" height="76" rx="12" fill="#FF6B6B" stroke="#C0392B" stroke-width="2"/>
        <rect x="-38" y="-80" width="22" height="40" rx="8" fill="#FF6B6B" stroke="#C0392B" stroke-width="2"/>
        <rect x="16" y="-75" width="20" height="45" rx="8" fill="#FF6B6B" stroke="#C0392B" stroke-width="2"/>
        <rect x="-22" y="-18" width="18" height="52" rx="6" fill="#2C3E50" stroke="#1A252F" stroke-width="2"/>
        <rect x="4" y="-14" width="18" height="50" rx="6" fill="#2C3E50" stroke="#1A252F" stroke-width="2"/>
      </g>
    `,
    suffering: `
      <g class="character flat" transform="translate(0,0)">
        <circle cx="0" cy="-120" r="28" fill="#FFD700" stroke="#B8860B" stroke-width="2"/>
        <!-- Distressed face -->
        <ellipse cx="-10" cy="-125" rx="4" ry="6" fill="#2C3E50"/>
        <ellipse cx="10" cy="-125" rx="4" ry="6" fill="#2C3E50"/>
        <path d="M-12 -105 Q0 -95 12 -105" stroke="#2C3E50" stroke-width="3" fill="none" stroke-linecap="round"/>
        <rect x="-24" y="-96" width="48" height="76" rx="12" fill="#E74C3C" stroke="#C0392B" stroke-width="2"/>
        <rect x="-40" y="-80" width="22" height="40" rx="8" fill="#E74C3C" stroke="#C0392B" stroke-width="2"/>
        <rect x="18" y="-80" width="22" height="40" rx="8" fill="#E74C3C" stroke="#C0392B" stroke-width="2"/>
        <rect x="-20" y="-20" width="18" height="50" rx="6" fill="#2C3E50" stroke="#1A252F" stroke-width="2"/>
        <rect x="2" y="-20" width="18" height="50" rx="6" fill="#2C3E50" stroke="#1A252F" stroke-width="2"/>
        <!-- Panic lines -->
        <line x1="-45" y1="-155" x2="-35" y2="-165" stroke="#E74C3C" stroke-width="3" stroke-linecap="round"/>
        <line x1="45" y1="-155" x2="35" y2="-165" stroke="#E74C3C" stroke-width="3" stroke-linecap="round"/>
      </g>
    `,
    safe: `
      <g class="character flat" transform="translate(0,0)">
        <circle cx="0" cy="-120" r="28" fill="#FFD700" stroke="#B8860B" stroke-width="2"/>
        <!-- Happy face -->
        <circle cx="-10" cy="-125" r="4" fill="#2C3E50"/>
        <circle cx="10" cy="-125" r="4" fill="#2C3E50"/>
        <path d="M-15 -105 Q0 -95 15 -105" stroke="#2C3E50" stroke-width="3" fill="none" stroke-linecap="round"/>
        <rect x="-24" y="-96" width="48" height="76" rx="12" fill="#2ECC71" stroke="#27AE60" stroke-width="2"/>
        <rect x="-36" y="-80" width="20" height="40" rx="8" fill="#2ECC71" stroke="#27AE60" stroke-width="2"/>
        <rect x="16" y="-80" width="20" height="40" rx="8" fill="#2ECC71" stroke="#27AE60" stroke-width="2"/>
        <rect x="-20" y="-20" width="18" height="50" rx="6" fill="#2C3E50" stroke="#1A252F" stroke-width="2"/>
        <rect x="2" y="-20" width="18" height="50" rx="6" fill="#2C3E50" stroke="#1A252F" stroke-width="2"/>
      </g>
    `,
  }
};

// Background templates - Kurzgesagt-style flat gradients
const BACKGROUNDS = {
  space: `
    <defs>
      <linearGradient id="spaceBg" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" style="stop-color:#0D1B2A"/>
        <stop offset="50%" style="stop-color:#1B2A4A"/>
        <stop offset="100%" style="stop-color:#0D1B2A"/>
      </linearGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#spaceBg)"/>
    <g opacity="0.3">
      <circle cx="100" cy="200" r="2" fill="white"/>
      <circle cx="300" cy="150" r="1.5" fill="white"/>
      <circle cx="500" cy="400" r="1" fill="white"/>
      <circle cx="700" cy="100" r="2.5" fill="white"/>
      <circle cx="900" cy="300" r="1" fill="white"/>
      <circle cx="200" cy="600" r="1.5" fill="white"/>
      <circle cx="800" cy="500" r="2" fill="white"/>
    </g>
  `,
  lab: `
    <defs>
      <linearGradient id="labBg" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" style="stop-color:#E8F4FD"/>
        <stop offset="100%" style="stop-color:#B8D4E8"/>
      </linearGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#labBg)"/>
    <rect x="50" y="100" width="980" height="1700" fill="none" stroke="#3498DB" stroke-width="2" stroke-dasharray="10,20" opacity="0.3"/>
  `,
  bed: `
    <defs>
      <linearGradient id="bedBg" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" style="stop-color:#FDF6E3"/>
        <stop offset="100%" style="stop-color:#E8DCC8"/>
      </linearGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#bedBg)"/>
    <rect x="200" y="800" width="680" height="200" rx="20" fill="#8B7355" stroke="#6B5B4A" stroke-width="3"/>
    <rect x="220" y="750" width="640" height="60" rx="10" fill="#FFFFFF" stroke="#DDDDDD" stroke-width="2"/>
  `,
  collapse: `
    <defs>
      <linearGradient id="collapseBg" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" style="stop-color:#2C1810"/>
        <stop offset="50%" style="stop-color:#5D2E1E"/>
        <stop offset="100%" style="stop-color:#1A0D08"/>
      </linearGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#collapseBg)"/>
    <g opacity="0.4">
      <path d="M100 1920 L200 500 L300 1920 Z" fill="#8B0000" opacity="0.5"/>
      <path d="M400 1920 L550 300 L700 1920 Z" fill="#8B0000" opacity="0.5"/>
      <path d="M800 1920 L900 600 L1000 1920 Z" fill="#8B0000" opacity="0.5"/>
    </g>
  `,
  neutral: `
    <defs>
      <linearGradient id="neutralBg" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" style="stop-color:#F5F5F5"/>
        <stop offset="100%" style="stop-color:#E0E0E0"/>
      </linearGradient>
    </defs>
    <rect width="1080" height="1920" fill="url(#neutralBg)"/>
  `,
};

// Text bubble SVG
function createTextBubble(text, x, y, width = 400, maxLines = 3) {
  const lines = wrapText(text, width - 40);
  const displayLines = lines.slice(0, maxLines);
  const lineHeight = 36;
  const bubbleHeight = displayLines.length * lineHeight + 40;
  const bubbleWidth = Math.min(width, Math.max(...displayLines.map(l => l.length * 14)) + 40);

  return `
    <g transform="translate(${x - bubbleWidth/2}, ${y - bubbleHeight - 20})">
      <rect x="0" y="0" width="${bubbleWidth}" height="${bubbleHeight}" rx="20" fill="white" stroke="#333" stroke-width="2"/>
      <path d="M${bubbleWidth/2 - 15},${bubbleHeight} L${bubbleWidth/2},${bubbleHeight + 15} L${bubbleWidth/2 + 15},${bubbleHeight} Z" fill="white" stroke="#333" stroke-width="2"/>
      ${displayLines.map((line, i) => `
        <text x="${bubbleWidth/2}" y="${25 + i * lineHeight}" text-anchor="middle" font-family="Inter, sans-serif" font-size="24" fill="#2C3E50">${escapeXml(line)}</text>
      `).join('')}
    </g>
  `;
}

function wrapText(text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let currentLine = '';
  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (testLine.length * 14 > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

function escapeXml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// Verdict stamp overlay
function createVerdictStamp(verdictText) {
  return `
    <g transform="translate(540, 960)">
      <!-- Stamp circle -->
      <circle cx="0" cy="0" r="200" fill="none" stroke="#E74C3C" stroke-width="8" stroke-dasharray="10,5"/>
      <circle cx="0" cy="0" r="180" fill="#FFF5F5" stroke="#E74C3C" stroke-width="4"/>
      <!-- VERDICT text -->
      <text x="0" y="-30" text-anchor="middle" font-family="Impact, sans-serif" font-size="36" fill="#E74C3C" font-weight="bold">VERDICT</text>
      <!-- Verdict content -->
      <text x="0" y="20" text-anchor="middle" font-family="Inter, sans-serif" font-size="28" fill="#2C3E50" font-weight="bold">${escapeXml(verdictText)}</text>
      <!-- Grunge texture -->
      <g opacity="0.1" fill="#E74C3C">
        <circle cx="-60" cy="-60" r="30"/>
        <circle cx="80" cy="-40" r="20"/>
        <circle cx="-40" cy="80" r="25"/>
        <circle cx="70" cy="70" r="15"/>
      </g>
    </g>
  `;
}

// Safe zone overlay (for debugging)
function createSafeZone() {
  return `
    <rect x="108" y="192" width="864" height="1536" fill="none" stroke="#00FF00" stroke-width="2" stroke-dasharray="5,5" opacity="0.5"/>
    <text x="540" y="150" text-anchor="middle" font-family="monospace" font-size="16" fill="#00FF00" opacity="0.5">SAFE ZONE (9:16)</text>
  `;
}

// Render a single frame SVG
function renderFrameSvg(scene, frameIndex, totalFrames, style, showSafeZone = false) {
  const charSvg = CHARACTER_SVGS[style] || CHARACTER_SVGS.stickman;
  const bgSvg = BACKGROUNDS[scene.set] || BACKGROUNDS.neutral;
  const characterPose = charSvg[scene.pose] || charSvg.idle;

  // Calculate character position with motion spline
  let charX = 540; // center X
  let charY = 960; // center Y

  if (scene.motion && scene.motion.spline) {
    const t = frameIndex / totalFrames;
    const [start, control, end] = scene.motion.spline;
    const x = (1-t)*(1-t)*start[0] + 2*(1-t)*t*control[0] + t*t*end[0];
    const y = (1-t)*(1-t)*start[1] + 2*(1-t)*t*control[1] + t*t*end[1];
    charX = x;
    charY = y;
  }

  const textBubbles = scene.bubbles?.map(b => createTextBubble(b.text, b.x || 540, b.y || 200)).join('') || '';
  const verdict = scene.verdict ? createVerdictStamp(scene.verdict) : '';
  const safeZone = showSafeZone ? createSafeZone() : '';

  return `
    <svg width="1080" height="1920" viewBox="0 0 1080 1920" xmlns="http://www.w3.org/2000/svg">
      ${bgSvg}
      <g transform="translate(${charX}, ${charY})">
        ${characterPose}
      </g>
      ${textBubbles}
      ${verdict}
      ${safeZone}
    </svg>
  `;
}

// Main render function
export async function renderStickmanScene(sceneJson, opts = {}) {
  const {
    style = 'stick',
    duration = 5,
    fps = 30,
    showSafeZone = false,
    outputDir = join(PROJECT_ROOT, 'output', 'visuals', 'assets'),
  } = opts;

  const totalFrames = duration * fps;
  const tempDir = join(outputDir, `temp_${Date.now()}`);
  mkdirSync(tempDir, { recursive: true });

  const scene = sceneJson.scenes?.[0] || sceneJson; // Support both single scene and scene array

  // Render frames
  const framePromises = [];
  for (let i = 0; i < totalFrames; i++) {
    const svg = renderFrameSvg(scene, i, totalFrames, style, showSafeZone);
    const resvg = new Resvg(svg, {
      fitTo: { mode: 'width', value: 1080 },
      font: { loadSystemFonts: false },
    });
    const pngBuffer = resvg.render().asPng();
    const framePath = join(tempDir, `frame_${String(i).padStart(5, '0')}.png`);
    writeFileSync(framePath, pngBuffer);
    framePromises.push(framePath);
  }

  await Promise.all(framePromises);

  // Encode to MP4 using FFmpeg
  const outputPath = join(outputDir, `stickman_${Date.now()}.mp4`);
  const framePattern = join(tempDir, 'frame_%05d.png');

  await new Promise((resolve, reject) => {
    const ffmpeg = spawn(FFMPEG_BIN, [
      '-y',
      '-framerate', String(fps),
      '-i', framePattern,
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '22',
      '-pix_fmt', 'yuv420p',
      '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2',
      outputPath,
    ]);

    ffmpeg.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited with code ${code}`));
    });

    ffmpeg.on('error', reject);
  });

  // Cleanup temp frames
  try { rmSync(tempDir, { recursive: true, force: true }); } catch {}

  // Use readFile from the fs module (already imported at top)
  const mp4Buffer = await new Promise((resolve, reject) => {
    readFile(outputPath, (err, data) => err ? reject(err) : resolve(data));
  });

  return {
    mp4: mp4Buffer,
    path: outputPath,
    duration,
    frames: totalFrames,
    style,
  };
}

// Batch render multiple scenes
export async function renderStickmanScenes(sceneJson, opts = {}) {
  const { style = 'stick', fps = 30 } = opts;
  const scenes = sceneJson.scenes || [sceneJson];
  const results = [];

  for (const scene of scenes) {
    const duration = scene.duration || 3;
    const result = await renderStickmanScene({ scenes: [scene] }, { style, duration, fps });
    results.push(result);
  }

  // Concatenate all MP4s
  if (results.length > 1) {
    const concatPath = join(PROJECT_ROOT, 'output', 'visuals', `concat_${Date.now()}.txt`);
    const fileList = results.map(r => `file '${r.path}'`).join('\n');
    writeFileSync(concatPath, fileList);

    const outputPath = join(PROJECT_ROOT, 'output', 'visuals', `stickman_final_${Date.now()}.mp4`);
    await new Promise((resolve, reject) => {
      const ffmpeg = spawn(FFMPEG_BIN, [
        '-y',
        '-f', 'concat',
        '-safe', '0',
        '-i', concatPath,
        '-c', 'copy',
        outputPath,
      ]);
      ffmpeg.on('close', (code) => code === 0 ? resolve() : reject(new Error(`FFmpeg concat failed: ${code}`)));
      ffmpeg.on('error', reject);
    });

    const fs = await import('fs');
    const finalBuffer = await fs.promises.readFile(outputPath);
    return { mp4: finalBuffer, path: outputPath, scenes: results.length };
  }

  return results[0];
}

export default { renderStickmanScene, renderStickmanScenes, CHARACTER_SVGS, BACKGROUNDS };