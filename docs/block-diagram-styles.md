# 框图美术风格

在已有 JSON 中设置 `"style": "blueprint"` 选择视觉风格。原有 `theme` 决定图例与线旁文字的默认显示，`style` 决定字体、线框、配色与箭头。两者可以组合，例如 `"theme": "platform", "style": "dark"`。

```sh
bin/doc-diagrams block-diagram examples/styles/blueprint.json --out diagrams/blueprint
bin/doc-diagrams block-diagram examples/styles/dark.json --out diagrams/dark
```

## 九套完整配置

这些配置保留同一份中英混排拓扑，图例与四个关键线旁标签保持一致，便于直接比较。把任意配置作为模板时，可保留 `style` 并替换业务模块、线路和 `theme`。

| 风格 | 用途与画法 | 配置 |
| --- | --- | --- |
| `classic` | 通用文档。白色画布、浅蓝系统框、浅绿子系统、17/16/14 px 标签、9 × 8 px 箭头。 | [经典](../examples/styles/classic.json) |
| `compact` | 密集拓扑与文档窄栏。低饱和灰蓝边界、Roboto、细线和 7 × 6 px 箭头。 | [紧凑](../examples/styles/compact.json) |
| `publication` | 黑白打印与论文。直角、灰阶、细线、线条编号与图例对应。 | [黑白出版](../examples/styles/publication.json) |
| `blueprint` | 接口和工程布线。浅蓝画布及深蓝边界，IBM Plex Mono 让英文缩写和数字形成稳定节奏。 | [工程蓝图](../examples/styles/blueprint.json) |
| `daylight` | 平台说明与跨组文档。淡薄荷和淡蓝色组框、Roboto、大圆角。 | [清透绿蓝](../examples/styles/daylight.json) |
| `warm` | 长篇设计说明、白底插图也可搭配的暖色版。暖米色与中棕边界。 | [暖纸](../examples/styles/warm.json) |
| `dark` | 暗色阅读面板或会议截图。深蓝灰画布、浅色文字和明亮分类线。 | [暗色](../examples/styles/dark.json) |
| `contrast` | 远距离阅读或显示条件较差时。高亮浅底、深色粗边界、较粗线和粗体线旁文字。 | [高对比](../examples/styles/contrast.json) |
| `presentation` | 幻灯片和大屏。23/19/16 px 字号、12 × 10 px 箭头、浅蓝紫分组。 | [演示](../examples/styles/presentation.json) |

表内字号依次指系统标题、模块名称和线旁名称。完整展开的复杂图应按实际版心检查可读性。

## 自定义参数

```json
{
  "style": "blueprint",
  "theme": "platform",
  "visual": {
    "font": "plex-mono",
    "systemText": {"size": 20, "weight": 700},
    "moduleText": {"size": 16, "weight": 700},
    "connectionText": {"size": 13, "weight": 400},
    "legendText": {"size": 13, "weight": 400},
    "lineWidth": 2.5,
    "arrowLength": 10,
    "arrowWidth": 8,
    "borderColor": "#3E6593",
    "systemFill": "#E5F0FD",
    "lineColor": "#214D80"
  }
}
```

- `visual.font` 可选 `noto-sans`、`roboto`、`plex-mono`。PNG 从离线包加载两档真实字重。后两种用于支持的拉丁字符，中文继续由 Noto 字族显示，生僻字走补字。SVG 保留可编辑文字，在接收方没有相应字体时使用后备字体。
- `systemText`、`moduleText`、`connectionText`、`legendText` 分别设 `size`（9 至 48 px）和 `weight`（400 或 700）。修改字号时会重新布局。
- `lineWidth` 设连线线宽，`arrowLength` 和 `arrowWidth` 设箭头长与宽，数值单位都是 px。箭头贴合实际端口，图例线样随主线变粗。
- `background`、`systemFill`、`subsystemFill`、`moduleFill`、`textColor`、`borderColor`、`lineColor` 使用六位十六进制颜色。用 `systemBorderWidth`、`moduleBorderWidth`、`systemRadius`、`moduleRadius` 微调轮廓。模块自身的 `fill` 可覆盖父框底色。
- 图例开启时，可在 `visual.palette` 写入分类色候选。显式总线色优先，自动色从满足背景对比的候选中选取。图例关闭时使用 `visual.lineColor`，顶层 `lineColor` 可直接覆盖。
- `publication` 默认启用灰阶编号。显式 `"lineStyle": "color"` 可在其中恢复分类色。其他风格设置 `"lineStyle": "print"` 后可用浅底打印。

文字以 4.5:1 筛查，分类色或统一线色以 3:1 筛查相邻底色。颜色接近时仍可结合文字、灰阶编号或线路位置识别。数值是框图选色的验收依据，色觉可辨性仍须结合终稿和阅读条件。 [W3C 文本对比度](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C 非文本对比度](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

## 参考与字体选择

| 参考 | 采纳到框图的部分 |
| --- | --- |
| [OpenTitan Earl Grey 总览](https://opentitan.org/book/hw/top_earlgrey/doc/specification.html#overview) | 系统由功能域组织。主题把系统浅底、子系统浅底和模块文字分开，避免颜色承担过多层级信息。 |
| [Intel Agilex HPS Figure 10](https://cdrdv2-public.intel.com/667113/mnl-1100-683567-667113.pdf#page=89) · [同版手册镜像](https://manuals.plus/m/ec9f7107b070ef71de3d8d4c2cd59b129908bfb31307bc9ef70f66e3cc456a29.pdf#page=88) | 彩色箭头和简短的总线类型键适合协议密集图。图例只承担类型映射，字号和线宽从图面语义独立配置。 |
| [C4 图形约定](https://c4model.com/diagrams/notation) | 模块关系可以用文字和箭头表达，平台预设允许在无图例时保留关系标签。 |
| [Mermaid 主题与字体](https://mermaid.js.org/config/theming.html) | 浅色、暗色与打印方向采用不同的底色和线框，主题以角色变量覆盖。改变字体时应同步考虑文本测量，单换字体容易产生溢出。 |
| [IBM Carbon 分类色](https://carbondesignsystem.com/data-visualization/color-palettes/) | 分类色与背景对比分开评估。深浅底各自筛选，并用 Oklab 距离尽量拉开同图的不同类型。 |
| [HTTP Archive Web Almanac](https://almanac.httparchive.org/en/2025/fonts) · [Google Noto](https://design.google/library/open-source-custom-fonts-google) · [IBM Plex](https://www.ibm.com/design/language/typography/typeface/) | Roboto 是有公开网页用量数据的常见选择。默认 Noto 兼顾简体、繁体与补字覆盖。IBM Plex Mono 是技术缩写和等宽数字的风格选项。网页采样只能说明网页场景的使用情况。 |

新增 Roboto 的拉丁静态字重和 IBM Plex Mono 的常规、粗体直接随包提供。字体源自 [Google Fonts 的固定提交](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl)，文件摘要、许可与裁剪说明见[运行库与字体来源](runtime-sources.md)。
