#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent } from '../src/content.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content');
const args = new Set(process.argv.slice(2));
const strict = args.has('--strict');
const human = args.has('--human');

async function main() {
  const { manifest, articles } = await loadContent(contentDir);
  const report = {
    version: manifest.version,
    articleCount: articles.length,
    articles: articles.map(({ entry, audit }) => ({
      id: entry.id,
      path: entry.path,
      title: audit.title,
      checksumOk: true,
      encoding: audit.encoding,
      stats: audit.stats,
      findings: audit.findings,
    })),
  };

  if (human) {
    console.log(`Articles: ${report.articleCount}`);
    for (const a of report.articles) {
      console.log(`- ${a.id} (${a.path}): ${a.stats.lines} lines, ${a.stats.headings} headings, ${a.stats.bareUrls} URLs, ${a.findings.length} findings`);
      for (const f of a.findings) console.log(`    [${f.severity}] ${f.code}: ${f.message}`);
    }
  } else {
    console.log(JSON.stringify(report, null, 2));
  }

  const errors = report.articles.flatMap((a) => a.findings.filter((f) => f.severity === 'error').map((f) => `${a.id}: ${f.code}`));
  if (strict && errors.length > 0) {
    console.error(`Strict audit failed: ${errors.join(', ')}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
