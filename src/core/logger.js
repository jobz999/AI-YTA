/**
 * Minimal logger: structured lines to console + output/logs/os-YYYY-MM-DD.log.
 * No dependencies — chalk/ora stay optional so the pipeline runs anywhere.
 */

import { appendFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LOGS_DIR = join(__dirname, '..', '..', 'output', 'logs');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
let minLevel = process.env.LOG_LEVEL ? LEVELS[process.env.LOG_LEVEL] || 20 : 20;

function timestamp() {
  return new Date().toISOString();
}

function logFile() {
  const d = new Date();
  const name = `os-${d.toISOString().slice(0, 10)}.log`;
  const path = join(LOGS_DIR, name);
  try {
    if (!existsSync(LOGS_DIR)) mkdirSync(LOGS_DIR, { recursive: true });
    return path;
  } catch {
    return null;
  }
}

function write(level, args) {
  if (LEVELS[level] < minLevel) return;
  const line = [`[${timestamp()}]`, `[${level.toUpperCase()}]`, ...args.map(stringify)].join(' ');
  // Console with simple level markers
  if (level === 'error') console.error('✖', ...args.map(stringify));
  else if (level === 'warn') console.warn('▲', ...args.map(stringify));
  else console.log(line);
  // File (best-effort, never crashes the pipeline)
  const path = logFile();
  if (path) {
    try {
      appendFileSync(path, line + '\n');
    } catch {
      /* disk full / permissions — keep going */
    }
  }
}

function stringify(a) {
  if (a instanceof Error) return a.stack || a.message;
  if (typeof a === 'object') {
    try {
      return JSON.stringify(a);
    } catch {
      return String(a);
    }
  }
  return String(a);
}

export const logger = {
  debug: (...a) => write('debug', a),
  info: (...a) => write('info', a),
  warn: (...a) => write('warn', a),
  error: (...a) => write('error', a),
  setLevel(level) {
    if (LEVELS[level]) minLevel = LEVELS[level];
  },
  child(scope) {
    return {
      debug: (...a) => write('debug', [`[${scope}]`, ...a]),
      info: (...a) => write('info', [`[${scope}]`, ...a]),
      warn: (...a) => write('warn', [`[${scope}]`, ...a]),
      error: (...a) => write('error', [`[${scope}]`, ...a]),
    };
  },
};

/** Ensure the standard output tree exists (idempotent, safe to call often). */
export function ensureOutputDirs(paths = {}) {
  const dirs = [
    paths.renders_dir || join(LOGS_DIR, '..', 'renders'),
    paths.logs_dir || LOGS_DIR,
    paths.analytics_dir || join(LOGS_DIR, '..', 'analytics'),
    paths.scripts_dir || join(LOGS_DIR, '..', 'scripts'),
  ];
  for (const dir of dirs) {
    try {
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    } catch (e) {
      logger.warn(`Could not create dir ${dir}: ${e.message}`);
    }
  }
}
