import { getConfig } from './core/config.js';
import { join } from 'path';

const config = getConfig();
const captionsDir = join(config.paths.output_dir, 'captions');
console.log('output_dir:', config.paths.output_dir);
console.log('captionsDir:', captionsDir);
console.log('exists:', require('fs').existsSync(captionsDir));