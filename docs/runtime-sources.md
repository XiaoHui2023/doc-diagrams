# 随包运行时与字体来源

`runtime/node` 来自 Node.js 22.17.0 官方 Linux x64 二进制归档。打包脚本先校验上游摘要，再移除不影响运行的符号。Node.js 许可证副本随包提供。 [官方发布](https://nodejs.org/en/blog/release/v22.17.0)

`runtime/lib` 中的动态加载器、glibc、libgcc 和 libstdc++ 从已固定 SHA-256 的 Ubuntu Base 24.04.5 amd64 归档提取。只复制运行所需的共享对象。程序通过独立加载器直接使用随包运行库，运行库文件可以独立替换。包内附对应版权文档。各版本的完整对应源码，包括发行版补丁与构建描述，可从以下上游版本页获取。

- glibc `2.39-0ubuntu8.8`。 [Ubuntu 对应源码](https://launchpad.net/ubuntu/+source/glibc/2.39-0ubuntu8.8)
- libgcc-s1 与 libstdc++6 `14.2.0-4ubuntu2~24.04.1`。 [Ubuntu 对应源码](https://launchpad.net/ubuntu/+source/gcc-14/14.2.0-4ubuntu2~24.04.1)
- 根文件系统发布基线。 [Ubuntu Base 发布](https://cdimage.ubuntu.com/ubuntu-base/releases/24.04/release/)

字体来自 Noto Sans CJK `Sans2.004`。常规与粗体采用上游 `SubsetOTF/SC`。补字从同一版本的 `OTF/SimplifiedChinese` 生成，仅保留区域子集没有的原版码位。使用 `fonttools==4.61.1` 运行 `python scripts/prepare-fonts.py UPSTREAM_OTF_DIRECTORY OUTPUT_FONTS_DIRECTORY` 可从四个固定字节的 OTF 重建。项目随附字体许可。 [上游字体与格式](https://github.com/notofonts/noto-cjk/tree/Sans2.004/Sans)

## 框图可选字体

Roboto 与 IBM Plex Mono 使用 Google Fonts 仓库固定提交 `d50d12f162efc7bde4ce60f64b03949c56c9f317`。Roboto 从上游可变字库固定宽度 100、字重 400 与 700，使用 FontTools 4.61.1 保留 U+0020–00FF，预览中的中文与其他未覆盖字符由 Noto 回退。IBM Plex Mono 保留上游两份静态文件。包内附各自的 SIL Open Font License 和 SHA-256。 [Roboto 上游文件](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/roboto) · [IBM Plex Mono 上游文件](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/ibmplexmono)
