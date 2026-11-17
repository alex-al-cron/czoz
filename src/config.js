import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateConfigObject } from './core/configSchema/index.js';
import { isPathWithinRoot } from './core/pathSafety/index.js';
import { ConfigError } from './errors/index.js';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULTS_PATH = new URL('../config/defaults.json', import.meta.url);

/** Frozen-by-convention defaults loaded from config/defaults.json. */
export const DEFAULT_CONFIG = Object.freeze(JSON.parse(readFileSync(DEFAULTS_PATH, 'utf8')));
export const MANIFEST_VERSION = DEFAULT_CONFIG.manifestVersion;

const CONFIG_SECTIONS = new Set(['pathRules', 'loading']);
const SUPPORTED_ENCODINGS = new Set(['utf-8', 'utf8']);
const SUPPORTED_LINE_ENDINGS = new Set(['LF', 'CRLF', 'none']);

/** Read a JSON configuration file, wrapping I/O and parse failures in ConfigError. */
export function readConfigFile(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(PROJECT_ROOT, filePath);
  let raw;
  try {
    raw = readFileSync(resolved, 'utf8');
  } catch (error) {
    throw new ConfigError('CONFIG_NOT_FOUND', `Cannot read config file at ${resolved}`, { cause: error.message });
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new ConfigError('CONFIG_INVALID_JSON', `Invalid JSON in config file ${resolved}`, { cause: error.message });
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ConfigError('CONFIG_INVALID', 'Config file must contain a JSON object', { path: resolved });
  }
  return parsed;
}

/** Validate a plain configuration object (used for files, manifest config, and overrides). */
export function validateConfigObject(config, { allowRootKeys = true } = {}) {
  const errors = [];
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return [{ code: 'CONFIG_INVALID', message: 'Configuration must be an object' }];
  }
  const allowed = new Set([
    'contentDir', 'manifestFile', 'articlesDir', 'encoding', 'lineEnding',
    'manifestVersion', 'pathRules', 'loading',
    ...(allowRootKeys ? ['configFile', 'cwd'] : []),
  ]);
  for (const key of Object.keys(config)) {
    if (!allowed.has(key)) {
      errors.push({ code: 'UNKNOWN_CONFIG_KEY', message: `Unknown configuration key "${key}"` });
    }
  }
  if (config.contentDir !== undefined && (typeof config.contentDir !== 'string' || config.contentDir.trim() === '')) {
    errors.push({ code: 'CONFIG_INVALID', message: 'contentDir must be a non-empty string' });
  }
  if (config.manifestFile !== undefined && (typeof config.manifestFile !== 'string' || config.manifestFile.trim() === '')) {
    errors.push({ code: 'CONFIG_INVALID', message: 'manifestFile must be a non-empty string' });
  }
  if (config.manifestFile !== undefined && typeof config.manifestFile === 'string'
      && (path.isAbsolute(config.manifestFile) || config.manifestFile.split(/[\\/]/).includes('..'))) {
    errors.push({ code: 'UNSAFE_PATH', message: 'manifestFile must be a safe relative filename' });
  }
  if (config.articlesDir !== undefined && (typeof config.articlesDir !== 'string' || config.articlesDir.trim() === '')) {
    errors.push({ code: 'CONFIG_INVALID', message: 'articlesDir must be a non-empty string' });
  }
  if (config.cwd !== undefined && (typeof config.cwd !== 'string' || config.cwd.trim() === '')) {
    errors.push({ code: 'CONFIG_INVALID', message: 'cwd must be a non-empty string' });
  }
  if (config.encoding !== undefined && !SUPPORTED_ENCODINGS.has(String(config.encoding).toLowerCase())) {
    errors.push({ code: 'UNSUPPORTED_ENCODING', message: `Unsupported encoding: ${config.encoding}` });
  }
  if (config.lineEnding !== undefined && !SUPPORTED_LINE_ENDINGS.has(config.lineEnding)) {
    errors.push({ code: 'UNSUPPORTED_LINE_ENDING', message: `Unsupported lineEnding: ${config.lineEnding}` });
  }
  if (config.manifestVersion !== undefined && config.manifestVersion !== MANIFEST_VERSION) {
    errors.push({ code: 'UNSUPPORTED_VERSION', message: `Expected manifestVersion ${MANIFEST_VERSION}, got ${config.manifestVersion}` });
  }
  for (const section of CONFIG_SECTIONS) {
    if (config[section] === undefined) continue;
    const value = config[section];
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      errors.push({ code: 'CONFIG_INVALID', message: `${section} must be an object` });
      continue;
    }
    for (const [key, flag] of Object.entries(value)) {
      if (section === 'pathRules' && key === 'requireExtension') {
        if (typeof flag !== 'boolean' && typeof flag !== 'string') {
          errors.push({ code: 'CONFIG_INVALID', message: 'pathRules.requireExtension must be a string or boolean' });
        }
        continue;
      }
      if (typeof flag !== 'boolean') {
        errors.push({ code: 'CONFIG_INVALID', message: `${section}.${key} must be a boolean` });
      }
    }
  }
  return errors;
}

/** Merge configuration layers in ascending priority; nested known sections are merged shallowly. */
export function mergeConfig(...layers) {
  const result = {};
  for (const layer of layers) {
    if (!layer) continue;
    for (const [key, value] of Object.entries(layer)) {
      if (key === 'configFile' || key === 'paths') continue;
      if (CONFIG_SECTIONS.has(key) && value && typeof value === 'object' && !Array.isArray(value)) {
        result[key] = { ...(result[key] || {}), ...value };
      } else {
        result[key] = value;
      }
    }
  }
  return result;
}

/** Resolve absolute paths for a configuration object relative to `cwd` (or project root). */
export function resolveContentPaths(config, cwd = PROJECT_ROOT) {
  const root = config.cwd ? path.resolve(config.cwd) : path.resolve(cwd);
  const contentDir = path.isAbsolute(config.contentDir)
    ? path.resolve(config.contentDir)
    : path.resolve(root, config.contentDir);
  return {
    root,
    contentDir,
    manifestPath: path.join(contentDir, config.manifestFile),
    articlesDir: path.isAbsolute(config.articlesDir)
      ? path.resolve(config.articlesDir)
      : path.join(contentDir, config.articlesDir),
  };
}

/**
 * Build a resolved configuration.
 * Priority: config/defaults.json < configFile < manifest config < explicit overrides.
 */
export function loadConfig(options = {}) {
  const input = typeof options === 'string' ? { contentDir: options } : options;
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ConfigError('CONFIG_INVALID', 'Configuration options must be an object or a path string');
  }
  const fileConfig = input.configFile ? readConfigFile(input.configFile) : {};
  const manifestConfig = input.manifestConfig || {};
  const explicit = { ...input };
  delete explicit.configFile;
  delete explicit.manifestConfig;

  for (const [label, layer] of [['config file', fileConfig], ['manifest config', manifestConfig], ['options', explicit]]) {
    const errors = validateConfigObject(layer, { allowRootKeys: label === 'options' });
    if (errors.length > 0) {
      throw new ConfigError('CONFIG_INVALID', `Invalid ${label}: ${errors.map((e) => e.message).join('; ')}`, { errors });
    }
  }

  const merged = mergeConfig(DEFAULT_CONFIG, fileConfig, manifestConfig, explicit);
  const cwd = merged.cwd ? path.resolve(merged.cwd) : PROJECT_ROOT;
  return {
    ...merged,
    paths: resolveContentPaths(merged, cwd),
  };
}

/** Normalize a string, config object, or options object into a resolved config. */
export function resolveConfigInput(input, options = {}) {
  if (input === undefined || input === null) return loadConfig(options);
  if (typeof input === 'string') return loadConfig({ ...options, contentDir: input });
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new ConfigError('CONFIG_INVALID', 'Expected a content directory string or configuration object');
  }
  if (input.paths && input.contentDir) return input;
  return loadConfig({ ...input, ...options });
}
