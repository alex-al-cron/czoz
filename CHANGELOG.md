# Changelog

所有显著变更记录于此，按时间倒序排列。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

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
