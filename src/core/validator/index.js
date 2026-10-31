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
