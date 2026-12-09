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

/** Parse `--key=value`, `--key value`, boolean `--flag`, and `--no-flag` options. */
export function parseArgs(argv, options = {}) {
  if (!Array.isArray(argv)) {
    throw new CliUsageError('Argument list must be an array');
  }
  const specs = { ...COMMON_OPTIONS, ...(options.specs || {}) };
  const aliases = {};
  for (const [name, spec] of Object.entries(specs)) {
    if (spec.alias) aliases[spec.alias] = name;
  }
  const result = { ...(options.defaults || {}) };
  const positionals = [];

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (typeof token !== 'string') {
      throw new CliUsageError(`Invalid argument: ${String(token)}`);
    }
    if (token === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (token.startsWith('--') && token.length > 2) {
      const eq = token.indexOf('=');
      const rawName = eq === -1 ? token : token.slice(0, eq);
      const inlineValue = eq === -1 ? undefined : token.slice(eq + 1);
      const name = aliases[rawName] || rawName;
      const spec = specs[name];
      if (!spec) throw new CliUsageError(`Unknown option: ${rawName}`);
      if (spec.type === 'boolean') {
        if (inlineValue !== undefined) {
          if (inlineValue !== 'true' && inlineValue !== 'false') {
            throw new CliUsageError(`Option ${rawName} expects true or false, got "${inlineValue}"`);
          }
          result[name] = inlineValue === 'true';
        } else {
          result[name] = true;
        }
        continue;
      }
      let value = inlineValue;
      if (value === undefined) {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith('-')) {
          throw new CliUsageError(`Option ${rawName} requires a value`);
        }
        value = next;
        i += 1;
      }
      if (value === '') throw new CliUsageError(`Option ${rawName} cannot be empty`);
      if (Array.isArray(spec.choices) && !spec.choices.includes(value)) {
        throw new CliUsageError(`Option ${rawName} must be one of: ${spec.choices.join(', ')}`);
      }
      result[name] = value;
      continue;
    }
    if (token.startsWith('-') && token.length > 1 && aliases[token]) {
      result[aliases[token]] = true;
      continue;
    }
    if (token.startsWith('-') && token.length > 1) {
      throw new CliUsageError(`Unknown option: ${token}`);
    }
    positionals.push(token);
  }
  return { options: result, positionals };
}

/** Render a uniform help text from the shared option definitions. */
export function renderHelp(command, description, usage, specs = {}) {
  const all = { ...COMMON_OPTIONS, ...specs };
  const lines = [description, '', `用法: ${usage}`, '', '选项:'];
  for (const [name, spec] of Object.entries(all)) {
    const label = spec.alias ? `${name}, ${spec.alias}` : name;
    const hint = spec.type === 'string'
      ? ` <${spec.placeholder || 'value'}>${spec.choices ? ` (${spec.choices.join('|')})` : ''}`
      : '';
    lines.push(`  ${(label + hint).padEnd(32)}${spec.description || ''}`);
  }
  return `${lines.join('\n')}\n`;
}

/** Serialize a JSON report consistently across all commands. */
export function formatJson(payload) {
  return `${JSON.stringify(payload, null, 2)}\n`;
}

/** Resolve a process exit code from an unknown thrown value. */
export function errorExitCode(error) {
  if (error && Number.isInteger(error.exitCode)) return error.exitCode;
  return EXIT_CODES.INTERNAL;
}

/** Print an error in unified JSON or human format and set process.exitCode. */
export function reportError(error, { human = false } = {}) {
  const exitCode = errorExitCode(error);
  const payload = error && typeof error.toJSON === 'function'
    ? error.toJSON()
    : {
      name: error instanceof Error ? error.name : 'Error',
      code: (error && error.code) || 'INTERNAL_ERROR',
      category: 'INTERNAL',
      severity: 'error',
      exitCode,
      message: error instanceof Error ? error.message : String(error),
    };
  if (human) {
    console.error(`[${payload.code}] ${payload.message}`);
  } else {
    console.error(formatJson({ ok: false, error: payload }));
  }
  return exitCode;
}

/** Run an async command body with unified argument errors, output and exit codes. */
export async function runCli(argv, config) {
  let human = false;
  try {
    const parsed = parseArgs(argv, config);
    const options = parsed.options;
    human = Boolean(options['--human']);
    if (options['--version']) {
      console.log(human ? `czoz ${config.version}` : formatJson({ ok: true, command: config.name, version: config.version }));
      return EXIT_CODES.OK;
    }
    if (options['--help']) {
      process.stdout.write(renderHelp(config.name, config.description, config.usage, config.specs));
      return EXIT_CODES.OK;
    }
    const result = await config.handler(options, parsed.positionals);
    const exitCode = result && Number.isInteger(result.exitCode) ? result.exitCode : EXIT_CODES.OK;
    const report = {
      ok: exitCode === EXIT_CODES.OK,
      command: config.name,
      exitCode,
      ...(result && typeof result === 'object' ? result.report || { data: result.data } : {}),
    };
    if (human) {
      const humanText = typeof config.formatHuman === 'function'
        ? config.formatHuman(result, report)
        : (result && typeof result.formatHuman === 'function'
          ? result.formatHuman()
          : `${report.message || config.name}\n`);
      process.stdout.write(humanText);
    } else {
      process.stdout.write(formatJson(report));
    }
    return exitCode;
  } catch (error) {
    return reportError(error, { human });
  }
}
