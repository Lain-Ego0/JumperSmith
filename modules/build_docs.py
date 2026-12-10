#!/usr/bin/env python3
"""Generate docs/modules.md from modules/catalog.json."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "modules" / "catalog.json"
OUT = ROOT / "docs" / "modules.md"

data = json.loads(CATALOG.read_text(encoding="utf-8"))
mods = data["modules"]

BUS_ORDER = [
    ("i2c", "I2C 模块"),
    ("spi", "SPI 模块"),
    ("uart", "UART 模块"),
    ("onewire", "1-Wire 模块"),
    ("analog", "模拟传感器"),
    ("pwm", "PWM 执行器"),
    ("gpio", "GPIO/执行器"),
    ("display", "显示模块"),
    ("driver", "驱动/扩展"),
    ("storage", "存储"),
    ("communication", "通信"),
    ("audio", "音频"),
]

lines = []
lines.append("# 模块库 · 常用传感器/驱动/显示")
lines.append("")
lines.append("> 由 `modules/catalog.json` 生成；修改 JSON 后运行 `python modules/build_docs.py`。")
lines.append("")
lines.append(f"**版本**：{data.get('version', '0.1')} · **更新**：{data.get('updated', '')}")
lines.append("")
lines.append("JumperSmith V1 的目标不是支持所有模块，而是把**常用模块的真实总线/地址/电压/协议**先定义清楚，让 WebUI、Agent、固件用同一份契约。")
lines.append("")
lines.append("## 1. 总线速查")
lines.append("")
lines.append("| 总线 | JumperSmith V1 | 典型引脚 | 注意 |")
lines.append("|---|---|---|---|")
lines.append("| I2C | 支持（Qwiic/Grove/排针） | SDA/SCL/3V3/GND | 地址冲突、上拉、电平 |")
lines.append("| SPI | 支持（2×10 排针/扩展） | SCK/MOSI/MISO/CS | 3.3V 逻辑、CS 数量 |")
lines.append("| UART | 支持（排针/扩展） | TX/RX/GND | 交叉 TX/RX、波特率 |")
lines.append("| 1-Wire | 支持（GPIO） | DQ/GND/3V3 | 4.7k 上拉、长线 |")
lines.append("| Analog | 支持（ADC 分压） | AO/GND/3V3 | 0–3.3V、非线性校准 |")
lines.append("| PWM | 支持（GPIO/PCA9685） | PWM/GND/电源 | 舵机/电机电源直连 |")
lines.append("")
lines.append("> **V1 是 5V/3.3V 信号级**：电机、继电器、灯带、舵机电源必须直连电源，不经过 CH446Q。")
lines.append("")
lines.append("## 2. 模块总表")
lines.append("")
lines.append("| ID | 模块 | 类别 | 总线 | 地址/引脚 | 电压 | 电流 | 能力 | 协议 | 规格书 | 备注 |")
lines.append("|---|---|---|---|---|---|---|---|---|---|---|")
for m in mods:
    ds = m.get("datasheet", "")
    ds_cell = f"[规格书]({ds})" if ds else "—"
    capability = ", ".join((m.get("senses") or []) + (m.get("actuates") or [])) or "—"
    current = f'{m["current_ma"]:g} mA' if m.get("current_ma") is not None else "—"
    lines.append(
        f"| `{m['id']}` | {m['name']} | {m['category']} | `{m['bus']}` | {m.get('address','—')} | {m.get('voltage','—')} | {current} | {capability} | {m.get('protocol','—')} | {ds_cell} | {m.get('notes','')} |"
    )
lines.append("")
lines.append("> 能力字段（`senses`/`actuates`）驱动 Agent 的意图识别；`current_ma` 用于 500mA 预算；`width` 是模块在面包板上占的列数。")
lines.append("")
lines.append("## 3. 按总线分组")
lines.append("")
for bus, title in BUS_ORDER:
    subset = [m for m in mods if m["bus"] == bus]
    if not subset:
        continue
    lines.append(f"### {title}")
    lines.append("")
    for m in subset:
        lines.append(f"- **{m['name']}** (`{m['id']}`) — {m.get('protocol','')}")
        if m.get("aliases"):
            lines.append(f"  - 常见叫法：{'、'.join(m['aliases'][:6])}")
        if m.get("senses") or m.get("actuates"):
            lines.append(f"  - 能力：{'、'.join((m.get('senses') or []) + (m.get('actuates') or []))}")
        if m.get("pin_roles"):
            lines.append(f"  - 引脚角色：{', '.join(f'{k}={v}' for k, v in m['pin_roles'].items())}")
        if m.get("address"):
            lines.append(f"  - 地址/选择：`{m['address']}`；电压：{m.get('voltage','—')}；电流：{m.get('current_ma','—')} mA")
        lines.append(f"  - 规格书：{m.get('datasheet','—')}")
        if m.get("notes"):
            lines.append(f"  - 备注：{m['notes']}")
    lines.append("")
lines.append("## 4. 地址冲突表（I2C）")
lines.append("")
lines.append("| 地址 | 模块 | 处理 |")
lines.append("|---|---|---|")
lines.append("| `0x29` | VL53L0X / TCS34725 | 同地址；分时供电、XSHUT 改址或换总线 |")
lines.append("| `0x38` | AHT20 | 固定；与 VL53L0X/TCS34725 不冲突（地址不同） |")
lines.append("| `0x3C` | SSD1306 / SH1106 | 显示默认；一般只挂一颗 |")
lines.append("| `0x40` | INA219 / PCA9685 | 可通过地址脚改；注意别撞 |")
lines.append("| `0x68` | MPU6050 | AD0 选 0x68/0x69 |")
lines.append("| `0x76` | BMP280 | SDO 选 0x76/0x77 |")
lines.append("")
lines.append("## 5. 真实可用协议（固件侧）")
lines.append("")
lines.append("JumperSmith 固件不直接“驱动所有模块”，而是提供：")
lines.append("")
lines.append("1. **总线路由**：I2C/SPI/UART/GPIO 到任意面包板列。")
lines.append("2. **模块驱动注册表**：每个模块一个 driver id（见 `driver` 字段）。")
lines.append("3. **Agent 能力**：Agent 通过 CLI/MCP 调用 `place_module`、`connect_bus`、`read_sensor`。")
lines.append("4. **安全校验**：电压/电流/地址冲突/总线占用；不通过则拒绝。")
lines.append("")
lines.append("> 模块驱动/协议细节以厂家规格书为准；本表用于选型、布线和 Agent 规划。")
lines.append("")
OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"wrote {OUT}")
