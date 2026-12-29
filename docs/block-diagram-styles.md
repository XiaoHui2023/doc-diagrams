# 浅色文档框图风格

SVG 画布透明，PNG 的空白区域带透明通道，图中留白显示所在文档页的底色。系统、子系统与模块可以使用局部底色。`style` 选择视觉风格，`theme` 决定图例与线旁文字的默认显示。省略 `style` 时使用 `publication`。例如彩色 RTL 用 `{"theme":"rtl","style":"classic"}`，平台可用 `{"theme":"platform","style":"outline"}`。

```sh
bin/doc-diagrams block-diagram examples/styles/blueprint.json --out diagrams/blueprint
```

## 九套完整配置

九份样例用同一组端口、模块、总线及四个关系名比较样式。拷贝配置时，先选择 `style`，再按业务填模块和连接。

| 风格 | 使用场景与具体取舍 | 配置 |
| --- | --- | --- |
| `classic` | 通用架构说明。浅蓝系统、浅绿子系统、逐级清晰的灰蓝边框，线宽 2.5 px。 | [经典](../examples/styles/classic.json) |
| `compact` | 小型拓扑且页面版心有限。Roboto、紧凑分层、7 × 6 px 实心箭头；文字或线路密集时应重新看交叉数。 | [紧凑](../examples/styles/compact.json) |
| `publication`（默认） | 黑白文档或打印。画布与框内透明，直角细线，图例使用原始总线名，线路无自动数字标记。 | [黑白出版](../examples/styles/publication.json) |
| `blueprint` | 端口与接口文档。低饱和蓝只位于系统和子系统；IBM Plex Mono 适合技术缩写与数字。 | [工程蓝图](../examples/styles/blueprint.json) |
| `daylight` | 平台架构一览。薄荷色与淡蓝分层，Roboto 和大圆角。 | [清透绿蓝](../examples/styles/daylight.json) |
| `warm` | 暖白或中性的设计说明。米色仅用于框内，边线采用深暖棕色。 | [暖纸](../examples/styles/warm.json) |
| `outline` | 让网页底色同时穿过框内和框外。中性的描边、空心箭头与透明模块框。 | [轻量线框](../examples/styles/outline.json) |
| `contrast` | 缩小、投影或视认性要求较高时。较粗边框与线条，连接文字使用粗体。 | [高对比](../examples/styles/contrast.json) |
| `presentation` | 宽屏演示。系统、模块、连接文字为 23 / 19 / 16 px，箭头长宽为 12 × 10 px。 | [演示](../examples/styles/presentation.json) |

旧 `style: "dark"` 仍能读取并迁移到 `outline`。旧 `visual.background` 接受原值，导出时直接使用透明画布。旧的浅色字或浅色线自定义如未达到可读性门槛，替换为当前风格的默认墨色。`publication` 不添加图例序号或线路数字徽标，配置中的业务数字原样显示。图例在黑白模式下用于列出类型，需逐条识别线路时可写 `label`，或设 `lineStyle: "color"` 恢复分类色。

## 可组合的设计参数

| 设计维度 | 参数与范围 | 设计依据与检查 |
| --- | --- | --- |
| 方向与层级 | `direction: right/down`，嵌套 `modules`，可按文档粒度设 `collapsed`。 | 横向适合宽版文档；跨层多、页面窄时测纵向。验证端口所属框、路线起止、分支和绕线。 |
| 密度与留白 | `visual.layout.margin` 12–48，`nodeGap` 12–80，`layerGap` 20–180，`groupPadding` 12–48，`moduleMinWidth` 72–260，`labelMaxWidth` 90–380，均为 px。 | 间距是下限。标签需要留位时 ELK 可拉开，标签几何需要时会复排。框间距改善留白时也要核对画布缩放、交叉、转折及绝对线长。 |
| 类型与文字 | `theme`、`legend`、`connectionLabels: none/explicit/type`、连接 `label`、`legendColumns` 1–12 和 `legendSwatchWidth` 12–48 px。 | 图例用于总线识别。平台用统一色并保留必要关系名。逐条检查线名与所属线路，省略重复的语义，图例过长时换行。 |
| 字体与层次 | `font: noto-sans/roboto/plex-mono`，`systemText`、`moduleText`、`connectionText`、`legendText` 分别设 `size` 9–48 px 和 `weight` 400/700，`textColor` 设全图墨色。 | 默认出版风格用 Roboto 显示拉丁字符，中文用 Noto Sans SC 和补字。选 `noto-sans` 时整图使用 Noto；`plex-mono` 适用于等宽拉丁字符。修改字号会重新测量。以发布后实际 CSS 宽度比较阅读尺寸。 |
| 线条与箭头 | `lineWidth` 0.8–6 px，`lineJoin: round/miter`，`arrowHead: filled/open`，`arrowLength` 4–22 px、`arrowWidth` 4–20 px。顶层 `lineColor` 优先于 `visual.lineColor`。 | 箭头表达方向。端点锁定端口边界。线条跨越时让低优先级线留出空隙；连续总线沿用相同颜色。 |
| 模块轮廓与填色 | `borderColor` 通配；`systemBorderColor`、`moduleBorderColor` 可分开设；对应线宽 0.6–5 px。`systemRadius` 0–28 px、`moduleRadius` 0–24 px。`systemFill`、`subsystemFill`、`moduleFill` 和大系统自己的 `fill` 支持十六进制色及 `none`。 | 对所有浅页面与局部颜色验收边线。用淡填色表层级，使用轮廓线时可全透。 |
| 分类色与打印 | `visual.palette`、`colorSeed`、各 `busTypes[].color`、`lineStyle: color/print`。 | 同类型固定同色，显式颜色优先。自动色在满足背景对比的候选中按 Oklab 距离拉开。其他风格显式切换到 `lineStyle: "print"` 时可使用编号。默认 `publication` 通过名称或标签表达类别。 |
| 端口提示 | `boundaryMarkers` 控制交界标记开关和形状，`boundaryMarkerSize` 4–14 px。 | 默认关闭；接口评审需要精确指出过界位置时开启。固定端口顺序和正交走线由 ELK 管理。 |
| 文档嵌入 | `--format svg/png/both`。SVG 保留文字编辑和缩放；PNG 输出二倍像素，并固定随包字体。 | 大图按容器宽度等比缩放。缩放后同时观察线宽和字号，复杂图可打开原件。 |

```json
{
  "theme": "platform",
  "style": "outline",
  "direction": "down",
  "connectionLabels": "explicit",
  "visual": {
    "font": "roboto",
    "lineColor": "#345367",
    "arrowHead": "open",
    "systemText": {"size": 19, "weight": 700},
    "connectionText": {"size": 14, "weight": 400},
    "layout": {"nodeGap": 26, "layerGap": 44, "groupPadding": 20, "labelMaxWidth": 160}
  }
}
```

为纵向图调整明确端口的 `side`，例如从西进东出变为从北进南出。纵向先交换布局轴，再恢复坐标，使跨层线路与固定端口和横向共享同一正交路由规则。为了保持一致的读图习惯，图例锚点保持左上角，可见标题由文档提供，标签无需底框。布局始终使用 ELK Layered。 [ELK 端口与分层布局](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html) · [ELK 间距](https://eclipse.dev/elk/documentation/tooldevelopers/graphdatastructure/spacingdocumentation.html)

## 实测与选型

合成到白色 `#FFFFFF`、冷灰 `#F1F5F9` 与暖白 `#FAF7F2` 页面做检查。九份样图均无 SVG 画布矩形，PNG 四角均为零 Alpha。以三种页面色和所有局部填色计算，最低文字、线路和模块边框对比分别为 **10.96:1、3.61:1 和 3.97:1**。按 W3C 的 4.5:1 与 3:1 阈值分别筛查文字与理解图形所需的线和边界。源文件预检还验证端点位置、正交性、无穿越无关模块、复杂纵向图中的系统名避线、总线图例一致性与灰阶编号。 [W3C 文字对比](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C 图形对比](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

同拓扑样图有 7 个框、8 条线路、4 个转折，均未需要交叉遮断。紧凑版宽 982 px，经典版 1110 px，演示版 1273 px。按 768 px 页面显示时，主要文字的最小等效字号只有 9.4–9.7 px；按 1024 px 显示约为 12.0–13.0 px。判断窄栏效果应结合原图宽度和标签密度。

复杂样例有 16 个框与 26 条线。横向经典版为 1524 × 430 px，34 个转折与 3 个交叉遮断；紧凑版为 1416 × 648 px，但转折增至 51 个、交叉遮断增至 13 个。这个输入的首选横向方案是经典版。窄栏方案用纵向线框，仅标注四条关键流。实测为 648 × 1101 px、30 个转折和 3 个交叉遮断，在 768 px 版心保持 14 px 最小文字。

## 参考

- OpenTitan 的功能域组织帮助区分系统与子模块，C4 的关系表达帮助决定何时直接在线旁写关系名。 [OpenTitan](https://opentitan.org/book/hw/top_earlgrey/doc/specification.html#overview) · [C4](https://c4model.com/diagrams/notation)
- Carbon 的分类色思路适合总线，ELK 负责固定端口与正交路线。图形的视觉比较同时关注交叉、转折及边间距。 [IBM Carbon](https://carbondesignsystem.com/data-visualization/color-palettes/) · [图布局可读性研究](https://pure.tue.nl/ws/portalfiles/portal/221570501/1_s2.0_S016412122200125X_main.pdf)
- HTTP Archive 的 2025 网页 CSS 样本中，约 10%–10.7% 页面声明 Roboto，居该报告文字字体之首。网页声明统计无法代表全球跨媒介字体排序。微软将微软雅黑定位为简体中文屏幕字体，Windows 自带的微软雅黑与 Arial 要随应用重新分发时需要额外授权。公开离线包采用已获再分发许可的 Roboto 与 Noto，详见[运行库与字体来源](runtime-sources.md)。 [微软微软雅黑](https://learn.microsoft.com/en-us/typography/font-list/microsoft-yahei) · [微软字体再分发 FAQ](https://learn.microsoft.com/en-us/typography/fonts/font-faq#redistribution-and-extended-rights)。 [Web Almanac](https://almanac.httparchive.org/en/2025/fonts) · [Google Noto](https://design.google/library/open-source-custom-fonts-google) · [IBM Plex](https://www.ibm.com/design/language/typography/typeface/)
