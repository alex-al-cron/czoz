import { getErrorMeta } from '../../errors/codes.js';

const FRONTMATTER_DELIMITER = '---';
const SIMPLE_KEY_RE = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const INLINE_VALUE_RE = /^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/;

function finding(code, message, extra = {}) {
  const meta = getErrorMeta(code);
  return { severity: meta.severity, code, category: meta.category, message, ...extra };
}

/**
 * Split YAML-style frontmatter from the body and report syntax findings.
 * Frontmatter must start on the first line with `---` and be closed by `---` or `...`.
 */
