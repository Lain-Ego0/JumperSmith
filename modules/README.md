# Modules · 常用传感器/驱动/显示

`catalog.json` 是 JumperSmith 的**模块契约**：WebUI、Agent、固件共用同一份总线/地址/电压/协议/规格书/能力信息。

```text
modules/
├─ catalog.json        # 35 个常用模块（v0.2，含能力与引脚角色）
├─ enrich_catalog.py   # 由人工整理的 EXTRA 表补全机器可读字段
├─ build_docs.py       # 生成 docs/modules.md
└─ README.md
```

## 字段

| 字段 | 说明 |
|---|---|
| `id` | 稳定标识，Agent/CLI 用 |
| `name` | 中文名 |
| `category` | sensor/display/driver/actuator/storage/communication/audio/input |
| `bus` | i2c/spi/uart/onewire/analog/pwm/gpio |
| `address` | I2C 地址 / SPI CS / UART 波特率 / PWM 频率 |
| `voltage` | 模块板典型电压；注意模块板 LDO/电平转换 |
| `supply_v` | 从 `voltage` 解析出的数值区间 `[min, max]`，用于自动选 3V3/5V |
| `pins` | 典型引脚 |
| `pin_roles` | 引脚电气角色：`power`/`ground`/`i2c_sda`/`spi_cs`/`gpio`/`analog_in`… |
| `protocol` | 真实协议要点（寄存器/帧/速率/上拉） |
| `datasheet` | 厂家/权威规格书链接 |
| `driver` | 固件 driver id |
| `notes` | 坑/冲突/替代 |
| `aliases` | 常见叫法（中英文），意图识别用 |
| `senses` | 能测量什么：`temperature`/`distance`/`card`… |
| `actuates` | 能做什么：`display`/`sound`/`motor`/`relay`… |
| `current_ma` | 典型电流，用于 500mA 预算 |
| `width` | 面包板占位列数 |
| `tier` | 首发 / 扩展 |

## 重新生成

```bash
python modules/enrich_catalog.py   # 补全机器可读字段（幂等）
python modules/build_docs.py       # 重新生成 docs/modules.md
```

## 新增模块

1. 在 `catalog.json` 的 `modules` 数组加一项。
2. 在 `enrich_catalog.py` 的 `EXTRA` 表补 `aliases`/`senses`/`actuates`/`current_ma`，然后运行上面两条命令。
3. 如果要在 WebUI 里显示，更新 `webui/data.js` 的 `COMPONENT_DEFS`（缺省会用通用模块外观）。
4. 不需要改 Agent：识别与布线都直接读 `catalog.json`。

> 规格书链接以厂家最新版为准；模块板电压可能因 LDO/电平转换而不同，接线前先看丝印/原理图。
