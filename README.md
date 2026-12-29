# doc-diagrams

从结构化配置生成工程文档插图。源代码提供独立的 **IO 事务流程图**和 **通用框图**，后者可用于 RTL 结构、验证环境和其他模块关系。

公开下载使用 [v0.2.0](https://github.com/XiaoHui2023/doc-diagrams/releases/tag/v0.2.0)。后续维护沿用这个滚动标签，更新同一发布的离线包和 SHA-256 文件。离线归档的确切构建由提交和 SHA-256 确认。

## Linux 离线使用

从 Release 下载唯一的 Linux x86_64 离线包。SHA-256 文件可用于校验。包内自带 Node.js、匹配的运行库、布局和渲染依赖，以及常规体与粗体中文字体。运行无需联网、系统 Node.js、npm、浏览器或 Docker。兼容环境和内核范围见[离线验收](docs/offline-validation.md)。

```sh
sha256sum -c doc-diagrams-0.2.0-linux-x86_64.tar.gz.sha256
tar -xzf doc-diagrams-0.2.0-linux-x86_64.tar.gz
cd doc-diagrams-0.2.0-linux-x86_64
bin/doc-diagrams flowchart examples/stream-buffer.json --out diagrams
```

`diagrams/flowchart.svg` 适合矢量文档，`diagrams/flowchart.png` 是 2× PNG。两种格式均为透明底、黑色实线，分支条件直接写在线旁。SVG 保留文字，使用 Noto Sans CJK SC。想让接收方在没有该字体的环境里保持同样的字形，可使用 PNG。用 `--check` 只校验配置，用 `--format svg|png|both` 选择输出。可从 [固定端口握手](examples/handshake.json) 或 [复杂事务](examples/complex-transaction.json) 示例开始。

[配置手册](docs/flowchart-config.md) · [AI Agent 维护约定](AGENTS.md) · [参考与审美验收](docs/flowchart-design.md) · [其他图种设计](docs/other-modes.md)

## 通用框图

```sh
node bin/doc-diagrams.mjs block-diagram examples/block-rtl.json --check
node bin/doc-diagrams.mjs block-diagram examples/block-rtl.json --out diagrams/rtl
```

命令输出 `block-diagram.svg` 和 `block-diagram.png`。RTL 预设使用彩色线路和左上角图例。平台预设使用统一的深蓝灰线条和线旁文字。[框图配置手册](docs/block-diagram-config.md) · [九套美术风格](docs/block-diagram-styles.md) · [验证环境示例](examples/block-platform.json) · [复杂示例](examples/block-dense.json)

## 源码运行

使用 Node.js 22。

```sh
npm ci --ignore-scripts --no-audit --no-fund
node bin/doc-diagrams.mjs flowchart examples/stream-buffer.json --out diagrams
python tests/check_flow.py diagrams/flowchart.svg --exercise
```

## 重建离线包

在基于 glibc 的 Linux x86_64 构建机上提供官方 Node.js 22.17.0 和 Ubuntu Base 24.04.5 amd64 归档：

```sh
bash scripts/package-linux.sh /path/to/node-v22.17.0-linux-x64.tar.xz /path/to/ubuntu-base-24.04.5-base-amd64.tar.gz ./dist
```

脚本校验两个输入的固定摘要。Node.js 归档也接受官方 `.tar.gz` 或从官方 `.tar.xz` 解出的原始 `.tar`。Linux 构建机需要 GNU tar、gzip、xz、sha256sum 和 strip。依赖按锁文件获取，也可用第四个参数指定锁文件一致且含 Linux x64 GNU 渲染模块的预下载目录。打包只复制 Ubuntu Base 中的运行库文件。 [运行库与字库的对应源码](docs/runtime-sources.md)

- [Node.js 官方二进制和摘要](https://nodejs.org/download/release/v22.17.0/)
- [Noto CJK 字体来源](https://github.com/notofonts/noto-cjk/tree/Sans2.004/Sans)
