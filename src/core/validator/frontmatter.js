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
export function parseFrontmatter(text) {
  if (typeof text !== 'string') {
    throw new TypeError('parseFrontmatter expects a string');
  }
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const result = {
    hasFrontmatter: false,
    data: {},
    raw: '',
    body: text,
    bodyStartLine: 1,
    findings: [],
  };
  if (lines[0] !== FRONTMATTER_DELIMITER) return result;

  const closeIndex = lines.findIndex((line, i) => i > 0 && (line === FRONTMATTER_DELIMITER || line === '...'));
  if (closeIndex === -1) {
    result.hasFrontmatter = true;
    result.raw = lines.slice(1).join('\n');
    result.body = '';
    result.bodyStartLine = lines.length + 1;
    result.findings.push(finding('FRONTMATTER_UNCLOSED', 'Frontmatter is missing a closing "---" delimiter', { line: 1 }));
    return result;
  }

  result.hasFrontmatter = true;
  result.bodyStartLine = closeIndex + 2;
  result.body = lines.slice(closeIndex + 1).join('\n');
  const keys = new Map();

  for (let i = 1; i < closeIndex; i += 1) {
    const line = lines[i];
    const lineNo = i + 1;
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (/^\s/.test(line)) {
      // Nested YAML lines (lists / folded blocks) are accepted as continuation of the last key.
      if (keys.size === 0) {
        result.findings.push(finding('FRONTMATTER_INVALID_SYNTAX', 'Indented line without a parent key', { line: lineNo }));
      }
      continue;
    }
    const match = INLINE_VALUE_RE.exec(line);
    if (!match) {
      result.findings.push(finding('FRONTMATTER_INVALID_SYNTAX', `Invalid frontmatter line: ${line}`, { line: lineNo }));
      continue;
    }
    const [, key, rawValue] = match;
    if (!SIMPLE_KEY_RE.test(key)) {
      result.findings.push(finding('FRONTMATTER_INVALID_SYNTAX', `Invalid frontmatter key: ${key}`, { line: lineNo }));
      continue;
    }
    if (keys.has(key)) {
      result.findings.push(finding('FRONTMATTER_DUPLICATE_KEY', `Duplicate frontmatter key "${key}"`, { line: lineNo, key }));
      continue;
    }
    keys.set(key, { line: lineNo, value: parseScalar(rawValue) });
  }

  result.raw = lines.slice(1, closeIndex).join('\n');
  result.data = Object.fromEntries([...keys.entries()].map(([k, v]) => [k, v.value]));
  result.locations = Object.fromEntries([...keys.entries()].map(([k, v]) => [k, v.line]));

  const title = result.data.title;
  if (typeof title !== 'string' || title.trim() === '' || !SIMPLE_KEY_RE.test('title')) {
    // Empty or absent title is a validation error for documents with frontmatter.
  }
  if (typeof title !== 'string' || title.trim() === '') {
    result.findings.push(finding('FRONTMATTER_MISSING_TITLE', 'Frontmatter must declare a non-empty "title"', { line: 2 }));
  }
  result.findings.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return result;
}

/** Decode a subset of YAML scalar values: quoted strings, booleans, numbers, inline arrays. */
function parseScalar(raw) {
  const value = raw.trim();
  if (value === '') return '';
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    const quote = value[0];
    const inner = value.slice(1, -1);
    return quote === '"' ? inner.replace(/\\(["\\nrt])/g, (_m, c) => ({ n: '\n', r: '\r', t: '\t' }[c] ?? c)) : inner.replace(/''/g, "'");
  }
  if (value.startsWith('[') && value.endsWith(']')) {
    const items = value.slice(1, -1).split(',').map((item) => parseScalar(item.trim())).filter((item) => item !== '');
    return items;
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null' || value === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  return value.replace(/\s+#\s.*$/, '').trim();
}
