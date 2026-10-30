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

