import { ContentError } from '../../errors/index.js';

/**
 * Strip UTF-8 BOM and convert CRLF / lone CR to LF.
 * Returns the normalized text and a change count.
 */
export function normalizeLineEndings(text, options = {}) {
  const { fixBom = true } = options;
  if (typeof text !== 'string') {
    throw new ContentError('INVALID_INPUT', 'normalizeLineEndings expects a string');
  }
  let out = text;
  let changes = 0;
  if (fixBom && out.startsWith('\uFEFF')) {
    out = out.slice(1);
    changes += 1;
  }
  if (out.includes('\r')) {
    out = out.replace(/\r\n?/g, '\n');
    changes += 1;
  }
  return { text: out, changes };
}
