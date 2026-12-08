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
export async function validateCommand(options) {
  const { manifest, articles } = await loadContentForCli(options);
  const strict = Boolean(options['--strict']);
  const findings = articles.flatMap(({ entry, audit }) =>
    audit.findings.map((f) => ({ id: entry.id, path: entry.path, ...f })));
  const errors = findings.filter((f) => f.severity === 'error');
  const warnings = findings.filter((f) => f.severity === 'warning');
  const exitCode = strict && errors.length > 0 ? getErrorMeta('INVALID_INPUT').exitCode : EXIT_CODES.OK;
  const report = {
    ok: exitCode === EXIT_CODES.OK,
    command: 'validate',
    exitCode,
    version: manifest.version,
    articleCount: articles.length,
    errors: errors.length,
    warnings: warnings.length,
    findings,
    articles: articles.map(({ entry, audit }) => ({
      id: entry.id,
      path: entry.path,
      title: audit.title,
      checksumOk: true,
      encoding: audit.encoding,
      stats: audit.stats,
      findings: audit.findings,
    })),
  };
  const message = `Articles: ${articles.length}, errors: ${errors.length}, warnings: ${warnings.length}`;
  return {
    exitCode,
    report,
    message,
    formatHuman: () => {
      const lines = [message];
      for (const article of report.articles) {
        lines.push(`- ${article.id} (${article.path}): ${article.stats.lines} lines, ${article.stats.headings} headings, ${article.stats.bareUrls} bare URLs, ${article.findings.length} findings`);
        for (const finding of article.findings) {
          lines.push(`    [${finding.severity}] ${finding.code}: ${finding.message}`);
        }
      }
      return `${lines.join('\n')}\n`;
    },
  };
}

/** `build`: normalize articles and produce dist artifacts. */
export async function buildCommand(options) {
  const { manifest, articles } = await loadContentForCli(options);
  const dryRun = Boolean(options['--dry-run']);
  const strict = Boolean(options['--strict']);
  const outArg = options['--out'];
  const outDir = outArg ? path.resolve(outArg) : path.join(PROJECT_ROOT, 'dist');
  const result = buildArtifacts(articles, {
    outDir,
    dryRun,
    strict,
    rules: { links: { unsafeLinkPolicy: 'neutralize' } },
  });
  const message = `${dryRun ? 'Dry run' : 'Built'} ${result.files.length} file(s) from ${manifest.articles.length} article(s) -> ${result.outDir}`;
  return {
    exitCode: EXIT_CODES.OK,
    report: {
      ok: true,
      command: 'build',
      exitCode: EXIT_CODES.OK,
      dryRun: result.dryRun,
      outDir: result.outDir,
      articleCount: result.summary.articleCount,
      files: result.files,
      errors: result.summary.totalErrors,
      warnings: result.summary.totalWarnings,
    },
    message,
    formatHuman: () => {
      const lines = [message];
      for (const file of result.files) lines.push(`  ${dryRun ? '[preview]' : '[written] '} ${file}`);
      lines.push(`Errors: ${result.summary.totalErrors}, Warnings: ${result.summary.totalWarnings}`);
      return `${lines.join('\n')}\n`;
    },
  };
}

/** `check`: run format, static analysis, unit tests, validate and build in sequence. */
export async function checkCommand(options, positionals, deps = {}) {
  const runScript = deps.runScript || defaultRunScript;
  const steps = [];
  const outArg = options['--out'];
  const extraArgs = ['--strict', ...(outArg ? [`--out=${outArg}`] : [])];
  const plan = [
    { name: 'format', skip: Boolean(options['--skip-format']), script: 'scripts/check-format.mjs', args: [] },
    { name: 'lint', skip: Boolean(options['--skip-lint']), script: 'scripts/check-lint.mjs', args: [] },
    { name: 'test', skip: Boolean(options['--skip-test']), script: null, args: ['--test'] },
    { name: 'validate', skip: false, script: 'scripts/validate-content.mjs', args: extraArgs },
    { name: 'build', skip: Boolean(options['--skip-build']), script: 'scripts/build.mjs', args: ['--dry-run', ...extraArgs] },
  ];

  for (const step of plan) {
    if (step.skip) {
      steps.push({ name: step.name, status: 'skipped', exitCode: 0, output: '' });
      continue;
    }
    const started = Date.now();
    const outcome = await runScript(step.script ? [step.script, ...step.args] : step.args);
    steps.push({
      name: step.name,
      status: outcome.exitCode === 0 ? 'passed' : 'failed',
      exitCode: outcome.exitCode,
      durationMs: Date.now() - started,
      output: truncate(String(outcome.output || ''), 4000),
    });
    if (outcome.exitCode !== 0) break;
  }

  const failed = steps.find((s) => s.status === 'failed');
  const exitCode = failed ? failed.exitCode : EXIT_CODES.OK;
  const report = {
    ok: !failed,
    command: 'check',
    exitCode,
    steps,
    failedStep: failed ? failed.name : null,
  };
  const message = failed
    ? `Check failed at ${failed.name} (exit ${failed.exitCode})`
    : `Check passed: ${steps.filter((s) => s.status === 'passed').length} step(s)`;
  return {
    exitCode,
    report,
    message,
    formatHuman: () => {
      const lines = [message];
      for (const step of steps) {
        lines.push(`  [${step.status}] ${step.name}${step.durationMs !== undefined ? ` (${step.durationMs}ms)` : ''}`);
        if (step.status === 'failed' && step.output) {
          lines.push(...step.output.trimEnd().split('\n').map((line) => `      ${line}`));
        }
      }
      return `${lines.join('\n')}\n`;
    },
  };
}

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max)}\n... (truncated)` : text;
}

function defaultRunScript(args) {
  return import('node:child_process').then(({ spawn }) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: PROJECT_ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ exitCode: code === null ? EXIT_CODES.INTERNAL : code, output }));
  }));
}

export const COMMAND_SPECS = Object.freeze({
  validate: {
    name: 'validate',
    description: '校验清单、SHA-256 与文章审计发现。',
    usage: 'node scripts/validate-content.mjs [options]',
    specs: CONTENT_OPTIONS,
    handler: validateCommand,
  },
  build: {
    name: 'build',
    description: '规范化文章并生成构建产物。',
    usage: 'node scripts/build.mjs [options]',
    specs: BUILD_OPTIONS,
    handler: buildCommand,
  },
  check: {
    name: 'check',
    description: '串联格式检查、静态检查、单元测试、内容校验与构建检查。',
    usage: 'node scripts/check.mjs [options]',
    specs: CHECK_OPTIONS,
    handler: checkCommand,
  },
});

export function assertNoPositionals(positionals, command) {
  if (positionals.length > 0) {
    throw new CliUsageError(`Command "${command}" does not accept positional arguments: ${positionals.join(' ')}`);
  }
}
