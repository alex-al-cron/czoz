import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ContentError, MANIFEST_VERSION, computeSha256 } from '../src/audit.js';
import { loadArticle, loadContent, loadManifest, resolveArticlePath, validateManifestSchema } from '../src/content.js';

const validEntry = (overrides = {}) => ({
  id: 'doc-1',
  path: 'articles/doc-1.md',
  title: '文档一',
  encoding: 'utf-8',
  sha256: computeSha256('# 文档一\n'),
  ...overrides,
});

async function withTempDir(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'czoz-content-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('validateManifestSchema accepts a valid manifest', () => {
  const result = validateManifestSchema({ version: MANIFEST_VERSION, articles: [validEntry()] });
  assert.deepEqual(result, { valid: true, errors: [] });
});

test('validateManifestSchema rejects bad version, missing fields, duplicates and unsafe paths', () => {
  const result = validateManifestSchema({
    version: 99,
    articles: [
      validEntry({ path: '../outside.md', sha256: '' }),
      validEntry({ id: 'doc-1' }),
    ],
  });
  assert.equal(result.valid, false);
  assert.deepEqual(result.errors.map((e) => e.code), [
    'UNSUPPORTED_VERSION',
    'MISSING_FIELD',
    'UNSAFE_PATH',
    'DUPLICATE_ID',
  ]);
});

test('validateManifestSchema rejects non-object root and missing articles', () => {
  assert.equal(validateManifestSchema(null).errors[0].code, 'INVALID_MANIFEST');
  assert.equal(validateManifestSchema({ version: MANIFEST_VERSION }).errors[0].code, 'MISSING_ARTICLES');
});

test('resolveArticlePath blocks directory traversal', () => {
  const root = path.resolve('content');
  assert.equal(resolveArticlePath(root, 'articles/a.md'), path.join(root, 'articles/a.md'));
  assert.throws(() => resolveArticlePath(root, '../../etc/passwd'), (err) => err instanceof ContentError && err.code === 'UNSAFE_PATH');
});
