import { ContentError } from '../../errors/index.js';

const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})(.*)$/;

/** Mark lines that belong to a fenced code block (including fence delimiters). */
export function detectCodeLines(lines) {
  const flags = new Array(lines.length).fill(false);
  let fence = null;
  for (let i = 0; i < lines.length; i += 1) {
    const match = FENCE_RE.exec(lines[i]);
    if (match) {
      const marker = match[1];
      const info = match[2].trim();
      if (!fence) {
        fence = { char: marker[0], len: marker.length };
        flags[i] = true;
        continue;
      }
      if (marker[0] === fence.char && marker.length >= fence.len && !info.includes('`')) {
        fence = null;
        flags[i] = true;
        continue;
      }
    }
    if (fence) flags[i] = true;
  }
  return flags;
}

const HEADING_RE = /^\s{0,3}#{1,6}(?:\s|$)/;
const TABLE_RE = /^\s*\|?.*\|\s*$/;
const FENCE_LINE_RE = /^\s{0,3}(`{3,}|~{3,})/;
const HR_RE = /^\s{0,3}([-*_]\s*){3,}$/;

/**
 * Normalize blank lines and trailing whitespace outside fenced code blocks:
 * collapse excessive blank runs, pad block boundaries, and ensure a final newline.
 */
