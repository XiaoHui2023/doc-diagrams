# AI Agent 维护约定

1. 从规范、RTL 描述或验证计划提取实际事件、判断条件和结果。以 `examples/stream-buffer.json` 为模板，保持 `version: 1`、`kind: "flowchart"` 和稳定节点 ID。
2. 先编辑 JSON，再运行 `doc-diagrams flowchart <配置> --check`。错误含文件名及字段或节点位置。确认分支完整、判定互斥，等待回环终点明确，每个路径都有可能结束。
3. 运行同一入口生成黑白 SVG 和 PNG。按文档目标宽度检查图中实际箭头指向、标签、判断形状和结果区。只在回环影响主线布局时设置 `returnRoute`。
4. [配置手册](docs/flowchart-config.md) 给出字段，[设计与测试](docs/flowchart-design.md) 说明视觉规则、指标和回归方法。流程配置是语义来源，图片由生成命令更新。

## 通用框图

1. 从架构说明或 RTL 提取宏观模块归属、边界端口和总线类型。以 `examples/block-rtl.json` 为模板，保持 `version: 1`、`kind: "block-diagram"` 和稳定的模块、端口、类型 ID。
2. 先用 `doc-diagrams block-diagram <配置> --check` 校验，再用相同入口生成图。端口方向、位宽和模块归属应能从原设计核对。优先用 `type` 引用总线，密集图可对照 `examples/block-dense.json`。
3. 按用途选彩色 RTL 图例、单色平台标签或默认黑白出版。不要在同一张普通示范图中重复写总线图例与线旁类型。按目标版心检查箭头方向、线宽、系统名和模块名的字体层级。 [框图配置手册](docs/block-diagram-config.md)

## 上传与发布

每次修改完成并通过验收后，在同一交付中提交并推送到公开仓库，同时更新现有的 `v0.2.0` Release。沿用一个 Linux x86_64 通用离线包与配套校验文件，保持 tag、源码提交和公开资产一致。用户明确要求暂缓时按当次范围执行。

从待发布的 Git 源码快照打包，让归档与提交字节一致。用最终包完成断网回归，再从公开链接匿名下载，复验摘要和实际出图。滚动更新时保留上一版附件，等新版公开下载验收通过后再清理。记录本次失败及恢复方法，交付以发布链接和可复核结果为准。[离线验收](docs/offline-validation.md)
