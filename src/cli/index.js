#!/usr/bin/env node
/**
 * YT Shorts OS — command line interface.
 *
 * Commands:
 *   ideas                    list top-scored ideas from the vault
 *   generate [--count N]     pick ideas + write scripts (no render)
 *   schedule [--weeks N]     plan + fill the weekly queue
 *   render [--slot ID]       render pending videos (or one slot)
 *   publish [--slot ID]      publish rendered videos (or one slot)
 *   analytics [--pull-external]  KPI report (optionally refresh Vidooly/Social Blade/GA4)
 *   pipeline [--count N]     full cycle: ideas → scripts → render
 *   setup                    create output dirs + verify ffmpeg
 */

import { Command } from 'commander';
import { join } from 'path';
import { existsSync, statSync, readFileSync, readdirSync } from 'fs';
import 'dotenv/config';
import { getConfig } from '../core/config.js';
import { logger } from '../core/logger.js';
import { readJson } from '../core/store.js';

const log = logger.child('cli');
const program = new Command();

program
  .name('shorts-os')
  .description('YT Shorts OS — automated production line for a faceless AI-tools channel')
  .version('1.0.0');

// ---------------------------------------------------------------------------
// ideas
// ---------------------------------------------------------------------------

program
  .command('ideas')
  .description('list top-scored ideas from the 200-idea vault')
  .option('--tier <n>', 'filter by tier (1|2|3)', parseInt)
  .option('--cluster <name>', 'filter by topic cluster')
  .option('--json', 'output JSON instead of table')
  .action(async (opts) => {
    const { listIdeas } = await import('../modules/ideas.js');
    const rows = listIdeas({
      tier: opts.tier || null,
      cluster: opts.cluster || null,
      format: opts.json ? 'json' : 'table',
    });
    if (opts.json) console.log(JSON.stringify(rows, null, 2));
  });

// ---------------------------------------------------------------------------
// generate
// ---------------------------------------------------------------------------

program
  .command('generate')
  .description('pick ideas + build timed scripts (no render)')
  .option('-c, --count <n>', 'how many scripts', parseInt, 3)
  .option('--no-llm', 'force template mode even if OPENAI_API_KEY is set')
  .option('--json', 'output JSON instead of summary')
  .action(async (opts) => {
    const { pickBatch, getUsage, recordIdeaUsage } = await import('../modules/ideas.js');
    const { generateBatch } = await import('../modules/script.js');
    const ideas = pickBatch(opts.count, { history: getUsage() });
    if (!ideas.length) {
      console.log('No ideas matched — check the vault path in settings.yaml.');
      return;
    }
    const scripts = await generateBatch(ideas, { useLlm: opts.llm });
    recordIdeaUsage(ideas.map((i) => i.id));
    if (opts.json) {
      console.log(JSON.stringify(scripts, null, 2));
      return;
    }
    console.log(`\n✅ Generated ${scripts.length} scripts → ${getConfig().paths.scripts_dir}`);
    for (const s of scripts) {
      console.log(
        `   ${s.id}  [${s.pillar}] ${s.formula}/${s.hookArchetype}  ${s.wordCount}w ${s.inBudget ? '✓' : '⚠ budget'} [${s.source}]`
      );
    }
  });

// ---------------------------------------------------------------------------
// schedule
// ---------------------------------------------------------------------------

program
  .command('schedule')
  .description('plan + fill the weekly production queue')
  .option('--weeks <n>', 'weeks to plan ahead', parseInt, 1)
  .action(async (opts) => {
    const m = await import('../modules/schedule.js');
    const state = await m.fillQueue({ weeks: opts.weeks, generate: true });
    m.printQueue(state.queue);
  });

// ---------------------------------------------------------------------------
// render
// ---------------------------------------------------------------------------

program
  .command('render')
  .description('render pending queue entries (or one slot)')
  .option('--slot <id>', 'render a specific slot only')
  .option('--limit <n>', 'max renders this run', parseInt, 3)
  .option('--dry-run', 'print the ffmpeg argv without rendering')
  .action(async (opts) => {
    const schedule = await import('../modules/schedule.js');
    const { buildShotList } = await import('../modules/visuals.js');
    const { generateVoiceover } = await import('../modules/voiceover.js');
    const { renderVideo } = await import('../modules/render.js');

    const queueState = schedule.loadQueue();
    const pending = schedule.pendingRender(opts.limit);

    const targets = opts.slot
      ? queueState.queue.filter((q) => q.slotId === opts.slot)
      : pending;

    if (!targets.length) {
      console.log('Nothing pending render. Run `schedule` first or relax --limit.');
      return;
    }

    for (const entry of targets) {
      const script = loadScriptFor(entry);
      if (!script) {
        console.log(`⚠ ${entry.slotId}: no script found for ${entry.ideaId} — re-run schedule/generate`);
        continue;
      }
      const shotList = buildShotList(script);
      const voiceover = await generateVoiceover(script);

      if (opts.dryRun) {
        const { buildRenderArgs, writeCaptions } = await import('../modules/render.js');
        const config = getConfig();
        const assPath = writeCaptions(script, join(config.paths.output_dir, 'captions'), config);
        const args = buildRenderArgs({ shotList, voiceover, assPath, outPath: 'dry-run.mp4', config, hasBgm: null });
        console.log(`\n[fallback] ffmpeg ${args.join(' ')}`);
        continue;
      }

      const record = await renderVideo({ script, shotList, voiceover });
      if (record.ok) {
        // Optional RunwayML post-enhancement (no-op → null without RUNWAY_API_TOKEN)
        const { enhanceVideo } = await import('../modules/enhancements/runwayml.js');
        const enhanced = await enhanceVideo(record);
        if (enhanced) console.log(`   ✨ Runway-enhanced → ${enhanced.path}`);
        schedule.setStatus(entry.slotId, 'rendered', { videoId: record.id });
        console.log(`✅ ${entry.slotId} → ${record.id} (${(record.sizeBytes / 1e6).toFixed(1)} MB)`);
      } else {
        console.log(`❌ ${entry.slotId}: render failed (see output/logs)`);
      }
    }
  });

/** Load the newest script JSON matching a queue entry's idea. */
function loadScriptFor(entry) {
  const config = getConfig();
  const dir = config.paths.scripts_dir;
  if (entry.scriptId) {
    const p = join(dir, `${entry.scriptId}.json`);
    if (existsSync(p)) return JSON.parse(readFileSync(p, 'utf8'));
  }
  if (!existsSync(dir)) return null;
  const candidates = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))
    .filter((s) => s.ideaId === entry.ideaId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  return candidates[0] || null;
}

// ---------------------------------------------------------------------------
// publish
// ---------------------------------------------------------------------------

program
  .command('publish')
  .description('publish rendered videos (or one slot)')
  .option('--slot <id>', 'publish a specific slot only')
  .option('--privacy <status>', 'public | unlisted | private', 'public')
  .action(async (opts) => {
    const schedule = await import('../modules/schedule.js');
    const { publishVideo } = await import('../modules/publish.js');
    const { buildShotList } = await import('../modules/visuals.js');

    const queue = schedule.loadQueue().queue;
    const targets = opts.slot
      ? queue.filter((q) => q.slotId === opts.slot)
      : queue.filter((q) => q.status === 'rendered');

    if (!targets.length) {
      console.log('No rendered videos ready to publish.');
      return;
    }

    for (const entry of targets) {
      const videoId = entry.videoId || entry.slotId.replace(/^slot-/, 'video-');
      const video = {
        id: videoId,
        path: join(getConfig().paths.renders_dir, `${videoId}.mp4`),
      };
      const script = loadScriptFor(entry);
      const record = await publishVideo(video, { script, privacy: opts.privacy });
      if (record.status === 'published') {
        schedule.setStatus(entry.slotId, 'published', { youtubeId: record.youtubeId });
        console.log(`🚀 ${entry.slotId} → ${record.url}`);
      } else if (record.status === 'prepared') {
        console.log(`📝 ${entry.slotId} prepared for manual upload (${record.metaPath || record.reason || ''})`);
        schedule.setStatus(entry.slotId, 'prepared');
      } else {
        console.log(`❌ ${entry.slotId}: ${record.reason}`);
      }
    }
  });

// ---------------------------------------------------------------------------
// analytics
// ---------------------------------------------------------------------------

program
  .command('analytics')
  .description('KPI report for all videos with recorded metrics')
  .option('--json', 'output JSON instead of table')
  .option('--digest', 'weekly digest with focus recommendation')
  .option('--pull-external', 'refresh stats from Vidooly/Social Blade/GA4 before reporting')
  .option('--channel <handle>', 'your channel handle for Social Blade benchmark')
  .action(async (opts) => {
    const a = await import('../modules/analytics.js');
    if (opts.pullExternal) {
      const results = await a.pullAllExternal({ channelHandle: opts.channel || null });
      const updated = results.filter((r) => r.updated).length;
      console.log(`External sources: ${updated}/${results.length} videos updated (unconfigured sources skip silently)`);
    }
    if (opts.digest) {
      console.log(JSON.stringify(a.weeklyDigest(), null, 2));
      return;
    }
    const rows = a.evaluateAll();
    if (opts.json) {
      console.log(JSON.stringify(rows, null, 2));
      return;
    }
    if (!rows.length) {
      console.log('No metrics recorded yet. Add entries to output/analytics/metrics.json');
      return;
    }
    a.printReport(rows);
  });

// ---------------------------------------------------------------------------
// pipeline (one-command cycle)
// ---------------------------------------------------------------------------

program
  .command('pipeline')
  .description('full cycle: pick ideas → scripts → shot lists → voiceovers → render')
  .option('-c, --count <n>', 'how many videos this run', parseInt, 3)
  .option('--no-llm', 'force template mode')
  .option('--dry-run', 'print ffmpeg argv per video instead of rendering')
  .action(async (opts) => {
    const { pickBatch, getUsage, recordIdeaUsage } = await import('../modules/ideas.js');
    const { generateBatch } = await import('../modules/script.js');
    const { buildShotList } = await import('../modules/visuals.js');
    const { generateVoiceover } = await import('../modules/voiceover.js');
    const { renderVideo } = await import('../modules/render.js');

    const ideas = pickBatch(opts.count, { history: getUsage() });
    if (!ideas.length) {
      console.log('No ideas available.');
      return;
    }
    console.log(`\n🎬 Pipeline run: ${ideas.length} videos\n`);
    const scripts = await generateBatch(ideas, { useLlm: opts.llm });
    recordIdeaUsage(ideas.map((i) => i.id));

    let done = 0;
    for (const script of scripts) {
      const shotList = buildShotList(script);
      const voiceover = await generateVoiceover(script);
      if (opts.dryRun) {
        const { buildRenderArgs, writeCaptions } = await import('../modules/render.js');
        const config = getConfig();
        const assPath = writeCaptions(script, join(config.paths.output_dir, 'captions'), config);
        const args = buildRenderArgs({ shotList, voiceover, assPath, outPath: 'dry-run.mp4', config, hasBgm: null });
        console.log(`[dry-run] ${script.id}: ffmpeg with ${args.length} argv items → OK`);
        done += 1;
        continue;
      }
      const record = await renderVideo({ script, shotList, voiceover });
      if (record.ok) {
        done += 1;
        console.log(`✅ ${record.id} (${(record.sizeBytes / 1e6).toFixed(1)} MB, ${record.durationSec}s)`);
      } else {
        console.log(`❌ ${script.id}: ${record.error?.split('\n')[0] || 'render failed'}`);
      }
    }
    console.log(`\n${done}/${scripts.length} videos ready. Next: \`shorts-os publish\` or schedule slots.`);
  });

// ---------------------------------------------------------------------------
// review (human approval gate)
// ---------------------------------------------------------------------------

program
  .command('review')
  .description('human review gate: approve rendered videos before publish')
  .option('--auto-approve', 'skip confirmation, auto-approve all pending')
  .action(async (opts) => {
    const { reviewPending } = await import('./review.js');
    await reviewPending({ autoApprove: opts.autoApprove });
  });

// ---------------------------------------------------------------------------
// daily (orchestrator)
// ---------------------------------------------------------------------------

program
  .command('daily')
  .description('run the full what-if daily pipeline')
  .option('-c, --count <n>', 'how many videos', parseInt, 1)
  .option('--arc <type>', 'script arc: wonder_dread | value_bomb', 'wonder_dread')
  .option('--dry-run', 'skip render/render/qa, just plan')
  .action(async (opts) => {
    const { runDaily } = await import('./daily.js');
    await runDaily({
      count: opts.count,
      arc: opts.arc,
      dryRun: opts.dryRun,
      limit: opts.count,
    });
  });

// ---------------------------------------------------------------------------
// setup (interactive OAuth setup for all platforms)
// ---------------------------------------------------------------------------

program
  .command('setup')
  .description('interactive OAuth setup for YouTube, TikTok, Meta')
  .argument('[platform]', 'which platform: youtube | tiktok | meta | all')
  .action(async (platform) => {
    const { main } = await import('../setup/index.js');
    const args = platform ? [platform] : [];
    await main(args);
  });

// ---------------------------------------------------------------------------
// legacy setup (directory creation + status check)
// ---------------------------------------------------------------------------

program
  .command('setup:dirs')
  .description('create output dirs, verify ffmpeg, report API-key status')
  .action(async () => {
    const { ensureDir } = await import('../core/store.js');
    const config = getConfig();
    for (const p of [
      config.paths.output_dir, config.paths.renders_dir, config.paths.logs_dir,
      config.paths.analytics_dir, config.paths.scripts_dir,
      join(config.paths.output_dir, 'state'),
      join(config.paths.output_dir, 'visuals'),
      join(config.paths.output_dir, 'voiceovers'),
      join(config.paths.output_dir, 'captions'),
      join(config.paths.output_dir, 'publish'),
      join(config.paths.assets_dir, 'visuals', 'shared'),
      join(config.paths.assets_dir, 'bgm'),
    ]) {
      ensureDir(p);
      console.log(`📁 ${p}`);
    }
    console.log(`\nffmpeg: ${config.ffmpeg} ${existsSync(config.ffmpeg) ? '✓' : '(not found — install ffmpeg or set paths.ffmpeg_binary)'}`);
    console.log(`OpenAI key: ${config.env.openaiApiKey ? '✓ set' : '— (template mode)'}`);
    console.log(`ElevenLabs key: ${config.env.elevenlabsApiKey ? '✓ set' : '—'}`);
    console.log(`YouTube creds: ${config.env.youtubeRefreshToken ? '✓ set' : '— (publish will prepare metadata only)'}`);
    console.log('\nEnhancement tools (all optional — pipeline degrades gracefully):');
    console.log(`  Canva (thumbnails):      ${config.env.canvaApiKey ? '✓ set' : '—'}`);
    console.log(`  Surfer SEO (scripts):    ${config.env.surferApiKey ? '✓ set' : '—'}`);
    console.log(`  RunwayML (enhance):      ${config.env.runwayApiToken ? '✓ set' : '—'}`);
    console.log(`  Social Blade (bench):    ${config.env.socialBladeApiKey ? '✓ set' : '—'}`);
    console.log(`  Vidooly (cross-platform):${config.env.vidoolyApiKey ? '✓ set' : '—'}`);
    console.log(`  GA4 (site traffic):      ${config.env.ga4PropertyId && config.env.ga4ClientEmail ? '✓ set' : '—'}`);
    console.log(`  Replicate (alt effects): ${config.env.replicateApiToken ? '✓ set' : '—'}`);
    console.log('\nSetup complete. Try: npm run generate');
  });

program.parseAsync(process.argv).catch((e) => {
  log.error(e.stack || e.message);
  process.exit(1);
});
