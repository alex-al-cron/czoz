#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent } from '../src/content.js';
import { buildArtifacts } from '../src/core/builder/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const strict = args.includes('--strict');
const human = args.includes('--human');
const outArg = args.find((a) => a.startsWith('--out='));
const outDir = outArg ? path.resolve(root, outArg.slice('--out='.length)) : path.join(root, 'dist');

function parseArgs(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--dry-run' || flag === '--strict' || flag === '--human') continue;
    if (flag === '--out' && argv[i + 1]) { i += 1; continue; }
    if (flag.startsWith('--out=')) continue;
    throw new Error(`Unknown build option: ${flag}`);
  }
}
