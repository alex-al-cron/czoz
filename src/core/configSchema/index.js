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

function rangeError(field, value) {
  const [min, max] = NUMERIC_BOUNDS[field];
  return {
    code: 'CONFIG_OUT_OF_RANGE',
    message: `${field} must be an integer between ${min} and ${max}, got ${value}`,
  };
}

function checkBoundedInteger(errors, field, value) {
  const [min, max] = NUMERIC_BOUNDS[field];
  if (!Number.isInteger(value) || value < min || value > max) {
    errors.push(rangeError(field, value));
  }
}

function checkRelativeDirectory(errors, field, value, { allowAbsolute = false } = {}) {
  if (typeof value !== 'string' || value.trim() === '') {
    errors.push({ code: 'CONFIG_INVALID', message: `${field} must be a non-empty string` });
    return;
  }
  if (CONTROL_CHARS_RE.test(value)) {
    errors.push({ code: 'UNSAFE_PATH', message: `${field} contains control characters` });
    return;
  }
  if (!allowAbsolute && path.isAbsolute(value)) {
    errors.push({ code: 'UNSAFE_PATH', message: `${field} must be a relative path` });
    return;
  }
  const normalized = value.replace(/\\/g, '/');
  if (normalized.split('/').includes('..')) {
    errors.push({ code: 'UNSAFE_PATH', message: `${field} must not contain ".." segments` });
  }
}

/** Validate a plain configuration object, returning a list of structured errors. */
export function validateConfigObject(config, { allowRootKeys = true } = {}) {
  const errors = [];
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return [{ code: 'CONFIG_INVALID', message: 'Configuration must be an object' }];
  }
  const allowed = new Set([
    'contentDir', 'manifestFile', 'articlesDir', 'encoding', 'lineEnding',
    'manifestVersion', 'pathRules', 'loading', 'limits', 'write',
    ...(allowRootKeys ? ['configFile', 'cwd'] : []),
  ]);
  for (const key of Object.keys(config)) {
    if (!allowed.has(key)) {
      errors.push({ code: 'UNKNOWN_CONFIG_KEY', message: `Unknown configuration key "${key}"` });
    }
  }
  if (config.contentDir !== undefined) {
    checkRelativeDirectory(errors, 'contentDir', config.contentDir, { allowAbsolute: true });
  }
  if (config.manifestFile !== undefined) {
    checkRelativeDirectory(errors, 'manifestFile', config.manifestFile);
  }
  if (config.articlesDir !== undefined) {
    checkRelativeDirectory(errors, 'articlesDir', config.articlesDir, { allowAbsolute: true });
  }
  if (config.cwd !== undefined && (typeof config.cwd !== 'string' || config.cwd.trim() === '')) {
    errors.push({ code: 'CONFIG_INVALID', message: 'cwd must be a non-empty string' });
  }
  if (config.encoding !== undefined && !SUPPORTED_ENCODINGS.has(String(config.encoding).toLowerCase())) {
    errors.push({ code: 'UNSUPPORTED_ENCODING', message: `Unsupported encoding: ${config.encoding}` });
  }
  if (config.lineEnding !== undefined && !SUPPORTED_LINE_ENDINGS.has(config.lineEnding)) {
    errors.push({ code: 'UNSUPPORTED_LINE_ENDING', message: `Unsupported lineEnding: ${config.lineEnding}` });
  }
  if (config.manifestVersion !== undefined && config.manifestVersion !== MANIFEST_VERSION) {
    errors.push({ code: 'UNSUPPORTED_VERSION', message: `Expected manifestVersion ${MANIFEST_VERSION}, got ${config.manifestVersion}` });
  }
  for (const section of CONFIG_SECTIONS) {
    if (config[section] === undefined) continue;
    const value = config[section];
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      errors.push({ code: 'CONFIG_INVALID', message: `${section} must be an object` });
      continue;
    }
    for (const [key, flag] of Object.entries(value)) {
      const field = `${section}.${key}`;
      if (!ALLOWED_SECTION_KEYS[section].has(key)) {
        errors.push({ code: 'UNKNOWN_CONFIG_KEY', message: `Unknown configuration key "${field}"` });
        continue;
      }
      if (NUMERIC_BOUNDS[field]) {
        checkBoundedInteger(errors, field, flag);
        continue;
      }
      if (section === 'pathRules' && key === 'requireExtension') {
        if (typeof flag !== 'boolean' && (typeof flag !== 'string' || !/^\.[a-z0-9]+$/i.test(flag))) {
          errors.push({ code: 'CONFIG_INVALID', message: 'pathRules.requireExtension must be a string or boolean' });
        }
        continue;
      }
      if (typeof flag !== 'boolean') {
        errors.push({ code: 'CONFIG_INVALID', message: `${field} must be a boolean` });
      }
    }
  }
  // Cross-field consistency: manifest size limit should never exceed the general file size limit.
  const maxFileBytes = config.limits?.maxFileBytes;
  const maxManifestBytes = config.limits?.maxManifestBytes;
  if (Number.isInteger(maxFileBytes) && Number.isInteger(maxManifestBytes) && maxManifestBytes > maxFileBytes) {
    errors.push({
      code: 'CONFIG_OUT_OF_RANGE',
      message: 'limits.maxManifestBytes must not exceed limits.maxFileBytes',
    });
  }
  return errors;
}

/** Validate pathRules against the config schema and return normalized rules. */
export function normalizePathRules(rules = {}) {
  const errors = validateConfigObject({ pathRules: rules }, { allowRootKeys: false });
  if (errors.length > 0) {
    throw new Error(errors.map((e) => e.message).join('; '));
  }
  return {
    allowBackslashes: rules.allowBackslashes ?? false,
    allowDotSegments: rules.allowDotSegments ?? false,
    requireExtension: rules.requireExtension ?? '.md',
    maxDepth: rules.maxDepth ?? 16,
  };
}
