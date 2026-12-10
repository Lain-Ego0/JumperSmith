# Agent · JumperSmith V1

让 AI/Agent **真实接入并操作** JumperSmith 虚拟板：一句中文 → 识别元件 → 自动布线（列位置/总线/CH446Q 位图）→ 初始化序列 → 测量/OLED。

> 当前操作对象是 **虚拟设备（Virtual Device）**；布线算法已经是真的，传感器读数仍是模拟值。后续把 `Device` 换成串口/HTTP 真机桥即可，CLI/HTTP/MCP 契约不变。

```text
Agent (Claude/Cursor/CLI)
        │  MCP / HTTP / CLI
        ▼
agent/recognize.py   一句话 → 元件/连接/置信度（或拒绝）
        │
        ▼
agent/router.py + board.py   放置 → 16 总线分配 → 开关位图
        │
        ▼
agent/device.py  ← modules/catalog.json   计划/状态/OLED/测量
```

---

## 1. 一句命令

```bash
python -m agent ask "读取 SHT30 温湿度并显示到 OLED"
```

输出：识别结果、模块清单、总线引脚、netlist、**列位置与开关位图**、初始化序列、模拟测量值、OLED 内容、接线警告。  
看不懂的需求会明确拒绝（退出码 2），不再兜底成无关电路。

其他常用：

```bash
python -m agent recognize "土壤湿度低于 30% 时打开水泵"   # 只识别
python -m agent route "RC522 读到卡后继电器吸合 2 秒"    # 只布线
python -m agent list                 # 模块库
python -m agent spec aht20            # 协议/地址/规格书
python -m agent state                 # 当前虚拟设备状态
python -m agent measure               # 读测量
```

---

## 2. 三种接入方式

### 2.1 CLI（最快）

```bash
python -m agent ask "RFID 刷卡后继电器吸合 2 秒"
python -m agent ask "VL53L0X 距离小于 20cm 蜂鸣器报警" --json
```

Windows 下可用 [`scripts/jsmith.cmd`](../scripts/jsmith.cmd)：

```bat
scripts\jsmith.cmd ask "读取温湿度并显示到 OLED"
```

### 2.2 HTTP API（给 WebUI/其他 Agent）

```bash
python -m agent serve --port 8125
```

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/api/health` | 健康检查 |
| GET | `/api/modules?bus=i2c` | 模块库 |
| GET | `/api/modules/aht20` | 模块规格 |
| GET | `/api/state` | 设备状态 |
| GET | `/api/recognize?q=...` | 只识别 |
| POST | `/api/ask` | `{"prompt":"..."}` |
| POST | `/api/recognize` | `{"prompt":"..."}` |
| POST | `/api/route` | `{"prompt":"..."}` |
| POST | `/api/place` | `{"module":"aht20","bus":"i2c"}` |
| POST | `/api/connect` | `{"a":"col1","b":"col2"}` |
| POST | `/api/measure` | 读测量 |
| POST | `/api/oled` | `{"lines":["TEMP 24.6","HUM 52%"]}` |
| POST | `/api/power` | `{"on":true}` |
| POST | `/api/reset` | 重置 |

CLI 也可以操作远端：

```bash
python -m agent --url http://127.0.0.1:8125 ask "读取温湿度"
```

### 2.3 MCP（Claude Desktop / Cursor）

```bash
python -m agent mcp
```

MCP 配置：

```json
{
  "mcpServers": {
    "jumpersmith": {
      "command": "python",
      "args": ["-m", "agent", "mcp"],
      "cwd": "E:/JumperSmith"
    }
  }
}
```

暴露工具（13 个）：

- `list_modules`
- `get_module_spec`
- `list_templates`
- `ask`
- `recognize`
- `route`
- `get_state`
- `set_power`
- `place_module`
- `connect`
- `measure`
- `oled_write`
- `reset`

Agent Skill 见 [`skills/jumpersmith/SKILL.md`](skills/jumpersmith/SKILL.md)。

---

## 3. 识别与旧模板

识别是**目录驱动**的：`modules/catalog.json` 里的 `aliases`/`senses`/`actuates` 决定能听懂什么；新增模块只要补目录，不必写模板。

`templates.py` 保留的 9 个旧模板只用于两件事：`python -m agent templates` 列表、以及识别结果命中同名模块集合时把 `plan.template` 填成旧 ID（兼容老脚本）。

| ID | 场景 | 模块 |
|---|---|---|
| `weather_oled` | 温湿度显示 | AHT20 + SSD1306 |
| `distance_alarm` | 距离过近报警 | VL53L0X + 蜂鸣器 + LED |
| `motion_alarm` | 姿态/摇晃报警 | MPU6050 + 蜂鸣器 |
| `color_oled` | 颜色识别 | TCS34725 + OLED |
| `rfid_relay` | RFID 开锁 | RC522 + 继电器 |
| `gps_oled` | GPS 定位 | NEO-6M + OLED |
| `ds18b20_oled` | 防水温度 | DS18B20 + OLED |
| `servo_sweep` | 舵机扫动 | PCA9685 + SG90 |
| `led_nightlight` | 天黑亮灯 | LDR + WS2812B |

---

## 4. 模块库

`../modules/catalog.json` 是单一契约，包含 35 个常用模块：

- **I2C**：AHT20、SHT30、BMP280、MPU6050、VL53L0X、TCS34725、APDS-9960、INA219、ADS1115、SSD1306、SH1106、PCA9685、PCF8574、MCP23017
- **SPI**：MCP3008、MAX7219、RC522、W25Q64
- **UART**：NEO-6M、HC-05、DFPlayer、PMS5003
- **1-Wire**：DS18B20
- **模拟**：LDR、NTC、土壤湿度、电位器
- **执行器**：SG90、L298N、TB6612、WS2812B、继电器、LED、蜂鸣器

每个模块有：总线、地址、电压、引脚、协议、规格书链接、driver、坑/备注，以及机器可读的 `aliases`（常见叫法）、`senses`/`actuates`（能力）、`pin_roles`（电气角色）、`current_ma`、`supply_v`。  
完整表见 [docs/modules.md](../docs/modules.md)。

---

## 5. 安全/校验

`Device.place()` 会检查：

- 模块是否存在；
- 模块的总线是否匹配；
- I2C 地址是否冲突（同地址直接拒绝）；
- 电源是否打开；
- 5V/3.3V 器件提示（文档层面）。

`router.route()` 会拒绝：5V↔3V3 短接、电源↔GND 短接、5V 进 GPIO、同列被两个 net 占用、信号 net 超过 16 条、面包板放不下。

`ask()` 输出 warnings，例如：

- AHT20 与 SSD1306 共用 I2C，需要 4.7k 上拉；
- RC522 是 3.3V，5V 会损坏；
- 舵机/继电器/灯带电源直连，不走 CH446Q；
- VL53L0X 与 TCS34725 默认同为 0x29。

---

## 6. 目录

```text
agent/
├─ __init__.py
├─ __main__.py
├─ catalog.py        # 读取 modules/catalog.json
├─ recognize.py      # 一句话 → 元件/连接（或拒绝）
├─ board.py          # 60 列 / 16 总线 / 10×CH446Q 板级模型
├─ router.py         # 放置 + 总线分配 + 开关位图
├─ templates.py      # 旧版 9 个电路模板（兼容用）
├─ device.py         # 虚拟设备状态机 + 计划生成
├─ server.py         # HTTP API
├─ cli.py            # CLI
├─ mcp_server.py     # MCP stdio（13 tools）
├─ README.md
├─ skills/jumpersmith/SKILL.md
└─ tests/
```

---

## 7. 后续接真机

把 `Device` 的 `place/measure/oled_write` 换成：

- 串口 JSON-RPC（USB CDC，115200/921600）；
- 或 HTTP 到 ESP32-S3 的 Wi-Fi 服务；
- 或 MCP 直连真机桥。

CLI/HTTP/MCP 的输入输出契约保持不变，WebUI 也可复用同一套 `/api/*`。
