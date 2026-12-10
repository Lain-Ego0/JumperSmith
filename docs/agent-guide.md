# Agent 能力实现 · CLI / HTTP / MCP

**目标**：让 Agent（Claude/Cursor/自己的 CLI）接入 JumperSmith 虚拟板，完成「一句话 → 识别元件 → 自动布线 → 初始化序列 → 测量/OLED」。

> 当前是**虚拟设备 + 真实布线算法**：列位置、总线分配、CH446Q 位图都是真算出来的；只有传感器读数和电流仍是模拟值。板端硬件未做。

---

## 1. 一句命令

```bash
python -m agent ask "读取 SHT30 温湿度并显示到 OLED"
```

输出（节选）：

```text
JumperSmith · SHT30 温湿度 → SSD1306 OLED 128×64
intent: custom  confidence 0.80
MODULES
  U1   SHT30 温湿度              i2c      @ 0x44 / 0x45
  U2   SSD1306 OLED 128×64       i2c      @ 0x3C / 0x3D

NETS
  3V3      3V3 <-> U1.VCC <-> U2.VCC
  GND      GND <-> U1.GND <-> U2.GND
  I2C_SDA  ESP32.GPIO8 <-> U1.SDA <-> U2.SDA
  I2C_SCL  ESP32.GPIO9 <-> U1.SCL <-> U2.SCL

ROUTE
  placement  U1=1-4/upper  U2=6-9/upper
  buses      2 used, 14 free
  switches   6 closed (~90Ω per 2-switch path)
  bus 1   I2C_SCL    G9 <-> C4 <-> C9
  SW CH8 Y4 X1  node G9
```

看不懂的需求会**明确拒绝**，不再静默返回无关电路：

```text
$ python -m agent ask "帮我写一首诗"
error: 没有识别出电路：没有识别出任何 JumperSmith 支持的元件。建议：可以试试：读取 AHT20 温湿度并显示到 OLED；…
```

---

## 2. 架构

```text
Agent (Claude/Cursor/CLI)
   │  MCP / HTTP / CLI
   ▼
agent/device.py  ──►  agent/recognize.py   一句话 → 元件/连接/置信度（或拒绝）
   │                    │
   │                    ▼
   │                agent/router.py + board.py   放置 → 16 总线分配 → 开关位图
   │                    │
   │                    ▼
   └──────────────  plan: modules / nets / route / init / measurements / oled
                       │
                       └─ 后续替换为串口/HTTP 真机桥（只换下发位图）
```

| 文件 | 职责 |
|---|---|
| `modules/catalog.json`（v0.2） | 35 个模块的总线/地址/电压/协议/规格书 + `aliases`/`senses`/`actuates`/`pin_roles`/`current_ma` |
| `agent/recognize.py` | 意图识别：别名匹配、能力归并、数量、输出补全、拒绝 |
| `agent/board.py` | 板级模型：60 列、3 轨、8 GPIO、16 总线、10 颗 CH446Q |
| `agent/router.py` | 自动布线、电气校验、开关位图、失败码 |
| `agent/device.py` | 虚拟设备状态机 + 计划生成（init/measurements/oled） |
| `agent/server.py` | HTTP API |
| `agent/mcp_server.py` | MCP stdio（13 个 tools） |
| `agent/cli.py` | 命令行 |
| `agent/templates.py` | 旧版 9 个电路模板，仅用于 `templates` 列表/兼容 `template` 字段 |

算法细节见 [自动布线与意图识别](routing.md)。

---

## 3. CLI 参考

```bash
python -m agent list [--bus i2c]
python -m agent spec aht20
python -m agent templates
python -m agent recognize "土壤湿度低于 30% 时打开水泵"   # 只识别，不布线
python -m agent route "RC522 读到卡后继电器吸合 2 秒"    # 只布线，输出位图
python -m agent ask "..." [--json]                        # 完整计划
python -m agent state
python -m agent measure
python -m agent power on|off
python -m agent place aht20 --bus i2c
python -m agent connect C1 C2
python -m agent oled "TEMP 24.6|HUM 52%"
python -m agent reset
python -m agent serve --port 8125
python -m agent mcp
```

`recognize` 在识别失败时返回退出码 3，便于脚本判断。

**远端操作**：

```bash
python -m agent --url http://127.0.0.1:8125 ask "读取温湿度"
```

Windows 快捷方式：`scripts\jsmith.cmd ask "..."`。

---

## 4. 识别行为

| 情况 | 行为 |
|---|---|
| 写了型号（`SHT30`、`RC522`） | 直接选中该模块（高置信度） |
| 只写泛称（`温湿度`） | 选目录里最靠前的同能力模块，并注明其他候选 |
| 写了输出（`显示到 OLED`、`蜂鸣器报警`） | 自动补上对应输出模块 |
| 写了数量（`两个按钮`） | 生成多个实例，每个独占 GPIO |
| 地址冲突（VL53L0X + TCS34725） | 直接拒绝，提示改地址/分时/换模块 |
| 完全没匹配 | `supported=false` + 示例 + 相近元件，**不返回电路** |

---

## 5. HTTP API

```bash
python -m agent serve --port 8125
```

| 方法 | 路径 | Body | 返回 |
|---|---|---|---|
| GET | `/api/health` | — | `{ok, service}` |
| GET | `/api/modules?bus=i2c` | — | `{modules, count}` |
| GET | `/api/modules/aht20` | — | `{module}` |
| GET | `/api/state` | — | `{state}` |
| GET | `/api/recognize?q=...` | — | `{supported, modules, confidence, ...}` |
| POST | `/api/ask` | `{"prompt":"..."}` | `{ok, plan, state}`；不支持时 400 |
| POST | `/api/recognize` | `{"prompt":"..."}` | 同 GET |
| POST | `/api/route` | `{"prompt":"..."}` | `{ok, route, nets}` |
| POST | `/api/place` | `{"module":"aht20","bus":"i2c"}` | `{module, state}` |
| POST | `/api/connect` | `{"a":"C1","b":"C2"}` | `{net, state}` |
| POST | `/api/measure` | `{}` | `{measurements, oled}` |
| POST | `/api/oled` | `{"lines":["TEMP 24.6"]}` | `{oled}` |
| POST | `/api/power` | `{"on":true}` | `{power}` |
| POST | `/api/reset` | `{}` | `{state}` |

CORS 已开放；WebUI 在本地跑着该服务时会直接用它做真实布线。

---

## 6. MCP

```bash
python -m agent mcp
```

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

| Tool | 参数 | 作用 |
|---|---|---|
| `list_modules` | `bus?` | 列模块 |
| `get_module_spec` | `module_id` | 协议/地址/规格书 |
| `list_templates` | — | 列旧版模板 |
| `ask` | `prompt` | 识别 + 布线 + 测量 + OLED |
| `recognize` | `prompt` | 只识别 |
| `route` | `prompt` | 只布线（位图） |
| `get_state` | — | 状态 |
| `set_power` | `on` | 电源 |
| `place_module` | `module_id,bus?,pin?` | 放模块 |
| `connect` | `a,b` | 手动连接 |
| `measure` | — | 测量 |
| `oled_write` | `lines` | 写 OLED |
| `reset` | — | 重置 |

Agent Skill 在 [`agent/skills/jumpersmith/SKILL.md`](../agent/skills/jumpersmith/SKILL.md)。

---

## 7. 校验与安全

`Device.place()` 拒绝：未知模块、总线不匹配、I2C 地址冲突、未上电操作。

`router.route()` 拒绝（显式失败码，不兜底）：

- `E_RAIL_SHORT`：5V 与 3V3 短接；
- `E_GROUND_SHORT`：电源与 GND 短接；
- `E_5V_ON_GPIO`：5V 直接进 GPIO；
- `E_NODE_CONFLICT`：同一列被两个 net 占用；
- `E_BUS_CAPACITY`：信号 net 超过 16 条；
- `E_PLACEMENT` / `E_UNKNOWN_TERMINAL`。

`ask()` 的 warnings：I2C 上拉、RC522 只能用 3.3V、舵机/继电器电源直连、VL53L0X/TCS34725 同为 0x29、总电流接近 500mA 等。

---

## 8. 兼容：旧模板 ID

识别结果如果正好命中旧模板的模块集合，`plan.template` 仍返回旧 ID，方便老脚本：

| ID | 场景 | 模块 |
|---|---|---|
| `weather_oled` | 温湿度显示 | AHT20 + SSD1306 |
| `distance_alarm` | 距离报警 | VL53L0X + 蜂鸣器 + LED |
| `motion_alarm` | 姿态报警 | MPU6050 + 蜂鸣器 |
| `color_oled` | 颜色识别 | TCS34725 + OLED |
| `rfid_relay` | RFID 开锁 | RC522 + 继电器 |
| `gps_oled` | GPS 定位 | NEO-6M + OLED |
| `ds18b20_oled` | 防水温度 | DS18B20 + OLED |
| `servo_sweep` | 舵机扫动 | PCA9685 + SG90 |
| `led_nightlight` | 天黑亮灯 | LDR + WS2812B |

其他组合返回 `custom`。

---

## 9. 从虚拟到真机

替换 `agent/device.py` 的 `place/measure/oled_write`，并把 `plan["route"]["bitmap"]` 下发固件：

- **USB CDC JSON-RPC**：ESP32-S3 USB Serial/JTAG；
- **Wi-Fi HTTP/WebSocket**：ESP32-S3 起 `/api/*`，与 CLI/MCP 共用；
- **MCP 直连**：真机桥暴露同样 tools。

CLI/HTTP/MCP 的输入输出保持不变。

---

## 10. 测试

```bash
python -m unittest discover -s agent/tests -t .
python -m agent ask "读取温湿度并显示到 OLED"
python -m agent route "RC522 读到卡后继电器吸合 2 秒"
python -m agent serve --port 8125
# 另一个终端
curl http://127.0.0.1:8125/api/state
```

MCP 可用任意 JSON-RPC 客户端测试：`initialize` → `tools/list` → `tools/call`。
