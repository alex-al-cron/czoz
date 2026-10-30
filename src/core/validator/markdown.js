import { getErrorMeta } from '../../errors/codes.js';
import { extractHeadings } from '../../audit.js';

const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})(.*)$/;
const INLINE_LINK_RE = /(!?)\[([^\]\n]*)\]\(([^)\n]*)\)/g;
const ANCHOR_SLUG_RE = /^[a-z0-9\u4e00-\u9fff_-]+$/u;
const ALLOWED_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:']);

function finding(code, message, extra = {}) {
  const meta = getErrorMeta(code);
  return { severity: meta.severity, code, category: meta.category, message, ...extra };
}

/** Build GitHub-style heading anchors, de-duplicating repeated titles with -N suffixes. */
export function slugifyHeading(text) {
  return String(text)
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

export function headingAnchors(headings) {
  const counts = new Map();
  return headings.map((heading) => {
    const base = slugifyHeading(heading.text);
    const seen = (counts.get(base) || 0) + 1;
    counts.set(base, seen);
    return { ...heading, anchor: seen === 1 ? base : `${base}-${seen - 1}` };
  });
}

/** Scan fenced code blocks, heading levels, and link syntax of a Markdown body. */
export function validateMarkdownSyntax(text, { bodyStartLine = 1 } = {}) {
  if (typeof text !== 'string') {
    throw new TypeError('validateMarkdownSyntax expects a string');
  }
  const findings = [];
  const lines = text.split('\n');
  const codeLineFlags = new Array(lines.length).fill(false);
  let fence = null;

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = bodyStartLine + i;
    const line = lines[i];
    const match = FENCE_RE.exec(line);
    if (match) {
      const marker = match[1];
      const info = match[2].trim();
      if (!fence) {
        fence = { char: marker[0], len: marker.length, line: lineNo };
        codeLineFlags[i] = true;
        continue;
      }
      if (marker[0] === fence.char && marker.length >= fence.len && !info.includes('`')) {
        fence = null;
        codeLineFlags[i] = true;
        continue;
      }
    }
    if (fence) codeLineFlags[i] = true;
  }
  if (fence) {
    findings.push(finding('UNCLOSED_CODE_FENCE', `Code fence opened at line ${fence.line} is never closed`, { line: fence.line }));
  }

  const links = [];
  // Links inside fenced code blocks are documentation examples, not live links.
  for (let i = 0; i < lines.length; i += 1) {
    if (codeLineFlags[i]) continue;
    const lineNo = bodyStartLine + i;
    for (const match of lines[i].matchAll(INLINE_LINK_RE)) {
      const [, bang, label, target] = match;
      const isImage = bang === '!';
      links.push({
        isImage,
        label,
        target: target.trim(),
        line: lineNo,
        raw: match[0],
      });
      if (label.trim() === '' && !isImage) {
        findings.push(finding('EMPTY_LINK_LABEL', 'Markdown link has an empty label', { line: lineNo }));
      }
      if (target.trim() === '') {
        findings.push(finding('EMPTY_LINK_TARGET', 'Markdown link/image has an empty destination', { line: lineNo }));
      }
    }
    // Detect unclosed `[label](` or `![alt](` fragments on a prose line.
    const dangling = /(?:!?)\[[^\]\n]*\]\((?![^\)\n]*\))/g;
    for (const match of lines[i].matchAll(dangling)) {
      findings.push(finding('MALFORMED_LINK', `Unclosed Markdown link: ${match[0]}`, { line: lineNo }));
    }
  }

  const headings = extractHeadings(text).map((h) => ({ ...h, line: h.line + bodyStartLine - 1 }));
  const outsideFence = headings.filter((h) => !codeLineFlags[h.line - bodyStartLine]);
  for (const heading of outsideFence) {
    if (heading.text === '' || heading.text.replace(/<[^>]+>/g, '').trim() === '') {
      findings.push(finding('EMPTY_HEADING', 'Heading has empty text', { line: heading.line }));
    }
    if (heading.level > 6) {
      findings.push(finding('HEADING_LEVEL_OUT_OF_RANGE', `Heading level ${heading.level} exceeds 6`, { line: heading.line }));
    }
  }

  findings.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return { findings, links, headings: outsideFence, codeLineFlags };
}

/** Validate heading hierarchy for a document body. */
export function validateHeadingHierarchy(headings, { bodyStartLine = 1 } = {}) {
  const findings = [];
  if (headings.length === 0) {
    findings.push(finding('NO_HEADINGS', 'Document has no headings', { line: bodyStartLine }));
    return { valid: false, findings };
  }
  if (headings[0].level !== 1) {
    findings.push(finding('FIRST_HEADING_NOT_H1', `First heading is H${headings[0].level}, expected H1`, { line: headings[0].line, level: headings[0].level }));
  }
  for (let i = 1; i < headings.length; i += 1) {
    if (headings[i].level > headings[i - 1].level + 1) {
      findings.push(finding(
        'SKIPPED_HEADING_LEVEL',
        `Heading level jumps from H${headings[i - 1].level} to H${headings[i].level}`,
        { line: headings[i].line, from: headings[i - 1].level, to: headings[i].level },
      ));
    }
  }
  for (const heading of headings.filter((h) => h.syntax === 'html')) {
    findings.push(finding('RAW_HTML_HEADING', 'Raw HTML heading should be replaced with Markdown syntax', { line: heading.line }));
  }
  return { valid: findings.length === 0, findings };
}

/** Check whether a subsection between headings contains meaningful content. */
export function validateEmptySections(text, headings, { bodyStartLine = 1, codeLineFlags = [] } = {}) {
  const findings = [];
  const lines = text.split('\n');
  const headingLines = headings.map((h) => h.line - bodyStartLine).filter((n) => n >= 0 && n < lines.length);
  // Only level >= 2 headings define subsections; a document may have a single H1 with body text.
  const sectionStarts = headingLines.filter((idx) => headings.find((h) => h.line - bodyStartLine === idx)?.level >= 2);

  const meaningful = (line, idx) => {
    if (codeLineFlags[idx]) return true;
    const trimmed = line.trim();
    return trimmed !== '' && !/^([-*_]\s*){3,}$/.test(trimmed);
  };

  for (let s = 0; s < sectionStarts.length; s += 1) {
    const start = sectionStarts[s];
    const end = s + 1 < sectionStarts.length ? sectionStarts[s + 1] : lines.length;
    const bodyHasContent = lines.slice(start + 1, end).some((line, offset) => meaningful(line, start + 1 + offset));
    if (!bodyHasContent) {
      const heading = headings.find((h) => h.line - bodyStartLine === start);
      findings.push(finding('EMPTY_SECTION', `Section "${heading?.text || ''}" has no body content`, {
        line: heading?.line ?? bodyStartLine + start,
        heading: heading?.text || '',
      }));
    }
  }
  return findings;
}

/** Validate link destinations: schemes, unsafe encoding, path traversal, anchors, and targets. */
export function validateLinks(links, anchors, { baseDir = '', existsSync = () => true, allowedSchemes = ALLOWED_SCHEMES } = {}) {
  const findings = [];
  const anchorSet = new Set(anchors.map((a) => a.anchor));
  const safeDecode = (value) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return null;
    }
  };

  for (const link of links) {
    const target = link.target;
    if (!target) continue; // reported as EMPTY_LINK_TARGET
    const line = link.line;
    if (target.startsWith('#')) {
      const fragment = target.slice(1);
      const decoded = safeDecode(fragment);
      if (decoded === null || !ANCHOR_SLUG_RE.test(decoded)) {
        findings.push(finding('UNSAFE_RELATIVE_LINK', `Malformed anchor "#${fragment}"`, { line, target }));
      } else if (!anchorSet.has(decoded)) {
        findings.push(finding('BROKEN_ANCHOR', `Anchor "#${decoded}" does not match any heading`, { line, target }));
      }
      continue;
    }
    if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(target)) {
      const scheme = target.slice(0, target.indexOf(':') + 1).toLowerCase();
      if (!allowedSchemes.has(scheme)) {
        findings.push(finding('UNSAFE_LINK_SCHEME', `Link scheme "${scheme}" is not allowed`, { line, target }));
      }
      continue;
    }
    if (/^\/\//.test(target)) {
      findings.push(finding('UNSAFE_LINK_SCHEME', 'Protocol-relative links are not allowed', { line, target }));
      continue;
    }
    const [rawPath, fragment] = target.split('#');
    if (rawPath === '' && fragment !== undefined) continue;
    const decoded = safeDecode(rawPath);
    if (decoded === null || decoded.includes('\0') || /\\/.test(decoded) || /[\u0000-\u001f]/.test(decoded)) {
      findings.push(finding('UNSAFE_RELATIVE_LINK', `Unsafe relative link "${target}"`, { line, target }));
      continue;
    }
    const segments = decoded.split('/');
    if (segments.some((s) => s === '..')) {
      findings.push(finding('RELATIVE_LINK_OUTSIDE_ROOT', `Relative link escapes content root: "${target}"`, { line, target }));
      continue;
    }
    if (fragment !== undefined && fragment !== '') {
      const anchor = safeDecode(fragment);
      if (anchor === null || !anchorSet.has(anchor)) {
        findings.push(finding('BROKEN_ANCHOR', `Anchor "#${fragment}" does not match any heading`, { line, target }));
      }
    }
    // Existence is checked only for relative targets without query strings.
    if (!rawPath.includes('?') && decoded !== '' && !existsSync(baseDir, decoded)) {
      findings.push(finding('RELATIVE_LINK_NOT_FOUND', `Relative link target not found: "${decoded}"`, { line, target }));
    }
  }
  findings.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return findings;
}
