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
export function normalizeTables(text, options = {}) {
  const { padRows = true } = options;
  if (typeof text !== 'string') {
    throw new ContentError('INVALID_INPUT', 'normalizeTables expects a string');
  }
  const lines = text.split('\n');
  const codeLines = detectCodeLines(lines);
  const out = [...lines];
  let changes = 0;

  for (let i = 0; i < lines.length; i += 1) {
    if (codeLines[i] || !isRow(lines[i])) continue;
    let j = i;
    while (j < lines.length && !codeLines[j] && isRow(lines[j])) j += 1;
    const block = lines.slice(i, j);
    const headerCells = splitRow(block[0]);
    const columnCount = headerCells.length;
    const hasSeparator = block.length > 1 && SEPARATOR_RE.test(block[1]);

    const rebuilt = block.map((line, offset) => {
      if (offset === 1 && hasSeparator) {
        const cells = splitRow(line);
        const aligned = cells.length === columnCount ? cells : Array.from({ length: columnCount }, () => '---');
        const formatted = formatSeparator(aligned);
        if (formatted !== line) changes += 1;
        return formatted;
      }
      if (offset === 0 || offset === 1) {
        const formatted = formatRow(splitRow(line));
        if (formatted !== line) changes += 1;
        return formatted;
      }
      let cells = splitRow(line);
      if (padRows && cells.length !== columnCount) {
        cells = cells.length < columnCount
          ? [...cells, ...Array.from({ length: columnCount - cells.length }, () => '')]
          : cells.slice(0, columnCount);
        changes += 1;
      }
      const formatted = formatRow(cells);
      if (formatted !== line) changes += 1;
      return formatted;
    });

    for (let k = 0; k < rebuilt.length; k += 1) out[i + k] = rebuilt[k];
    i = j - 1;
  }

  return { text: out.join('\n'), changes };
}
