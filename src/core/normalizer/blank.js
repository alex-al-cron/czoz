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
export function normalizeBlankLines(text, options = {}) {
  const {
    maxBlankLines = 1,
    trimTrailingWhitespace = true,
    ensureBlockSpacing = true,
    ensureFinalNewline = true,
  } = options;
  if (typeof text !== 'string') {
    throw new ContentError('INVALID_INPUT', 'normalizeBlankLines expects a string');
  }
  if (!Number.isInteger(maxBlankLines) || maxBlankLines < 0 || maxBlankLines > 2) {
    throw new ContentError('INVALID_INPUT', 'maxBlankLines must be an integer between 0 and 2');
  }

  let lines = text.split('\n');
  let changes = 0;
  const codeLines = detectCodeLines(lines);

  if (trimTrailingWhitespace) {
    lines = lines.map((line, i) => {
      if (codeLines[i]) return line;
      const trimmed = line.replace(/[ \t]+$/, '');
      if (trimmed !== line) changes += 1;
      return trimmed;
    });
  }

  // Collapse runs of blank lines outside code fences.
  const collapsed = [];
  let blankRun = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const isBlank = lines[i] === '';
    if (isBlank && !codeLines[i]) {
      blankRun += 1;
      if (blankRun <= maxBlankLines) collapsed.push('');
      else changes += 1;
    } else {
      blankRun = 0;
      collapsed.push(lines[i]);
    }
  }
  lines = collapsed;

  if (ensureBlockSpacing) {
    const flags = detectCodeLines(lines);
    const isBlockBoundary = (line, i) => {
      if (flags[i]) return true;
      return HEADING_RE.test(line) || FENCE_LINE_RE.test(line) || HR_RE.test(line) || TABLE_RE.test(line);
    };
    const padded = [];
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const boundary = isBlockBoundary(line, i);
      if (boundary && padded.length > 0 && padded[padded.length - 1] !== '' && !flags[i] && !flags[i - 1]) {
        padded.push('');
        changes += 1;
      }
      padded.push(line);
      if (boundary && i + 1 < lines.length && lines[i + 1] !== ''
          && !flags[i] && !flags[i + 1] && !(flags[i - 1] || false)) {
        padded.push('');
        changes += 1;
      }
    }
    lines = padded;
  }

  let out = lines.join('\n');
  if (ensureFinalNewline && out !== '' && !out.endsWith('\n')) {
    out += '\n';
    changes += 1;
  }
  return { text: out, changes };
}
