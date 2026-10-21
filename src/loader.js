import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { auditArticle, computeSha256, detectEncoding, normalizeArticle } from './audit.js';
import { resolveConfigInput } from './config.js';
import { ContentError } from './errors.js';
import { loadManifest, normalizeRelativePath } from './manifest.js';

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
