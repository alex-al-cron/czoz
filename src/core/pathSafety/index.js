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
