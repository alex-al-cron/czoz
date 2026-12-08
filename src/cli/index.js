#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES } from '../errors/codes.js';
import { CliUsageError, formatJson, renderHelp, runCli } from './args.js';
import { COMMAND_SPECS, assertNoPositionals } from './commands.js';

export { CliUsageError, parseArgs, renderHelp, runCli } from './args.js';
export { COMMAND_SPECS, PROJECT_ROOT, CLI_VERSION, validateCommand, buildCommand, checkCommand } from './commands.js';

const HELP = `czoz CLI ${CLI_VERSION}
