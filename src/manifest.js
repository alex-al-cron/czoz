import { MANIFEST_VERSION, detectEncoding } from './audit.js';
import { resolveConfigInput, validateConfigObject } from './config.js';
import { ContentError } from './errors/index.js';
import { normalizeRelativePath } from './core/pathSafety/index.js';
import { readTextFileWithLimit } from './utils/fsSafe/index.js';

export { normalizeRelativePath };

const REQUIRED_ENTRY_FIELDS = ['id', 'path', 'title', 'encoding', 'sha256'];
const SHA256_RE = /^[a-f0-9]{64}$/i;
const OPTIONAL_NUMERIC_FIELDS = ['bytes', 'lines'];

/** Validate manifest schema and entry integrity without touching the filesystem. */
export function validateManifestSchema(manifest, config = {}) {
  const errors = [];
  const rules = config.pathRules || {};
  const limits = config.limits || {};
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
  const maxArticles = limits.maxArticles;
  if (Number.isInteger(maxArticles) && manifest.articles.length > maxArticles) {
    errors.push({
      code: 'MANIFEST_TOO_LARGE',
      message: `Manifest declares ${manifest.articles.length} articles, exceeding the ${maxArticles}-article limit`,
    });
  }
  const idFirstIndex = new Map();
  const paths = new Set();
  const maxBytes = limits.maxFileBytes;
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
    if (typeof entry.id === 'string' && entry.id.length > 0) {
      const positions = idFirstIndex.get(entry.id) || [];
      positions.push(index);
      idFirstIndex.set(entry.id, positions);
    }
    for (const field of OPTIONAL_NUMERIC_FIELDS) {
      if (entry[field] === undefined) continue;
      if (!Number.isSafeInteger(entry[field]) || entry[field] < 0) {
        errors.push({ code: 'INVALID_ENTRY', message: `${prefix}.${field} must be a non-negative integer` });
      } else if (field === 'bytes' && Number.isInteger(maxBytes) && entry[field] > maxBytes) {
        errors.push({
          code: 'FILE_TOO_LARGE',
          message: `${prefix}.bytes (${entry[field]}) exceeds limits.maxFileBytes (${maxBytes})`,
        });
      }
    }
    if (typeof entry.sha256 === 'string' && entry.sha256.length > 0 && !SHA256_RE.test(entry.sha256)) {
      errors.push({ code: 'INVALID_CHECKSUM', message: `${prefix}.sha256 must be a 64-character hex digest` });
    }
    if (typeof entry.path === 'string') {
      try {
        const clean = normalizeRelativePath(entry.path, {
          ...rules,
          maxDepth: rules.maxDepth ?? limits.maxPathDepth,
        });
        if (paths.has(clean)) errors.push({ code: 'DUPLICATE_PATH', message: `${prefix}.path "${clean}" is duplicated` });
        paths.add(clean);
      } catch (error) {
        const code = ['INVALID_EXTENSION', 'INVALID_PATH', 'PATH_DEPTH_EXCEEDED'].includes(error.code)
          ? error.code
          : 'UNSAFE_PATH';
        errors.push({ code, message: `${prefix}.path: ${error.message}` });
      }
    }
  });
  // Report duplicate identifiers after per-field errors to keep diagnostics predictable.
  for (const [id, indexes] of idFirstIndex) {
    if (indexes.length > 1) {
      errors.push({ code: 'DUPLICATE_ID', message: `Article id "${id}" is duplicated at ${indexes.join(', ')}` });
    }
  }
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
  if (!encoding.utf8Valid) {
    throw new ContentError('INVALID_UTF8', `Manifest at ${filePath} is not valid UTF-8`, { filePath });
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

/** Read and parse manifest.json using the resolved config, checking size, UTF-8, and schema. */
export async function loadManifest(contentDir, options = {}) {
  const config = resolveConfigInput(contentDir, options);
  const manifestPath = config.paths.manifestPath;
  const raw = await readTextFileWithLimit(manifestPath, {
    maxBytes: config.limits?.maxManifestBytes ?? config.limits?.maxFileBytes ?? 1048576,
    ioCode: 'MANIFEST_NOT_FOUND',
  });
  return parseManifest(raw, { config, filePath: manifestPath });
}
