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

test('normalizeArticle strips BOM, converts CRLF/CR, and repairs malformed heading', () => {
  const input = '\uFEFF<strong><h1> 👉👉 标题 </h1></strong>\r\n正文\r第二行';
  const output = normalizeArticle(input);
  assert.equal(output, '# 👉👉 标题\n正文\n第二行');
  assert.equal(normalizeArticle(input, { fixHeading: false }).includes('<h1>'), true);
  assert.throws(() => normalizeArticle(null), (err) => err.code === 'INVALID_INPUT');
});

test('extractHeadings handles Markdown and HTML headings with line numbers', () => {
  const headings = extractHeadings('# 一级\n\n## 二级\n<h3>三级</h3>');
  assert.equal(headings.length, 3);
  assert.deepEqual(headings.map((h) => [h.level, h.text, h.line]), [
    [1, '一级', 1],
    [2, '二级', 3],
    [3, '三级', 4],
  ]);
});

test('auditHeadingHierarchy flags missing H1, skipped levels, and raw HTML', () => {
  const bad = auditHeadingHierarchy('## 二级\n#### 四级\n<h2>HTML</h2>');
  assert.equal(bad.valid, false);
  assert.deepEqual(bad.issues.map((i) => i.code), ['FIRST_HEADING_NOT_H1', 'SKIPPED_HEADING_LEVEL', 'RAW_HTML_HEADING']);
  assert.equal(auditHeadingHierarchy('# 标题\n## 小节').valid, true);
  assert.equal(auditHeadingHierarchy('无标题正文').issues[0].code, 'NO_HEADINGS');
});

test('extractLinks separates Markdown links, images, bare URLs, and obfuscated URLs', () => {
  const text = [
    '# 标题',
    '正常链接 [示例](https://example.com/a) 与图片 ![图](https://img.example.com/x.png)',
    '裸链 http://1𝟏1𝑹𝒀.𝑪𝑪 与 http://plain.example.com',
  ].join('\n');
  const links = extractLinks(text);
  assert.deepEqual(links.markdownLinks, [{ label: '示例', href: 'https://example.com/a' }]);
  assert.deepEqual(links.images, [{ alt: '图', src: 'https://img.example.com/x.png' }]);
  assert.equal(links.bareUrls.length, 2);
  assert.deepEqual(links.obfuscatedUrls, ['http://1𝟏1𝑹𝒀.𝑪𝑪']);
});

test('findPlaceholders reports token occurrences and lines', () => {
  assert.deepEqual(findPlaceholders('更新时间：{时间}\n注：{时间}'), [{ token: '{时间}', lines: [1, 2] }]);
  assert.deepEqual(findPlaceholders('普通文本'), []);
});

test('auditArticle produces deterministic checksum and findings', () => {
  const text = '# 标题\r\n更新时间：{时间}\r\nhttp://1𝟏1𝑹𝒀.𝑪𝑪';
  const report = auditArticle(text, 'demo.md');
  assert.equal(report.title, '标题');
  assert.equal(report.sha256, computeSha256(text));
  assert.equal(report.encoding.lineEnding, 'CRLF');
  assert.deepEqual(report.findings.map((f) => f.code), ['NON_LF_LINE_ENDINGS', 'OBFUSCATED_URLS', 'INSECURE_URLS', 'UNRESOLVED_PLACEHOLDERS']);
  assert.equal(MANIFEST_VERSION, 1);
});

test('auditArticle falls back to filename for spam-like titles', () => {
  const report = auditArticle('# 👉👉 http://1𝟏1𝑹𝒀.𝑪𝑪 点击注册', '2026精品观察：博彩业-知乎城事.md');
  assert.equal(report.title, '2026精品观察：博彩业-知乎城事');
});
