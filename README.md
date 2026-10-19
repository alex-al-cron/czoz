# czoz 内容仓库

本仓库管理一篇从知乎城事迁移而来的原始文章，并提供内容审计、清单校验与迁移脚本，作为后续重构的基线。

## 目录结构

```text
.
├── content/
│   ├── articles/                  # 文章正文（UTF-8 无 BOM、LF 换行）
│   │   └── 2026精品观察：博彩业-知乎城事.md
│   └── manifest.json              # 内容清单：版本、文章元数据与 SHA-256 校验和
├── src/
│   ├── audit.js                   # 编码检测、规范化、标题层级/链接/占位符审计
│   └── content.js                 # 清单 schema 校验、路径安全与内容加载
├── scripts/
│   ├── migrate-article.mjs        # 将根目录原始文章迁移至 content/articles/ 并登记清单
│   └── audit-content.mjs          # 按清单校验文章并输出审计报告
├── tests/                         # node --test 单元测试
└── CHANGELOG.md
```

