import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { computeSha256 } from '../src/audit.js';
import { MANIFEST_VERSION } from '../src/config.js';
import { ContentError } from '../src/errors.js';
import { loadArticle, loadContent, resolveArticlePath } from '../src/loader.js';
import { withTempDir } from './helpers.js';

const validEntry = (overrides = {}) => ({
  id: 'doc-1',
  path: 'articles/doc-1.md',
  title: '文档一',
  encoding: 'utf-8',
  sha256: computeSha256('# 文档一\n'),
  ...overrides,
});

async function createFixture(dir, files = { 'articles/doc-1.md': '# 文档一\n' }) {
  await mkdir(path.join(dir, 'articles'), { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    await writeFile(path.join(dir, rel), content, 'utf8');
  }
  await writeFile(path.join(dir, 'manifest.json'), `${JSON.stringify({
    version: MANIFEST_VERSION,
    articles: [validEntry()],
  }, null, 2)}\n`, 'utf8');
}

test('resolveArticlePath blocks traversal and validates extension', () => {
  const root = path.resolve('content');
  assert.equal(resolveArticlePath(root, 'articles/a.md'), path.join(root, 'articles/a.md'));
  assert.throws(() => resolveArticlePath(root, '../../etc/passwd'), (err) => err instanceof ContentError && err.code === 'UNSAFE_PATH');
  assert.throws(() => resolveArticlePath(root, 'articles/a.txt'), (err) => err.code === 'INVALID_EXTENSION');
  assert.throws(() => resolveArticlePath(root, 'articles\\a.md'), (err) => err.code === 'UNSAFE_PATH');
});

test('resolveArticlePath honors custom root and pathRules', async () => {
  await withTempDir(async (dir) => {
    const config = { contentDir: dir, pathRules: { allowBackslashes: true, requireExtension: false } };
    assert.equal(resolveArticlePath(config, 'notes\\a.txt'), path.join(dir, 'notes/a.txt'));
  });
});

test('loadArticle verifies checksum, exposes detection and audit', async () => {
  await withTempDir(async (dir) => {
    await createFixture(dir);
    const ok = await loadArticle(dir, validEntry());
    assert.equal(ok.text, '# 文档一\n');
    assert.equal(ok.audit.title, '文档一');
    assert.equal(ok.detected.lineEnding, 'LF');
    assert.equal(ok.filePath, path.join(dir, 'articles/doc-1.md'));

    await assert.rejects(
      () => loadArticle(dir, validEntry({ sha256: 'deadbeef' })),
      (err) => err.code === 'CHECKSUM_MISMATCH',
    );
    await assert.rejects(
      () => loadArticle(dir, validEntry({ path: 'articles/missing.md' })),
      (err) => err.code === 'ARTICLE_NOT_FOUND',
    );
    await assert.rejects(
      () => loadArticle(dir, null),
      (err) => err.code === 'INVALID_ENTRY',
    );
  });
});

test('loadArticle normalizes CRLF before checksum unless disabled', async () => {
  await withTempDir(async (dir) => {
    await createFixture(dir, { 'articles/doc-1.md': '# 文档一\r\n' });
    const normalized = await loadArticle(dir, validEntry());
    assert.equal(normalized.text, '# 文档一\n');
    assert.equal(normalized.detected.lineEnding, 'CRLF');
    assert.equal(normalized.audit.encoding.lineEnding, 'CRLF');

    const rawMode = await loadArticle(dir, { ...validEntry(), sha256: computeSha256('# 文档一\r\n') }, {
      loading: { verifyChecksum: true, normalizeLineEndings: false },
    });
    assert.equal(rawMode.text, '# 文档一\r\n');
    assert.equal(rawMode.audit.encoding.lineEnding, 'CRLF');
  });
});

test('loadArticle supports skipping checksum verification', async () => {
  await withTempDir(async (dir) => {
    await createFixture(dir);
    const loaded = await loadArticle(dir, validEntry({ sha256: '0'.repeat(64) }), { loading: { verifyChecksum: false } });
    assert.equal(loaded.audit.title, '文档一');
  });
});

test('loadContent returns resolved config, manifest and audited articles', async () => {
  await withTempDir(async (dir) => {
    await createFixture(dir);
    const { config, manifest, articles } = await loadContent(dir);
    assert.equal(config.paths.contentDir, dir);
    assert.equal(manifest.version, MANIFEST_VERSION);
    assert.equal(articles.length, 1);
    assert.equal(articles[0].entry.id, 'doc-1');
    assert.equal(articles[0].audit.title, '文档一');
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
