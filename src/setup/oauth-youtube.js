/**
 * YouTube OAuth Setup
 *
 * Interactive walkthrough for YouTube Data API v3 OAuth.
 * Saves refresh token to .env as YT_REFRESH_TOKEN.
 */

import { createServer } from 'http';
import { parse } from 'url';
import { writeFileSync, readFileSync } from 'fs';
import { join } from 'path';
import { getConfig } from '../core/config.js';

const SCOPES = ['https://www.googleapis.com/auth/youtube.upload'];
const REDIRECT_URI = 'http://localhost:3000/auth/callback';

/**
 * Run interactive YouTube OAuth flow
 */
export async function setupYouTubeOAuth() {
  const config = getConfig();
  const { youtubeClientId, youtubeClientSecret } = config.env;

  if (!youtubeClientId || !youtubeClientSecret) {
    console.log('❌ YouTube credentials missing in .env');
    console.log('   Need YT_CLIENT_ID and YT_CLIENT_SECRET');
    return false;
  }

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
    `client_id=${encodeURIComponent(youtubeClientId)}&` +
    `redirect_uri=${encodeURIComponent(REDIRECT_URI)}&` +
    `response_type=code&` +
    `scope=${encodeURIComponent(SCOPES.join(' '))}&` +
    `access_type=offline&` +
    `prompt=consent`;

  console.log('\n🔐 YouTube OAuth Setup');
  console.log('─'.repeat(50));
  console.log('1. Opening browser for authorization...');
  console.log('2. Sign in with the YouTube channel you want to upload to');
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

          // Exchange code for tokens
          try {
            const { default: fetch } = await import('node-fetch');
            const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                client_id: config.env.youtubeClientId,
                client_secret: config.env.youtubeClientSecret,
                code,
                grant_type: 'authorization_code',
                redirect_uri: REDIRECT_URI,
              }),
            });

            if (tokenRes.ok) {
              const data = await tokenRes.json();
              if (data.refresh_token) {
                // Update .env
                const envPath = join(process.cwd(), '.env');
                let envContent = readFileSync(envPath, 'utf8');
                const refreshLine = `YT_REFRESH_TOKEN=${data.refresh_token}`;

                if (envContent.includes('YT_REFRESH_TOKEN=')) {
                  envContent = envContent.replace(/YT_REFRESH_TOKEN=.*/, refreshLine);
                } else {
                  envContent += `\n${refreshLine}\n`;
                }
                writeFileSync(envPath, envContent);
                console.log('✅ Refresh token saved to .env');
                resolve(true);
              } else {
                console.log('❌ No refresh token received. Try removing app access in Google account and re-running.');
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

    server.listen(3000, () => {
      console.log('🌐 Local server started on http://localhost:3000/auth/callback');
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

export default { setupYouTubeOAuth };