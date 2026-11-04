import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ContentError } from '../../errors/index.js';
import { normalizeMarkdown } from '../normalizer/index.js';
import { summarizeArticle, summarizeContent } from '../summary.js';
import { validateMarkdown } from '../validator/index.js';

export { normalizeMarkdown } from '../normalizer/index.js';
export { extractExcerpt, summarizeArticle, summarizeContent } from '../summary.js';

/** Extract H1/H2/H3 headings from normalized text for the generated index. */
export function buildToc(text, { maxDepth = 3 } = {}) {
  const lines = text.split('\n');
  const toc = [];
  let fence = null;
  for (let i = 0; i < lines.length; i += 1) {
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(lines[i]);
    if (fenceMatch) {
      if (!fence) fence = { char: fenceMatch[1][0], len: fenceMatch[1].length };
      else if (fenceMatch[1][0] === fence.char && fenceMatch[1].length >= fence.len) fence = null;
      continue;
    }
    if (fence) continue;
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(lines[i]);
    if (match && match[1].length <= maxDepth) {
      const title = match[2].trim();
      toc.push({
        level: match[1].length,
        title,
        anchor: slugifyTitle(title, toc),
      });
    }
  }
  return toc;
}

