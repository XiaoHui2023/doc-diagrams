# 其他图种设计

本版交付范围为独立流程图。以下内容作为后三种图的实现输入。

| 模式 | 文档要回答的问题 | 设计输入和输出约束 | 主要参考 |
| --- | --- | --- | --- |
| DUT / 模块端口连线 | 位宽、接口方向和总线如何穿过模块、寄存器及外设边界 | 输入用稳定模块 ID、层级、端口侧/顺序、方向、位宽和接口分组；连线绑定命名端口。方向用箭头及文字，模块体色弱化，时钟复位、数据及反馈采用可区分线型。总览和接口细图共享同一份连接数据。 | [ZipCPU Skid Buffer Fig. 1](https://zipcpu.com/blog/2019/05/22/skidbuffer.html) · [OpenTitan UART](https://opentitan.org/book/hw/ip/uart/doc/theory_of_operation.html#block-diagram) |
| UVM 验证环境 | 激励如何到 DUT，监视的事务进入哪些检查路径 | 输入声明 test/env/agent、组件所有权、RTL interface 与虚接口以及 TLM 连接。用分区与框形区分动态对象和静态模块，用一致颜色加标签区分 stimulus、monitor、expected、observed。覆盖配置和阶段放入细图或图注。 | [Ibex Fig. 12](https://ibex-core.readthedocs.io/en/latest/03_reference/verification.html#testbench-architecture) · [Accellera UVM 1.2 Fig. 10](https://www.accellera.org/images/downloads/standards/uvm/uvm_users_guide_1.2.pdf#page=38) |
| IO 逐周期信号时序 | 哪个沿采样，什么周期等待，何时传送哪一拍数据 | 输入声明时钟基准、信号分组、每周期状态、总线值和检查注记。共用浅网格，数据窗在波形内写值，无效或未知区用纹理，采样点可附标签。按协议区分值有效、等待和完成。 | [WaveDrom](https://wavedrom.com/tutorial.html) · [Arm AXI A3.2](https://documentation-service.arm.com/static/63ff0ebd56ea36189d4e7ee7?token=#page=39) |

## 计划验收

- DUT 的节点层级与规范对照，所有命名端口、连接终点、方向和位宽须匹配。提供宽度不符、端口侧错误和方向反转三个反例。密集总线在 720 px 和 1080 px 评估，关键标签约 12 px 或以上，无裁切或线穿文字。
- 验证环境逐项比较原配置中的归属、VIF 和 TLM 端口/边。用监视链路连错 Scoreboard、expected/observed 交换、组归属错误的反例证明检查。容器层级和线型在灰度中仍可读。
- 时序图用独立周期表对照实际像素或 SVG 实例的转换、采样沿和总线值，所有代表周期须一致。对照 valid 早于 ready、ready 早于 valid、同拍、背压与复位；注入提前一拍和未握手改变数据的反例。

主视图用白底与浅区块，普通文字对比目标至少 4.5:1，关键图形边界至少 3:1。主图呈现阅读任务所需信号，子图展开片选、控制细节或多事务场景。后二阶段以实际图像、失败注入和不同复杂度样例验证，再将可重用规则收录到 Agent 指南。
