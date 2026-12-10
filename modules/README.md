# Modules · 常用传感器/驱动/显示

`catalog.json` 是 JumperSmith 的**模块契约**：WebUI、Agent、固件共用同一份总线/地址/电压/协议/规格书信息。

```text
modules/
├─ catalog.json       # 30+ 常用模块
├─ build_docs.py      # 生成 docs/modules.md
└─ README.md
```

## 字段

| 字段 | 说明 |
|---|---|
| `id` | 稳定标识，Agent/CLI 用 |
| `name` | 中文名 |
| `category` | sensor/display/driver/actuator/storage/communication/audio |
| `bus` | i2c/spi/uart/onewire/analog/pwm/gpio |
| `address` | I2C 地址 / SPI CS / UART 波特率 / PWM 频率 |
| `voltage` | 模块板典型电压；注意模块板 LDO/电平转换 |
| `pins` | 典型引脚 |
| `protocol` | 真实协议要点（寄存器/帧/速率/上拉） |
| `datasheet` | 厂家/权威规格书链接 |
| `driver` | 固件 driver id |
| `notes` | 坑/冲突/替代 |

## 重新生成文档

```bash
python modules/build_docs.py
```

生成 [docs/modules.md](../docs/modules.md)。

## 新增模块

1. 在 `catalog.json` 的 `modules` 数组加一项。
2. 运行 `python modules/build_docs.py`。
3. 如果要在 WebUI 里显示，更新 `webui/data.js` 的 `COMPONENT_DEFS`/`CIRCUITS`。
4. 如果要在 Agent 里可操作，更新 `agent/templates.py`。

> 规格书链接以厂家最新版为准；模块板电压可能因 LDO/电平转换而不同，接线前先看丝印/原理图。
