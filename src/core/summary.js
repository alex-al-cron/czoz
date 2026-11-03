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
