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

