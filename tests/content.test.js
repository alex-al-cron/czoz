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

