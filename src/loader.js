import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { auditArticle, computeSha256, detectEncoding, normalizeArticle } from './audit.js';
import { resolveConfigInput } from './config.js';
import { ContentError } from './errors.js';
import { loadManifest, normalizeRelativePath } from './manifest.js';

/** Resolve a manifest entry path safely inside the content root. */
