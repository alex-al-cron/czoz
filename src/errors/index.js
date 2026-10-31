/** Error taxonomy and domain exception classes. */
export { ERROR_CODES, EXIT_CODES, exitCodeForCategory, getErrorMeta } from './codes.js';

import { getErrorMeta } from './codes.js';

/**
 * Base domain error carrying a stable code, metadata, and structured context.
 * Subclasses narrow the category of failures they represent.
 */
export class ContentError extends Error {
  constructor(code, message, details = {}) {
    const meta = getErrorMeta(code);
    super(message || meta.description);
    this.name = 'ContentError';
    this.code = meta.code;
    this.category = meta.category;
    this.severity = meta.severity;
    this.exitCode = meta.exitCode;
    this.details = details;
  }

  /** Serialize to a structured object suitable for JSON reports and CLI output. */
  toJSON() {
    return {
      name: this.name,
      code: this.code,
      category: this.category,
      severity: this.severity,
      exitCode: this.exitCode,
      message: this.message,
      details: this.details,
    };
  }
}

/** Thrown for invalid function arguments or malformed Markdown structure. */
export class ValidationError extends ContentError {
  constructor(code, message, details = {}) {
    super(code, message, details);
    this.name = 'ValidationError';
  }
}

/** Thrown when configuration files or options are invalid. */
export class ConfigError extends ContentError {
  constructor(code, message, details = {}) {
    super(code, message, details);
    this.name = 'ConfigError';
  }
}

/** Thrown when a manifest cannot be read, parsed, or validated. */
export class ManifestError extends ContentError {
  constructor(code, message, details = {}) {
    super(code, message, details);
    this.name = 'ManifestError';
  }
}

/** Thrown when a required file cannot be read from disk. */
export class ContentIOError extends ContentError {
  constructor(code, message, details = {}) {
    super(code, message, details);
    this.name = 'ContentIOError';
  }
}

/** Thrown when a path attempts to escape its allowed root directory. */
export class PathSecurityError extends ContentError {
  constructor(code, message, details = {}) {
    super(code, message, details);
    this.name = 'PathSecurityError';
  }
}

const CODE_TO_CLASS = Object.freeze({
  CONFIG: ConfigError,
  MANIFEST: ManifestError,
  IO: ContentIOError,
  PATH_SECURITY: PathSecurityError,
  VALIDATION: ValidationError,
});

/** Wrap any thrown value in the matching ContentError subclass. */
export function toContentError(error, fallbackCode = 'INTERNAL_ERROR') {
  if (error instanceof ContentError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const details = error instanceof Error && error.cause ? { cause: String(error.cause) } : {};
  return new ValidationError(fallbackCode, message, details);
}

/** Construct the appropriate subclass for a known error code. */
export function createContentError(code, message, details = {}) {
  const meta = getErrorMeta(code);
  const Ctor = CODE_TO_CLASS[meta.category] || ContentError;
  return new Ctor(meta.code, message || meta.description, details);
}
