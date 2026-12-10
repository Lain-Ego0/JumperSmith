# JumperSmith · 跳线匠

> **说一句，电路自己连。**  
> 一块面向 12 岁以上 STEM 学习者、教师与创客的 AI 可编程面包板。

![JumperSmith logo](docs/assets/v1-logo-concept.png)

**状态**：V1 概念 / WebUI 交互模拟 / 自动布线算法 / 意图识别 / 35 模块库 / Agent CLI+MCP / BOM 目标价 v0.1  
**当前版本**：2026-12-10  
**产品资料**：[项目设计总结 PDF](product/JumperSmith_项目设计总结_V1.pdf) · [DOCX](product/JumperSmith_项目设计总结_V1.docx)  
**WebUI 试玩**：`webui/index.html`（无需构建，直接打开或用本地服务器）

![WebUI 预览](docs/assets/webui-demo.png)

---

## 1. 这是什么

JumperSmith 是一块 **60 行标准面包板 + 10 颗 CH446Q 交叉开关 + ESP32-S3** 的可编程电路板。它保留真实元件、真实代码、真实测量的体验，用软件控制的模拟开关替代跳线：

- **免接线**：任意两列可以通过 10×CH446Q 连接，单连接约 90Ω。
- **AI 布线**：自然语言/图形化描述 → 结构化 netlist → 开关位图 → 测量验证。
- **5V 安全**：V1 只做 5V 信号级，500mA 限流、e-fuse/TVS/反接保护；课堂不怕接错。
- **30 段光带**：左右各 15 段，用颜色表示 net；OLED 显示 net/电压/电流。
- **课程化**：20 个项目 + 10 个教案；每课 10–15 分钟。
- **独立联网**：ESP32-S3 自带 Wi-Fi/BLE，AI 不需要 PC。

### 它不是什么

- 不是机械自动插线机器人：固态交叉开关，无运动部件。
- 不是大电流/电机驱动器：电机、继电器、大电流 LED 请直连电源。
- 不是 ±12V/射频/高速模拟仪器：V1 只做 0–5V 信号级。
- 不是 Jumperless 官方产品：JumperSmith 是独立产品，受 Jumperless 启发/兼容。

---

## 2. V1 规格

| 项目 | 参数 |
|---|---|
| MCU | ESP32-S3-WROOM-1-N4，Wi-Fi/BLE，4MB flash |
| 交叉开关 | 10 × CH446Q，8×16，80 节点，16 条共享总线 |
| 面包板 | 60 行（30 列 × 上下两半） |
| 电压/电流 | 5V 信号；3.3V/5V 轨；500mA 限流；V1 不做 ±9V |
| 连接电阻/带宽 | 单连接约 90Ω；3dB 约 50MHz |
| 显示/交互 | 0.91" OLED；30 段光带；旋转编码器 + 2 按键 |
| 尺寸/重量 | 180 × 120 × 22 mm；约 250g |
| 价格 | $139 DTC / ¥999；教育 10 套 $1,290 / ¥8,999 |
| BOM/COGS | ¥186 / $26（10k 目标价，含 5% 损耗/治具） |
| Landed | ¥322–354 / $45–50（含运费/关税/保修，35–45% 关税情景） |
| Fully loaded | ¥434 / $61（10k，含模具/认证/研发摊销）；5k ¥551 / $78 |

> 价格为概念阶段目标价，不是供应商报价；详见 [BOM 与成本](docs/bom-and-cost.md) 和 [bom/JumperSmith_BOM_V1.xlsx](bom/JumperSmith_BOM_V1.xlsx)。

---

## 3. 快速上手

### 3.1 打开 WebUI

**方式 A：本地服务器（推荐）**

```bash
python scripts/serve.py
# 或 Windows:
py -3 scripts/serve.py
```

然后打开 <http://localhost:8080>。

**方式 B：直接打开**

双击 `webui/index.html`，或拖进浏览器。WebUI 没有构建步骤、没有外部依赖，`file://` 也能跑。

### 3.2 30 秒体验

1. 在右侧输入框输入：`读取 AHT20 温湿度并显示到 OLED`。
2. 点 **生成并布线**。
3. 看 30 段光带按 net 亮起，OLED 显示 `NET 3V3 / 3.30V 22.0mA`，测量区出现 `TEMP 24.6°C / HUM 52.1%RH`。
4. 点 **测量**，或旋转/点击右下角编码器切换 net。
5. 点 **故障演示**，循环 LED 接反 / 缺电阻 / 5V 短路，观察 AI 诊断。

也可以直接用带参数的 demo：

- `webui/index.html?demo=weatherOled`（AHT20 + OLED）
- `webui/index.html?demo=distanceAlarm`（VL53L0X + 蜂鸣器 + LED）
- `webui/index.html?demo=rfidRelay`（RC522 + 继电器）
- `webui/index.html?demo=nightLight`
- `webui/index.html?demo=nightLight&fault=1`（LED 接反）
- `webui/index.html?demo=nightLight&fault=3`（5V 短路）

### 3.3 WebUI 操作

| 操作 | 说明 |
|---|---|
| **AI 模式** | 输入一句话或点示例，自动生成 netlist、路由、测量 |
| **手动模式** | 选元件 → 点列放置；连接模式点两列建 net；测量模式点列当探针 |
| **课程** | 6 节示例课：LED / 按键 / 夜灯 / 温湿度 / 距离 / RFID |
| **编码器** | 点击切换 net，滚轮/方向键切换；OLED 显示当前 net |
| **电源开关** | 关闭后光带/测量/OLED 进入 POWER OFF |
| **故障演示** | 循环 3 种故障，观察 AI 诊断与 e-fuse 保护 |
| **动效** | 路由进度条、分段光带波、元件 pop-in、OLED 扫描线、net 标签淡入 |

> WebUI 是交互/体验模拟，不是 SPICE 电气仿真；测量值为演示数据。详见 [WebUI 指南](docs/webui-guide.md)。

### 3.4 Agent 一句命令

```bash
python -m agent ask "读取 AHT20 温湿度并显示到 OLED"
```

输出：识别结果、模块、总线、netlist、**列位置与 CH446Q 开关位图**、初始化序列、模拟读数、OLED 内容、warnings。  
支持 CLI / HTTP API / MCP；详见 [Agent 指南](docs/agent-guide.md) 和 [agent/README.md](agent/README.md)。

```bash
python -m agent recognize "土壤湿度低于 30% 时打开水泵"   # 只识别
python -m agent route "RC522 读到卡后继电器吸合 2 秒"    # 只布线
python -m agent list
python -m agent spec aht20
python -m agent serve --port 8125
python -m agent mcp
```

> 看不懂的需求会明确拒绝并给出示例，不再兜底成无关电路。算法说明见 [自动布线与意图识别](docs/routing.md)。

> **WebUI 真实布线**：先运行 `python -m agent serve --port 8125`，再打开 WebUI，「生成并布线」会调用本地引擎，状态栏显示 `ROUTED`；没启动服务时是模板演示（`DEMO MODE`）。

---

## 4. 仓库结构

```text
JumperSmith/
├─ README.md
├─ product/                 # 对外产品资料（PDF/DOCX）
├─ webui/                   # 交互式 Web 模拟器（无构建）
│  ├─ index.html
│  ├─ styles.css
│  ├─ data.js
│  └─ app.js
├─ docs/                    # 产品信息 / 开发进度 / BOM / 硬件 / 合规
│  ├─ product-overview.md
│  ├─ development-progress.md
│  ├─ bom-and-cost.md
│  ├─ hardware-design.md
│  ├─ webui-guide.md
│  ├─ naming-and-compliance.md
│  ├─ references.md
│  ├─ product-positioning-v1.md
│  ├─ market-research.md
│  └─ assets/
├─ modules/                 # 35 个常用传感器/驱动/显示模块契约
│  ├─ catalog.json          # 总线/地址/电压/协议/规格书 + 能力/引脚角色
│  ├─ enrich_catalog.py     # 补全机器可读字段
│  └─ build_docs.py
├─ agent/                   # Agent 能力：识别 / 布线 / CLI / HTTP / MCP
│  ├─ recognize.py          # 一句话 → 元件/连接（或明确拒绝）
│  ├─ board.py              # 60 列 / 16 总线 / 10×CH446Q 板级模型
│  ├─ router.py             # 放置 + 总线分配 + 开关位图
│  ├─ device.py             # 虚拟设备状态机
│  ├─ server.py             # HTTP API
│  ├─ mcp_server.py         # MCP stdio（13 tools）
│  ├─ cli.py
│  └─ skills/jumpersmith/SKILL.md
├─ bom/                     # 国产化 BOM + 成本单
│  ├─ JumperSmith_BOM_V1.csv
│  ├─ JumperSmith_BOM_V1.xlsx
│  └─ build_bom.py
├─ hardware/                # 硬件设计占位/说明
├─ firmware/                # 固件架构/API 占位
└─ scripts/                 # 本地服务器 / jsmith 命令
```

---

## 5. 开发状态

| 模块 | 状态 |
|---|---|
| 产品定义 / 定位 | ✅ V1 定义完成 |
| 外观概念 | ✅ 概念图 + 方向（可换顶盖/30 段光带/10° 楔形） |
| WebUI 模拟 | ✅ AI/手动/课程/故障/编码器/电源 + 传感器/动效 |
| 自动布线算法 | ✅ 放置 / 16 总线分配 / CH446Q 位图 / 电气校验（36 测试） |
| 意图识别 | ✅ 目录驱动，显式拒绝不支持的需求 |
| 模块库 | ✅ 35 模块（含别名/能力/引脚角色/电流） |
| Agent 能力 | ✅ CLI / HTTP / MCP / Skill |
| 国产化 BOM | ✅ 目标价 v0.1（待供应商报价） |
| 硬件原理图/PCB | ⏳ 未开始（EVT 前） |
| 固件 | ⏳ 未开始（先做 WebUI/Agent 交互验证） |
| 认证 | ⏳ 未开始（FCC/CE/RoHS/CPSIA） |

详见 [开发进度](docs/development-progress.md)。

---

## 6. 文档

- [产品概览](docs/product-overview.md) — 定位、用户、功能、边界
- [开发进度](docs/development-progress.md) — 里程碑、当前状态、下一步
- [BOM 与成本](docs/bom-and-cost.md) — 国产化 BOM、landed、定价模型
- [硬件设计](docs/hardware-design.md) — 架构、CH446Q 拓扑、电源、安全、测试
- [WebUI 指南](docs/webui-guide.md) — 模拟器操作与真机映射
- [模块库](docs/modules.md) — 30+ 传感器/驱动/显示模块的协议/地址/规格书
- [Agent 指南](docs/agent-guide.md) — CLI / HTTP / MCP / 一句命令
- [自动布线与意图识别](docs/routing.md) — 板级模型、布线算法、失败码、识别规则
- [命名与合规](docs/naming-and-compliance.md) — JumperSmith 命名、Jumperless 关系、许可证
- [参考来源](docs/references.md) — Jumperless/CH446Q/ESP32-S3 等
- [产品定位原始文档](docs/product-positioning-v1.md)
- [市场调研](docs/market-research.md)

---

## 7. 命名与合规

- 项目名：**JumperSmith（跳线匠）**；英文备选：BreadLoom。
- JumperSmith 是独立产品，**受 Jumperless 启发/兼容，不是 Jumperless 官方产品**。
- 尊重 Jumperless 开源许可（硬件 CERN-OHL-W-2.0，软件 MIT）；不使用其 Logo/商标。
- 上市前需做中国/美国/欧盟 class 9 / 42 商标检索。

详见 [命名与合规](docs/naming-and-compliance.md)。

---

## 8. License

- 本仓库代码（webui/agent/scripts/firmware）默认 **MIT**，见 [LICENSE](LICENSE)。
- 硬件设计（hardware/）计划采用 **CERN-OHL-W-2.0**，待硬件文件落地后补充完整许可证文本。
- 产品资料/课程/云服务为商业内容，不在 MIT 范围内。

---

**Working name; not final legal clearance.**
