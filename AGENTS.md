# AI Agent 维护约定

1. 从规范、RTL 描述或验证计划提取实际事件、判断条件和结果。以 `examples/stream-buffer.json` 为模板，保持 `version: 1`、`kind: "flowchart"` 和稳定节点 ID。
2. 先编辑 JSON，再运行 `doc-diagrams flowchart <配置> --check`。错误含文件名及字段或节点位置。确认分支完整、判定互斥，等待回环终点明确，每个路径都有可能结束。
3. 运行同一入口生成黑白 SVG 和 PNG。按文档目标宽度检查图中实际箭头指向、标签、判断形状和结果区。只在回环影响主线布局时设置 `returnRoute`。
4. [配置手册](docs/flowchart-config.md) 给出字段，[设计与测试](docs/flowchart-design.md) 说明视觉规则、指标和回归方法。流程配置是语义来源，图片由生成命令更新。

## DUT 整体结构图

1. 从架构说明或 RTL 提取宏观模块归属、边界端口和总线类型。以 `examples/dut-system.json` 为模板，保持 `version: 1`、`kind: "dut"` 和稳定的模块、端口、类型 ID。
2. 先用 `doc-diagrams dut <配置> --check` 校验，再用相同入口生成图。端口方向、位宽和模块归属应能从原设计核对。优先用 `type` 引用总线，密集图可对照 `examples/dut-dense.json`。
3. 检查左上角图例、同类颜色、总线起止位置和实际目标宽度下的可读性。保留默认的无线旁文字，只有实例确实需要区分时才设置 `label`。 [DUT 配置手册](docs/dut-config.md)
