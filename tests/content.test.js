import assert from 'node:assert/strict';
import test from 'node:test';
import * as audit from '../src/audit.js';
import * as content from '../src/content.js';
import * as config from '../src/config.js';
import * as manifest from '../src/manifest.js';
import * as loader from '../src/loader.js';
import { ContentError } from '../src/errors.js';

test('src/content.js re-exports the unified API from split modules', () => {
  const expected = [
    'ContentError', 'DEFAULT_CONFIG', 'MANIFEST_VERSION', 'loadConfig', 'mergeConfig',
    'readConfigFile', 'resolveConfigInput', 'resolveContentPaths', 'validateConfigObject',
    'loadManifest', 'normalizeRelativePath', 'parseManifest', 'validateManifestSchema',
    'loadArticle', 'loadContent', 'resolveArticlePath',
  ];
  assert.deepEqual(Object.keys(content).sort(), expected.sort());
  assert.strictEqual(content.ContentError, ContentError);
  assert.strictEqual(content.DEFAULT_CONFIG, config.DEFAULT_CONFIG);
  assert.strictEqual(content.loadConfig, config.loadConfig);
  assert.strictEqual(content.loadManifest, manifest.loadManifest);
  assert.strictEqual(content.validateManifestSchema, manifest.validateManifestSchema);
  assert.strictEqual(content.loadArticle, loader.loadArticle);
  assert.strictEqual(content.loadContent, loader.loadContent);
  assert.strictEqual(content.resolveArticlePath, loader.resolveArticlePath);
  assert.strictEqual(config.MANIFEST_VERSION, audit.MANIFEST_VERSION);
  assert.strictEqual(audit.ContentError, ContentError);
});

test('ContentError carries code and structured details', () => {
  const error = new ContentError('CUSTOM_CODE', 'message', { id: 'doc-1' });
  assert.equal(error.name, 'ContentError');
  assert.equal(error.code, 'CUSTOM_CODE');
  assert.deepEqual(error.details, { id: 'doc-1' });
  assert.ok(error instanceof Error);
});
