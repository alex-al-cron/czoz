import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { MANIFEST_VERSION, detectEncoding } from './audit.js';
import { resolveConfigInput, validateConfigObject } from './config.js';
import { ContentError } from './errors.js';

const REQUIRED_ENTRY_FIELDS = ['id', 'path', 'title', 'encoding', 'sha256'];
const SHA256_RE = /^[a-f0-9]{64}$/i;

/** Normalize a manifest-declared relative path and reject unsafe segments. */
export function normalizeRelativePath(relativePath, rules = {}) {
  const {
    allowBackslashes = false,
    allowDotSegments = false,
    requireExtension = '.md',
  } = rules;
  if (typeof relativePath !== 'string' || relativePath.trim() === '') {
    throw new ContentError('INVALID_PATH', 'Relative path must be a non-empty string');
  }
  if (relativePath.includes('\0')) {
    throw new ContentError('UNSAFE_PATH', `Relative path contains a NUL byte: ${relativePath}`);
  }
  if (path.isAbsolute(relativePath) || /^[A-Za-z]:/.test(relativePath)) {
    throw new ContentError('UNSAFE_PATH', `Relative path must not be absolute: ${relativePath}`);
  }
  if (!allowBackslashes && relativePath.includes('\\')) {
    throw new ContentError('UNSAFE_PATH', `Relative path must use POSIX separators: ${relativePath}`);
  }
  const segments = relativePath.replace(/\\/g, '/').split('/').filter((s) => s !== '.');
  if (!allowDotSegments && segments.some((s) => s === '..')) {
    throw new ContentError('UNSAFE_PATH', `Relative path contains dot segments: ${relativePath}`);
  }
  if (segments.some((s) => s === '')) {
    throw new ContentError('INVALID_PATH', `Relative path contains an empty segment: ${relativePath}`);
  }
  const ext = typeof requireExtension === 'string' ? requireExtension : (requireExtension ? '.md' : null);
  if (ext && !segments[segments.length - 1].toLowerCase().endsWith(ext.toLowerCase())) {
    throw new ContentError('INVALID_EXTENSION', `Relative path must end with ${ext}: ${relativePath}`);
  }
  return segments.join('/');
}
