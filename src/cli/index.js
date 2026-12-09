#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES } from '../errors/codes.js';
import { CliUsageError, formatJson, renderHelp, runCli } from './args.js';
import { CLI_VERSION, COMMAND_SPECS, assertNoPositionals } from './commands.js';

export { CliUsageError, parseArgs, renderHelp, runCli } from './args.js';
export { COMMAND_SPECS, PROJECT_ROOT, CLI_VERSION, validateCommand, buildCommand, checkCommand } from './commands.js';

const HELP = `czoz CLI ${CLI_VERSION}

用法: node scripts/cli.mjs <command> [options]

命令:
  validate  校验内容清单、校验和与文章审计发现
  build     规范化文章并生成 dist 产物
  check     串联格式、静态检查、测试、校验与构建

运行 "node scripts/cli.mjs <command> --help" 查看各命令选项。
`;

/** Dispatch a CLI invocation with an argv array (excluding node and script path). */
export async function dispatch(argv, { stdout = console.log, stderr = console.error } = {}) {
  const [commandName, ...rest] = argv;
  if (!commandName || commandName === '--help' || commandName === '-h') {
    stdout(HELP);
    return EXIT_CODES.OK;
  }
  if (commandName === '--version' || commandName === '-v') {
    stdout(formatJson({ ok: true, version: CLI_VERSION }));
    return EXIT_CODES.OK;
  }
  const spec = COMMAND_SPECS[commandName];
  if (!spec) {
    const err = new CliUsageError(`Unknown command: ${commandName}`);
    stderr(formatJson({ ok: false, error: err.toJSON() }));
    return err.exitCode;
  }
  return runCli(rest, {
    ...spec,
    version: CLI_VERSION,
    handler: (options, positionals) => {
      assertNoPositionals(positionals, spec.name);
      return spec.handler(options, positionals);
    },
  });
}

const invoked = process.argv[1] && path.resolve(process.argv[1]);
if (invoked === fileURLToPath(import.meta.url)) {
  dispatch(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
