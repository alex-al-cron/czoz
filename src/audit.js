import { createHash } from 'node:crypto';
import { MANIFEST_VERSION } from './config.js';
import { ContentError } from './errors/index.js';
import { validateMarkdown } from './core/validator/index.js';

export { MANIFEST_VERSION } from './config.js';
export * from './errors/index.js';
export * from './core/validator/index.js';

const BOM = '\uFEFF';
const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/gm;
const HTML_HEADING_RE = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
const MALFORMED_H1_RE = /<strong>\s*<h1>\s*([\s\S]*?)\s*<\/h1>\s*<\/strong>/gi;
const URL_RE = /https?:\/\/[^\s<>()[\]{}"'，。；：！？、】）]+/gu;
const IMAGE_RE = /!\[([^\]]*)\]\(([^)]+)\)/g;
const MD_LINK_RE = /(?<!!)\[([^\]]+)\]\(([^)]+)\)/g;
const PLACEHOLDER_RE = /\{[^{}\s]{1,32}\}/g;
const SPAM_TITLE_RE = /(https?:\/\/|[\u{1F300}-\u{1FAFF}\u2705\u2714]|惘|信誉平台)/u;
const SAFE_TITLE_RE = /^[\p{L}\p{N}\p{P}\s-]{1,120}$/u;

/** Inspect raw bytes for BOM, line endings, and valid UTF-8. */
export function detectEncoding(raw) {
  if (!Buffer.isBuffer(raw)) {
    throw new ContentError('INVALID_INPUT', 'detectEncoding expects a Buffer');
  }
  const hasBom = raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf;
  const binary = raw.toString('binary');
  const crlf = (binary.match(/\r\n/g) || []).length;
  const lf = (binary.match(/\n/g) || []).length;
  const loneCr = (binary.match(/\r(?!\n)/g) || []).length;
  const loneLf = lf - crlf;
  const text = raw.toString('utf8');
  const payload = hasBom ? raw.subarray(3) : raw;
  const utf8Valid = Buffer.compare(Buffer.from(text.replace(/^\uFEFF/, ''), 'utf8'), payload) === 0;

  let lineEnding = 'none';
  if (crlf > 0 && loneLf === 0 && loneCr === 0) lineEnding = 'CRLF';
  else if (loneLf > 0 && crlf === 0 && loneCr === 0) lineEnding = 'LF';
  else if (loneCr > 0 && crlf === 0 && loneLf === 0) lineEnding = 'CR';
  else if (crlf > 0 || loneCr > 0) lineEnding = 'mixed';

  return { hasBom, lineEnding, utf8Valid, crlf, lf };
}

/** Normalize BOM, line endings, and known broken HTML heading markup. */
export function normalizeArticle(text, options = {}) {
  const { fixHeading = true } = options;
  if (typeof text !== 'string') {
    throw new ContentError('INVALID_INPUT', 'normalizeArticle expects a string');
  }
  let out = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (fixHeading) {
    out = out.replace(MALFORMED_H1_RE, (_match, inner) => `# ${inner.trim()}`);
  }
  return out;
}

/** Extract both Markdown and HTML headings with source line numbers. */
export function extractHeadings(text) {
  const headings = [];
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    const md = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (md) {
      headings.push({ level: md[1].length, text: md[2].trim(), line: index + 1, syntax: 'markdown' });
      return;
    }
    const html = /^\s*<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>\s*(?:<\/strong>)?\s*$/i.exec(line);
    if (html) {
      headings.push({
        level: Number(html[1]),
        text: html[2].replace(/<[^>]+>/g, '').trim(),
        line: index + 1,
        syntax: 'html',
      });
    }
  });
  return headings;
}

/** Validate heading hierarchy: first heading should be level 1, no skipped levels. */
export function auditHeadingHierarchy(text) {
  const headings = extractHeadings(text);
  const issues = [];
  if (headings.length === 0) {
    issues.push({ code: 'NO_HEADINGS', message: 'Document has no headings' });
  } else {
    if (headings[0].level !== 1) {
      issues.push({ code: 'FIRST_HEADING_NOT_H1', line: headings[0].line, level: headings[0].level });
    }
    for (let i = 1; i < headings.length; i += 1) {
      if (headings[i].level > headings[i - 1].level + 1) {
        issues.push({
          code: 'SKIPPED_HEADING_LEVEL',
          line: headings[i].line,
          from: headings[i - 1].level,
          to: headings[i].level,
        });
      }
    }
  }
  const htmlHeadings = headings.filter((h) => h.syntax === 'html');
  if (htmlHeadings.length > 0) {
    issues.push({ code: 'RAW_HTML_HEADING', lines: htmlHeadings.map((h) => h.line) });
  }
  return { headings, valid: issues.length === 0, issues };
}

/** Collect Markdown links, image embeds, bare URLs, and obfuscated (non-ASCII) URLs. */
export function extractLinks(text) {
  const markdownLinks = [];
  for (const match of text.matchAll(MD_LINK_RE)) {
    markdownLinks.push({ label: match[1], href: match[2] });
  }
  const images = [];
  for (const match of text.matchAll(IMAGE_RE)) {
    images.push({ alt: match[1], src: match[2] });
  }
  const bareUrls = [];
  for (const match of text.matchAll(URL_RE)) {
    // Skip URLs that are the target of Markdown link/image syntax.
    const start = match.index;
    const before = text.slice(Math.max(0, start - 2), start);
    if (before === '](') continue;
    bareUrls.push({ url: match[0], obfuscated: /[^\x00-\x7F]/.test(match[0]) });
  }
  return {
    markdownLinks,
    images,
    bareUrls,
    obfuscatedUrls: bareUrls.filter((u) => u.obfuscated).map((u) => u.url),
  };
}

/** Find template placeholders such as {时间} that were never substituted. */
export function findPlaceholders(text) {
  const found = new Map();
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    for (const match of line.matchAll(PLACEHOLDER_RE)) {
      const token = match[0];
      const list = found.get(token) || [];
      list.push(index + 1);
      found.set(token, list);
    }
  });
  return [...found.entries()].map(([token, lines]) => ({ token, lines }));
}

export function computeSha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Produce a structured audit report for a single article. */
export function auditArticle(text, name = 'untitled', options = {}) {
  const normalized = normalizeArticle(text, { fixHeading: false });
  const lines = normalized.split('\n');
  const encoding = options.encoding || detectEncoding(Buffer.from(text, 'utf8'));
  const hierarchy = auditHeadingHierarchy(normalized);
  const links = extractLinks(normalized);
  const placeholders = findPlaceholders(normalized);
  const findings = [];

  if (encoding.hasBom) findings.push({ severity: 'warning', code: 'UTF8_BOM', message: 'File starts with a UTF-8 BOM' });
  if (encoding.lineEnding === 'CRLF' || encoding.lineEnding === 'mixed') {
    findings.push({ severity: 'warning', code: 'NON_LF_LINE_ENDINGS', message: `Line endings: ${encoding.lineEnding}` });
  }
  if (!encoding.utf8Valid) findings.push({ severity: 'error', code: 'INVALID_UTF8', message: 'Content is not valid UTF-8' });
  for (const issue of hierarchy.issues) {
    findings.push({ severity: issue.code === 'NO_HEADINGS' ? 'warning' : 'error', code: issue.code, message: JSON.stringify(issue) });
  }
  if (links.obfuscatedUrls.length > 0) {
    findings.push({
      severity: 'warning',
      code: 'OBFUSCATED_URLS',
      message: `${links.obfuscatedUrls.length} bare URLs contain non-ASCII lookalike characters`,
    });
  }
  if (links.bareUrls.some((u) => u.url.startsWith('http://'))) {
    findings.push({ severity: 'warning', code: 'INSECURE_URLS', message: 'Article contains plain http:// URLs' });
  }
  if (placeholders.length > 0) {
    findings.push({ severity: 'warning', code: 'UNRESOLVED_PLACEHOLDERS', message: `${placeholders.length} template placeholder token(s)` });
  }

  // Core Markdown validation (frontmatter, heading levels, empty sections, code fences, relative links).
  const markdown = validateMarkdown(normalized, options.validation || {});
  findings.push(...markdown.findings);

  const candidateTitle = markdown.frontmatter.data.title
    || hierarchy.headings.find((h) => h.level === 1)?.text
    || lines.find((l) => l.trim().length > 0)?.trim()
    || name.replace(/\.md$/i, '');
  const safeTitle = !SPAM_TITLE_RE.test(candidateTitle) && SAFE_TITLE_RE.test(candidateTitle)
    ? candidateTitle
    : name.replace(/\.md$/i, '');
  return {
    title: safeTitle,
    encoding,
    stats: {
      bytes: Buffer.byteLength(text, 'utf8'),
      lines: lines.length,
      nonEmptyLines: lines.filter((l) => l.trim().length > 0).length,
      headings: hierarchy.headings.length,
      markdownLinks: links.markdownLinks.length,
      images: links.images.length,
      bareUrls: links.bareUrls.length,
      obfuscatedUrls: links.obfuscatedUrls.length,
      errors: markdown.stats.errors,
      warnings: markdown.stats.warnings,
    },
    headingHierarchy: { valid: hierarchy.valid, issues: hierarchy.issues },
    links: {
      markdownLinks: links.markdownLinks.slice(0, 50),
      images: links.images.slice(0, 50),
      bareUrls: links.bareUrls.slice(0, 50),
      obfuscatedUrls: links.obfuscatedUrls.slice(0, 50),
      checked: markdown.links.slice(0, 50),
    },
    frontmatter: markdown.frontmatter,
    validation: { valid: markdown.valid, stats: markdown.stats },
    placeholders,
    findings,
    sha256: computeSha256(text),
  };
}
