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
