/**
 * Centralized relative-path safety and containment checks.
 * All filesystem entry points share these rules to prevent traversal,
 * absolute-path injection, NUL bytes, and excessively deep paths.
 */
import path from 'node:path';
import { PathSecurityError, ValidationError } from '../../errors/index.js';

export const DEFAULT_PATH_RULES = Object.freeze({
  allowBackslashes: false,
  allowDotSegments: false,
  requireExtension: '.md',
  maxDepth: 16,
});

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const WINDOWS_RESERVED_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function fail(code, message, details = {}) {
  const Ctor = code === 'INVALID_PATH' || code === 'INVALID_EXTENSION' ? ValidationError : PathSecurityError;
  throw new Ctor(code, message, details);
}

/** Normalize a manifest-declared relative path and reject unsafe segments. */
export function normalizeRelativePath(relativePath, rules = {}) {
  const {
    allowBackslashes = false,
    allowDotSegments = false,
    requireExtension = DEFAULT_PATH_RULES.requireExtension,
    maxDepth = DEFAULT_PATH_RULES.maxDepth,
  } = rules || {};
  if (typeof relativePath !== 'string' || relativePath.trim() === '') {
    fail('INVALID_PATH', 'Relative path must be a non-empty string', { relativePath });
  }
  if (relativePath.includes('\0')) {
    fail('UNSAFE_PATH', `Relative path contains a NUL byte: ${relativePath}`, { relativePath });
  }
  if (CONTROL_CHARS_RE.test(relativePath)) {
    fail('UNSAFE_PATH', `Relative path contains control characters: ${relativePath}`, { relativePath });
  }
  if (path.isAbsolute(relativePath) || /^[A-Za-z]:/.test(relativePath) || relativePath.startsWith('\\\\')) {
    fail('UNSAFE_PATH', `Relative path must not be absolute: ${relativePath}`, { relativePath });
  }
  if (!allowBackslashes && relativePath.includes('\\')) {
    fail('UNSAFE_PATH', `Relative path must use POSIX separators: ${relativePath}`, { relativePath });
  }
  const segments = relativePath.replace(/\\/g, '/').split('/').filter((s) => s !== '.');
  if (!allowDotSegments && segments.some((s) => s === '..')) {
    fail('UNSAFE_PATH', `Relative path contains dot segments: ${relativePath}`, { relativePath });
  }
  if (segments.some((s) => s === '')) {
    fail('INVALID_PATH', `Relative path contains an empty segment: ${relativePath}`, { relativePath });
  }
  if (Number.isInteger(maxDepth) && maxDepth > 0 && segments.length > maxDepth) {
    fail('PATH_DEPTH_EXCEEDED', `Relative path exceeds maximum depth of ${maxDepth}: ${relativePath}`, {
      relativePath,
      depth: segments.length,
      maxDepth,
    });
  }
  if (segments.some((s) => WINDOWS_RESERVED_RE.test(s.split('.')[0]))) {
    fail('UNSAFE_PATH', `Relative path uses a reserved device name: ${relativePath}`, { relativePath });
  }
  const ext = typeof requireExtension === 'string' ? requireExtension : (requireExtension ? '.md' : null);
  if (ext && !segments[segments.length - 1].toLowerCase().endsWith(ext.toLowerCase())) {
    fail('INVALID_EXTENSION', `Relative path must end with ${ext}: ${relativePath}`, { relativePath, expectedExtension: ext });
  }
  return segments.join('/');
}

/** True when `candidate` is strictly inside `root` (or equal when allowEqual is true). */
export function isPathWithinRoot(root, candidate, { allowEqual = false } = {}) {
  const base = path.resolve(root);
  const target = path.resolve(candidate);
  const rel = path.relative(base, target);
  if (rel === '') return allowEqual;
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** Assert containment of a resolved path inside `root`. */
export function assertPathWithinRoot(root, candidate, { allowEqual = false, label = 'Path' } = {}) {
  if (!isPathWithinRoot(root, candidate, { allowEqual })) {
    fail('UNSAFE_PATH', `${label} escapes its allowed root: ${candidate}`, { root: path.resolve(root), candidate });
  }
  return path.resolve(candidate);
}

/** Normalize a relative path and resolve it safely inside `root`. */
export function resolveSafePath(root, relativePath, rules = {}) {
  const clean = normalizeRelativePath(relativePath, rules);
  const base = path.resolve(root);
  const resolved = path.resolve(base, clean);
  return assertPathWithinRoot(base, resolved, { label: 'Relative path' });
}
