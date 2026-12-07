import { EXIT_CODES } from '../errors/codes.js';

/** Shared option definitions for every CLI command. */
export const COMMON_OPTIONS = Object.freeze({
  '--human': { type: 'boolean', description: '输出可读格式而非 JSON' },
  '--json': { type: 'boolean', description: '输出结构化 JSON（默认）' },
  '--strict': { type: 'boolean', description: '发现 error 级问题时返回非零退出码' },
  '--help': { type: 'boolean', alias: '-h', description: '显示命令帮助' },
  '--version': { type: 'boolean', alias: '-v', description: '显示版本号' },
});

/** Exit status used for CLI argument errors (matches VALIDATION category). */
export const CLI_EXIT_CODES = Object.freeze({ ...EXIT_CODES, USAGE: EXIT_CODES.VALIDATION });

/** Error thrown for malformed CLI arguments; maps to a stable exit code. */
export class CliUsageError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'CliUsageError';
    this.code = 'CLI_USAGE';
    this.exitCode = CLI_EXIT_CODES.USAGE;
    this.details = details;
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      category: 'VALIDATION',
      severity: 'error',
      exitCode: this.exitCode,
      message: this.message,
      details: this.details,
    };
  }
}
