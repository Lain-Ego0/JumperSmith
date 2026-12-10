# Agent 能力实现 · CLI / HTTP / MCP

**目标**：让 Agent（Claude/Cursor/自己的 CLI）真实接入 JumperSmith 虚拟板，完成选模块、分总线、检查地址冲突、读传感器、写 OLED、返回 netlist/初始化序列。

> 当前是**虚拟设备**；板端硬件暂不做。CLI/HTTP/MCP 契约可在后续替换为串口/ Wi-Fi 真机桥。

---

## 1. 一句命令

```bash
python -m agent ask "读取 AHT20 温湿度并显示到 OLED"
```

输出示例（节选）：

```text
JumperSmith · 温湿度显示
MODULES
  U1   AHT20 温湿度              i2c      @ 0x38
  U2   SSD1306 OLED 128×64       i2c      @ 0x3C

BUSES
  I2C   SDA=GPIO8, SCL=GPIO9   devices=[U1, U2]

NETS
  I2C_SDA   ESP32.GPIO8 <-> U1.SDA <-> U2.SDA
  I2C_SCL   ESP32.GPIO9 <-> U1.SCL <-> U2.SCL

MEASUREMENTS
  temperature  24.6 °C
  humidity     52.1 %RH

OLED
  | TEMP 24.6 C
  | HUM  52.1 %
```

---

## 2. 架构

```text
Agent (Claude/Cursor/CLI)
   │  MCP / HTTP / CLI
   ▼
agent/device.py  ← modules/catalog.json
   │
   ├─ 模块/总线/地址/电压校验
   ├─ 模板 → netlist + init + measurements
   ├─ OLED / 状态 / log
   └─ 后续替换为串口/HTTP 真机桥
```

- `modules/catalog.json`：30+ 模块（传感器/驱动/显示）的总线、地址、电压、协议、规格书。
- `agent/templates.py`：意图 → 模块组合/初始化/模拟读数。
- `agent/device.py`：状态机 + 地址冲突/总线校验。
- `agent/server.py`：HTTP API。
- `agent/mcp_server.py`：MCP stdio（11 个 tools）。
- `agent/cli.py`：命令行。

---

## 3. CLI 参考

```bash
python -m agent list [--bus i2c]
python -m agent spec aht20
python -m agent templates
python -m agent ask "..." [--json]
python -m agent state
python -m agent measure
python -m agent power on|off
python -m agent place aht20 --bus i2c
python -m agent connect col1 col2
python -m agent oled "TEMP 24.6|HUM 52%"
python -m agent reset
python -m agent serve --port 8125
python -m agent mcp
```

**远端操作**：

```bash
python -m agent --url http://127.0.0.1:8125 ask "读取温湿度"
```

Windows 快捷方式：`scripts\jsmith.cmd ask "..."`。

---

## 4. HTTP API

启动：

```bash
python -m agent serve --port 8125
```

| 方法 | 路径 | Body | 返回 |
|---|---|---|---|
| GET | `/api/health` | — | `{ok, service}` |
| GET | `/api/modules?bus=i2c` | — | `{modules, count}` |
| GET | `/api/modules/aht20` | — | `{module}` |
| GET | `/api/state` | — | `{state}` |
| POST | `/api/ask` | `{"prompt":"..."}` | `{plan, state}` |
| POST | `/api/place` | `{"module":"aht20","bus":"i2c"}` | `{module, state}` |
| POST | `/api/connect` | `{"a":"col1","b":"col2"}` | `{net, state}` |
| POST | `/api/measure` | `{}` | `{measurements, oled}` |
| POST | `/api/oled` | `{"lines":["TEMP 24.6"]}` | `{oled}` |
| POST | `/api/power` | `{"on":true}` | `{power}` |
| POST | `/api/reset` | `{}` | `{state}` |

CORS 已开放，WebUI/本地 Agent 可直接调用。

---

## 5. MCP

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

Tools：

| Tool | 参数 | 作用 |
|---|---|---|
| `list_modules` | `bus?` | 列模块 |
| `get_module_spec` | `module_id` | 协议/地址/规格书 |
| `list_templates` | — | 列模板 |
| `ask` | `prompt` | 自动布线/测量 |
| `get_state` | — | 状态 |
| `set_power` | `on` | 电源 |
| `place_module` | `module_id,bus?,pin?` | 放模块 |
| `connect` | `a,b` | 手动连接 |
| `measure` | — | 测量 |
| `oled_write` | `lines` | 写 OLED |
| `reset` | — | 重置 |

Agent Skill 在 [`agent/skills/jumpersmith/SKILL.md`](../agent/skills/jumpersmith/SKILL.md)。

---

## 6. 校验与安全

`Device.place()` 会拒绝：

- 未知模块；
- 总线不匹配（I2C 模块挂 SPI 等）；
- I2C 地址冲突（同地址直接拒绝）；
- 未上电操作。

`ask()` 会输出 warnings：

- AHT20 + OLED 共用 I2C，需要 4.7k 上拉；
- RC522 3.3V，5V 会损坏；
- 舵机/继电器/灯带电源直连；
- VL53L0X/TCS34725 默认同为 0x29；
- 5V/3.3V 电平提示。

---

## 7. 模板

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

---

## 8. 从虚拟到真机

替换 `agent/device.py` 的 `place/measure/oled_write`：

- **USB CDC JSON-RPC**：ESP32-S3 USB Serial/JTAG，115200/921600；
- **Wi-Fi HTTP/WebSocket**：ESP32-S3 起 `/api/*`，与 CLI/MCP 共用；
- **MCP 直连**：真机桥暴露同样 tools。

CLI/HTTP/MCP 的输入输出保持不变；WebUI 也可以复用同一套 `/api/*`。

---

## 9. 测试

```bash
python -m unittest discover -s agent/tests -v
python -m agent ask "读取温湿度并显示到 OLED"
python -m agent serve --port 8125
# 另一个终端
curl http://127.0.0.1:8125/api/state
```

MCP 可用任意 JSON-RPC 客户端测试：`initialize` → `tools/list` → `tools/call`。
