#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES } from '../errors/codes.js';
import { CliUsageError, formatJson, renderHelp, runCli } from './args.js';
import { COMMAND_SPECS, assertNoPositionals } from './commands.js';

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
