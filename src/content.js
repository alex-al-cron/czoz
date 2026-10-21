/**
 * Unified entry point for content configuration, manifest parsing, and article loading.
 * Implementation lives in src/config.js, src/manifest.js, and src/loader.js.
 */
export { ContentError } from './errors.js';
export {
  DEFAULT_CONFIG,
  MANIFEST_VERSION,
  loadConfig,
  mergeConfig,
  readConfigFile,
  resolveConfigInput,
  resolveContentPaths,
  validateConfigObject,
} from './config.js';
export {
  loadManifest,
  normalizeRelativePath,
  parseManifest,
  validateManifestSchema,
} from './manifest.js';
export { loadArticle, loadContent, resolveArticlePath } from './loader.js';
