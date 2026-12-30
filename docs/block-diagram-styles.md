# 浅色文档框图风格

SVG 画布透明，PNG 的空白区域带透明通道，图中留白显示所在文档页的底色。系统、子系统与模块可以使用局部底色。`style` 选择视觉风格，`theme` 决定图例与线旁文字的默认显示。省略 `style` 时使用 `publication`。例如彩色 RTL 用 `{"theme":"rtl","style":"classic"}`，平台可用 `{"theme":"platform","style":"outline"}`。

```sh
bin/doc-diagrams block-diagram examples/styles/blueprint.json --out diagrams/blueprint
```

## 九套完整配置

九份样例使用同一拓扑。彩色样例用 RTL 图例，默认出版样例保留四个显式关系名。拷贝配置时，先选择 `style`，再按业务填模块和连接。

| 风格 | 使用场景与具体取舍 | 配置 |
| --- | --- | --- |
| `classic` | 通用架构说明。浅蓝系统、浅绿子系统、逐级清晰的灰蓝边框，线宽 2.5 px。 | [经典](../examples/styles/classic.json) |
| `compact` | 小型拓扑且页面版心有限。Roboto、紧凑分层、7 × 6 px 实心箭头；文字或线路密集时应重新看交叉数。 | [紧凑](../examples/styles/compact.json) |
| `publication`（默认） | 黑白文档或打印。画布与框内透明，直角细线，关键关系用显式标签，画布和框内为透明。 | [黑白出版](../examples/styles/publication.json) |
| `blueprint` | 端口与接口文档。低饱和蓝只位于系统和子系统；IBM Plex Mono 适合技术缩写与数字。 | [工程蓝图](../examples/styles/blueprint.json) |
| `daylight` | 平台架构一览。薄荷色与淡蓝分层，Roboto 和大圆角。 | [清透绿蓝](../examples/styles/daylight.json) |
| `warm` | 暖白或中性的设计说明。米色仅用于框内，边线采用深暖棕色。 | [暖纸](../examples/styles/warm.json) |
| `outline` | 让网页底色同时穿过框内和框外。中性的描边、空心箭头与透明模块框。 | [轻量线框](../examples/styles/outline.json) |
| `contrast` | 缩小、投影或视认性要求较高时。较粗边框与线条，连接文字使用粗体。 | [高对比](../examples/styles/contrast.json) |
| `presentation` | 宽屏演示。系统、模块、连接文字为 23 / 19 / 16 px，箭头长宽为 12 × 10 px。 | [演示](../examples/styles/presentation.json) |

旧 `style: "dark"` 仍能读取并迁移到 `outline`。旧 `visual.background` 接受原值，导出时直接使用透明画布。旧的浅色字或浅色线自定义如未达到可读性门槛，替换为当前风格的默认墨色。`publication` 不添加图例序号或线路数字徽标，配置中的业务数字原样显示。单色以 `label` 区分关系；彩色以 `theme: "rtl"` 显示分类色与图例。 [表达方式、反例和迁移](block-diagram-config.md#反例和迁移)

## 可组合的设计参数

| 设计维度 | 参数与范围 | 设计依据与检查 |
| --- | --- | --- |
| 方向与层级 | `direction: right/down`，嵌套 `modules`，可按文档粒度设 `collapsed`。 | 横向适合宽版文档；跨层多、页面窄时测纵向。验证端口所属框、路线起止、分支和绕线。 |
| 密度与留白 | `visual.layout.margin` 12–48，`nodeGap` 12–80，`layerGap` 20–180，`groupPadding` 12–48，`moduleMinWidth` 72–260，`labelMaxWidth` 90–380，均为 px。 | 间距是下限。标签需要留位时 ELK 可拉开，标签几何需要时会复排。框间距改善留白时也要核对画布缩放、交叉、转折及绝对线长。 |
| 类型与文字 | `theme`、`legend`、`connectionLabels: none/explicit/type`、连接 `label`、`legendColumns` 1–12 和 `legendSwatchWidth` 12–48 px。 | 图例用于总线识别。平台用统一色并保留必要关系名。逐条检查线名与所属线路，省略重复的语义，图例过长时换行。 |
| 字体与层次 | `font: noto-sans/roboto/plex-mono`，`systemText`、`moduleText`、`connectionText`、`legendText` 分别设 `font`、`size` 9–48 px 和 `weight` 400/700，`textColor` 设全图墨色。 | 默认出版系统名使用 Noto Sans，模块与线路拉丁字形使用 Roboto。中文使用 Noto Sans SC 与补字。选 `noto-sans` 时整图使用 Noto；`plex-mono` 适用于等宽拉丁字符。修改字号会重新测量。以发布后实际 CSS 宽度比较阅读尺寸。 |
| 线条与箭头 | `lineWidth` 0.8–6 px，`lineJoin: round/miter`，`arrowHead: filled/open`，`arrowLength` 4–22 px、`arrowWidth` 4–20 px，空心的 `arrowStrokeWidth` 0.6–5 px。顶层 `lineColor` 优先于 `visual.lineColor`。 | 箭头表达方向。端点锁定端口边界。跨线默认 `visual.crossing: "bridge"`，可用 `sharp`、`square`、`gap` 或 `none`。拥挤的桥形会退回断口；连续总线沿用相同颜色。 |
| 模块轮廓与填色 | `borderColor` 通配；`systemBorderColor`、`moduleBorderColor` 可分开设；对应线宽 0.6–5 px。`systemRadius` 0–28 px、`moduleRadius` 0–24 px。`systemFill`、`subsystemFill`、`moduleFill` 和大系统自己的 `fill` 支持十六进制色及 `none`。 | 对所有浅页面与局部颜色验收边线。用淡填色表层级，使用轮廓线时可全透。 |
| 分类色与打印 | `visual.palette`、`colorSeed`、各 `busTypes[].color`、`lineStyle: color/print`。 | 同类型固定同色，显式颜色优先。自动色在满足背景对比的候选中按 Oklab 距离拉开。显式 `print` 与彩色图例不能同时打开。默认 `publication` 通过名称或标签表达关系。 |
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
    "lineWidth": 2,
    "arrowLength": 10,
    "arrowWidth": 8,
    "arrowStrokeWidth": 1.6,
    "systemText": {"font": "noto-sans", "size": 19, "weight": 700},
    "moduleText": {"font": "roboto", "size": 15, "weight": 400},
    "connectionText": {"size": 14, "weight": 400},
    "layout": {"nodeGap": 26, "layerGap": 44, "groupPadding": 20, "labelMaxWidth": 160}
  }
}
```

为纵向图调整明确端口的 `side`，例如从西进东出变为从北进南出。纵向先交换布局轴，再恢复坐标，使跨层线路与固定端口和横向共享同一正交路由规则。为了保持一致的读图习惯，图例锚点保持左上角，可见标题由文档提供，标签无需底框。布局始终使用 ELK Layered。 [ELK 端口与分层布局](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html) · [ELK 间距](https://eclipse.dev/elk/documentation/tooldevelopers/graphdatastructure/spacingdocumentation.html)

## 箭头长、宽与描边

`lineWidth` 管线身粗细；`arrowLength` 管沿线方向的长度，`arrowWidth` 管箭头底边跨度。实心头的视觉分量由长宽控制，空心头另有 `arrowStrokeWidth` 描边。空心描边默认取线宽、2.8 px、箭头最小边的三分之一中的较小值。箭头底边必须宽于线身。显式描边须小于箭头长和宽的一半。箭头尖以实际端点为锚点，改线身粗细不会自动改变头部长宽。 [SVG markerUnits](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/markerUnits) · [Graphviz 箭头形状](https://www.graphviz.org/doc/info/arrows.html) · [Graphviz 线宽](https://graphviz.org/docs/attrs/penwidth/)

| 用途 | 箭头长 × 宽 | 线身 | 空心描边 | 数值均为 SVG px |
| --- | ---: | ---: | ---: | --- |
| 密集图 | 7 × 6 | 1.8 | — | 小实心头节省空间，留足邻近端口间距。 |
| 常规文档 | 9 × 7 | 2.3 | — | 实心头，底边约为线身的 3 倍。 |
| 轻量平台 | 10 × 8 | 2.0 | 1.6 | 空心头更轻，保留清晰方向。 |
| 演示 | 12 × 10 | 3.0 | — | 较大箭头与较粗线路并用，适合大版面。 |
| 反例 | 4 × 4 | 6.0 | — | 头比线还窄，方向尖头容易被吞没。 |
| 反例 | 18 × 18 | 1.0 | — | 头比线宽 18 倍，显得突兀，占用邻近端口和转弯空间。 |

上表是同一短线路的实测评审样例，比例属于项目视觉建议。发布时以实际 CSS 显示宽度换算尺寸，再核对头部、上下游间距和端点，尤其留意双向箭头和短线段。

## 字体层级与版心

- 出版默认系统名用 Noto 19 px / 700，小模块用 Roboto 15 px / 400，线旁用 Roboto 13 px / 400。Latin 字形由各自的字体提供，中文用 Noto Sans SC 与补字。RTL 的图例是独立的第四级文字。模块使用 400 让层级区别同时体现在字号和字重。
- `visual.font` 是全局回退。各 `visual.*Text.font` 可覆盖其一，适合只给技术缩写或接口名选等宽字体。主题默认优先同一中文字体，结合拉丁字形和字重区分层级。PNG 的混排按字形分段，分段内由字体渲染器绘制。布局使用随包字体的拉丁字宽和宽字符估算，验收要看实际大小，特别是长缩写和混排。
- 反例是系统、模块、线名都用 15 px / 400。字号和字重无差异，只能靠读者从位置倒推层级。另一反例是粗线、实心大箭头和线旁粗体同时加重，容易让线路抢过系统名。 [Carbon 字体层级](https://www.carbondesignsystem.com/building-blocks/foundations/typography/overview)

同一演示拓扑在 768 px 版心显示时，RTL 最小字约 10.4 px，平台和出版约 9.3 px。长关系图宜用更宽版心、纵向布局或可打开的 SVG 原件。配置测试核对透明通道、三种浅色背景与模块填色、线和边框的 3:1 对比、文字的 4.5:1 对比、真实字体、固定端点及复杂纵图标题避线。 [W3C 文字对比](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C 图形对比](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

## 参考

- OpenTitan 的功能域组织帮助区分系统与子模块，C4 的关系表达帮助决定何时直接在线旁写关系名。 [OpenTitan](https://opentitan.org/book/hw/top_earlgrey/doc/specification.html#overview) · [C4](https://c4model.com/diagrams/notation)
- Carbon 的分类色思路适合总线，ELK 负责固定端口与正交路线。图形的视觉比较同时关注交叉、转折及边间距。 [IBM Carbon](https://carbondesignsystem.com/data-visualization/color-palettes/) · [图布局可读性研究](https://pure.tue.nl/ws/portalfiles/portal/221570501/1_s2.0_S016412122200125X_main.pdf)
- HTTP Archive 的 2025 网页 CSS 样本中，约 10%–10.7% 页面声明 Roboto，居该报告文字字体之首。网页声明统计无法代表全球跨媒介字体排序。微软将微软雅黑定位为简体中文屏幕字体，Windows 自带的微软雅黑与 Arial 要随应用重新分发时需要额外授权。公开离线包采用已获再分发许可的 Roboto 与 Noto，详见[运行库与字体来源](runtime-sources.md)。 [微软微软雅黑](https://learn.microsoft.com/en-us/typography/font-list/microsoft-yahei) · [微软字体再分发 FAQ](https://learn.microsoft.com/en-us/typography/fonts/font-faq#redistribution-and-extended-rights)。 [Web Almanac](https://almanac.httparchive.org/en/2025/fonts) · [Google Noto](https://design.google/library/open-source-custom-fonts-google) · [IBM Plex](https://www.ibm.com/design/language/typography/typeface/)
