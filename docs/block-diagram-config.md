# 通用框图配置

```sh
bin/doc-diagrams block-diagram examples/block-rtl.json --check
bin/doc-diagrams block-diagram examples/block-rtl.json --out diagrams
bin/doc-diagrams block-diagram examples/block-platform.json --out diagrams/platform
bin/doc-diagrams block-diagram examples/block-dense.json --out diagrams/dense --format svg
```

源码环境用 `node bin/doc-diagrams.mjs` 调用同一入口。默认生成 `block-diagram.svg` 和 2× 的 `block-diagram.png`。建议文档嵌入 SVG。需要携带中文字体效果时用 PNG。框图模式使用 [独立 JSON Schema](../schemas/block-diagram.schema.json)。

## 快速选择预设

| 用途 | 配置 | 图面 |
| --- | --- | --- |
| RTL 结构 | `"theme": "rtl"` | 彩色线路、左上角图例、无线旁文字。 [示例](../examples/block-rtl.json) |
| 验证环境或平台 | `"theme": "platform"` | 关闭图例，线路和箭头统一为深蓝灰 `#334155`。线旁优先显示 `label`，省略时使用连接类型名。 [示例](../examples/block-platform.json) |
| 黑白出版 | 省略 `theme` 和 `style` | 净黑统一线色、透明画布。保留配置里的显式关系名。 [示例](../examples/styles/publication.json) |

`theme` 选表达方式，`style` 选字号、边框、箭头等视觉风格。RTL 打开图例时使用总线分类色，即使沿用 `publication` 的直角与细线。单色模式统一线色并通过必要的线名表达关系。

- RTL 初始配置 `{"theme":"rtl","style":"classic"}`。同类型同色，图例左上，每种类型只有一项。
- 平台初始配置 `{"theme":"platform","style":"outline","connectionLabels":"explicit"}`。省略 `connectionLabels` 时，优先使用 `label`，否则显示类型名称。
- 黑白出版 `{"style":"publication","lineStyle":"print","legend":false}`。这是黑白输出，可只给关键线填 `label`。不生成数字或序号。

### 反例和迁移

| 反例 | `--check` 预期 | 改法 |
| --- | --- | --- |
| `{"legend":true,"lineStyle":"print","connectionLabels":"explicit"}` | `/lineStyle` 拒绝无分类色的图例。 | 印刷设 `legend:false`。需要图例时用彩色模式。 |
| `{"theme":"rtl","connectionLabels":"type"}` | `/connectionLabels` 拒绝重复展示总线类型。 | 采用 `none`。 |
| 图例中有「数据总线」，又给线路填 `label: "数据总线"` | `/connections/<序号>/label` 拒绝重复。 | 从类型图例读类别；仅在同类型有多条、需要消歧时显式使用 `connectionLabels: "explicit"` 并给出不同实例名，例如 `DMA0` 和 `DMA1`。单例和重复的实例名也会被拒绝。 |
| 旧 `lineStyle: "print"` 使用编号图例 | 印刷默认关闭图例并取消自动编号。显式打开图例要求改配置。 | 需要类别时在关键线上写名字，或者用彩色 RTL 版本。 |

用 `style` 可选择九种浅色风格，默认 `publication`。画布保持透明，`visual` 可分别覆盖箭头、字体层级、间距和轮廓。 [详细风格与验收规范](block-diagram-styles.md)

## 从小配置开始

```json
{
  "version": 1,
  "kind": "block-diagram",
  "modules": [
    {"id": "source", "name": "请求发起端"},
    {
      "id": "system", "name": "数据搬运系统",
      "ports": [{"id": "in", "direction": "in", "side": "west", "width": 128}],
      "modules": [
        {"id": "parse", "name": "请求解析"},
        {"id": "buffer", "name": "缓冲管理"}
      ]
    }
  ],
  "busTypes": [{"id": "data", "name": "数据总线", "width": 128, "color": "#0B7468"}],
  "connections": [
    {"id": "input", "type": "data", "from": "source", "to": "system:in", "role": "main"},
    {"id": "ingress", "type": "data", "from": "system:in", "to": "parse", "role": "main"},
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
| `busTypes` | 类型 ID 和名称各自唯一。图例开启时，每个已出图的类型占左上角图例一项。可选 `description` 留给配置作者，`color` 可用于固定项目或跨图统一用色。 |
| `connections` | 每条连接声明独立 ID、总线类型及起止端点。`direction` 默认 `forward`，设为 `bidirectional` 时在两端画方向标记。需要控制主路径时可给对应连接设 `role: "main"`。 |
| `label` 和 `width` | `label` 是连接实例名称，按出图选项显示。同类型的多路连接需要消歧时，可以只给其中一条指定名称。端口、类型及连接可声明位宽，已声明的位宽须一致。位宽和载荷说明留在配置或接口文档。 |
| `legend` | `true` 显示左上图例，`false` 关闭图例并将所有线路、箭头和分支点统一为 `lineColor`。 |
| `lineColor` | 图例关闭时的统一线色，经典风格默认深蓝灰 `#334155`。使用六位十六进制色值，并与图面底色满足 3:1 对比度。 |
| `connectionLabels` | `none` 隐藏线旁文字，`explicit` 只显示配置中的 `label`，`type` 优先显示 `label`，省略时用类型名。 |
| `direction` | 自动布局方向，默认为 `right`，另支持 `down`。 |
| `lineStyle` | 大多数风格默认 `color`，出版风格默认 `print`。打印模式关闭图例，沿用统一线色。显式打开图例时必须使用 `color`。 |
| `boundaryMarkers` | 默认 `false`，示例均关闭。设为 `true` 在系统或子系统的已连接具名边界端口画小方块。可改为 `{"shape":"circle"}`、`{"shape":"diamond"}` 或自定义多边形。 |
| `colorSeed` | 可选的非负 32 位整数。设为不同值可重新分配自动颜色，同一配置重复生成时可复现。显式 `color` 优先。 |

通过 `collapsed: true` 收起一个子系统时，图面仍保留该系统与其他模块的连线。系统内部的连线在展开视图中显示。用 [完整样例](../examples/block-dense.json) 对照。单栏排版优先使用概览和展开图，全文宽度足够时可直接使用完整图。

自动配色从有足够背景对比度的候选色中选取。每次优先选与现有颜色最近距离最大的候选色，距离在 Oklab 中计算。显式颜色也参与比较。同一组类型 ID 配合相同种子会得到可重现的分配，同类型的多条连线共用图例和颜色。对跨文档的颜色有严格约定时，显式写 `color`。大量类型仍可分配不同颜色，灰度打印可用简洁的线旁名称注明关键关系。自定义总线色需满足相对亮度至多 0.22，自定义父模块底色至少 0.78。

自定义形状使用以端口为中心、范围在 `[-1, 1]` 的顶点坐标。以下配置会画三角形。

```json
{"boundaryMarkers":{"shape":"polygon","points":[[0,-1],[1,0.65],[-1,0.65]]}}
```

## 布局和判读

Eclipse ELK Layered 对模块分层，拥挤时安排通道和正交路由。显式端口由其所属模块、固定侧和顺序决定。关闭边界标记时，连线仍准确连接具名端口。圆点表示共有线段分支。交叉但不相连时，默认用弧桥。图例只由彩线和总线类型组成。系统框内的名称是输入里的模块名。

用 `visual.crossing` 选择跨线方式。左右方向和端口走线继续由布局器确定。

| 配置值 | 交叉处的画法 |
| --- | --- |
| `bridge`（默认） | 半圆跨越，另一条线在弧顶留下透明缺口。 |
| `sharp` | 尖角跨越，适合技术线稿。粗线会自动放大下穿缺口。 |
| `square` | 用三个直线段绕出直角跨越，适合强调正交风格。 |
| `gap` | 路线保持原来的几何，在交叉点留断口。 |
| `none` | 原路线直接交叠，无跳线或间隙。适合遵循外部制图约定的图，交叉处的关系较难仅凭图面辨认。 |

`bridge`、`sharp` 和 `square` 在端口、拐角、标签、模块边界或分支点附近空间不足时，使用 `gap`。真实连接仍以分支圆点表示，箭头和端口锚点保持原有含义。

```json
{"visual":{"crossing":"sharp"}}
```

尖角和直接交叠可见于 draw.io，方形跨线可见于 Visio。 [draw.io 连接线样式](https://www.drawio.com/docs/manual/styles/connector-styles/) · [Visio 跳线样式](https://support.microsoft.com/en-us/visio/add-or-remove-connector-line-jumps)

参考工业框图的层级和连线后，保留宏观模块边界、正交总线和简洁的线色映射。 [OpenTitan Earl Grey 总览](https://opentitan.org/book/hw/top_earlgrey/doc/specification.html#overview) · [AMD AXI Interconnect 框图](https://docs.amd.com/r/en-US/pg059-axi-interconnect/Product-Specification) · [Intel Agilex 总线图例](https://cdrdv2-public.intel.com/667113/mnl-1100-683567-667113.pdf#page=89) · [ELK Layered](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html)

自动验收可运行 `python tests/check_block.py`。该入口检查小型图、两级嵌套的完整图及折叠图、13 类总线、线旁可选标签、图例与标签组合、固定端点、SVG/PNG 及常见配置错误。
