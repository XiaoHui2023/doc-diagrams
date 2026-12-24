# 离线验收

归档包含 Node.js 22.17.0、锁定的布局、校验和光栅渲染模块，以及 Noto Sans CJK SC 字体。Linux x86_64 glibc 归档随宿主加载 glibc 和 C++ 运行库。Node.js 上游标注 Linux 4.18 和 glibc 2.28 为 x64 构建的基线。 [Node.js 22.17.0 平台说明](https://github.com/nodejs/node/blob/v22.17.0/BUILDING.md)

同一 `doc-diagrams-<版本>-linux-x86_64.tar.gz` 提供一个入口 `bin/doc-diagrams`。入口用包内 Node 实际加载渲染模块来选择可用的运行时。选择无副作用，命令执行一次，配置错误原样返回。两个运行时均不能加载模块时，入口返回 126 并指向此处的宿主要求。运行不依赖发行版名字、网络、系统 Node.js 或 npm。

| 宿主运行库 | Linux x86_64 兼容性环境 | 运行依赖 |
| --- | --- | --- |
| glibc | Ubuntu 24.04、Debian 12、AlmaLinux 8.10 | `/bin/sh`、glibc ≥ 2.28、libstdc++ 提供 `GLIBCXX_3.4.21`。 |
| musl | Alpine Linux 3.22 | `/bin/sh`、musl 1.2 系列及 Alpine 的 `libstdc++`、`libgcc`。最小系统可在离线部署前准备 C++ 运行库。 |

归档架构为 x86_64。内核 4.18 是 Node.js glibc 构建的上游基线，容器与 WSL 的发行版测试使用各自宿主内核。包内 musl 运行时采用与官方 Node Alpine 镜像中 Node 可执行文件字节一致的构建。ARM64、其他 libc 和表外发行版未经本发布验收。

可在有 `unshare` 和 `chroot` 的 Linux 验证机上运行：

```sh
sudo bash scripts/verify-offline.sh /path/to/trusted-linux-rootfs.tar.gz PINNED_ROOTFS_SHA256 /path/to/doc-diagrams-0.2.0-linux-x86_64.tar.gz ./evidence
python tests/check_flow.py evidence/offline-images/flowchart.svg
```

该命令用 root 准备隔离环境，制品命令以普通用户运行。传入与已核对来源对应的根文件系统 SHA-256。验证在独立网络命名空间检查只有回环接口，以空环境从异地目录启动，记录实际发行版。运行图和报告从该环境复制出来，继续用独立 SVG 检查核对实际内容。

- [Ubuntu 官方 Base 归档及校验](https://cdimage.ubuntu.com/ubuntu-base/releases/24.04/release/)

## 发布门禁

1. 从锁定的上游输入构建单一归档，核对包内启动脚本、两个运行时、原生模块、许可证和共享文件。发布名只含项目、版本、系统和体系结构。
2. 在矩阵中对同一 SHA-256 的归档使用同一公开 CLI，断网并以普通用户运行五组示例。核对 SVG/PNG 内容和非法配置，另外在缺少 C++ 运行库的最小系统检查出错。
3. 从公开地址匿名下载归档和校验文件，核对摘要并复跑矩阵。主分支和唯一滚动标签应指向构建使用的源码。替代归档通过后再移除旧资产。

发布设计参考 Node.js 官方镜像的不同运行时划分、detect-libc 的多证据思路，以及 ripgrep 静态 Linux 二进制的分发体验。ripgrep 的静态路线适用于其运行模型。Node.js 单可执行文件仍有原生扩展限制，因此保留经过发行版实测的 Node 和 resvg 组合。 [Node.js Docker](https://github.com/nodejs/docker-node#nodealpine) · [detect-libc](https://github.com/lovell/detect-libc) · [ripgrep](https://github.com/BurntSushi/ripgrep#installation) · [Node.js v22 单可执行应用](https://nodejs.org/docs/latest-v22.x/api/single-executable-applications.html)
