/**
 * Meta (Facebook/Instagram) OAuth Setup
 *
 * Interactive walkthrough for Meta Graph API OAuth.
 * Saves access token to .env as META_ACCESS_TOKEN.
 */

import { createServer } from 'http';
import { parse } from 'url';
import { writeFileSync, readFileSync } from 'fs';
import { join } from 'path';
import { getConfig } from '../core/config.js';

const SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'instagram_basic',
  'instagram_content_publish',
  'pages_manage_posts',
  'pages_manage_metadata'
];
const REDIRECT_URI = 'http://localhost:3002/auth/callback';

/**
 * Run interactive Meta OAuth flow
 */
export async function setupMetaOAuth() {
  const config = getConfig();
  const { metaAppId, metaAppSecret } = config.env;

  if (!metaAppId || !metaAppSecret) {
    console.log('❌ Meta credentials missing in .env');
    console.log('   Need META_APP_ID and META_APP_SECRET');
    console.log('   Create app at https://developers.facebook.com/');
    return false;
  }

  const authUrl = `https://www.facebook.com/v19.0/dialog/oauth?` +
    `client_id=${encodeURIComponent(metaAppId)}&` +
    `redirect_uri=${encodeURIComponent(REDIRECT_URI)}&` +
    `scope=${encodeURIComponent(SCOPES.join(','))}&` +
    `response_type=code&` +
    `state=meta_oauth`;

  console.log('\n🔐 Meta (Facebook/Instagram) OAuth Setup');
  console.log('─'.repeat(50));
  console.log('1. Opening browser for authorization...');
  console.log('2. Sign in with the Facebook account that owns the Page');
  console.log('3. Select the Page to grant permissions to');
  console.log('4. Click "Done" / "Allow" when prompted\n');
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
            const tokenRes = await fetch('https://graph.facebook.com/v19.0/oauth/access_token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                client_id: config.env.metaAppId,
                client_secret: config.env.metaAppSecret,
                code,
                redirect_uri: REDIRECT_URI,
              }),
            });

            if (tokenRes.ok) {
              const data = await tokenRes.json();
              if (data.access_token) {
                // Exchange for long-lived token
                const longRes = await fetch(`https://graph.facebook.com/v19.0/oauth/access_token?` +
                  `grant_type=fb_exchange_token&` +
                  `client_id=${config.env.metaAppId}&` +
                  `client_secret=${config.env.metaAppSecret}&` +
                  `fb_exchange_token=${data.access_token}`);

                if (longRes.ok) {
                  const longData = await longRes.json();
                  const envPath = join(process.cwd(), '.env');
                  let envContent = readFileSync(envPath, 'utf8');
                  const tokenLine = `META_ACCESS_TOKEN=${longData.access_token}`;

                  if (envContent.includes('META_ACCESS_TOKEN=')) {
                    envContent = envContent.replace(/META_ACCESS_TOKEN=.*/, tokenLine);
                  } else {
                    envContent += `\n${tokenLine}\n`;
                  }
                  writeFileSync(envPath, envContent);
                  console.log('✅ Long-lived access token saved to .env');
                  resolve(true);
                } else {
                  console.log('❌ Long-lived token exchange failed');
                  resolve(false);
                }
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

    server.listen(3002, () => {
      console.log('🌐 Local server started on http://localhost:3002/auth/callback');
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

export default { setupMetaOAuth };