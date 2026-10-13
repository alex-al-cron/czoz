import { createHash } from 'node:crypto';

export const MANIFEST_VERSION = 1;

export class ContentError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'ContentError';
    this.code = code;
    this.details = details;
  }
}

const BOM = '\uFEFF';
const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/gm;
const HTML_HEADING_RE = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
const MALFORMED_H1_RE = /<strong>\s*<h1>\s*([\s\S]*?)\s*<\/h1>\s*<\/strong>/gi;
const URL_RE = /https?:\/\/[^\s<>()[\]{}"'，。；：！？、】）]+/gu;
const IMAGE_RE = /!\[([^\]]*)\]\(([^)]+)\)/g;
const MD_LINK_RE = /(?<!!)\[([^\]]+)\]\(([^)]+)\)/g;
const PLACEHOLDER_RE = /\{[^{}\s]{1,32}\}/g;
const SPAM_TITLE_RE = /(https?:\/\/|[\u{1F300}-\u{1FAFF}\u2705\u2714]|惘|信誉平台)/u;
const SAFE_TITLE_RE = /^[\p{L}\p{N}\p{P}\s-]{1,120}$/u;

/** Inspect raw bytes for BOM, line endings, and valid UTF-8. */
export function detectEncoding(raw) {
  if (!Buffer.isBuffer(raw)) {
    throw new ContentError('INVALID_INPUT', 'detectEncoding expects a Buffer');
  }
  const hasBom = raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf;
  const binary = raw.toString('binary');
  const crlf = (binary.match(/\r\n/g) || []).length;
  const lf = (binary.match(/\n/g) || []).length;
  const loneCr = (binary.match(/\r(?!\n)/g) || []).length;
  const loneLf = lf - crlf;
  const text = raw.toString('utf8');
  const payload = hasBom ? raw.subarray(3) : raw;
  const utf8Valid = Buffer.compare(Buffer.from(text.replace(/^\uFEFF/, ''), 'utf8'), payload) === 0;

  let lineEnding = 'none';
  if (crlf > 0 && loneLf === 0 && loneCr === 0) lineEnding = 'CRLF';
  else if (loneLf > 0 && crlf === 0 && loneCr === 0) lineEnding = 'LF';
  else if (loneCr > 0 && crlf === 0 && loneLf === 0) lineEnding = 'CR';
  else if (crlf > 0 || loneCr > 0) lineEnding = 'mixed';

  return { hasBom, lineEnding, utf8Valid, crlf, lf };
}
