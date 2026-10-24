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

