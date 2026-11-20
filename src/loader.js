import { auditArticle, computeSha256, detectEncoding, normalizeArticle } from './audit.js';
import { resolveConfigInput } from './config.js';
import { ContentError } from './errors/index.js';
import { resolveSafePath } from './core/pathSafety/index.js';
import { loadManifest } from './manifest.js';
import { assertUtf8Buffer, readFileWithLimit } from './utils/fsSafe/index.js';

/** Resolve a manifest entry path safely inside the content root. */
export function resolveArticlePath(contentDir, relativePath, options = {}) {
  const config = resolveConfigInput(contentDir, options);
  const clean = normalizeRelativePath(relativePath, config.pathRules);
  const root = path.resolve(config.paths.contentDir);
  const resolved = path.resolve(root, clean);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new ContentError('UNSAFE_PATH', `Article path escapes content root: ${relativePath}`, { relativePath });
  }
  return resolved;
}

/** Load an article, verify its checksum against the manifest, and audit it. */
export async function loadArticle(contentDir, entry, options = {}) {
  const config = resolveConfigInput(contentDir, options);
  if (!entry || typeof entry !== 'object' || typeof entry.path !== 'string') {
    throw new ContentError('INVALID_ENTRY', 'Article entry must be an object with a path');
  }
  const filePath = resolveArticlePath(config, entry.path);
  let raw;
  try {
    raw = await readFile(filePath);
  } catch (error) {
    throw new ContentError('ARTICLE_NOT_FOUND', `Cannot read article at ${filePath}`, {
      id: entry.id,
      filePath,
      cause: error.message,
    });
  }
  const detected = detectEncoding(raw);
  const text = raw.toString('utf8');
  const normalized = config.loading?.normalizeLineEndings === false ? text : normalizeArticle(text, { fixHeading: false });
  const actual = computeSha256(normalized);
  if (config.loading?.verifyChecksum !== false && entry.sha256 && actual !== entry.sha256) {
    throw new ContentError('CHECKSUM_MISMATCH', `Checksum mismatch for article "${entry.id}"`, {
      id: entry.id,
      expected: entry.sha256,
      actual,
    });
  }
  const audit = auditArticle(normalized, entry.title, { encoding: detected });
  return { text: normalized, raw, filePath, audit, detected, encoding: detected };
}

/** Load the manifest and all registered articles, verifying each one. */
export async function loadContent(contentDir, options = {}) {
  const config = resolveConfigInput(contentDir, options);
  const manifest = await loadManifest(config);
  const articles = [];
  for (const entry of manifest.articles) {
    articles.push({ entry, ...(await loadArticle(config, entry)) });
  }
  return { config, manifest, articles };
}
