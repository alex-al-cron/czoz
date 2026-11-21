import { MANIFEST_VERSION, detectEncoding } from './audit.js';
import { resolveConfigInput, validateConfigObject } from './config.js';
import { ContentError } from './errors/index.js';
import { normalizeRelativePath } from './core/pathSafety/index.js';
import { readTextFileWithLimit } from './utils/fsSafe/index.js';

export { normalizeRelativePath };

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

/** Validate manifest schema and entry integrity without touching the filesystem. */
export function validateManifestSchema(manifest, config = {}) {
  const errors = [];
  const expectedVersion = config.manifestVersion ?? MANIFEST_VERSION;
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { valid: false, errors: [{ code: 'INVALID_MANIFEST', message: 'Manifest must be an object' }] };
  }
  if (manifest.version !== expectedVersion) {
    errors.push({ code: 'UNSUPPORTED_VERSION', message: `Expected version ${expectedVersion}, got ${manifest.version}` });
  }
  if (manifest.config !== undefined) {
    for (const error of validateConfigObject(manifest.config, { allowRootKeys: false })) {
      errors.push({ code: error.code, message: `manifest.config: ${error.message}` });
    }
  }
  if (!Array.isArray(manifest.articles)) {
    errors.push({ code: 'MISSING_ARTICLES', message: 'Manifest.articles must be an array' });
    return { valid: false, errors };
  }
  const rules = config.pathRules || {};
  const ids = new Set();
  manifest.articles.forEach((entry, index) => {
    const prefix = `articles[${index}]`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push({ code: 'INVALID_ENTRY', message: `${prefix} must be an object` });
      return;
    }
    for (const field of REQUIRED_ENTRY_FIELDS) {
      if (typeof entry[field] !== 'string' || entry[field].length === 0) {
        errors.push({ code: 'MISSING_FIELD', message: `${prefix}.${field} is required` });
      }
    }
    if (typeof entry.id === 'string') {
      if (ids.has(entry.id)) errors.push({ code: 'DUPLICATE_ID', message: `${prefix}.id "${entry.id}" is duplicated` });
      ids.add(entry.id);
    }
    if (typeof entry.sha256 === 'string' && entry.sha256.length > 0 && !SHA256_RE.test(entry.sha256)) {
      errors.push({ code: 'INVALID_CHECKSUM', message: `${prefix}.sha256 must be a 64-character hex digest` });
    }
    if (typeof entry.path === 'string') {
      try {
        normalizeRelativePath(entry.path, rules);
      } catch (error) {
        const code = error.code === 'INVALID_EXTENSION' || error.code === 'INVALID_PATH' ? error.code : 'UNSAFE_PATH';
        errors.push({ code, message: `${prefix}.path: ${error.message}` });
      }
    }
  });
  return { valid: errors.length === 0, errors };
}

/** Parse a manifest JSON string, validating UTF-8, JSON syntax, and schema. */
export function parseManifest(raw, { config = {}, filePath = 'manifest.json' } = {}) {
  if (typeof raw !== 'string') {
    throw new ContentError('MANIFEST_INVALID_JSON', `Manifest at ${filePath} must be UTF-8 text`, { filePath });
  }
  const encoding = detectEncoding(Buffer.from(raw, 'utf8'));
  if (encoding.hasBom) {
    throw new ContentError('MANIFEST_INVALID_JSON', `Manifest at ${filePath} must not start with a UTF-8 BOM`, { filePath });
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new ContentError('MANIFEST_INVALID_JSON', `Invalid JSON in ${filePath}`, { filePath, cause: error.message });
  }
  const schema = validateManifestSchema(parsed, config);
  if (!schema.valid) {
    throw new ContentError('MANIFEST_INVALID_SCHEMA', `Manifest at ${filePath} failed schema validation`, {
      filePath,
      errors: schema.errors,
    });
  }
  return parsed;
}

/** Read and parse manifest.json using the resolved config, checking schema. */
export async function loadManifest(contentDir, options = {}) {
  const config = resolveConfigInput(contentDir, options);
  const manifestPath = config.paths.manifestPath;
  let raw;
  try {
    raw = await readFile(manifestPath, 'utf8');
  } catch (error) {
    throw new ContentError('MANIFEST_NOT_FOUND', `Cannot read manifest at ${manifestPath}`, {
      filePath: manifestPath,
      cause: error.message,
    });
  }
  return parseManifest(raw, { config, filePath: manifestPath });
}
