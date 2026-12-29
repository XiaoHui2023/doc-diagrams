# Linux x86_64 离线验收

公开发布提供一个 Linux x86_64 归档。包内是单套官方 Node.js 22.17.0、匹配的动态加载器和 C/C++ 运行库、固定版本的布局与渲染模块，以及简体中文子集和补字字体。运行需要 x86_64 Linux 与可执行脚本的标准 shell。Ubuntu、Debian、AlmaLinux 和 Alpine 使用同一包。Node.js 上游的 Linux x64 内核基线为 4.18，容器测试使用宿主内核。ARM64 及其他内核未列入本发布验收。 [Node.js 平台说明](https://github.com/nodejs/node/blob/v22.17.0/BUILDING.md) · [运行库对应源码](runtime-sources.md)

## 中文字体

常规与粗体使用简体中文区域子集。补字分别保留原版常规与粗体中区域子集缺少的 13,920 个 Unicode 码位，两份字重的码位覆盖相同，每个字重合计覆盖 44,810 个码位。PNG 使用包内字体并显式为补字指定对应的字体族，字重沿用所在标签。SVG 保留原有可编辑文本，显示字形由查看器提供。包内字库范围之外的码位取决于渲染器或查看器的回退行为。

验证样例包括「驗證流程與𠮷」、「暫存器與𩵋、䶮、龘」、繁体分支、补充平面生僻字和多回环的复杂事务。对照旧版 SVG 与 PNG，核对透明画布、黑色实线、固定端口、常规和粗体生僻字，并确认非法配置不会生成图。

## 复跑

```sh
sudo bash scripts/verify-offline.sh /path/to/trusted-linux-rootfs.tar.gz PINNED_ROOTFS_SHA256 /path/to/doc-diagrams-0.2.0-linux-x86_64.tar.gz ./evidence
python tests/check_flow.py evidence/offline-images/flowchart.svg
```

命令用 root 准备隔离环境，以普通用户运行解包后的公开 CLI。在空 PATH 下生成 SVG/PNG，记录实际发行版、只有回环接口的网络命名空间和归档摘要。正式发布前用同一个 SHA-256 的归档跑四发行版矩阵，再从公开地址匿名下载核对并复跑。公开仓库使用唯一滚动标签，并核对资产与构建源码。 [Ubuntu Base 归档](https://cdimage.ubuntu.com/ubuntu-base/releases/24.04/release/)

## 发布时的复核

- 用 Git 暂存树或目标提交导出源码，再运行打包脚本。Windows 工作树可能引入 CRLF，出图仍然一致，归档字节却可能与 Git 源码不同。以归档内文件和 Git blob 的比较结果为准。
- 以源码提交、归档摘要和匿名下载实跑绑定同一次发布。遇到本地 CDN 下载超时，可在托管 Linux runner 上从同一公开地址下载，在无网络容器中复测两种图的 CLI 与输出。HTTP 状态、文件大小和元数据用于诊断，验收需要真实下载字节和出图结果。
- 滚动替换时先验证新附件的摘要，保留上一版直至新公开下载通过验收。最后核对唯一 tag、Release 及正式资产集合，记录验证链接。
