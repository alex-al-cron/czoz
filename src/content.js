import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ContentError, MANIFEST_VERSION, auditArticle, computeSha256 } from './audit.js';

/** Validate manifest schema and entry integrity without touching the filesystem. */
export function validateManifestSchema(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { valid: false, errors: [{ code: 'INVALID_MANIFEST', message: 'Manifest must be an object' }] };
  }
  if (manifest.version !== MANIFEST_VERSION) {
    errors.push({ code: 'UNSUPPORTED_VERSION', message: `Expected version ${MANIFEST_VERSION}, got ${manifest.version}` });
  }
  if (!Array.isArray(manifest.articles)) {
    errors.push({ code: 'MISSING_ARTICLES', message: 'Manifest.articles must be an array' });
    return { valid: false, errors };
  }
  const ids = new Set();
  manifest.articles.forEach((entry, index) => {
    const prefix = `articles[${index}]`;
    if (!entry || typeof entry !== 'object') {
      errors.push({ code: 'INVALID_ENTRY', message: `${prefix} must be an object` });
      return;
    }
    for (const field of ['id', 'path', 'title', 'encoding', 'sha256']) {
      if (typeof entry[field] !== 'string' || entry[field].length === 0) {
        errors.push({ code: 'MISSING_FIELD', message: `${prefix}.${field} is required` });
      }
    }
    if (typeof entry.id === 'string') {
      if (ids.has(entry.id)) errors.push({ code: 'DUPLICATE_ID', message: `${prefix}.id "${entry.id}" is duplicated` });
      ids.add(entry.id);
    }
    if (typeof entry.path === 'string') {
      if (path.isAbsolute(entry.path) || entry.path.split(/[\\/]/).includes('..')) {
        errors.push({ code: 'UNSAFE_PATH', message: `${prefix}.path must be a relative path inside the content root` });
      }
      if (!entry.path.toLowerCase().endsWith('.md')) {
        errors.push({ code: 'INVALID_EXTENSION', message: `${prefix}.path must reference a .md file` });
      }
    }
  });
  return { valid: errors.length === 0, errors };
}

/** Read and parse manifest.json, checking schema. */
export async function loadManifest(contentDir) {
  const manifestPath = path.join(contentDir, 'manifest.json');
  let raw;
  try {
    raw = await readFile(manifestPath, 'utf8');
  } catch (error) {
    throw new ContentError('MANIFEST_NOT_FOUND', `Cannot read manifest at ${manifestPath}`, { cause: error.message });
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new ContentError('MANIFEST_INVALID_JSON', `Invalid JSON in ${manifestPath}`, { cause: error.message });
  }
  const schema = validateManifestSchema(parsed);
  if (!schema.valid) {
    throw new ContentError('MANIFEST_INVALID_SCHEMA', 'Manifest failed schema validation', { errors: schema.errors });
  }
  return parsed;
}

/** Resolve a manifest entry path safely inside contentDir. */
export function resolveArticlePath(contentDir, relativePath) {
  const root = path.resolve(contentDir);
  const resolved = path.resolve(root, relativePath);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new ContentError('UNSAFE_PATH', `Article path escapes content root: ${relativePath}`);
  }
  return resolved;
}

/** Load an article and verify its checksum against the manifest. */
export async function loadArticle(contentDir, entry) {
  const filePath = resolveArticlePath(contentDir, entry.path);
  let text;
  try {
    text = await readFile(filePath, 'utf8');
  } catch (error) {
    throw new ContentError('ARTICLE_NOT_FOUND', `Cannot read article at ${filePath}`, {
      id: entry.id,
      cause: error.message,
    });
  }
  const actual = computeSha256(text);
  if (entry.sha256 && actual !== entry.sha256) {
    throw new ContentError('CHECKSUM_MISMATCH', `Checksum mismatch for article "${entry.id}"`, {
      expected: entry.sha256,
      actual,
    });
  }
  return { text, filePath, audit: auditArticle(text, entry.title) };
}

/** Load the manifest and all registered articles, verifying each one. */
export async function loadContent(contentDir) {
  const manifest = await loadManifest(contentDir);
  const articles = [];
  for (const entry of manifest.articles) {
    articles.push({ entry, ...(await loadArticle(contentDir, entry)) });
  }
  return { manifest, articles };
}
