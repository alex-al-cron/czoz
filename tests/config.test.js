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
