# doc-diagrams

从结构化配置生成工程文档插图。本版提供独立的 **IO 事务流程图**。DUT 连线、UVM 验证环境和 IO 信号时序分别保留设计文档。

公开下载使用 [v0.2.0](https://github.com/XiaoHui2023/doc-diagrams/releases/tag/v0.2.0)。后续维护沿用这个滚动标签，更新同一发布的离线包和 SHA-256 文件。离线归档的确切构建由提交和 SHA-256 确认。

## Linux 离线使用

从 Release 下载唯一的 Linux x86_64 离线包和对应的 SHA-256 文件。同一归档适用于实测的 Ubuntu、Debian、AlmaLinux 和 Alpine，启动脚本自动选择兼容的内置运行时。包内包含 Node.js、渲染模块和字体。运行过程无需网络、npm、浏览器或 Docker。系统需要标准 shell 和相应的 libc、C++ 运行库，详情见[离线验收](docs/offline-validation.md)。

```sh
sha256sum -c doc-diagrams-0.2.0-linux-x86_64.tar.gz.sha256
tar -xzf doc-diagrams-0.2.0-linux-x86_64.tar.gz
cd doc-diagrams-0.2.0-linux-x86_64
bin/doc-diagrams flowchart examples/stream-buffer.json --out diagrams
```

`diagrams/flowchart.svg` 适合矢量文档，`diagrams/flowchart.png` 是 2× PNG。两种格式均为透明底、黑色实线，分支条件直接写在线旁。SVG 保留文字，使用 Noto Sans CJK SC。想让接收方在没有该字体的环境里保持同样的字形，可使用 PNG。用 `--check` 只校验配置，用 `--format svg|png|both` 选择输出。可从 [固定端口握手](examples/handshake.json) 或 [复杂事务](examples/complex-transaction.json) 示例开始。

[配置手册](docs/flowchart-config.md) · [AI Agent 维护约定](AGENTS.md) · [参考与审美验收](docs/flowchart-design.md) · [其他图种设计](docs/other-modes.md)

## 源码运行

使用 Node.js 22。

```sh
npm ci --ignore-scripts --no-audit --no-fund
node bin/doc-diagrams.mjs flowchart examples/stream-buffer.json --out diagrams
python tests/check_flow.py diagrams/flowchart.svg --exercise
```

## 重建离线包

在基于 glibc 的 Linux x86_64 构建机上提供 Node.js 22.17.0 的两个上游运行时归档：

```sh
bash scripts/package-linux.sh /path/to/node-v22.17.0-linux-x64.tar.xz /path/to/node-v22.17.0-linux-x64-musl.tar.xz ./dist
```

脚本校验两个运行时的固定摘要。GNU 归档还接受官方 `.tar.gz` 或从官方 `.tar.xz` 解出的原始 `.tar`。构建需要 GNU tar、gzip、xz 和 sha256sum。依赖按锁文件获取，也可用第四个参数指定锁文件一致且含两个 Linux x64 原生渲染模块的预下载目录。正式产物只有一个归档及其 SHA-256 文件。分发的归档保留 Node.js、Noto CJK 与渲染库随附的许可证。

- [Node.js 官方二进制和摘要](https://nodejs.org/download/release/v22.17.0/)
- [Node.js 项目的 musl 构建及摘要](https://unofficial-builds.nodejs.org/download/release/v22.17.0/)
- [Noto CJK 字体来源](https://github.com/notofonts/noto-cjk/tree/Sans2.004/Sans)
