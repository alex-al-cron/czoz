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
