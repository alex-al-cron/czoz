#!/usr/bin/env node
import { dispatch } from '../src/cli/index.js';

dispatch(['check', ...process.argv.slice(2)]).then((code) => {
  process.exitCode = code;
});
