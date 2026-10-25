import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { computeSha256 } from '../src/audit.js';
import { MANIFEST_VERSION } from '../src/config.js';
import { ContentError } from '../src/errors.js';
import { loadManifest, normalizeRelativePath, parseManifest, validateManifestSchema } from '../src/manifest.js';
import { withTempDir } from './helpers.js';

const validEntry = (overrides = {}) => ({
  id: 'doc-1',
  path: 'articles/doc-1.md',
  title: '文档一',
  encoding: 'utf-8',
  sha256: computeSha256('# 文档一\n'),
  ...overrides,
});

const validManifest = (overrides = {}) => ({
  version: MANIFEST_VERSION,
  articles: [validEntry()],
  ...overrides,
});

test('normalizeRelativePath validates and normalizes POSIX relative paths', () => {
  assert.equal(normalizeRelativePath('articles/doc-1.md'), 'articles/doc-1.md');
  assert.equal(normalizeRelativePath('articles/SUB/doc.MD'), 'articles/SUB/doc.MD');
  assert.equal(normalizeRelativePath('articles/notes.txt', { requireExtension: false }), 'articles/notes.txt');
  assert.equal(normalizeRelativePath('articles\\doc.md', { allowBackslashes: true }), 'articles/doc.md');
  assert.equal(normalizeRelativePath('articles/./doc.md', { allowDotSegments: true }), 'articles/doc.md');
});

test('normalizeRelativePath rejects absolute paths, traversal, NUL bytes and bad extensions', () => {
  for (const bad of ['../outside.md', 'articles/../outside.md', '/etc/passwd', 'C:\\win.md', 'articles\\doc.md', 'articles//doc.md', '', '   ']) {
    assert.throws(() => normalizeRelativePath(bad), (err) => err instanceof ContentError);
  }
  assert.throws(() => normalizeRelativePath('articles/a.md\0'), (err) => err.code === 'UNSAFE_PATH');
  assert.throws(() => normalizeRelativePath('articles/notes.txt'), (err) => err.code === 'INVALID_EXTENSION');
});

test('validateManifestSchema accepts valid manifest with optional config', () => {
  assert.deepEqual(validateManifestSchema(validManifest()), { valid: true, errors: [] });
  assert.deepEqual(validateManifestSchema(validManifest({ config: { encoding: 'utf-8' } })), { valid: true, errors: [] });
});

test('validateManifestSchema detects version, field, checksum, path, duplicate and config errors', () => {
  const result = validateManifestSchema({
    version: 99,
    config: { lineEnding: 'CR', unknown: 1 },
    articles: [
      validEntry({ path: '../outside.md', sha256: 'xyz' }),
      validEntry({ id: 'doc-1', path: 'articles\\doc.md' }),
      validEntry({ id: 'doc-2', path: 'articles/doc-2.md', sha256: '' }),
      null,
    ],
  });
  assert.equal(result.valid, false);
  assert.deepEqual(result.errors.map((e) => e.code), [
    'UNSUPPORTED_VERSION',
    'UNKNOWN_CONFIG_KEY',
    'UNSUPPORTED_LINE_ENDING',
    'INVALID_CHECKSUM',
    'UNSAFE_PATH',
    'UNSAFE_PATH',
    'DUPLICATE_ID',
    'MISSING_FIELD',
    'INVALID_ENTRY',
  ]);
});

test('validateManifestSchema rejects non-object roots and missing articles', () => {
  assert.equal(validateManifestSchema(null).errors[0].code, 'INVALID_MANIFEST');
  assert.equal(validateManifestSchema([]).errors[0].code, 'INVALID_MANIFEST');
  assert.equal(validateManifestSchema({ version: MANIFEST_VERSION }).errors[0].code, 'MISSING_ARTICLES');
});

test('parseManifest enforces UTF-8 without BOM, JSON syntax and schema', () => {
  const text = `${JSON.stringify(validManifest(), null, 2)}\n`;
  assert.deepEqual(parseManifest(text), validManifest());
  assert.throws(() => parseManifest(`\uFEFF${text}`), (err) => err.code === 'MANIFEST_INVALID_JSON');
  assert.throws(() => parseManifest('{bad json'), (err) => err.code === 'MANIFEST_INVALID_JSON');
  assert.throws(() => parseManifest('{}'), (err) => err.code === 'MANIFEST_INVALID_SCHEMA' && err.details.errors[0].code === 'UNSUPPORTED_VERSION');
  assert.throws(() => parseManifest(123), (err) => err.code === 'MANIFEST_INVALID_JSON');
});

test('loadManifest honors custom manifestFile and pathRules from config', async () => {
  await withTempDir(async (dir) => {
    await mkdir(path.join(dir, 'content'), { recursive: true });
    const entry = validEntry({ path: 'articles\\win.md' });
    await writeFile(path.join(dir, 'content', 'custom.json'), JSON.stringify(validManifest({ articles: [entry] })), 'utf8');
    const loaded = await loadManifest(dir, { manifestFile: 'custom.json', pathRules: { allowBackslashes: true } });
    assert.equal(loaded.articles[0].path, 'articles\\win.md');
    await assert.rejects(
      () => loadManifest(dir, { manifestFile: 'custom.json' }),
      (err) => err.code === 'MANIFEST_INVALID_SCHEMA' && err.details.errors.some((e) => e.code === 'UNSAFE_PATH'),
    );
  });
});

test('loadManifest reports missing and malformed JSON files', async () => {
  await withTempDir(async (dir) => {
    await assert.rejects(() => loadManifest(dir), (err) => err.code === 'MANIFEST_NOT_FOUND');
    await writeFile(path.join(dir, 'manifest.json'), '{bad json', 'utf8');
    await assert.rejects(() => loadManifest(dir), (err) => err.code === 'MANIFEST_INVALID_JSON');
  });
});
