/**
 * Filesystem helpers with strict UTF-8 checks, byte-size limits,
 * and crash-safe atomic writes via temp-file + fsync + rename.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { ContentError } from '../../errors/index.js';

const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]/;
const TRANSIENT_RENAME_ERRORS = new Set(['EPERM', 'EACCES', 'EBUSY', 'EAGAIN']);

function fail(code, message, details = {}) {
  throw new ContentError(code, message, details);
}

/** Assert that a Buffer contains well-formed UTF-8 bytes. */
export function assertUtf8Buffer(buffer, { filePath = '<buffer>' } = {}) {
  if (!Buffer.isBuffer(buffer)) {
    fail('INVALID_INPUT', 'assertUtf8Buffer expects a Buffer');
  }
  try {
    new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer);
  } catch (error) {
    fail('INVALID_UTF8', `Invalid UTF-8 encoding in ${filePath}`, { filePath, cause: error.message });
  }
  return buffer;
}

/** Assert that a string can be encoded as well-formed UTF-8 (no lone surrogates). */
export function assertUtf8String(text, { field = 'content' } = {}) {
  if (typeof text !== 'string') {
    fail('INVALID_INPUT', `${field} must be a string`);
  }
  if (LONE_SURROGATE_RE.test(text)) {
    fail('INVALID_UTF8', `${field} contains unpaired UTF-16 surrogates`, { field });
  }
  return text;
}

/**
 * Read a file as bytes while enforcing an upper size limit.
 * The allocated buffer never exceeds `maxBytes + 1` even if the file grows mid-read.
 */
