import { computeSha256 } from '../audit.js';
import { slugifyHeading } from './validator/markdown.js';

/** Extract a plain-text excerpt from Markdown, stripping markup and URLs. */
export function extractExcerpt(text, maxLength = 160) {
  if (typeof text !== 'string') return '';
  const plain = text
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/[^\s]+/gu, ' ')
    .replace(/[#>*_`~|\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

/** Build a compact summary for an article from its audit report and normalized text. */
export function summarizeArticle(entry, text, audit, options = {}) {
  const maxLength = options.excerptLength ?? 160;
  const title = (audit && audit.title) || entry.title || entry.id || 'untitled';
  const excerpt = extractExcerpt(text, maxLength);
  const findings = Array.isArray(audit?.findings) ? audit.findings : [];
  const errors = findings.filter((f) => f.severity === 'error');
  const warnings = findings.filter((f) => f.severity === 'warning');
  return {
    id: entry.id,
    title,
    path: entry.path,
    anchor: slugifyHeading(title),
    excerpt,
    words: text.trim() ? text.trim().split(/\s+/).length : 0,
    lines: text === '' ? 0 : text.split('\n').length,
    sha256: audit?.sha256 || computeSha256(text),
    errorCount: errors.length,
    warningCount: warnings.length,
    codes: [...new Set(findings.map((f) => f.code))].sort(),
  };
}

/** Aggregate article summaries into a repository-level summary. */
export function summarizeContent(articles, options = {}) {
  const summaries = articles.map((item) => {
    if (item && typeof item.errorCount === 'number' && typeof item.outputPath === 'string') {
      return item;
    }
    return summarizeArticle(item.entry || {}, item.text || '', item.audit, options);
  });
  return {
    generatedAt: options.generatedAt || new Date().toISOString(),
    articleCount: summaries.length,
    totalErrors: summaries.reduce((sum, s) => sum + s.errorCount, 0),
    totalWarnings: summaries.reduce((sum, s) => sum + s.warningCount, 0),
    articles: summaries,
  };
}
