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

test('detectEncoding identifies UTF-8 BOM and CRLF', () => {
  const raw = Buffer.from('\uFEFF# 标题\r\n内容\r\n', 'utf8');
  const result = detectEncoding(raw);
  assert.equal(result.hasBom, true);
  assert.equal(result.lineEnding, 'CRLF');
  assert.equal(result.utf8Valid, true);
  assert.equal(result.crlf, 2);
});

test('detectEncoding identifies LF without BOM and rejects invalid input', () => {
  assert.deepEqual(
    { hasBom: detectEncoding(Buffer.from('a\nb\n')).hasBom, lineEnding: detectEncoding(Buffer.from('a\nb\n')).lineEnding },
    { hasBom: false, lineEnding: 'LF' },
  );
  assert.equal(detectEncoding(Buffer.from('a\r\nb\n')).lineEnding, 'mixed');
  assert.throws(() => detectEncoding('not a buffer'), (err) => err instanceof ContentError && err.code === 'INVALID_INPUT');
});
