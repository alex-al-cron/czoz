/**
 * Stable machine-readable error codes grouped by category.
 * Each code maps to a category and the process exit status used by CLI tools.
 */
export const EXIT_CODES = Object.freeze({
  OK: 0,
  INTERNAL: 1,
  VALIDATION: 2,
  CONFIG: 3,
  MANIFEST: 4,
  IO: 5,
  PATH_SECURITY: 6,
});

const CATEGORY_EXIT = Object.freeze({
  CONFIG: EXIT_CODES.CONFIG,
  MANIFEST: EXIT_CODES.MANIFEST,
  IO: EXIT_CODES.IO,
  PATH_SECURITY: EXIT_CODES.PATH_SECURITY,
  VALIDATION: EXIT_CODES.VALIDATION,
  INTERNAL: EXIT_CODES.INTERNAL,
});

const DEFINITIONS = Object.freeze({
  // Configuration errors
  CONFIG_INVALID: ['CONFIG', 'error', 'Configuration value is invalid'],
  CONFIG_NOT_FOUND: ['CONFIG', 'error', 'Configuration file cannot be read'],
  CONFIG_INVALID_JSON: ['CONFIG', 'error', 'Configuration file is not valid JSON'],
  UNKNOWN_CONFIG_KEY: ['CONFIG', 'error', 'Unknown configuration key'],
  UNSUPPORTED_ENCODING: ['CONFIG', 'error', 'Unsupported encoding setting'],
  UNSUPPORTED_LINE_ENDING: ['CONFIG', 'error', 'Unsupported line ending setting'],
  UNSUPPORTED_VERSION: ['MANIFEST', 'error', 'Unsupported manifest version'],
  CONFIG_OUT_OF_RANGE: ['CONFIG', 'error', 'Configuration value is outside its allowed range'],

  // Manifest errors
  MANIFEST_NOT_FOUND: ['IO', 'error', 'Manifest file cannot be read'],
  MANIFEST_INVALID_JSON: ['MANIFEST', 'error', 'Manifest is not valid UTF-8 JSON'],
  MANIFEST_INVALID_SCHEMA: ['MANIFEST', 'error', 'Manifest failed schema validation'],
  INVALID_MANIFEST: ['MANIFEST', 'error', 'Manifest root must be an object'],
  MISSING_ARTICLES: ['MANIFEST', 'error', 'Manifest.articles must be an array'],
  INVALID_ENTRY: ['MANIFEST', 'error', 'Manifest entry is invalid'],
  MISSING_FIELD: ['MANIFEST', 'error', 'Required manifest entry field is missing'],
  DUPLICATE_ID: ['MANIFEST', 'error', 'Duplicate article id in manifest'],
  DUPLICATE_PATH: ['MANIFEST', 'error', 'Duplicate article path in manifest'],
  MANIFEST_TOO_LARGE: ['MANIFEST', 'error', 'Manifest declares more articles than allowed'],
  INVALID_CHECKSUM: ['MANIFEST', 'error', 'Checksum is not a 64-character hex digest'],

  // Filesystem and integrity errors
  ARTICLE_NOT_FOUND: ['IO', 'error', 'Article file cannot be read'],
  CHECKSUM_MISMATCH: ['VALIDATION', 'error', 'Article content does not match manifest SHA-256'],

  // Input and path security errors
  INVALID_INPUT: ['VALIDATION', 'error', 'Function received invalid input'],
  INVALID_PATH: ['PATH_SECURITY', 'error', 'Relative path is malformed'],
  UNSAFE_PATH: ['PATH_SECURITY', 'error', 'Relative path escapes its allowed root'],
  INVALID_EXTENSION: ['PATH_SECURITY', 'error', 'Relative path has an unexpected extension'],
  PATH_DEPTH_EXCEEDED: ['PATH_SECURITY', 'error', 'Relative path exceeds the configured depth limit'],

  // File size, UTF-8, and atomic write errors
  FILE_TOO_LARGE: ['IO', 'error', 'File exceeds the configured maximum byte size'],
  ATOMIC_WRITE_FAILED: ['IO', 'error', 'Atomic file write failed after retries'],

  // Encoding and content findings
  INVALID_UTF8: ['VALIDATION', 'error', 'Content is not valid UTF-8'],
  UTF8_BOM: ['VALIDATION', 'warning', 'File starts with a UTF-8 BOM'],
  NON_LF_LINE_ENDINGS: ['VALIDATION', 'warning', 'File uses non-LF line endings'],
  OBFUSCATED_URLS: ['VALIDATION', 'warning', 'Bare URLs contain non-ASCII lookalike characters'],
  INSECURE_URLS: ['VALIDATION', 'warning', 'Article contains plain http:// URLs'],
  UNRESOLVED_PLACEHOLDERS: ['VALIDATION', 'warning', 'Template placeholders remain unresolved'],

  // Frontmatter rules
  FRONTMATTER_UNCLOSED: ['VALIDATION', 'error', 'YAML frontmatter is missing its closing delimiter'],
  FRONTMATTER_INVALID_SYNTAX: ['VALIDATION', 'error', 'Frontmatter line is not a valid key: value pair'],
  FRONTMATTER_DUPLICATE_KEY: ['VALIDATION', 'error', 'Frontmatter declares the same key twice'],
  FRONTMATTER_MISSING_TITLE: ['VALIDATION', 'error', 'Frontmatter must declare a non-empty title'],

  // Markdown syntax and structure rules
  EMPTY_DOCUMENT: ['VALIDATION', 'error', 'Article body has no content'],
  NO_HEADINGS: ['VALIDATION', 'warning', 'Document has no headings'],
  FIRST_HEADING_NOT_H1: ['VALIDATION', 'error', 'First heading must be level 1'],
  SKIPPED_HEADING_LEVEL: ['VALIDATION', 'error', 'Heading level skips one or more levels'],
  HEADING_LEVEL_OUT_OF_RANGE: ['VALIDATION', 'error', 'Heading level exceeds 6'],
  EMPTY_HEADING: ['VALIDATION', 'error', 'Heading has empty text'],
  RAW_HTML_HEADING: ['VALIDATION', 'error', 'Raw HTML heading tags are not allowed'],
  UNCLOSED_CODE_FENCE: ['VALIDATION', 'error', 'Fenced code block is not closed'],
  MALFORMED_LINK: ['VALIDATION', 'error', 'Markdown link or image is malformed'],
  EMPTY_LINK_LABEL: ['VALIDATION', 'error', 'Markdown link has an empty label'],
  EMPTY_LINK_TARGET: ['VALIDATION', 'error', 'Markdown link has an empty destination'],
  EMPTY_SECTION: ['VALIDATION', 'error', 'Section has no body content'],

  // Relative link and anchor rules
  UNSAFE_LINK_SCHEME: ['VALIDATION', 'error', 'Link uses a disallowed URL scheme'],
  UNSAFE_RELATIVE_LINK: ['VALIDATION', 'error', 'Relative link contains unsafe characters or encoding'],
  RELATIVE_LINK_OUTSIDE_ROOT: ['VALIDATION', 'error', 'Relative link escapes the content root'],
  RELATIVE_LINK_NOT_FOUND: ['VALIDATION', 'error', 'Relative link target does not exist'],
  BROKEN_ANCHOR: ['VALIDATION', 'error', 'Fragment anchor does not match any heading'],
});

/** Lookup table for metadata of every known error code. */
export const ERROR_CODES = Object.freeze(
  Object.fromEntries(
    Object.entries(DEFINITIONS).map(([code, [category, severity, description]]) => [
      code,
      Object.freeze({ code, category, severity, description, exitCode: CATEGORY_EXIT[category] ?? EXIT_CODES.INTERNAL }),
    ]),
  ),
);

/** Resolve metadata for a code, falling back to a generic VALIDATION entry. */
export function getErrorMeta(code) {
  return ERROR_CODES[code] || {
    code: String(code || 'UNKNOWN_ERROR'),
    category: 'VALIDATION',
    severity: 'error',
    description: 'Unclassified error',
    exitCode: EXIT_CODES.VALIDATION,
  };
}

/** Exit status for a category name. */
export function exitCodeForCategory(category) {
  return CATEGORY_EXIT[category] ?? EXIT_CODES.INTERNAL;
}
