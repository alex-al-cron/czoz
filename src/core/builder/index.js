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

function slugifyTitle(title, existing) {
  const base = String(title)
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '-') || 'section';
  const count = existing.filter((item) => item.anchor === base || item.anchor.startsWith(`${base}-`)).length;
  return count === 0 ? base : `${base}-${count}`;
}

/** Generate a Markdown index linking every article's normalized output. */
export function renderIndex(summaries, { title = '内容索引' } = {}) {
  const lines = [`# ${title}`, '', `共 ${summaries.length} 篇文章。`, ''];
  for (const item of summaries) {
    lines.push(`## [${item.title}](${item.outputPath})`, '');
    if (item.excerpt) lines.push(item.excerpt, '');
    if (item.toc && item.toc.length > 0) {
      for (const entry of item.toc) {
        lines.push(`${'  '.repeat(entry.level - 1)}- [${entry.title}](${item.outputPath}#${entry.anchor})`);
      }
      lines.push('');
    }
    lines.push(`- 行数：${item.lines}｜错误：${item.errorCount}｜警告：${item.warningCount}`, '');
  }
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

/** Generate a Markdown directory with per-article sections and tables of contents. */
export function renderDirectory(summaries, { title = '内容目录' } = {}) {
  const lines = [`# ${title}`, '', '| 标题 | 路径 | 行数 | 错误 | 警告 |', '| --- | --- | --- | --- | --- |'];
  for (const item of summaries) {
    lines.push(`| [${item.title}](${item.outputPath}) | \`${item.outputPath}\` | ${item.lines} | ${item.errorCount} | ${item.warningCount} |`);
  }
  lines.push('');
  for (const item of summaries) {
    lines.push(`## ${item.title}`, '');
    lines.push(`来源：\`${item.path}\`，摘要：${item.excerpt || '（无）'}`, '');
    if (item.toc && item.toc.length > 0) {
      lines.push('### 目录', '');
      for (const entry of item.toc) {
        lines.push(`${'  '.repeat(Math.max(0, entry.level - 1))}- [${entry.title}](${item.outputPath}#${entry.anchor})`);
      }
      lines.push('');
    }
  }
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

/** Generate a Markdown summary report including validation findings. */
export function renderSummaryReport(summary, { title = '构建摘要' } = {}) {
  const lines = [
    `# ${title}`,
    '',
    `- 生成时间：${summary.generatedAt}`,
    `- 文章数量：${summary.articleCount}`,
    `- 错误总数：${summary.totalErrors}`,
    `- 警告总数：${summary.totalWarnings}`,
    '',
    '| ID | 标题 | 输出路径 | 行数 | 错误 | 警告 |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const item of summary.articles) {
    lines.push(`| ${item.id} | ${item.title} | \`${item.outputPath}\` | ${item.lines} | ${item.errorCount} | ${item.warningCount} |`);
  }
  lines.push('');
  return lines.join('\n');
}

/**
 * Build normalized Markdown artifacts, directory, index, and summary from loaded articles.
 *
 * options:
 *   - outDir: output directory (default: <projectRoot>/dist)
 *   - dryRun: compute outputs without writing files
 *   - rules / normalizerOptions: passed to normalizeMarkdown
 *   - generatedAt: fixed ISO timestamp for deterministic builds
 *   - validation: options passed to validateMarkdown for output sanity checks
 */
