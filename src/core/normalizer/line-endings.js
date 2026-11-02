import { ContentError } from '../../errors/index.js';

/**
 * Strip UTF-8 BOM and convert CRLF / lone CR to LF.
 * Returns the normalized text and a change count.
 */
