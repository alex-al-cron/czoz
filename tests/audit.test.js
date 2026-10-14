import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MANIFEST_VERSION,
  ContentError,
  auditArticle,
  auditHeadingHierarchy,
  computeSha256,
  detectEncoding,
  extractHeadings,
  extractLinks,
  findPlaceholders,
  normalizeArticle,
} from '../src/audit.js';
