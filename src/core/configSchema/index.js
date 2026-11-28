/**
 * Configuration schema, field bounds, and validation rules.
 * Shared by config loading, manifest configs, and CLI options.
 */
import path from 'node:path';
import { MANIFEST_VERSION } from '../../config.js';

export const CONFIG_SECTIONS = new Set(['pathRules', 'loading', 'limits', 'write']);
const SUPPORTED_ENCODINGS = new Set(['utf-8', 'utf8']);
const SUPPORTED_LINE_ENDINGS = new Set(['LF', 'CRLF', 'none']);

/** Inclusive [min, max] bounds for numeric configuration fields. */
export const NUMERIC_BOUNDS = Object.freeze({
  'limits.maxFileBytes': Object.freeze([1, 1024 * 1024 * 1024]),
  'limits.maxManifestBytes': Object.freeze([1, 128 * 1024 * 1024]),
  'limits.maxPathDepth': Object.freeze([1, 64]),
  'limits.maxArticles': Object.freeze([1, 100000]),
  'pathRules.maxDepth': Object.freeze([1, 64]),
  'write.retries': Object.freeze([0, 10]),
});

const ALLOWED_SECTION_KEYS = Object.freeze({
  pathRules: new Set(['allowBackslashes', 'allowDotSegments', 'requireExtension', 'maxDepth']),
  loading: new Set(['verifyChecksum', 'normalizeLineEndings', 'strict']),
  limits: new Set(Object.keys(NUMERIC_BOUNDS).filter((k) => k.startsWith('limits.')).map((k) => k.slice(7))),
  write: new Set(['atomic', 'retries']),
});

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;

