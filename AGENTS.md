# AI Agent 维护约定

1. 从规范、RTL 描述或验证计划提取实际事件、判断条件和结果。以 `examples/stream-buffer.json` 为模板，保持 `version: 1`、`kind: "flowchart"` 和稳定节点 ID。
2. 先编辑 JSON，再运行 `doc-diagrams flowchart <配置> --check`。错误含文件名及字段或节点位置。确认分支完整、判定互斥，等待回环终点明确，每个路径都有可能结束。
3. 运行同一入口生成 SVG 和 PNG。检查图中实际箭头指向、标签、判断形状及结果区。用文档目标宽度和黑白主题复检。只在回环影响主线布局时设置 `returnRoute`。
4. [配置手册](docs/flowchart-config.md) 给出字段，[设计与测试](docs/flowchart-design.md) 说明视觉规则、指标和回归方法。流程配置是语义来源，图片由生成命令更新。
