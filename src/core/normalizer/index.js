import { ContentError } from '../../errors/index.js';
import { normalizeBlankLines } from './blank.js';
import { normalizeLinks } from './links.js';
import { normalizeLineEndings } from './line-endings.js';
import { normalizeTables } from './table.js';

export { detectCodeLines, normalizeBlankLines } from './blank.js';
export { normalizeLinks } from './links.js';
export { normalizeLineEndings } from './line-endings.js';
export { normalizeTables } from './table.js';

const DEFAULT_RULES = Object.freeze({
  lineEndings: true,
  blankLines: true,
  tables: true,
  links: true,
});

/**
 * Apply all enabled Markdown normalization rules in a deterministic order.
 * Returns both the normalized text and per-rule change counts.
 */
export function normalizeMarkdown(text, options = {}) {
  if (typeof text !== 'string') {
    throw new ContentError('INVALID_INPUT', 'normalizeMarkdown expects a string');
  }
  const rules = { ...DEFAULT_RULES, ...(options.rules || {}) };
  const changes = { lineEndings: 0, blankLines: 0, tables: 0, links: 0 };

  let current = text;
  if (rules.lineEndings) {
    const result = normalizeLineEndings(current, { fixBom: options.fixBom !== false });
    current = result.text;
    changes.lineEndings = result.changes;
  }
  if (rules.blankLines) {
    const result = normalizeBlankLines(current, options.blankLines || {});
    current = result.text;
    changes.blankLines = result.changes;
  }
  if (rules.tables) {
    const result = normalizeTables(current, options.tables || {});
    current = result.text;
    changes.tables = result.changes;
  }
  if (rules.links) {
    const result = normalizeLinks(current, options.links || {});
    current = result.text;
    changes.links = result.changes;
  }
  return {
    text: current,
    changed: Object.values(changes).some((n) => n > 0),
    changes,
  };
}
