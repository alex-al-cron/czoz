# 配置参考

所有默认值集中在 `config/defaults.json`。配置对象由 `src/config.js` 的 `loadConfig()` 解析，字段合法性由 `src/core/configSchema/index.js` 的 `validateConfigObject()` 检查。

## 优先级

从低到高：

1. `config/defaults.json`（`DEFAULT_CONFIG`）
2. `--config <file>` 指定的 JSON 配置文件
3. `content/manifest.json` 中的顶层 `config` 对象（不允许 `configFile`、`cwd` 等运行时键）
4. 显式传入的选项 / CLI 参数（如 `--content-dir`）

嵌套分区 `pathRules`、`loading`、`limits`、`write` 做浅合并，即配置文件只需写出要覆盖的字段。

## 顶层字段

| 字段 | 类型 | 默认值 | 校验规则 |
| --- | --- | --- | --- |
| `contentDir` | string | `"content"` | 非空字符串、无控制字符、不可含 `..`；允许绝对路径 |
| `manifestFile` | string | `"manifest.json"` | 相对路径、无 `..`、无控制字符，必须位于 `contentDir` 内 |
| `articlesDir` | string | `"articles"` | 相对路径或绝对路径，解析后不得逃逸 `contentDir` |
| `encoding` | string | `"utf-8"` | 仅支持 `utf-8` / `utf8`（大小写不敏感） |
| `lineEnding` | string | `"LF"` | 仅支持 `LF`、`CRLF`、`none` |
| `manifestVersion` | number | `1` | 必须等于 `DEFAULT_CONFIG.manifestVersion` (`1`) |
| `pathRules` | object | 见下 | 分区对象，键必须属于白名单 |
| `loading` | object | 见下 | 分区对象，键必须属于白名单 |
| `limits` | object | 见下 | 分区对象，键必须属于白名单 |
| `write` | object | 见下 | 分区对象，键必须属于白名单 |

运行时字段 `cwd`（工作目录覆盖）与 `configFile` 仅在显式选项中允许：`cwd` 必须是非空字符串，`configFile` 在 `readConfigFile` 中按项目根目录解析相对路径。未知顶层键返回 `UNKNOWN_CONFIG_KEY`。

## pathRules

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `allowBackslashes` | boolean | `false` | 是否允许路径中的 `\` 分隔符 |
| `allowDotSegments` | boolean | `false` | 是否允许 `.` 段；`..` 始终禁止 |
| `requireExtension` | boolean \| string | `".md"` | `false` 关闭扩展名检查；字符串须匹配 `/^\.[a-z0-9]+$/i` |
| `maxDepth` | integer | `16` | 路径最大层级，范围 `[1, 64]` |

违反规则时根据原因抛出 `INVALID_PATH`、`UNSAFE_PATH`、`INVALID_EXTENSION` 或 `PATH_DEPTH_EXCEEDED`（分类 `PATH_SECURITY`，退出码 `6`）。

## loading

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `verifyChecksum` | boolean | `true` | 文章加载时比对清单 SHA-256；不匹配抛 `CHECKSUM_MISMATCH` |
| `normalizeLineEndings` | boolean | `true` | 计算校验和前是否将 CRLF/CR 统一为 LF |
| `strict` | boolean | `false` | 加载流程的严格模式开关 |

## limits

| 字段 | 类型 | 默认值 | 允许范围 | 说明 |
| --- | --- | --- | --- | --- |
| `maxFileBytes` | integer | `10485760` (10 MiB) | `[1, 1073741824]` | 单篇文章最大字节数，超出抛 `FILE_TOO_LARGE` |
| `maxManifestBytes` | integer | `1048576` (1 MiB) | `[1, 134217728]` | 清单文件最大字节数；不得大于 `maxFileBytes` |
| `maxPathDepth` | integer | `16` | `[1, 64]` | 未显式设置 `pathRules.maxDepth` 时的路径深度上限 |
| `maxArticles` | integer | `1000` | `[1, 100000]` | 清单可声明的最大文章数，超出抛 `MANIFEST_TOO_LARGE` |

所有 `limits` 字段必须为整数，否则返回 `CONFIG_OUT_OF_RANGE`。`maxManifestBytes > maxFileBytes` 也会触发 `CONFIG_OUT_OF_RANGE`。

## write

| 字段 | 类型 | 默认值 | 允许范围 | 说明 |
| --- | --- | --- | --- | --- |
| `atomic` | boolean | `true` | — | 是否使用临时文件 + fsync + rename 原子写入 |
| `retries` | integer | `2` | `[0, 10]` | 原子写入失败重试次数，耗尽后抛 `ATOMIC_WRITE_FAILED` |

## 示例

### 自定义配置文件 `my-config.json`

```json
{
  "contentDir": "content",
  "manifestFile": "manifest.json",
  "limits": {
    "maxFileBytes": 2097152,
    "maxArticles": 100
  },
  "pathRules": {
    "maxDepth": 8
  }
}
```

```bash
node scripts/cli.mjs validate --config my-config.json --human
node scripts/build.mjs --config my-config.json --dry-run --human
```

