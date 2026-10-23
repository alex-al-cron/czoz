import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DEFAULT_CONFIG, MANIFEST_VERSION, loadConfig, mergeConfig, readConfigFile, resolveConfigInput, resolveContentPaths, validateConfigObject } from '../src/config.js';
import { ContentError } from '../src/errors.js';
import { withTempDir } from './helpers.js';

test('defaults are loaded from config/defaults.json with layout paths', () => {
  assert.equal(DEFAULT_CONFIG.manifestVersion, MANIFEST_VERSION);
  assert.equal(DEFAULT_CONFIG.contentDir, 'content');
  assert.equal(DEFAULT_CONFIG.manifestFile, 'manifest.json');
  assert.equal(DEFAULT_CONFIG.articlesDir, 'articles');
  assert.equal(DEFAULT_CONFIG.pathRules.requireExtension, '.md');
  assert.equal(DEFAULT_CONFIG.loading.verifyChecksum, true);
});

test('loadConfig resolves absolute paths against the project root by default', () => {
  const config = loadConfig();
  assert.equal(config.paths.root, path.resolve('.'));
  assert.equal(config.paths.contentDir, path.resolve('content'));
  assert.equal(config.paths.manifestPath, path.resolve('content/manifest.json'));
  assert.equal(config.paths.articlesDir, path.resolve('content/articles'));
});

test('loadConfig applies file < manifest < explicit option priority', async () => {
  await withTempDir(async (dir) => {
    const file = path.join(dir, 'custom.json');
    await writeFile(file, JSON.stringify({
      contentDir: 'from-file',
      encoding: 'utf-8',
      pathRules: { allowBackslashes: false, requireExtension: '.md' },
      loading: { verifyChecksum: false, strict: true },
    }), 'utf8');
    const config = loadConfig({
      cwd: dir,
      configFile: file,
      manifestConfig: { contentDir: 'from-manifest', loading: { normalizeLineEndings: false } },
      contentDir: 'from-options',
      pathRules: { allowDotSegments: true },
    });
    assert.equal(config.contentDir, 'from-options');
    assert.equal(config.encoding, 'utf-8');
    assert.equal(config.pathRules.allowDotSegments, true);
    assert.equal(config.pathRules.requireExtension, '.md');
    assert.equal(config.loading.verifyChecksum, false);
    assert.equal(config.loading.normalizeLineEndings, false);
    assert.equal(config.loading.strict, true);
    assert.equal(config.paths.contentDir, path.join(dir, 'from-options'));
  });
});

test('loadConfig accepts a directory string and normalizes config inputs', () => {
  const config = loadConfig('custom-content');
  assert.equal(config.contentDir, 'custom-content');
  assert.equal(resolveConfigInput(path.join(os.tmpdir(), 'docs')).contentDir, path.join(os.tmpdir(), 'docs'));
  const resolved = resolveConfigInput(config);
  assert.strictEqual(resolved, config);
});
