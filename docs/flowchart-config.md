# 流程图配置

UTF-8 JSON。入口为 `doc-diagrams flowchart <config.json>`，配置结构见 [JSON Schema](../schemas/flowchart.schema.json)。

| 字段 | 用法 |
| --- | --- |
| `version`, `kind` | `1` 和 `"flowchart"` |
| `title`, `subtitle` | 可选的 SVG 无障碍元数据，支持中英文。仅供辅助技术读取。 |
| `direction` | `auto` 比较纵向和横向，或显式指定 `down`、`right`。省略时，小图纵向，10 个及以上节点自动比较。 |
| `theme` | 可省略。显式填写时使用 `mono` |
| `nodes` | 节点列表，每项有唯一 `id`、`type`、`label`，可附 `detail` |
| `edges` | 连接列表，每项有 `from`、`to`，可附 `label`、`type` 和 `returnRoute` |

节点类型为 `start`、`action`、`decision`、`success`、`error`。一个开始节点，普通动作只有一个后继，判断至少两个命名且名称不重复的分支，结果节点没有出线。所有节点应从开始可达且可走向至少一个结果。可以有等待回环。

`normal`、`retry`、`error` 分别记录正常、重试和错误的语义。重试条件要写明。图面统一使用黑色实线箭头，画布和形状底色透明。

图示为验证文档的流程描述。示例的超时是验证用例的观察和报错策略，不是 ready/valid 协议规定的时限。可参考 [完整示例](../examples/stream-buffer.json)。

## 研究原型的显式端点

`fromAnchor` 和 `toAnchor` 可选，取 `north`、`east`、`south`、`west`。
菱形使用相应顶点，矩形使用相应边中央。同一节点的显式出线角不可重复。
省略字段沿用自动端点。相对固定的出口可能增加转折或交叉。
标记为 `returnRoute: true` 的边与主线发生交叉时，工具会让 ELK 比较外围回线方案。只在回线交叉减少且不会增加总体交叉、主体逆向或穿过节点和标签时采用该方案。连线方向始终由 `from` 到 `to`。
复杂图会比较不同节点放置方式和紧凑间距，优先避开节点和标签，再减少交叉，最后比较 720 px 版心下的字号和图面大小。横向图很宽时可使用 `auto` 或 `down` 重新生成。参见 [复杂事务示例](../examples/complex-transaction.json)。
