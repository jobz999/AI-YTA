/**
 * Simple HTTP server to serve the AI-YTA Dashboard and log files
 * Run with: node server.js
 *
 * Uses Node.js built-in http module - no additional dependencies required.
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

// MIME types
const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.log': 'text/plain',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function getContentType(filePath) {
  const ext = path.extname(filePath);
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function serveFile(filePath, res) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': getContentType(filePath) });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  let filePath = path.join(__dirname, req.url === '/' ? '/src/dashboard/index.html' : req.url);

  // Handle dashboard path alias
  if (req.url === '/dashboard/index.html' || req.url === '/dashboard') {
    filePath = path.join(__dirname, '/src/dashboard/index.html');
  } else if (req.url.startsWith('/dashboard/')) {
    // Strip /dashboard prefix for file lookup
    filePath = path.join(__dirname, '/src/dashboard' + req.url.slice(10));
  }

  // Handle log files under /output/logs
  if (req.url.startsWith('/output/logs/')) {
    filePath = path.join(__dirname, req.url.replace(/^\/+/, ''));
  }

  fs.access(filePath, fs.constants.R_OK, (err) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
    } else {
      serveFile(filePath, res);
    }
  });
});

server.listen(PORT, () => {
  console.log(`AI-YTA Dashboard server running at http://localhost:${PORT}`);
  console.log(`Dashboard: http://localhost:${PORT}/dashboard/index.html`);
  console.log(`Log files served from: http://localhost:${PORT}/output/logs/`);
});

export default server;