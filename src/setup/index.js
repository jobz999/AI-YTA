/**
 * Setup CLI — Interactive OAuth setup for all platforms
 *
 * Usage:
 *   npm run setup          # menu to select platform
 *   npm run setup youtube  # YouTube only
 *   npm run setup tiktok   # TikTok only
 *   npm run setup meta     # Meta (Facebook/Instagram) only
 */

import { setupYouTubeOAuth } from './oauth-youtube.js';
import { setupTikTokOAuth } from './oauth-tiktok.js';
import { setupMetaOAuth } from './oauth-meta.js';

/**
 * Run interactive setup for selected platform(s)
 */
export async function main(args = []) {
  const platform = args[0]?.toLowerCase();

  if (platform === 'youtube') {
    return setupYouTubeOAuth();
  } else if (platform === 'tiktok') {
    return setupTikTokOAuth();
  } else if (platform === 'meta' || platform === 'facebook' || platform === 'instagram') {
    return setupMetaOAuth();
  }

  // Interactive menu
  console.log('\n🔧 Multi-Platform OAuth Setup');
  console.log('─'.repeat(40));
  console.log('1) YouTube (Data API v3)');
  console.log('2) TikTok (Content Posting API)');
  console.log('3) Meta (Facebook/Instagram Reels)');
  console.log('4) All of the above');
  console.log('0) Exit\n');

  const readline = await import('readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  const answer = await new Promise(resolve => {
    rl.question('Select platform(s) to configure: ', resolve);
  });
  rl.close();

  const choice = answer.trim();

  if (choice === '1' || choice.toLowerCase() === 'youtube') {
    return setupYouTubeOAuth();
  } else if (choice === '2' || choice.toLowerCase() === 'tiktok') {
    return setupTikTokOAuth();
  } else if (choice === '3' || choice.toLowerCase() === 'meta' || choice.toLowerCase() === 'facebook' || choice.toLowerCase() === 'instagram') {
    return setupMetaOAuth();
  } else if (choice === '4' || choice.toLowerCase() === 'all') {
    console.log('\n📋 Setting up all platforms sequentially...\n');
    const results = [];
    results.push({ platform: 'YouTube', success: await setupYouTubeOAuth() });
    console.log('');
    results.push({ platform: 'TikTok', success: await setupTikTokOAuth() });
    console.log('');
    results.push({ platform: 'Meta', success: await setupMetaOAuth() });

    console.log('\n📊 Setup Summary:');
    for (const r of results) {
      console.log(`   ${r.platform}: ${r.success ? '✅ Success' : '❌ Failed'}`);
    }
    return results.every(r => r.success);
  }

  console.log('Exiting...');
  return false;
}

export default { main };