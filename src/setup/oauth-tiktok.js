/**
 * TikTok OAuth Setup
 *
 * Interactive walkthrough for TikTok Content Posting API OAuth.
 * Saves access token to .env as TIKTOK_ACCESS_TOKEN.
 */

import { createServer } from 'http';
import { parse } from 'url';
import { writeFileSync, readFileSync } from 'fs';
import { join } from 'path';
import { getConfig } from '../core/config.js';

const SCOPES = ['video.upload', 'video.publish', 'user.info.basic'];
const REDIRECT_URI = 'http://localhost:3001/auth/callback';

/**
 * Run interactive TikTok OAuth flow
 */
export async function setupTikTokOAuth() {
  const config = getConfig();
  const { tiktokClientKey, tiktokClientSecret } = config.env;

  if (!tiktokClientKey || !tiktokClientSecret) {
    console.log('❌ TikTok credentials missing in .env');
    console.log('   Need TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET');
    console.log('   Create app at https://developers.tiktok.com/');
    return false;
  }

  const authUrl = `https://www.tiktok.com/v2/auth/authorize/?` +
    `client_key=${encodeURIComponent(tiktokClientKey)}&` +
    `response_type=code&` +
    `scope=${encodeURIComponent(SCOPES.join(','))}&` +
    `redirect_uri=${encodeURIComponent(REDIRECT_URI)}&` +
    `state=tiktok_oauth`;

  console.log('\n🔐 TikTok OAuth Setup');
  console.log('─'.repeat(50));
  console.log('1. Opening browser for authorization...');
  console.log('2. Sign in with the TikTok account you want to post from');
  console.log('3. Click "Allow" when prompted\n');
  console.log('Authorization URL:');
  console.log(authUrl + '\n');

  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      const parsedUrl = parse(req.url, true);
      if (parsedUrl.pathname === '/auth/callback') {
        const code = parsedUrl.query.code;
        if (code) {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end('<h1>✅ Authorization successful! You can close this window.</h1>');

          try {
            const { default: fetch } = await import('node-fetch');
            const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                client_key: config.env.tiktokClientKey,
                client_secret: config.env.tiktokClientSecret,
                code,
                grant_type: 'authorization_code',
                redirect_uri: REDIRECT_URI,
              }),
            });

            if (tokenRes.ok) {
              const data = await tokenRes.json();
              if (data.access_token) {
                const envPath = join(process.cwd(), '.env');
                let envContent = readFileSync(envPath, 'utf8');
                const tokenLine = `TIKTOK_ACCESS_TOKEN=${data.access_token}`;

                if (envContent.includes('TIKTOK_ACCESS_TOKEN=')) {
                  envContent = envContent.replace(/TIKTOK_ACCESS_TOKEN=.*/, tokenLine);
                } else {
                  envContent += `\n${tokenLine}\n`;
                }
                writeFileSync(envPath, envContent);
                console.log('✅ Access token saved to .env');
                resolve(true);
              } else {
                console.log('❌ No access token received');
                resolve(false);
              }
            } else {
              const err = await tokenRes.text();
              console.log('❌ Token exchange failed:', err);
              resolve(false);
            }
          } catch (e) {
            console.log('❌ Error:', e.message);
            resolve(false);
          }

          server.close();
        } else {
          res.writeHead(400);
          res.end('Missing authorization code');
        }
      }
    });

    server.listen(3001, () => {
      console.log('🌐 Local server started on http://localhost:3001/auth/callback');
      console.log('📝 Opening browser...\n');

      // Open browser (sync import to avoid top-level await issues)
      import('open').then(({ default: open }) => {
        open(authUrl).catch(() => {
          console.log('Could not open browser automatically. Please visit the URL manually.');
        });
      }).catch(() => {
        console.log('Could not open browser automatically. Please visit the URL manually.');
      });
    });
  });
}

export default { setupTikTokOAuth };