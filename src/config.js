import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ContentError } from './errors.js';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULTS_PATH = new URL('../config/defaults.json', import.meta.url);

/** Frozen-by-convention defaults loaded from config/defaults.json. */
export const DEFAULT_CONFIG = Object.freeze(JSON.parse(readFileSync(DEFAULTS_PATH, 'utf8')));
export const MANIFEST_VERSION = DEFAULT_CONFIG.manifestVersion;

const CONFIG_SECTIONS = new Set(['pathRules', 'loading']);
const SUPPORTED_ENCODINGS = new Set(['utf-8', 'utf8']);
const SUPPORTED_LINE_ENDINGS = new Set(['LF', 'CRLF', 'none']);

/** Read a JSON configuration file, wrapping I/O and parse failures in ContentError. */
export function readConfigFile(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(PROJECT_ROOT, filePath);
  let raw;
  try {
    raw = readFileSync(resolved, 'utf8');
  } catch (error) {
    throw new ContentError('CONFIG_NOT_FOUND', `Cannot read config file at ${resolved}`, { cause: error.message });
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new ContentError('CONFIG_INVALID_JSON', `Invalid JSON in config file ${resolved}`, { cause: error.message });
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ContentError('CONFIG_INVALID', 'Config file must contain a JSON object', { path: resolved });
  }
  return parsed;
}
