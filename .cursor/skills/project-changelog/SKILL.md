---
name: project-changelog
description: doc-diagrams 项目范围及决议变更索引。
---

# 变更

- v0.2.0 建立公开滚动发布入口。后续只更新同一标签、同名 Ubuntu 离线包和校验文件。
- v0.2.0 Linux 交付按 x86_64 glibc 与 musl 区分离线运行包。仓库只维护 v0.2.0 滚动标签。
- v0.2.0 Linux x86_64 改用一个归档和同名 SHA-256。包内探测 Node.js 和渲染模块的兼容性。后续按 [发布门禁](../../../docs/offline-validation.md#发布门禁) 对同一归档复跑发行版矩阵。
- v0.2.0 Linux x86_64 改为单套官方 Node.js、随包运行库、简体子集与同字重补字。复杂中文样例对照旧字库，发布仍使用一个 Linux 归档。 [验收](../../../docs/offline-validation.md#复跑)
- 0.1.3 提供透明底和黑色实线、固定端点、外围回线与复杂布局的本地 CLI。
- 0.1.2 去掉流程图可见标题、图例和分支边框。公开工程图、规范和研究依据与复验指标写入 docs/flowchart-design.md。
- 0.1.1 按用户评审意见将流程图改为固定黑白。彩色草稿不进入正式发布。
- 0.1.0 支持 IO 事务流程图。DUT、UVM 和逐周期时序为分析设计文档。用户范围见 docs/scope.md。
