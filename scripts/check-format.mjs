#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES } from '../src/errors/codes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', 'content']);
const TEXT_EXTENSIONS = new Set(['.js', '.mjs', '.json', '.md', '.yml', '.yaml']);
const MAX_LINE_LENGTH = 0; // no hard wrap; only whitespace and line endings are enforced

function walkFiles(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.gitkeep' || IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, files);
    else if (TEXT_EXTENSIONS.has(path.extname(entry.name))) files.push(full);
  }
  return files;
}

/** Check UTF-8 text files for LF endings, no BOM, no trailing whitespace, tabs, and final newline. */
export function checkFormat(root = ROOT) {
  const files = walkFiles(root).sort();
  const violations = [];
  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    const raw = fs.readFileSync(file);
    if (raw.includes(0xef) && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) {
      violations.push({ file: rel, line: 1, rule: 'no-bom', message: 'File starts with a UTF-8 BOM' });
    }
    const text = raw.toString('utf8');
    if (text.includes('\r')) {
      violations.push({ file: rel, line: 1, rule: 'lf-only', message: 'File contains CR line endings' });
    }
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (/[ \t]+$/.test(line)) {
        violations.push({ file: rel, line: i + 1, rule: 'no-trailing-whitespace', message: 'Line has trailing whitespace' });
      }
      if (line.includes('\t')) {
        violations.push({ file: rel, line: i + 1, rule: 'no-tabs', message: 'Line contains a tab character' });
      }
      if (MAX_LINE_LENGTH > 0 && line.length > MAX_LINE_LENGTH) {
        violations.push({ file: rel, line: i + 1, rule: 'max-line-length', message: `Line exceeds ${MAX_LINE_LENGTH} characters` });
      }
    }
    if (text.length > 0 && !text.endsWith('\n')) {
      violations.push({ file: rel, line: lines.length, rule: 'final-newline', message: 'File must end with a newline' });
    }
    if (text.endsWith('\n\n')) {
      violations.push({ file: rel, line: lines.length, rule: 'single-final-newline', message: 'File must not end with blank lines' });
    }
  }
  return { checkedFiles: files.length, violations };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { checkedFiles, violations } = checkFormat();
  const report = {
    ok: violations.length === 0,
    command: 'format',
    checkedFiles,
    errorCount: violations.length,
    violations,
  };
  if (process.argv.includes('--human')) {
    console.log(`Format: ${checkedFiles} file(s), ${violations.length} violation(s)`);
    for (const v of violations) console.log(`  ${v.file}:${v.line} [${v.rule}] ${v.message}`);
  } else {
    console.log(JSON.stringify(report, null, 2));
  }
  process.exitCode = violations.length === 0 ? EXIT_CODES.OK : EXIT_CODES.VALIDATION;
}
