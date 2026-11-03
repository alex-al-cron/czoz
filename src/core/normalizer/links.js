import { ContentError } from '../../errors/index.js';
import { detectCodeLines } from './blank.js';

const DEFAULT_ALLOWED_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:']);
const SCHEME_RE = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const INLINE_LINK_RE = /(!?)\[([^\]\n]*)\]\(([^)\n]*)\)/g;
const DANGLING_LINK_RE = /(!?)\[[^\]\n]*\]\(\s*\)/g;

/**
 * Normalize inline Markdown link and image syntax outside code fences:
 * trim labels/destinations, unwrap `<...>` destinations, encode spaces, and
 * optionally neutralize links with disallowed URL schemes.
 */
export function normalizeLinks(text, options = {}) {
  const {
    allowedSchemes = DEFAULT_ALLOWED_SCHEMES,
    unsafeLinkPolicy = 'keep',
  } = options;
  if (typeof text !== 'string') {
    throw new ContentError('INVALID_INPUT', 'normalizeLinks expects a string');
  }
  if (!['keep', 'neutralize'].includes(unsafeLinkPolicy)) {
    throw new ContentError('INVALID_INPUT', 'unsafeLinkPolicy must be "keep" or "neutralize"');
  }
  const schemes = allowedSchemes instanceof Set
    ? allowedSchemes
    : new Set(Array.isArray(allowedSchemes) ? allowedSchemes.map((s) => String(s).toLowerCase()) : DEFAULT_ALLOWED_SCHEMES);

  const lines = text.split('\n');
  const codeLines = detectCodeLines(lines);
  const stats = { links: 0, images: 0, neutralized: 0 };
  let changes = 0;

  const isSafeTarget = (target) => {
    if (target === '' || target.startsWith('#') || target.startsWith('//')) return target.startsWith('#');
    if (SCHEME_RE.test(target)) {
      const scheme = target.slice(0, target.indexOf(':') + 1).toLowerCase();
      return schemes.has(scheme);
    }
    return !/\\|[\u0000-\u001f]/.test(target) && !target.split('/').includes('..');
  };

  const out = lines.map((line, lineIndex) => {
    if (codeLines[lineIndex]) return line;
    let next = line.replace(INLINE_LINK_RE, (match, bang, rawLabel, rawTarget) => {
      const isImage = bang === '!';
      const label = rawLabel.trim();
      let target = rawTarget.trim();
      stats[isImage ? 'images' : 'links'] += 1;
      if (target.startsWith('<') && target.endsWith('>') && !/\s/.test(target.slice(1, -1))) {
        target = target.slice(1, -1);
      }
      target = target.replace(/\s+/g, '%20');
      if (unsafeLinkPolicy === 'neutralize' && !isSafeTarget(target)) {
        stats.neutralized += 1;
        changes += 1;
        return isImage ? label : `[${label}](#)`;
      }
      const rebuilt = `${bang}[${label}](${target})`;
      if (rebuilt !== match) changes += 1;
      return rebuilt;
    });
    if (unsafeLinkPolicy === 'neutralize') {
      next = next.replace(DANGLING_LINK_RE, (_m, bang, labelText) => {
        changes += 1;
        stats.neutralized += 1;
        return bang ? labelText.trim() : `[${labelText.trim()}](#)`;
      });
    }
    return next;
  });

  return { text: out.join('\n'), changes, stats };
}
