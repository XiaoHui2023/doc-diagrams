# 流程图配置

UTF-8 JSON。入口为 `doc-diagrams flowchart <config.json>`，配置结构见 [JSON Schema](../schemas/flowchart.schema.json)。

| 字段 | 用法 |
| --- | --- |
| `version`, `kind` | `1` 和 `"flowchart"` |
| `title`, `subtitle` | 可选的 SVG 无障碍元数据，支持中英文。仅供辅助技术读取。 |
| `direction` | `down`（缺省）或 `right` |
| `theme` | 可省略。显式填写时使用 `mono` |
| `nodes` | 节点列表，每项有唯一 `id`、`type`、`label`，可附 `detail` |
| `edges` | 连接列表，每项有 `from`、`to`，可附 `label`、`type` 和 `returnRoute` |

节点类型为 `start`、`action`、`decision`、`success`、`error`。一个开始节点，普通动作只有一个后继，判断至少两个命名且名称不重复的分支，结果节点没有出线。所有节点应从开始可达且可走向至少一个结果。可以有等待回环。

线型 `normal` 表示一般路径，`retry` 表示等待或重试，`error` 表示错误。重试要命名。`returnRoute: true` 让回边反向参与自动布局以减少对主线的拉扯，最终箭头仍从 `from` 指到 `to`。

图示为验证文档的流程描述。示例的超时是验证用例的观察和报错策略，不是 ready/valid 协议规定的时限。可参考 [完整示例](../examples/stream-buffer.json)。
