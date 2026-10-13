#!/usr/bin/env node
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditArticle, MANIFEST_VERSION, normalizeArticle } from '../src/audit.js';
import { loadManifest, validateManifestSchema } from '../src/content.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content');
const articlesDir = path.join(contentDir, 'articles');
const sourceName = '2026精品观察：博彩业-知乎城事.md';
const sourcePath = path.join(root, sourceName);
const targetRel = `articles/${sourceName}`;
const args = new Set(process.argv.slice(2));
const removeSource = args.has('--remove-source');

