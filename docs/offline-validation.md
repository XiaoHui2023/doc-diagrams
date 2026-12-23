# 离线验收

打包固定 Node.js 22.17.0 Linux x64，以及 lockfile 中的布局、校验和光栅渲染模块。Node 和 resvg 使用系统 Linux ABI，本项目的实测环境为 Ubuntu Base 24.04.5 x86_64。流程图字体为 Noto Sans CJK SC，随包附 OFL 许可。

可在有 `unshare` 和 `chroot` 的 Linux 验证机上运行：

```sh
sudo bash scripts/verify-offline.sh /path/to/ubuntu-base-24.04.5-base-amd64.tar.gz /path/to/doc-diagrams-0.1.1-ubuntu-x86_64.tar.gz ./evidence
python tests/check_flow.py evidence/offline-images/flowchart.svg
```

该命令用 root 准备隔离环境，制品命令以普通用户运行。验证会在独立网络命名空间检查仅有回环接口，以空环境从异地目录启动。运行图和报告从该环境复制出来，继续用独立 SVG 检查核对实际内容。

- [Ubuntu 官方 Base 归档及校验](https://cdimage.ubuntu.com/ubuntu-base/releases/24.04/release/)
