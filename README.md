# czoz 内容仓库

czoz 是一个零依赖的 Node.js 内容仓库与校验工具集：管理从知乎城事迁移而来的原始文章，提供配置合并、清单校验、路径安全防护、内容审计、规范化构建与统一 CLI。

- 运行时：Node.js 22+（使用原生 ESM、内置 `node --test`；无需 `npm install`）
- CLI 版本：`1.0.0`（`node scripts/cli.mjs --version`）
- 清单版本：`1`（见 `config/defaults.json` 的 `manifestVersion`）

## 安装

本项目无第三方依赖，不需要包管理器安装步骤。

```bash
# 1. 克隆或进入仓库目录
git clone <repository-url> czoz
cd czoz

# 2. 确认 Node.js 版本（22 或以上）
node -v

# 3. 验证仓库状态
node scripts/check.mjs --human
```

> 在 Windows PowerShell / CMD 与 Git Bash 中，上述 `node` 命令均可直接执行。脚本仅使用 `node:` 内置模块。

## 快速开始

```bash
# 一键检查：格式 -> 静态检查 -> 单元测试 -> 内容校验 -> 构建预演
node scripts/check.mjs --human

# 校验清单、SHA-256 与文章审计发现（默认输出 JSON）
node scripts/cli.mjs validate
node scripts/validate-content.mjs --human
node scripts/validate-content.mjs --strict

# 预演构建，不写入任何文件
node scripts/build.mjs --dry-run --human

# 生成构建产物到 dist/
node scripts/build.mjs --human

# 运行全部单元测试
node --test

# 查看版本与各命令帮助
node scripts/cli.mjs --version
node scripts/cli.mjs --help
node scripts/build.mjs --help
```

首次从根目录原始文章迁移（仅在根目录仍存在 `2026精品观察：博彩业-知乎城事.md` 时需要）：

```bash
node scripts/migrate-article.mjs
# 如需同时删除根目录原始文件：
node scripts/migrate-article.mjs --remove-source
```

迁移脚本是幂等的：按固定 `id` 更新或追加 `content/manifest.json` 条目，按 `id` 排序，并输出 `migrated`、`sourceRemoved`、`bytes`、`lines`、`findings` JSON。

## 目录结构

```text
.
├── config/
│   └── defaults.json              # 默认配置：目录、编码、路径规则、限制与写入策略
├── content/
│   ├── articles/                  # 文章正文（UTF-8 无 BOM、LF 换行）
│   │   └── 2026精品观察：博彩业-知乎城事.md
│   └── manifest.json              # 内容清单：版本、文章元数据与 SHA-256 校验和
├── src/
│   ├── config.js                  # 配置读取、层级合并与路径解析
│   ├── manifest.js                # 清单 schema 校验与解析
│   ├── loader.js                  # 文章安全加载与校验和核验
│   ├── content.js                 # 统一对外入口（再导出配置/清单/加载器）
│   ├── audit.js                   # 编码检测、规范化、标题/链接/占位符审计
│   ├── errors.js / errors/        # 错误码目录、Exit Code 与领域异常类
│   ├── cli/                       # 参数解析、命令实现与分发入口
│   └── core/
│       ├── builder/               # 静态产物构建（目录、索引、摘要）
│       ├── configSchema/          # 配置字段 schema 与范围校验
│       ├── normalizer/            # 空白、换行、链接、表格规范化规则
│       ├── pathSafety/            # 相对路径规范化与越界防护
│       ├── summary.js             # 文章摘要生成
│       └── validator/             # frontmatter 与 Markdown 结构校验
├── scripts/
│   ├── cli.mjs                    # 统一 CLI 入口
│   ├── validate-content.mjs       # validate 命令入口（audit-content.mjs 同）
│   ├── audit-content.mjs          # validate 命令兼容入口
│   ├── build.mjs                  # build 命令入口
│   ├── check.mjs                  # check 命令入口
│   ├── check-format.mjs           # 格式检查（LF、无 BOM、无尾随空格/Tab）
│   ├── check-lint.mjs             # 语法与相对 import 解析检查
│   └── migrate-article.mjs        # 原始文章迁移与清单登记
├── docs/
│   ├── architecture.md            # 架构分层、数据流与安全边界
│   └── configuration.md           # 配置字段、优先级与示例
├── tests/                         # node --test 单元测试（35 个用例）
├── dist/                          # 构建产物输出目录（保留 .gitkeep）
├── CONTRIBUTING.md                # 贡献与提交规范
└── CHANGELOG.md
```

## CLI 命令与选项

统一入口为 `node scripts/cli.mjs <command> [options]`；各命令也有独立脚本入口。

| 命令 | 说明 | 独立入口 |
| --- | --- | --- |
| `validate` | 校验清单、SHA-256、编码与文章审计发现 | `scripts/validate-content.mjs`、`scripts/audit-content.mjs` |
| `build` | 规范化文章并生成 `dist/` 产物（目录、索引、摘要） | `scripts/build.mjs` |
| `check` | 串联格式、静态检查、单元测试、内容校验与构建预演 | `scripts/check.mjs` |

公共选项（所有命令支持）：

| 选项 | 说明 |
| --- | --- |
| `--human` | 输出可读文本（默认输出结构化 JSON） |
| `--json` | 显式选择 JSON 输出 |
| `--strict` | 存在 `error` 级问题时返回非零退出码 |
| `--help`, `-h` | 显示命令帮助 |
| `--version`, `-v` | 显示版本号 JSON：`{"ok": true, "version": "1.0.0"}` |

命令专属选项：

| 选项 | 适用命令 | 说明 |
| --- | --- | --- |
| `--content-dir <dir>` | 全部 | 内容目录，默认 `content` |
| `--config <file>` | 全部 | JSON 配置文件路径 |
| `--out <dir>` | `build`, `check` | 产物输出目录，默认 `dist`；`check` 中透传给 `build` |
| `--dry-run` | `build` | 仅计算构建结果，不写入文件 |
| `--skip-format` / `--skip-lint` / `--skip-test` / `--skip-build` | `check` | 跳过对应检查步骤（`validate` 始终执行） |

参数解析使用 `--key=value` 或 `--key value`；布尔选项可使用 `--flag=true|false`；`--` 之后的内容全部作为位置参数，而 `validate`/`build`/`check` 不接受位置参数。

`check` 步骤顺序：`format` → `lint` → `test` → `validate` → `build --dry-run`，任一步失败即停止并返回该步骤的退出码。

## 配置参考

默认配置位于 `config/defaults.json`，可通过 `--config <file>` 或清单中的 `config` 字段覆盖；优先级为 **默认值 < 配置文件 < 清单 config < 显式选项**。完整字段说明、合法范围与示例见 [docs/configuration.md](docs/configuration.md)。

```json
{
  "contentDir": "content",
  "manifestFile": "manifest.json",
  "articlesDir": "articles",
  "encoding": "utf-8",
  "lineEnding": "LF",
  "manifestVersion": 1,
  "pathRules": {
    "allowBackslashes": false,
    "allowDotSegments": false,
    "requireExtension": ".md",
    "maxDepth": 16
  },
  "loading": {
    "verifyChecksum": true,
    "normalizeLineEndings": true,
    "strict": false
  },
  "limits": {
    "maxFileBytes": 10485760,
    "maxManifestBytes": 1048576,
    "maxPathDepth": 16,
    "maxArticles": 1000
  },
  "write": {
    "atomic": true,
    "retries": 2
  }
}
```

所有未知键、超界数值、非法编码/换行符、绝对路径或包含 `..` 的清单文件名都会在 `loadConfig` 阶段抛出 `ConfigError`。

## 内容清单格式

`content/manifest.json` 使用 `version: 1`：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `version` | 是 | 清单格式版本，当前仅支持 `1` |
| `config` | 否 | 可选配置覆盖对象（不允许 `configFile`/`cwd` 等运行时键） |
| `articles` | 是 | 文章条目数组，条目 `id` 与 `path` 不可重复 |

单篇文章条目：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 唯一标识（非空字符串，不可重复） |
| `path` | 是 | 相对 `content/` 的 POSIX 路径，默认要求 `.md` 扩展名且禁止 `..`、反斜杠与超深路径 |
| `title` | 是 | 规范化后的标题（过滤推广字符标题时回退为文件名） |
| `encoding` / `lineEnding` | 编码/换行信息 | `utf-8` 与 `LF` |
| `bytes` / `lines` | 否 | 非负整数；`bytes` 受 `limits.maxFileBytes` 约束 |
| `sha256` | 是 | 正文 UTF-8 SHA-256（64 位十六进制），用于 `src/loader.js` 完整性校验 |
| `stats` | 否 | 标题、链接、图片、裸 URL 等统计 |
| `audit` | 否 | 标题层级合法性与审计发现代码 |

## 错误码表

所有领域异常继承自 `ContentError`，携带稳定的 `code`、`category`、`severity`、`exitCode` 与结构化 `details`，可通过 `error.toJSON()` 序列化。CLI 错误以 JSON 形式输出到 stderr：`{"ok": false, "error": {...}}`（`--human` 输出 `[CODE] message`）。

### 退出码

| Exit Code | 分类 | 含义 |
| --- | --- | --- |
| `0` | `OK` | 成功 |
| `1` | `INTERNAL` / `INTERNAL_ERROR` | 内部或未分类异常 |
| `2` | `VALIDATION` | 输入、内容校验或 CLI 参数错误（含 `CLI_USAGE`） |
| `3` | `CONFIG` | 配置读取、解析或 schema 错误 |
| `4` | `MANIFEST` | 清单 JSON、schema、版本、条目或校验和格式错误 |
| `5` | `IO` | 文件不存在、体积超限、原子写入失败 |
| `6` | `PATH_SECURITY` | 路径非法、越界、扩展名或深度不符 |

### 错误码速查

| 分类 | 错误码 | 级别 | 说明 |
| --- | --- | --- | --- |
| CONFIG | `CONFIG_INVALID`, `CONFIG_NOT_FOUND`, `CONFIG_INVALID_JSON`, `UNKNOWN_CONFIG_KEY`, `UNSUPPORTED_ENCODING`, `UNSUPPORTED_LINE_ENDING`, `CONFIG_OUT_OF_RANGE` | error | 配置文件与字段校验失败 |
| MANIFEST | `UNSUPPORTED_VERSION`, `MANIFEST_INVALID_JSON`, `MANIFEST_INVALID_SCHEMA`, `INVALID_MANIFEST`, `MISSING_ARTICLES`, `INVALID_ENTRY`, `MISSING_FIELD`, `DUPLICATE_ID`, `DUPLICATE_PATH`, `MANIFEST_TOO_LARGE`, `INVALID_CHECKSUM` | error | 清单版本、结构、字段与唯一性错误 |
| IO | `MANIFEST_NOT_FOUND`, `ARTICLE_NOT_FOUND`, `FILE_TOO_LARGE`, `ATOMIC_WRITE_FAILED` | error | 文件读取、大小限制与原子写入失败 |
| VALIDATION | `CHECKSUM_MISMATCH`, `INVALID_INPUT`, `INVALID_UTF8` | error | 校验和不匹配、非法输入与无效 UTF-8 |
| VALIDATION | `UTF8_BOM`, `NON_LF_LINE_ENDINGS`, `OBFUSCATED_URLS`, `INSECURE_URLS`, `UNRESOLVED_PLACEHOLDERS` | warning | 编码与原文推广/占位符审计发现 |
| VALIDATION | `FRONTMATTER_UNCLOSED`, `FRONTMATTER_INVALID_SYNTAX`, `FRONTMATTER_DUPLICATE_KEY`, `FRONTMATTER_MISSING_TITLE` | error | frontmatter 结构与必填字段错误 |
| VALIDATION | `EMPTY_DOCUMENT`, `FIRST_HEADING_NOT_H1`, `SKIPPED_HEADING_LEVEL`, `HEADING_LEVEL_OUT_OF_RANGE`, `EMPTY_HEADING`, `RAW_HTML_HEADING`, `UNCLOSED_CODE_FENCE`, `MALFORMED_LINK`, `EMPTY_LINK_LABEL`, `EMPTY_LINK_TARGET`, `EMPTY_SECTION`, `UNSAFE_LINK_SCHEME`, `UNSAFE_RELATIVE_LINK`, `RELATIVE_LINK_OUTSIDE_ROOT`, `RELATIVE_LINK_NOT_FOUND`, `BROKEN_ANCHOR` | error | Markdown 语法、结构、链接与锚点错误 |
| VALIDATION | `NO_HEADINGS` | warning | 文档缺少标题 |
| PATH_SECURITY | `INVALID_PATH`, `UNSAFE_PATH`, `INVALID_EXTENSION`, `PATH_DEPTH_EXCEEDED` | error | 相对路径安全违规 |

完整定义（含英文描述与分类映射）见 `src/errors/codes.js`；运行时可用 `getErrorMeta(code)`、`exitCodeForCategory(category)` 与 `createContentError(code, message, details)` 查询和构造。

## 迁移说明

### 从 v1 基线迁移到当前工作区

1. 若根目录仍保留原始文章 `2026精品观察：博彩业-知乎城事.md`，执行 `node scripts/migrate-article.mjs` 完成迁移与清单登记；已迁移状态下脚本会重新规范化正文并刷新 SHA-256，不会重复追加条目。
2. 原文只做三项无损格式修复：移除 UTF-8 BOM、CRLF → LF、将损坏的 `<strong><h1> ... </h1></strong>` 修复为 `# ` 一级标题；其余推广文本与 AI 资讯拼接内容保持原样。
3. 使用 `node scripts/validate-content.mjs --strict --human` 确认校验和为 0 错误；3 条 warning 为原文固有发现，属预期。
4. 使用 `node scripts/check.mjs --human` 验证格式、静态检查、35 个单元测试、内容校验与构建预演全部通过。

### 从旧版脚本入口迁移

| 旧入口 | 新入口 |
| --- | --- |
| `node scripts/audit-content.mjs [options]` | `node scripts/validate-content.mjs [options]` 或 `node scripts/cli.mjs validate [options]`（旧入口保留为兼容包装） |
| `node src/cli/index.js <command>` | `node scripts/cli.mjs <command>` |
| 直接调用 `src/content.js` 内部实现 | 仍可通过 `src/content.js` 统一入口导入；细分实现位于 `src/config.js`、`src/manifest.js`、`src/loader.js` |

### 清单与配置兼容

- 清单 `version` 固定为 `1`；版本不匹配会返回 `UNSUPPORTED_VERSION`。
- `config/defaults.json` 中的路径字段为相对路径（除 `contentDir`/`articlesDir` 可绝对）；清单 `config` 中不允许出现 `configFile` 与 `cwd`。
- 读取文章时默认先做 LF 规范化再计算 SHA-256；如需核验原始字节，设置 `loading.verifyChecksum: false` 或自行比对源文件。

## 内容基线审计结论

对根目录原始文件 `2026精品观察：博彩业-知乎城事.md` 的审计结果：

- 编码：UTF-8 **带 BOM**，换行符 **CRLF**（934 行 / 39848 字节）。
- 标题层级：仅 1 个标题，且为损坏的 `<strong><h1> ... </h1></strong>` 内联 HTML 结构；已修复为 Markdown `# ` 一级标题。
- 链接：0 个 Markdown 链接、6 个图片链接、9 处裸 URL（其中 3 处含 Unicode 混淆字符，指向博彩推广域）。迁移时**保留原文内容**，仅做 BOM 移除、CRLF→LF 与标题标签修复，不改写或删除原文中的推广文本。
- 占位符：`更新时间：{时间}` 原文出现 2 处；当前清单审计统计为 1 个模板占位符 token，未替换。
- 其余正文包含大量博彩站群条目与 AI 资讯摘要拼接文本；原文如实保留，供后续里程碑清洗与拆解。

## 安全说明

原始文章中的博彩推广链接与混淆域名仅作为被审计的原始内容存放，不应被解释为推荐或有效链接；任何渲染与发布流程都应先清洗或屏蔽此类内容。构建器在输出时默认使用 `unsafeLinkPolicy: 'neutralize'` 中和危险链接。

所有文件路径均经过 `src/core/pathSafety/index.js` 校验（拒绝绝对路径、`..`、NUL 与控制字符、非法扩展名和超深路径），文件读取受 `limits` 字节上限与严格 UTF-8 校验约束，写入通过临时文件 + fsync + rename 保证原子性。详见 [docs/architecture.md](docs/architecture.md)。

## 贡献

提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，并运行 `node scripts/check.mjs --human`。
