import { ContentError } from '../../errors/index.js';
import { detectCodeLines } from './blank.js';

const SEPARATOR_RE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/;

const splitRow = (line) => {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '\\' && i + 1 < trimmed.length && trimmed[i + 1] === '|') {
      current += '\\|';
      i += 1;
      continue;
    }
    if (ch === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
};

const formatRow = (cells) => `| ${cells.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`;
const formatSeparator = (cells) => `| ${cells.map(() => '---').join(' | ')} |`;
const isRow = (line) => /^\s*\|/.test(line) || /\|\s*$/.test(line.trim());

/**
 * Normalize pipe tables: ensure leading/trailing pipes, pad rows to the header
 * column count, and repair separators whose cell count differs from the header.
 */
