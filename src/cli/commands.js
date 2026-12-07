import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent } from '../content.js';
import { buildArtifacts } from '../core/builder/index.js';
import { EXIT_CODES, getErrorMeta } from '../errors/codes.js';
import { CliUsageError } from './args.js';

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CLI_VERSION = '1.0.0';

const CONTENT_OPTIONS = Object.freeze({
  '--content-dir': { type: 'string', placeholder: 'dir', description: '内容目录（默认 content）' },
  '--config': { type: 'string', placeholder: 'file', description: 'JSON 配置文件路径' },
});

const BUILD_OPTIONS = Object.freeze({
  ...CONTENT_OPTIONS,
  '--dry-run': { type: 'boolean', description: '仅计算构建结果，不写入文件' },
  '--out': { type: 'string', placeholder: 'dir', description: '产物输出目录（默认 dist）' },
});

const CHECK_OPTIONS = Object.freeze({
  ...CONTENT_OPTIONS,
  '--out': { type: 'string', placeholder: 'dir', description: 'build --out 透传参数' },
  '--skip-format': { type: 'boolean', description: '跳过格式检查' },
  '--skip-lint': { type: 'boolean', description: '跳过静态检查' },
  '--skip-test': { type: 'boolean', description: '跳过单元测试' },
  '--skip-build': { type: 'boolean', description: '跳过构建检查' },
});

function loadContentForCli(options) {
  return loadContent({
    ...(options['--config'] ? { configFile: path.resolve(options['--config']) } : {}),
    ...(options['--content-dir'] ? { contentDir: path.resolve(options['--content-dir']) } : {}),
  });
}

function jsonReport(data, humanMessage) {
  return { report: { ok: true, ...data }, message: humanMessage };
}

/** `validate`: check manifest, checksums and Markdown findings. */
