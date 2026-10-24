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

test('readConfigFile and loadConfig report missing, invalid JSON, and invalid config', async () => {
  await withTempDir(async (dir) => {
    const missing = path.join(dir, 'missing.json');
    assert.throws(() => readConfigFile(missing), (err) => err instanceof ContentError && err.code === 'CONFIG_NOT_FOUND');
    assert.throws(() => loadConfig({ configFile: missing }), (err) => err.code === 'CONFIG_NOT_FOUND');

    const badJson = path.join(dir, 'bad.json');
    await writeFile(badJson, '{oops', 'utf8');
    assert.throws(() => readConfigFile(badJson), (err) => err.code === 'CONFIG_INVALID_JSON');

    const arrayJson = path.join(dir, 'array.json');
    await writeFile(arrayJson, '[]', 'utf8');
    assert.throws(() => readConfigFile(arrayJson), (err) => err.code === 'CONFIG_INVALID');

    const unknown = path.join(dir, 'unknown.json');
    await writeFile(unknown, JSON.stringify({ typo: true }), 'utf8');
    assert.throws(() => loadConfig({ configFile: unknown }), (err) => err.code === 'CONFIG_INVALID' && err.details.errors[0].code === 'UNKNOWN_CONFIG_KEY');
  });
});

test('validateConfigObject checks types, versions, encodings and nested sections', () => {
  assert.deepEqual(validateConfigObject(DEFAULT_CONFIG), []);
  const errors = validateConfigObject({
    manifestVersion: 99,
    manifestFile: '../escape.json',
    encoding: 'latin1',
    lineEnding: 'CR',
    pathRules: { allowBackslashes: 'yes' },
    loading: [],
    extra: 1,
  });
  assert.deepEqual(errors.map((e) => e.code), [
    'UNKNOWN_CONFIG_KEY',
    'UNSAFE_PATH',
    'UNSUPPORTED_ENCODING',
    'UNSUPPORTED_LINE_ENDING',
    'UNSUPPORTED_VERSION',
    'CONFIG_INVALID',
    'CONFIG_INVALID',
  ]);
  assert.equal(validateConfigObject({ contentDir: '' })[0].code, 'CONFIG_INVALID');
});

test('mergeConfig shallowly merges nested sections without mutating inputs', () => {
  const base = { pathRules: { allowBackslashes: false }, loading: { strict: false } };
  const merged = mergeConfig(base, { pathRules: { allowDotSegments: true }, cwd: 'ignored' });
  assert.deepEqual(merged, {
    pathRules: { allowBackslashes: false, allowDotSegments: true },
    loading: { strict: false },
  });
  assert.deepEqual(base.pathRules, { allowBackslashes: false });
});

test('resolveContentPaths supports absolute directories and cwd overrides', () => {
  const abs = path.join(os.tmpdir(), 'czoz-abs-content');
  const paths = resolveContentPaths({ contentDir: abs, manifestFile: 'manifest.json', articlesDir: 'articles' }, os.tmpdir());
  assert.equal(paths.contentDir, abs);
  assert.equal(paths.manifestPath, path.join(abs, 'manifest.json'));
  assert.equal(paths.articlesDir, path.join(abs, 'articles'));
  const relative = resolveContentPaths({ contentDir: 'docs', manifestFile: 'manifest.json', articlesDir: 'articles' }, os.tmpdir());
  assert.equal(relative.contentDir, path.join(os.tmpdir(), 'docs'));
});

test('config/defaults.json on disk matches DEFAULT_CONFIG', async () => {
  const raw = await readFile(new URL('../config/defaults.json', import.meta.url), 'utf8');
  assert.deepEqual(JSON.parse(raw), DEFAULT_CONFIG);
});
