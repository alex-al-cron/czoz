# 贡献规范

感谢参与 czoz 的维护。本项目零第三方依赖，所有代码与文档均需保持可直接在 Node.js 22+ 上运行与检查。

## 开发环境

- Node.js 22 或以上（使用原生 ESM、`node --test`）
- 无需 `npm install`；不要引入运行时第三方依赖
- 文本规范：UTF-8 无 BOM、LF 换行、无行尾空格、无 Tab 字符、文件末尾恰好一个换行符（由 `scripts/check-format.mjs` 强制执行）

