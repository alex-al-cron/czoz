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

const CONFIG_SECTIONS = new Set(['pathRules', 'loading', 'limits', 'write']);

export { validateConfigObject };

/** Read a JSON configuration file, wrapping I/O and parse failures in ConfigError. */
export function readConfigFile(filePath) {
  const resolved = path.isAbsolute(filePath) ? path.resolve(filePath) : path.resolve(PROJECT_ROOT, filePath);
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

/** Merge configuration layers in ascending priority; nested known sections are merged shallowly. */
export function mergeConfig(...layers) {
  const result = {};
  for (const layer of layers) {
    if (!layer) continue;
    for (const [key, value] of Object.entries(layer)) {
      if (key === 'configFile' || key === 'cwd' || key === 'paths') continue;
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
  const manifestFile = config.manifestFile;
  if (typeof manifestFile !== 'string' || manifestFile.trim() === '' || path.isAbsolute(manifestFile)
      || manifestFile.split(/[\\/]/).includes('..')) {
    throw new ConfigError('UNSAFE_PATH', `manifestFile must be a safe relative filename: ${manifestFile}`);
  }
  const manifestPath = path.join(contentDir, manifestFile);
  if (!isPathWithinRoot(contentDir, manifestPath)) {
    throw new ConfigError('UNSAFE_PATH', `manifestPath escapes contentDir: ${manifestFile}`);
  }
  const articlesDir = config.articlesDir
    ? (path.isAbsolute(config.articlesDir)
      ? path.resolve(config.articlesDir)
      : path.join(contentDir, config.articlesDir))
    : path.join(contentDir, DEFAULT_CONFIG.articlesDir);
  if (!isPathWithinRoot(contentDir, articlesDir, { allowEqual: true })) {
    throw new ConfigError('UNSAFE_PATH', `articlesDir escapes contentDir: ${config.articlesDir}`);
  }
  return { root, contentDir, manifestPath, articlesDir };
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
  const cwd = explicit.cwd ? path.resolve(explicit.cwd) : PROJECT_ROOT;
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
