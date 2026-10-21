/** Domain error carrying a stable machine-readable code and structured details. */
export class ContentError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'ContentError';
    this.code = code;
    this.details = details;
  }
}
