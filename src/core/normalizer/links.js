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
