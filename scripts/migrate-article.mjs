#!/usr/bin/env node
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditArticle, MANIFEST_VERSION, normalizeArticle } from '../src/audit.js';
import { loadManifest, validateManifestSchema } from '../src/content.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content');
const articlesDir = path.join(contentDir, 'articles');
const sourceName = '2026精品观察：博彩业-知乎城事.md';
const sourcePath = path.join(root, sourceName);
const targetRel = `articles/${sourceName}`;
const args = new Set(process.argv.slice(2));
const removeSource = args.has('--remove-source');

async function main() {
  await mkdir(articlesDir, { recursive: true });
  let raw;
  let existedAtSource = true;
  try {
    raw = await readFile(sourcePath);
  } catch {
    existedAtSource = false;
    raw = await readFile(path.join(contentDir, targetRel));
  }

  const normalized = normalizeArticle(raw.toString('utf8'));
  const targetPath = path.join(contentDir, targetRel);
  await writeFile(targetPath, normalized, 'utf8');

  const report = auditArticle(normalized, sourceName.replace(/\.md$/, ''));
  const entry = {
    id: 'zhihu-city-2026-gambling-industry',
    path: targetRel,
    title: report.title,
    encoding: 'utf-8',
    lineEnding: 'LF',
    bytes: Buffer.byteLength(normalized, 'utf8'),
    lines: report.stats.lines,
    sha256: report.sha256,
    stats: report.stats,
    audit: {
      headingHierarchyValid: report.headingHierarchy.valid,
      findingCodes: [...new Set(report.findings.map((f) => f.code))],
      note: 'Original spam/gambling link payload and AI digest text are preserved verbatim except for BOM removal, CRLF->LF normalization, and repair of the malformed <strong><h1> heading.',
    },
  };

  let manifest;
  try {
    manifest = await loadManifest(contentDir);
  } catch (error) {
    if (error.code !== 'MANIFEST_NOT_FOUND') throw error;
    manifest = { version: MANIFEST_VERSION, articles: [] };
  }
  const schema = validateManifestSchema(manifest);
  if (!schema.valid) {
    throw new Error(`Existing manifest is invalid: ${JSON.stringify(schema.errors)}`);
  }
  const index = manifest.articles.findIndex((a) => a.id === entry.id);
  if (index >= 0) manifest.articles[index] = entry;
  else manifest.articles.push(entry);
  manifest.articles.sort((a, b) => a.id.localeCompare(b.id));

  await writeFile(path.join(contentDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  if (existedAtSource && removeSource) {
    await unlink(sourcePath);
  }
  console.log(JSON.stringify({
    migrated: targetRel,
    sourceRemoved: existedAtSource && removeSource,
    bytes: entry.bytes,
    lines: entry.lines,
    findings: entry.audit.findingCodes,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
