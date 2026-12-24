# 离线验收

归档包含 Node.js 22.17.0、锁定的布局、校验和光栅渲染模块，以及 Noto Sans CJK SC 字体。Linux x86_64 glibc 归档随宿主加载 glibc 和 C++ 运行库。Node.js 上游标注 Linux 4.18 和 glibc 2.28 为 x64 构建的基线。 [Node.js 22.17.0 平台说明](https://github.com/nodejs/node/blob/v22.17.0/BUILDING.md)

| 包名后缀 | Linux x86_64 兼容性环境 | 运行依赖 |
| --- | --- | --- |
| `linux-x86_64-glibc` | Ubuntu 24.04、Debian 12、AlmaLinux 8.10 | `/bin/sh`、glibc ≥ 2.28、libstdc++ 提供 `GLIBCXX_3.4.21`。 |
| `linux-x86_64-musl` | Alpine Linux 3.22 | `/bin/sh`、musl 1.2 系列及 Alpine 的 `libstdc++`、`libgcc`。最小系统可在离线部署前准备 C++ 运行库。 |

上述包的架构为 x86_64。内核 4.18 是 Node.js glibc 构建的上游基线，容器与 WSL 的发行版测试使用各自宿主内核。musl 归档采用与官方 Node Alpine 镜像中 Node 可执行文件字节一致的构建。Alpine 上的验收额外检查了 glibc 归档缺少相应加载器时无法启动的反例。

可在有 `unshare` 和 `chroot` 的 Linux 验证机上运行：

```sh
sudo bash scripts/verify-offline.sh /path/to/trusted-linux-rootfs.tar.gz PINNED_ROOTFS_SHA256 /path/to/doc-diagrams-0.2.0-linux-x86_64-glibc.tar.gz ./evidence
python tests/check_flow.py evidence/offline-images/flowchart.svg
```

该命令用 root 准备隔离环境，制品命令以普通用户运行。传入与已核对来源对应的根文件系统 SHA-256。验证在独立网络命名空间检查只有回环接口，以空环境从异地目录启动，记录实际发行版。运行图和报告从该环境复制出来，继续用独立 SVG 检查核对实际内容。

- [Ubuntu 官方 Base 归档及校验](https://cdimage.ubuntu.com/ubuntu-base/releases/24.04/release/)
