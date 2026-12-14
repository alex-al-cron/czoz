# 贡献规范

感谢参与 czoz 的维护。本项目零第三方依赖，所有代码与文档均需保持可直接在 Node.js 22+ 上运行与检查。

## 开发环境

- Node.js 22 或以上（使用原生 ESM、`node --test`）
- 无需 `npm install`；不要引入运行时第三方依赖
- 文本规范：UTF-8 无 BOM、LF 换行、无行尾空格、无 Tab 字符、文件末尾恰好一个换行符（由 `scripts/check-format.mjs` 强制执行）

## 目录约定

| 目录 | 职责 |
| --- | --- |
| `src/cli/` | 参数解析、命令注册、分发与输出格式化 |
| `src/core/` | 纯逻辑模块（配置 schema、路径安全、规范化、校验器、构建、摘要） |
| `src/errors/` | 错误码目录与领域异常类；`src/errors.js` 为兼容入口 |
| `src/utils/fsSafe/` | UTF-8 校验、限量读取、原子写入 |
| `scripts/` | `node scripts/<name>.mjs` 可执行入口与独立检查脚本 |
| `tests/` | `node --test` 单元测试与临时目录辅助函数 |
| `config/` | 默认配置 |
| `content/` | 文章正文与清单（原文内容需谨慎改动） |
| `docs/` | 架构与配置参考文档 |

模块拆分遵循「入口兼容、实现内聚」：修改 `src/content.js` 等兼容入口的导出时，确保再导出集合保持向后兼容；新能力优先放到 `src/core/` 的对应子模块，再由上层入口组合。

## 编码约定

- 使用 ESM (`import` / `export`)，源码文件名使用 `.js`，可执行入口使用 `.mjs`。
- 公共函数与类附带 JSDoc 注释，说明行为、参数与边界。
- 不要吞掉异常：使用 `src/errors/` 中的领域异常与稳定错误码，携带结构化 `details`。
- 新增错误码必须同步更新 `src/errors/codes.js`、README 错误码表与 CHANGELOG。
- 所有文件路径必须经过 `src/core/pathSafety/index.js` 或 `src/config.js` 的路径解析，禁止直接拼接用户输入到文件系统路径。
- 文件写入优先使用 `src/utils/fsSafe/index.js` 的原子写入工具。
- 新增配置项必须同步更新 `config/defaults.json`、`src/core/configSchema/index.js`、`docs/configuration.md` 与 `tests/config.test.js`。

## 测试要求

- 使用 Node.js 内置 `node:test` 与 `node:assert/strict`；临时文件与目录通过 `tests/helpers.js` 创建并清理。
- 每个新增或修改的核心逻辑都应覆盖正常路径、边界值与异常路径（错误码、退出码、幂等性）。
- 提交前运行：

```bash
node --test
node scripts/check-format.mjs --human
node scripts/check-lint.mjs --human
node scripts/check.mjs --human
```

`node scripts/check.mjs` 会依次执行格式检查、静态检查、单元测试、内容校验与构建预演，任一步失败即短路。

