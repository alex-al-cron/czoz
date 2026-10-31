import fs from 'node:fs';
import path from 'node:path';
import { getErrorMeta } from '../../errors/codes.js';
import { parseFrontmatter } from './frontmatter.js';
import {
  headingAnchors,
  validateEmptySections,
  validateHeadingHierarchy,
  validateLinks,
  validateMarkdownSyntax,
} from './markdown.js';

export { parseFrontmatter } from './frontmatter.js';
export {
  headingAnchors,
  slugifyHeading,
  validateEmptySections,
  validateHeadingHierarchy,
  validateLinks,
  validateMarkdownSyntax,
} from './markdown.js';

function makeFinding(code, message, extra = {}) {
  const meta = getErrorMeta(code);
  return { severity: meta.severity, code, category: meta.category, message, ...extra };
}

/** Resolve a relative link against the directory containing the current article. */
function defaultExists(baseDir, relativeTarget) {
  if (!baseDir) return true;
  const resolved = path.resolve(baseDir, relativeTarget);
  return fs.existsSync(resolved);
}

/**
 * Validate a Markdown document against all core rules.
 *
 * Options:
 *   - baseDir: directory used to resolve relative link targets (default: skip existence checks)
 *   - existsSync(baseDir, relativeTarget): custom target existence checker
 *   - allowedSchemes: optional Set of permitted URL schemes
 *   - allowEmptySections: ignore empty subsection checks
 *   - requireFrontmatter: treat missing frontmatter as an error
 */
export function validateMarkdown(text, options = {}) {
  if (typeof text !== 'string') {
    throw new TypeError('validateMarkdown expects a string');
  }
  const {
    baseDir = '',
    existsSync = defaultExists,
    allowedSchemes,
    allowEmptySections = false,
    requireFrontmatter = false,
  } = options;
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const findings = [];

  const frontmatter = parseFrontmatter(normalized);
  findings.push(...frontmatter.findings);
  if (requireFrontmatter && !frontmatter.hasFrontmatter) {
    findings.push(makeFinding('FRONTMATTER_MISSING_TITLE', 'Document requires frontmatter with a title', { line: 1 }));
  }

  const syntax = validateMarkdownSyntax(frontmatter.body, { bodyStartLine: frontmatter.bodyStartLine });
  findings.push(...syntax.findings);
  const hierarchy = validateHeadingHierarchy(syntax.headings, { bodyStartLine: frontmatter.bodyStartLine });
  findings.push(...hierarchy.findings);

  if (frontmatter.body.trim() === '') {
    findings.push(makeFinding('EMPTY_DOCUMENT', 'Document body has no content', { line: frontmatter.bodyStartLine }));
  }
  if (!allowEmptySections) {
    findings.push(...validateEmptySections(frontmatter.body, syntax.headings, {
      bodyStartLine: frontmatter.bodyStartLine,
      codeLineFlags: syntax.codeLineFlags,
    }));
  }

  const anchors = headingAnchors(syntax.headings);
  findings.push(...validateLinks(syntax.links, anchors, { baseDir, existsSync, allowedSchemes }));

  findings.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  const errors = findings.filter((f) => f.severity === 'error');
  const warnings = findings.filter((f) => f.severity === 'warning');
  return {
    valid: errors.length === 0,
    findings,
    errors,
    warnings,
    frontmatter: {
      hasFrontmatter: frontmatter.hasFrontmatter,
      data: frontmatter.data,
      bodyStartLine: frontmatter.bodyStartLine,
    },
    headings: anchors,
    links: syntax.links,
    stats: {
      headings: anchors.length,
      links: syntax.links.length,
      errors: errors.length,
      warnings: warnings.length,
    },
  };
}
