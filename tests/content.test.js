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

test('loadManifest reports missing and malformed JSON files', async () => {
  await withTempDir(async (dir) => {
    await assert.rejects(() => loadManifest(dir), (err) => err.code === 'MANIFEST_NOT_FOUND');
    await writeFile(path.join(dir, 'manifest.json'), '{bad json', 'utf8');
    await assert.rejects(() => loadManifest(dir), (err) => err.code === 'MANIFEST_INVALID_JSON');
  });
});

test('loadArticle verifies checksum and reports mismatches', async () => {
  await withTempDir(async (dir) => {
    await mkdir(path.join(dir, 'articles'), { recursive: true });
    await writeFile(path.join(dir, 'articles/doc-1.md'), '# 文档一\n', 'utf8');
    const ok = await loadArticle(dir, validEntry());
    assert.equal(ok.audit.title, '文档一');

    await assert.rejects(
      () => loadArticle(dir, validEntry({ sha256: 'deadbeef' })),
      (err) => err.code === 'CHECKSUM_MISMATCH',
    );
    await assert.rejects(
      () => loadArticle(dir, validEntry({ path: 'articles/missing.md' })),
      (err) => err.code === 'ARTICLE_NOT_FOUND',
    );
  });
});

test('loadContent loads the repository manifest and migrated article', async () => {
  const contentDir = path.resolve('content');
  const { manifest, articles } = await loadContent(contentDir);
  assert.equal(manifest.version, MANIFEST_VERSION);
  assert.equal(articles.length, 1);
  assert.equal(articles[0].entry.id, 'zhihu-city-2026-gambling-industry');
  assert.equal(articles[0].audit.encoding.hasBom, false);
  assert.equal(articles[0].audit.encoding.lineEnding, 'LF');
  assert.equal(articles[0].audit.headingHierarchy.valid, true);
  assert.equal(articles[0].audit.stats.images, 6);
  assert.equal(articles[0].audit.stats.obfuscatedUrls, 3);
});
