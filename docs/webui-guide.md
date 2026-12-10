# WebUI 指南 · JumperSmith V1 模拟器

**入口**：`webui/index.html`  
**依赖**：无（纯 HTML/CSS/JS，无构建、无 CDN）  
**定位**：交互/体验模拟；接本地 Agent 时「生成并布线」使用真实算法。

> **真实布线模式**：先 `python -m agent serve --port 8125`，再打开 WebUI。  
> 顶部状态显示 `ROUTED` 表示走了本地引擎（真实列位置/总线/开关位图）；显示 `DEMO MODE` 表示离线模板演示。  
> 本地引擎不支持的需求会显示拒绝原因，不会兜底成无关电路。

---

## 1. 运行

### 本地服务器（推荐）

```bash
python scripts/serve.py
# 或
py -3 scripts/serve.py
```

打开 <http://localhost:8080>。

### 直接打开

双击 `webui/index.html`，或拖进 Chrome/Edge。`file://` 也能运行。

### Demo 参数

| URL | 效果 |
|---|---|
| `?demo=blink` | 点亮第一颗 LED |
| `?demo=nightLight` | 天黑自动亮的小夜灯 |
| `?demo=buttonLed` | 按键控制 LED |
| `?demo=breathing` | LED 呼吸 |
| `?demo=tempAlarm` | 温度报警 |
| `?demo=weatherOled` | AHT20 温湿度 + OLED |
| `?demo=distanceAlarm` | VL53L0X 距离报警 |
| `?demo=motionAlarm` | MPU6050 姿态报警 |
| `?demo=colorOled` | TCS34725 颜色识别 |
| `?demo=rfidRelay` | RC522 + 继电器 |
| `?demo=gpsOled` | NEO-6M GPS + OLED |
| `?demo=ds18b20Oled` | DS18B20 + OLED |
| `?demo=servoSweep` | PCA9685 + SG90 |
| `?demo=ledNightlight` | LDR + WS2812B |
| `?demo=nightLight&fault=1` | LED 接反 |
| `?demo=nightLight&fault=2` | 缺限流电阻 |
| `?demo=nightLight&fault=3` | 5V 短路 / e-fuse |

---

## 2. 界面

- **左：设备** — 60 行面包板、30 段光带、OLED、编码器、电源开关、USB-C。
- **右：控制** — AI 模式 / 手动模式 / 课程 / 测量表。
- **底部** — net 数、元件数、POWER 轨、总电流。

### 设备元素

| 元素 | 行为 |
|---|---|
| 孔/列 | 点击 = 探针测量；手动模式可放置/连接/断开 |
| 30 段光带 | 左右各 15 段；颜色 = net；未连接为暗 |
| OLED | 显示 AI 状态 / net / 电压 / 电流 / 故障 |
| 编码器 | 点击切换 net；滚轮/方向键切换 |
| 电源开关 | 关闭后光带/测量/OLED 进入 POWER OFF |
| 故障演示 | 循环 3 种故障；AI 诊断 + e-fuse |

### 模块与协议

- 18 种组件：LED/电阻/光敏/按键/蜂鸣器/电位器 + AHT20、VL53L0X、MPU6050、TCS34725、RC522、DS18B20、NEO-6M、SSD1306、PCA9685、SG90、WS2812B、继电器。
- 每个模块带 **协议 badge**（I2C 0x38 / SPI 3.3V / UART 9600 / 1-Wire / Analog / PWM）。
- 测量区上方出现 **SENSOR 读数**（温度/湿度/距离/加速度/RGB/UID/经纬度等）。
- 完整模块表/规格书：[modules.md](modules.md)。

### 动效

- AI 路由进度条（顶部细线）。
- 30 段光带逐段点亮 + 呼吸波。
- 元件 pop-in、net 标签淡入。
- OLED 扫描线；故障时状态色变红。
- 编码器旋转/点击切换 net。

---

## 3. 模式

### 3.1 AI 模式

1. 输入一句话，或点示例 chip。
2. **生成并布线**：
   - **本地跑着 `python -m agent serve --port 8125` 时**：调用真实引擎 → 识别元件 → 放置 → 16 总线分配 → CH446Q 位图；状态栏显示 `ROUTED`，不支持的需求直接显示拒绝原因；
   - **离线时**：退回模板演示（状态栏 `DEMO MODE`），播放预置电路；
   - net 逐个亮起，测量表显示 V/mA。
3. **测量**：刷新测量表/OLED + SENSOR 读数。
4. 编码器/滚轮切换 net。

### 3.2 手动模式

- **放置**：选元件 → 点列放置（2/3 pin 自动占列）。
- **连接**：点第一列 → 点第二列 → 建立 net。
- **测量**：点列 = 探针；OLED 显示 net/悬空。
- **断开**：点列 → 从 net 移除。
- **清空**：清空元件/net。

### 3.3 课程

- 6 节示例：点亮 LED / 按键 / 天黑自动亮 / 温湿度 / 距离报警 / RFID 开锁。
- 点课程卡 → 步骤清单 → **载入示例并布线** → 自动跑 AI。
- 勾选步骤记录完成状态（仅当前会话）。

### 3.4 故障演示

| # | 故障 | 现象 | AI 诊断 |
|---|---|---|---|
| 1 | LED 接反 | LED_A ≈ 0V | “A/K 对调” |
| 2 | 缺限流电阻 | 5V 电流飙升 | “补 220Ω” |
| 3 | 5V 短路 | e-fuse 跳闸，电源关闭 | “检查电源轨” |

---

## 4. 与真机的映射

| WebUI | 真机 |
|---|---|
| 30 段光带 | 30 段侧发光 + 导光条 |
| OLED | 0.91" 128×32 I2C |
| 编码器 | EC11 带按击 |
| 电源开关 | 硬件电源开关 + e-fuse |
| 孔/列点击 | 探针 / App 引导（V1 无实体探针） |
| AI 布线 | ESP32-S3 Wi-Fi → 云 LLM → netlist → CH446Q |
| 测量表 | INA219 + ADC |
| 故障演示 | 固件安全校验/诊断演示 |

**差异**：

- WebUI 的传感器读数/电流是模拟值，不是电气仿真；**列位置、总线分配、开关位图在连接本地引擎时是真算的**。
- 真机 CH446Q 有 90Ω/电流/带宽限制；WebUI 只表达体验。
- 真机的 AI 走 Wi-Fi/云；WebUI 用本地 `agent serve`（目录驱动识别 + 路由），离线时退回 14 个模板回放。
- 真机布局/走线/结构以 EVT 为准。

---

## 5. 代码结构

```text
webui/
├─ index.html   # 结构
├─ styles.css   # 设计系统/设备/面板/响应式
├─ data.js      # 元件、离线演示电路、课程、故障
└─ app.js       # 状态、渲染、AI 动画、本地引擎桥、手动、课程、编码器
```

### 扩展一个新电路

1. 在 `data.js` 的 `CIRCUITS` 加一个对象：

```js
myCircuit: {
  id: 'myCircuit',
  title: '我的电路',
  goal: '一句话目标',
  components: [
    { type: 'led', col: 6, label: 'LED', value: '红' },
    { type: 'resistor', col: 10, label: 'R1', value: '220Ω' },
  ],
  nets: [
    { id: '5v', name: '5V', color: NET_COLORS.power, nodes: [1, 10], voltage: 5.0, current: 12 },
    { id: 'led_a', name: 'LED_A', color: NET_COLORS.yellow, nodes: [7, 11], voltage: 2.0, current: 12 },
    { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [8, 30], voltage: 0, current: 12 },
  ],
}
```

2. 在 `detectCircuit()` 加关键词。
3. 在 `applyDemoFromQuery()` 的 `prompts` 加 demo 参数。
4. 刷新页面。

### 扩展课程

在 `COURSES` 加：

```js
{
  id: 'lesson-4', no: '04', title: '...', subtitle: '...',
  prompt: '...', circuit: 'myCircuit',
  steps: ['...', '...']
}
```

---

## 6. 已知限制

- 无真实电气仿真（电压/电流/传感器读数是模拟值；接本地引擎时列位置、总线、位图是真实计算）。
- 无后端/账号/持久化；刷新即重置。
- 课程完成状态只在当前会话。
- 移动端做了响应式，但设备图更适合桌面。
- 真机固件/通信协议未实现；WebUI 只定义交互契约。

---

## 7. 设计 QA

- 已在 Chrome headless 1600×1500 下截图检查：
  - 初始态、`?demo=nightLight`、`?demo=nightLight&fault=1`。
  - 检查项：光带/net 颜色、OLED、测量表、日志、故障状态、布局溢出。
- 如需重新截图：

```bash
chrome --headless=new --disable-gpu --hide-scrollbars \
  --window-size=1600,1500 --screenshot=preview.png \
  --virtual-time-budget=6000 \
  "file:///.../webui/index.html?demo=nightLight"
```
