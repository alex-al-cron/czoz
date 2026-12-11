# Changelog

所有显著变更记录于此，按时间倒序排列。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [1.0.0] - 2026-12-26

首个正式发布版本：完成内容核心重构、统一 CLI、安全加固、单元测试与发布文档。

### Added
- 新增 `src/cli/`：统一参数解析（`args.js`）、命令实现（`commands.js`）与分发入口（`index.js`），支持 `--human` / `--json`、`--strict`、`--help` / `-h`、`--version` / `-v`、`--config`、`--content-dir`、`--out`、`--dry-run`、`--skip-*` 及 `CLI_USAGE` 错误输出。
- 新增脚本入口 `scripts/cli.mjs`、`scripts/check.mjs`、`scripts/build.mjs`、`scripts/validate-content.mjs`、`scripts/check-format.mjs`、`scripts/check-lint.mjs`；`scripts/audit-content.mjs` 保留为 `validate` 兼容入口。
- 新增 `check` 串联检查流程：格式 → 静态检查 → 单元测试 → 内容校验 → 构建预演，失败即短路并透传退出码。
- 新增 `src/core/configSchema/index.js`：配置白名单、类型、编码/换行符、路径与数值范围校验及 `limits.maxManifestBytes <= limits.maxFileBytes` 交叉约束。
- 新增 `src/core/pathSafety/index.js` 与 `src/utils/fsSafe/index.js`：相对路径规范化与越界防护、字节上限读取、严格 UTF-8 校验、临时文件 + fsync + rename 原子写入。
- 新增 `src/errors/codes.js` 与 `src/errors/index.js`：分类错误码目录、退出码映射、`ContentError` 及 `ConfigError` / `ManifestError` / `ContentIOError` / `PathSecurityError` / `ValidationError`；`src/errors.js` 保留兼容再导出。
- 新增 `src/core/normalizer/`（空白、换行、链接、表格规则）、`src/core/validator/`（frontmatter 与 Markdown 结构/链接校验）、`src/core/builder/index.js`（生成文章副本、目录、索引与摘要）、`src/core/summary.js`。
- 拆分 `src/content.js` 统一入口为 `src/config.js`、`src/manifest.js`、`src/loader.js`，保持向后兼容导出。
- 新增 `tests/config.test.js`、`tests/manifest.test.js`、`tests/loader.test.js` 与 `tests/helpers.js`，与 `tests/audit.test.js`、`tests/content.test.js` 合计 35 个单元测试用例。
- 新增 `docs/architecture.md` 与 `docs/configuration.md`，补充架构分层、数据流、安全边界、完整配置字段与示例。
- 新增 `CONTRIBUTING.md`，明确开发环境、目录约定、编码约定、测试要求与提交规范。

### Changed
- `config/defaults.json` 按职责分组：路径规则、加载策略、资源上限与写入策略；清单版本固定为 `1`。
- `README.md` 全面重写：补充安装、快速开始、目录结构、CLI 命令与选项、配置参考、清单格式、错误码表与退出码、迁移说明及安全说明。
- `scripts/check-format.mjs` 覆盖 `.js` / `.mjs` / `.json` / `.md` / `.yml` / `.yaml`，检查 BOM、CR、尾随空格、Tab、末尾换行。
- `scripts/check-lint.mjs` 通过 Node 语法检查与相对 import 解析校验 `.js` / `.mjs`，并正确以 ESM 模式检查 `src/` 与 `tests/` 文件。
- `scripts/validate-content.mjs` 与 `scripts/audit-content.mjs` 统一委托给 CLI 分发入口，保证输出与退出码一致。
- `src/cli/args.js` 的 `runCli` 支持命令返回的 `formatHuman()`，修复 `--human` 仅打印命令名的问题。
- `content/manifest.json` 与 `content/articles/2026精品观察：博彩业-知乎城事.md` 保持不变（38887 字节、934 行、SHA-256 `ce7fe7ed…74018ef2`）。

### Fixed
- 修复 `src/cli/index.js` 未导入 `CLI_VERSION` 导致所有 CLI 入口抛出 `ReferenceError` 的发布阻断问题。
- 修复 `scripts/check-lint.mjs` 将 ESM 测试文件按 CommonJS 检查导致的 6 项误报语法错误。

## [Unreleased] - 2026-10-21

### Added
- 新增 `src/audit.js`：编码/BOM/换行检测、文本规范化、Markdown 与 HTML 标题层级审计、链接与图片提取、占位符检测及 SHA-256 计算。
- 新增 `src/content.js`：清单 schema 校验、路径穿越防护、按 SHA-256 校验文章完整性。
- 新增 `scripts/migrate-article.mjs`：将根目录原始文章迁移到 `content/articles/`，规范化 UTF-8/LF 与标题并生成/更新 `content/manifest.json`。
- 新增 `scripts/audit-content.mjs`：按清单输出审计 JSON 或可读报告，支持 `--human` 与 `--strict`。
- 新增 `tests/audit.test.js` 与 `tests/content.test.js`：覆盖编码检测、标题层级、链接提取、清单校验、路径安全与真实清单加载。
- 新增 `README.md` 与 `CHANGELOG.md` 初版文档。

### Changed
- 迁移 `2026精品观察：博彩业-知乎城事.md` 至 `content/articles/2026精品观察：博彩业-知乎城事.md`，并在 `content/manifest.json` 登记；移除 UTF-8 BOM、转换 CRLF 为 LF、修复 `<strong><h1>` 为 `# ` 标题，其余原文内容保持不变。

[1.0.0]: https://github.com/alex-al-cron/czoz/releases/tag/v1.0.0
