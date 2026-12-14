# 架构说明

czoz 采用零依赖、分层清晰的 ESM 架构。所有模块仅使用 Node.js 内置 API；对外 API 通过兼容入口保持稳定，内部实现按职责拆分。

## 分层概览

```text
scripts/*.mjs (CLI 与独立脚本入口)
        │
        ▼
src/cli/               参数解析、命令注册、分发与统一错误/退出码输出
        │
        ▼
src/content.js         统一内容入口（再导出 config / manifest / loader）
        ├── src/config.js      默认配置加载、层级合并、路径解析
        ├── src/manifest.js    清单 schema 校验、解析与安全读取
        └── src/loader.js      文章安全读取、校验和核验与审计
        │
        ▼
src/core/              纯逻辑与平台边界能力
        ├── configSchema/      配置字段白名单、类型与数值范围校验
        ├── pathSafety/        相对路径规范化、越界与深度防护
        ├── normalizer/        空白、换行、链接、表格规范化规则
        ├── validator/         frontmatter 与 Markdown 结构/链接校验
        ├── builder/           构建产物生成（目录、索引、摘要）
        └── summary.js         文章摘要与统计汇总
        │
        ▼
src/utils/fsSafe/      严格 UTF-8、字节上限读取与原子写入
src/audit.js           编码检测、规范化、标题/链接/占位符审计与 SHA-256
src/errors/            错误码目录、Exit Code 与领域异常类
```

## 核心数据流

### 1. 配置解析 (`src/config.js` + `src/core/configSchema/index.js`)

`loadConfig(options)` 按以下优先级合并配置层：

1. `config/defaults.json`（`DEFAULT_CONFIG`）
2. `configFile` 指定的 JSON 文件
3. 清单内的 `config` 字段
4. 显式传入的选项

嵌套已知分区（`pathRules`、`loading`、`limits`、`write`）做浅合并；`configFile`、`cwd`、`paths` 等运行时字段不参与合并。每一层都经过 `validateConfigObject` 校验，未知键、类型错误、越界数值与交叉字段冲突（如 `limits.maxManifestBytes > limits.maxFileBytes`）都会抛出 `ConfigError`。

`resolveContentPaths` 将 `contentDir`、`manifestFile`、`articlesDir` 解析为绝对路径，并确认 `manifestPath` 与 `articlesDir` 不逃逸 `contentDir`。

### 2. 清单加载 (`src/manifest.js`)

`loadManifest` → `readTextFileWithLimit`（受 `limits.maxManifestBytes` 限制，严格 UTF-8 无 BOM）→ `parseManifest`（JSON 解析）→ `validateManifestSchema`：

- 校验 `version === manifestVersion`（当前为 `1`）、`articles` 数组类型与 `limits.maxArticles` 上限。
- 校验条目必填字段 `id`、`path`、`title`、`encoding`、`sha256`，可选非负整数 `bytes`、`lines`，以及 64 位十六进制校验和格式。
- 使用 `normalizeRelativePath` 规范化并校验每条 `path`，检测重复 `id` 与重复 `path`。
- 文件名或路径错误通过 `src/errors/` 的稳定错误码上报（`INVALID_PATH`、`UNSAFE_PATH`、`INVALID_EXTENSION`、`PATH_DEPTH_EXCEEDED` 等）。

### 3. 文章加载 (`src/loader.js`)

`loadContent` 先加载清单，再逐篇调用 `loadArticle`：

1. `resolveArticlePath` 在 `contentDir` 内安全解析文章路径。
2. `readFileWithLimit` 受 `limits.maxFileBytes` 约束，读取失败映射为 `ARTICLE_NOT_FOUND` 或 `FILE_TOO_LARGE`。
3. `detectEncoding` 检查 UTF-8 合法性与 BOM/换行符；非法 UTF-8 抛 `INVALID_UTF8`。
4. 默认做 LF 规范化后计算 SHA-256（可通过 `loading.normalizeLineEndings: false` 关闭）；与清单 `sha256` 不一致时抛 `CHECKSUM_MISMATCH`（可通过 `loading.verifyChecksum: false` 关闭）。
5. `auditArticle` 生成标题、链接、占位符与审计发现。

### 4. 审计与校验

- `src/audit.js`：适用于迁移与基线的审计，检测 BOM/CRLF、标题层级、Markdown 链接/图片/裸 URL/混淆 URL、占位符并计算 SHA-256。
- `src/core/validator/`：适用于规范化文本的严格校验，涵盖 frontmatter（`FRONTMATTER_*`）与 Markdown 结构（`EMPTY_DOCUMENT`、`FIRST_HEADING_NOT_H1`、`SKIPPED_HEADING_LEVEL`、`RAW_HTML_HEADING`、`UNCLOSED_CODE_FENCE`、`MALFORMED_LINK`、`BROKEN_ANCHOR`、`RELATIVE_LINK_NOT_FOUND` 等）。

审计发现带 `severity: 'error' | 'warning'`；`--strict` 仅在存在 `error` 级发现时返回非零退出码，原始文章的推广/占位符 `warning` 不会阻断校验。

### 5. 构建 (`src/core/builder/index.js`)

`buildArtifacts(articles, options)` 接收已加载且校验通过的文章，依次执行 `src/core/normalizer/` 中的空白、换行、链接、表格规范化规则，生成：

- 规范化后的文章副本（`articles/<path>`）
- `index.md` 内容索引
- `directory.md` 内容目录
- `summary.md` 与 `summary.json` 构建摘要

`--dry-run` 仅计算结果不落盘；`--out` 指定输出目录（默认 `dist/`）。危险链接使用 `unsafeLinkPolicy: 'neutralize'` 中和。

## 安全边界

| 边界 | 实现 | 防护目标 |
| --- | --- | --- |
| 路径 | `src/core/pathSafety/index.js`、`src/config.js` | 绝对路径注入、`..` 穿越、反斜杠、NUL/控制字符、非法扩展名、过深路径 |
| 体积 | `src/utils/fsSafe/index.js`、`src/core/configSchema/index.js` | 大文件耗尽内存；`maxBytes + 1` 读取策略与分层上限校验 |
| 编码 | `src/utils/fsSafe/index.js`、`src/audit.js` | 非 UTF-8 字节与 BOM 导致的解析歧义 |
| 完整性 | `src/loader.js` | 清单 SHA-256 与正文内容不一致 |
| 写入 | `src/utils/fsSafe/index.js` | 崩溃或重试导致的半写文件：临时文件 → fsync → rename |
| 输出 | `src/core/builder/index.js` | 原始文章中的不安全链接被中和 |

## 错误与退出码模型

`src/errors/codes.js` 是错误码与退出码的唯一事实来源；`src/errors/index.js` 提供 `ContentError` 及按分类细分的 `ConfigError`、`ManifestError`、`ContentIOError`、`PathSecurityError`、`ValidationError`，并提供 `toContentError`、`createContentError`、`getErrorMeta`、`exitCodeForCategory`。`src/errors.js` 保留向后兼容再导出。

CLI 参数错误使用 `CliUsageError`（`CLI_USAGE`，退出码 `2`）；`runCli` 统一捕获异常，输出结构化 JSON 或 `[CODE] message` 并设置 `process.exitCode`。

## CLI 分发

`scripts/cli.mjs` 调用 `dispatch(process.argv.slice(2))`；`src/cli/index.js` 解析全局 `--help`/`--version` 并分派到 `COMMAND_SPECS`（`validate`、`build`、`check`）。`src/cli/args.js` 负责选项校验与输出格式化；`src/cli/commands.js` 实现命令体与 `check` 的步骤编排（format → lint → test → validate → build --dry-run，失败即短路）。`scripts/check.mjs`、`scripts/build.mjs`、`scripts/validate-content.mjs`、`scripts/audit-content.mjs` 均为对应命令的薄包装，保证退出码与输出一致性。
