/** Error taxonomy and domain exception classes. */
export { ERROR_CODES, EXIT_CODES, exitCodeForCategory, getErrorMeta } from './codes.js';

import { getErrorMeta } from './codes.js';

/**
 * Base domain error carrying a stable code, metadata, and structured context.
 * Subclasses narrow the category of failures they represent.
 */
