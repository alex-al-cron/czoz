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
