# 开发进度 · JumperSmith V1

**更新**：2026-12-10  
**阶段**：概念 / WebUI 交互验证 / 自动布线算法 / 意图识别 / 模块库 / Agent 能力 / 目标 BOM  
**下一里程碑**：EVT 原型（3 台外观 + 2 颗 CH446Q 台架）

---

## 1. 当前状态

| 模块 | 状态 | 说明 |
|---|---|---|
| 产品定义 | ✅ 完成 | 定位、用户、JTBD、边界、价格带 |
| 市场调研 | ✅ 完成 | Jumperless 拆解、竞品、市场规模、定价 |
| 外观概念 | ✅ 概念 | 180×120×22mm、10° 楔形、Lab White + Signal Orange、30 段光带 |
| WebUI 模拟 | ✅ 可用 | AI/手动/课程/故障/编码器/电源/测量 + 传感器/动效；接本地引擎时真实布线 |
| 自动布线算法 | ✅ v0.1 | 放置 / 16 总线分配 / CH446Q 位图 / 电气校验；36 测试 |
| 意图识别 | ✅ v0.1 | 目录驱动（别名/能力/数量/输出补全），不支持时显式拒绝 |
| 模块库 | ✅ v0.2 | 35 模块 + 别名/能力/引脚角色/电流/占位 |
| Agent 能力 | ✅ 可用 | CLI / HTTP API / MCP（13 tools）/ Skill |
| 国产化 BOM | ✅ v0.1 | 目标价 ¥186.49（10k），待供应商报价 |
| 成本模型 | ✅ v0.1 | landed ¥322–354；fully loaded ¥434（10k） |
| 硬件原理图 | ⏳ 未开始 | EVT 前完成 |
| PCB | ⏳ 未开始 | 4 层，180×120mm |
| 固件 | ⏳ 未开始 | 先做 WebUI 交互验证 |
| 结构/开模 | ⏳ 未开始 | 先 3D 打印/CNC 验证 |
| 认证 | ⏳ 未开始 | FCC/CE/RoHS/CPSIA |
| 课程内容 | ⏳ 大纲 | 20 个项目/10 个教案 |

---

## 2. 已完成

### 2.1 产品与市场

- Jumperless V5 拆解：12×CH446Q、60 行、445 LED、±9V、90Ω、$319–369、众筹 $199,184 / 1,327%。
- 竞品矩阵：Jumperless、SI-GRID、Axiometa、Grove/Qwiic、Snap Circuits、littleBits、micro:bit、Arduino、Schematik/MOCE。
- 市场结论：不是大众市场，是“高客单小众 + 教育项目制”；空位是 $99–159 + 课程 + 独立 Wi-Fi AI + 5V 安全。
- V1 定价：$139 DTC / ¥999；教育 10 套 $1,290 / ¥8,999。

### 2.2 产品设计

- 60 行、10×CH446Q、80 节点、16 总线；单连接约 90Ω。
- 30 段光带替代 445 点阵：省 $15–23，改善可靠性/EMC/外观。
- 5V 单电源、500mA 限流、e-fuse/TVS/反接保护；V1 不做 ±9V。
- 无探针：App 引导 + 测量；探针留 V2。
- 外观：180×120×22mm、10° 楔形、烟熏 PC 顶盖、ABS 底壳、可换顶盖、隐藏螺丝。

### 2.3 WebUI

- `webui/index.html`：无构建、无外部依赖，直接打开或本地服务器。
- AI 模式：自然语言 → 模板匹配 → netlist → 30 段光带 → 测量。
- 手动模式：放元件、连接两列、探针测量、断开。
- 课程：6 节示例课（LED / 按键 / 夜灯 / 温湿度 / 距离 / RFID）。
- 传感器：AHT20、VL53L0X、MPU6050、TCS34725、RC522、DS18B20、NEO-6M、SSD1306、PCA9685、SG90、WS2812B、继电器。
- 动效：路由进度条、光带波、元件 pop-in、OLED 扫描线、net 标签淡入。
- 故障演示：LED 接反 / 缺限流电阻 / 5V 短路，AI 诊断 + e-fuse 保护。
- 编码器/电源/OLED/光带/测量表/传感器读数均可用。
- Demo 参数：`?demo=weatherOled`、`?demo=rfidRelay`、`?demo=nightLight&fault=1` 等。

### 2.4 模块库与 Agent

- `modules/catalog.json` v0.2：35 个模块，含总线/地址/电压/协议/规格书/driver/坑，外加 `aliases`/`senses`/`actuates`/`pin_roles`/`current_ma`/`supply_v`。
- `modules/enrich_catalog.py`：人工整理的补全表，幂等生成机器可读字段。
- `docs/modules.md`：按总线分组 + 能力列 + 引脚角色 + 地址冲突表。
- `agent/`：识别、布线、虚拟设备、CLI、HTTP API、MCP、Agent Skill。
- 一句命令：`python -m agent ask "读取 AHT20 温湿度并显示到 OLED"`。
- MCP：`python -m agent mcp`，13 个 tools（新增 `recognize`、`route`）。
- HTTP：`python -m agent serve --port 8125`，新增 `/api/recognize`、`/api/route`。
- 校验：I2C 地址冲突、总线不匹配、未上电操作直接拒绝。

### 2.5 自动布线与意图识别

- `agent/board.py`：60 列 / 5V/3V3/GND 轨 / 8 GPIO / 4 测量节点 / 16 总线 / 10 颗 CH446Q 的板级模型。
- `agent/router.py`：贪心放置 → 端点解析 → 电气校验 → 每 net 独占总线 → 开关位图（10×8×16）。
- 失败码：`E_RAIL_SHORT`、`E_GROUND_SHORT`、`E_5V_ON_GPIO`、`E_NODE_CONFLICT`、`E_BUS_CAPACITY`、`E_PLACEMENT`、`E_UNKNOWN_TERMINAL`；不兜底。
- `agent/recognize.py`：别名匹配 + 能力归并 + 长别名优先 + 数量 + 输出补全 + 置信度；识别不到时显式拒绝并给建议。
- 行为变化：`python -m agent ask "读取 SHT30 温湿度"` 现在真的用 SHT30；不支持的输入返回 400/退出码 2，而不是 AHT20+OLED。
- WebUI：本地跑 `agent serve` 时「生成并布线」走真实引擎（`ROUTED`），离线退回模板演示（`DEMO MODE`）。
- 测试：`agent/tests/test_router.py`、`test_recognize.py`，共 36 个用例。
- 说明文档：[自动布线与意图识别](routing.md)。

### 2.6 BOM/成本

- 26 项国产化 BOM；核心器件 CH446Q/ESP32-S3/OLED/电源/结构均可国产。
- BOM ¥175.70 + 5% 损耗 ¥8.79 + 治具 ¥2 = COGS ¥186.49。
- Landed ¥322–354（含运费 ¥18、关税 35–45%、保修 3%）。
- Fully loaded ¥434（10k，含模具/认证/研发摊销）；5k ¥551；1k ¥1,352。
- 详细见 [BOM 与成本](bom-and-cost.md)。

---

## 3. 里程碑

| 里程碑 | 目标 | 状态 |
|---|---|---|
| M0 概念 | 定位/外观/BOM/WebUI/模块库/Agent | ✅ 2026-12-10 |
| M1 EVT | 3 台外观 + 2×CH446Q 台架；测 90Ω/50MHz/5V 控制 | ⏳ 2026-12 |
| M2 DVT | 60 行 PCB + 10×CH446Q + 30 段光带；20 个电路 | ⏳ 2027-01 |
| M3 Beta | 50 台 beta；2 所学校试点；FCC/CE 预扫描 | ⏳ 2027-02 |
| M4 众筹/量产 | Crowd Supply 上线；首批 1k | ⏳ 2027-03 |

---

## 4. 未来两周

- [ ] 供应商询价：CH446Q、ESP32-S3、PCB、注塑、组装（1k/5k/10k）。
- [ ] 买 Jumperless V5 / SI-GRID 做拆解与实测。
- [ ] 用 ESP32-S3 + 2×CH446Q 搭台架，测 Ron/带宽/电流/串扰/3.3V 控制。
- [ ] 把 `plan["route"]["bitmap"]` 转成 SPI/74HC595 时序，先驱动 2 颗 CH446Q。
- [ ] 用实测数据校准布线器的 90Ω/电流假设；补 rip-up / 总线共享。
- [ ] 3 台外观原型（3D 打印/CNC），做教师/学生可用性测试。
- [ ] 10 个课程 demo + 30 秒众筹视频脚本。
- [ ] 定义 2×10 扩展排针 pinmap（I2C/SPI/UART/GPIO/5V/3V3）。
- [ ] 选 5 个首发模块（AHT20、VL53L0X、SSD1306、RC522、SG90）做真实驱动/接线验证。
- [ ] Agent ↔ 真机桥协议 v0（USB CDC JSON-RPC / Wi-Fi HTTP）。
- [ ] 更新 BOM 为供应商实际报价。

---

## 5. 决策门槛

- AI 布线成功率 ≥80%（20 个常见电路）。
- 第一个电路完成时间 <10 分钟（新手）。
- BOM ≤¥210（1k）；landed ≤¥360。
- 10 个教师中 ≥5 个愿意推荐/采购；≥2 所学校愿意试点。
- Beta NPS ≥40；退货率 <5%。

---

## 6. 主要风险

| 风险 | 概率 | 影响 | 对策 |
|---|---|---|---|
| CH446Q 单源/断供 | 高 | 高 | 备 6 个月库存；验证 CH446X/MT8816；预留双 footprint |
| 90Ω/100mA 限制 | 高 | 中 | 明确“信号路由”；电源直连；限流；课程教育 |
| AI 不可靠/接错 | 中 | 高 | 结构化输出 + 校验 + 限流 + 测量闭环 + 用户确认 |
| 关税/运费 | 高 | 高 | $139 DTC；美国仓；10 套包；本地组装备选 |
| 竞品降价 | 高 | 中 | 不做同质化；教育/课程/渠道是壁垒 |
| 教育周期长 | 高 | 高 | 先 prosumer；教育分销/试点/拨款；课程先行 |

---

## 7. 变更记录

| 日期 | 变更 |
|---|---|
| 2026-12-10 | 实现自动布线算法（放置/16 总线/位图/电气校验）与意图识别；模块库升 v0.2；Agent 新增 recognize/route；WebUI 接入真实引擎；36 个测试 |
| 2026-12-10 | 初始化仓库；导入产品资料；完成 WebUI v0.1；国产化 BOM v0.1；成本模型 v0.1 |
| 2026-12-09 | 完成 Jumperless 拆解、市场调研、产品定位 V1 |
