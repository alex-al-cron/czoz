#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES } from '../src/errors/codes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', 'content']);
const IMPORT_RE = /^\s*(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm;
const DYNAMIC_IMPORT_RE = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
const REQUIRE_RE = /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g;

function walkFiles(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, files);
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) files.push(full);
  }
  return files;
}

/** Syntax-check all JavaScript files via Node's checker and verify relative imports resolve. */
export function runLint(root = ROOT) {
  const files = walkFiles(root).sort();
  const violations = [];
  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    const source = fs.readFileSync(file, 'utf8');
    const isModule = file.endsWith('.mjs') || rel.startsWith('src/') || rel.startsWith('tests/');
    const check = spawnSync(process.execPath, isModule ? ['--input-type=module', '--check'] : ['--check'], {
      input: source,
      encoding: 'utf8',
    });
    if (check.status !== 0) {
      violations.push({ file: rel, rule: 'syntax', message: (check.stderr || check.stdout || 'Syntax error').trim() });
      continue;
    }
    for (const regex of [IMPORT_RE, DYNAMIC_IMPORT_RE, REQUIRE_RE]) {
      regex.lastIndex = 0;
      let match;
      while ((match = regex.exec(source)) !== null) {
        const specifier = match[1];
        if (!specifier.startsWith('.')) continue;
        const resolved = path.resolve(path.dirname(file), specifier);
        if (!fs.existsSync(resolved)) {
          violations.push({ file: rel, rule: 'unresolved-import', message: `Cannot resolve "${specifier}"` });
        }
      }
    }
  }
  return { checkedFiles: files.length, violations };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { checkedFiles, violations } = runLint();
  const report = {
    ok: violations.length === 0,
    command: 'lint',
    checkedFiles,
    errorCount: violations.length,
    violations,
  };
  if (process.argv.includes('--human')) {
    console.log(`Lint: ${checkedFiles} file(s), ${violations.length} violation(s)`);
    for (const v of violations) console.log(`  ${v.file} [${v.rule}] ${v.message}`);
  } else {
    console.log(JSON.stringify(report, null, 2));
  }
  process.exitCode = violations.length === 0 ? EXIT_CODES.OK : EXIT_CODES.INTERNAL;
}
