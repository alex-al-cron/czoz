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
