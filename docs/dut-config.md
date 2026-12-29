# DUT 整体结构图配置

```sh
bin/doc-diagrams dut examples/dut-system.json --check
bin/doc-diagrams dut examples/dut-system.json --out diagrams
bin/doc-diagrams dut examples/dut-dense.json --out diagrams/dense --format svg
```

源码环境用 `node bin/doc-diagrams.mjs` 调用同一入口。默认生成 `dut.svg` 和 2× 的 `dut.png`。建议文档嵌入 SVG。需要携带中文字体效果时用 PNG。DUT 模式使用 [独立 JSON Schema](../schemas/dut.schema.json)。

## 从小配置开始

```json
{
  "version": 1,
  "kind": "dut",
  "modules": [
    {"id": "source", "name": "请求发起端"},
    {
      "id": "dut", "name": "数据搬运 DUT",
      "ports": [{"id": "in", "direction": "in", "side": "west", "width": 128}],
      "modules": [
        {"id": "parse", "name": "请求解析"},
        {"id": "buffer", "name": "缓冲管理"}
      ]
    }
  ],
  "busTypes": [{"id": "data", "name": "数据总线", "width": 128, "color": "#0B7468"}],
  "connections": [
    {"id": "input", "type": "data", "from": "source", "to": "dut:in", "role": "main"},
    {"id": "ingress", "type": "data", "from": "dut:in", "to": "parse", "role": "main"},
    {"id": "buffered", "type": "data", "from": "parse", "to": "buffer"}
  ]
}
```

## 配置规则

| 字段 | 维护规则 |
| --- | --- |
| `modules` | 模块 `id` 全图唯一。写真实模块名和实际包含关系。只有显式的父模块才绘制容器。父模块支持浅色 `fill` 和 `collapsed: true`。 |
| `ports` | 端口 ID 在所属模块内唯一。用 `模块ID:端口ID` 引用，省略端口时自动选择模块边缘。端口方向为 `in`、`out`、`bidirectional`，从容器外侧看。容器内的输入端口可以给子模块发送信号，输出端口可以接收子模块结果。 |
| `ports[].side` | 为 `north`、`east`、`south` 或 `west`。同侧端口按数组顺序在图上从左到右或从上到下排。 |
| `busTypes` | 类型 ID 和名称各自唯一。每个已出图的类型占左上角图例一项。可选 `description` 留给配置作者，`color` 可用于固定项目或跨图统一用色。 |
| `connections` | 每条连接声明独立 ID、总线类型及起止端点。`direction` 默认 `forward`，设为 `bidirectional` 时在两端画方向标记。需要控制主路径时可给对应连接设 `role: "main"`。 |
| `label` 和 `width` | `label` 可选，默认只画线路和箭头。同类型的多路连接需要消歧时，可以只标其中一条。端口、类型及连接可声明位宽，已声明的位宽须一致。位宽和载荷说明留在配置或接口文档。 |
| `direction` | 自动布局方向，默认为 `right`，另支持 `down`。 |
| `lineStyle` | 默认 `color`。灰度稿可设为 `print`，生成黑色连线和编号标记，编号同时出现在左上角图例中。 |
| `boundaryMarkers` | 默认 `false`，示例均关闭。设为 `true` 在系统或子系统的已连接具名边界端口画小方块。可改为 `{"shape":"circle"}`、`{"shape":"diamond"}` 或自定义多边形。 |
| `colorSeed` | 可选的非负 32 位整数。设为不同值可重新分配自动颜色，同一配置重复生成时可复现。显式 `color` 优先。 |

通过 `collapsed: true` 收起一个子系统时，图面仍保留该系统与其他模块的连线。系统内部的连线在展开视图中显示。用 [完整样例](../examples/dut-dense.json) 对照。单栏排版优先使用概览和展开图，全文宽度足够时可直接使用完整图。

自动配色从有足够背景对比度的候选色中选取。每次优先选与现有颜色最近距离最大的候选色，距离在 Oklab 中计算。显式颜色也参与比较。同一组类型 ID 配合相同种子会得到可重现的分配，同类型的多条连线共用图例和颜色。对跨文档的颜色有严格约定时，显式写 `color`。大量类型仍可分配不同颜色，密集图或灰度打印可使用 `print` 的编号辅助识别。自定义总线色需满足相对亮度至多 0.22，自定义父模块底色至少 0.78。

自定义形状使用以端口为中心、范围在 `[-1, 1]` 的顶点坐标。以下配置会画三角形。

```json
{"boundaryMarkers":{"shape":"polygon","points":[[0,-1],[1,0.65],[-1,0.65]]}}
```

## 布局和判读

Eclipse ELK Layered 对模块分层，拥挤时安排通道和正交路由。显式端口由其所属模块、固定侧和顺序决定。关闭边界标记时，连线仍准确连接具名端口。圆点表示共有线段分支，交叉处的小间隙表示两条线路不相连。图例只由彩线和总线类型组成。DUT 外框内的名称是输入里的模块名。

参考工业框图的层级和连线后，保留宏观模块边界、正交总线和简洁的线色映射。 [OpenTitan Earl Grey 总览](https://opentitan.org/book/hw/top_earlgrey/doc/specification.html#overview) · [AMD AXI Interconnect 框图](https://docs.amd.com/r/en-US/pg059-axi-interconnect/Product-Specification) · [Intel Agilex 总线图例](https://cdrdv2-public.intel.com/667113/mnl-1100-683567-667113.pdf#page=89) · [ELK Layered](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html)

自动验收可运行 `python tests/check_dut.py`。该入口检查小型图、两级嵌套的完整图及折叠图、13 类总线、线旁可选标签、灰度编号、固定端点、SVG/PNG 及常见配置错误。
