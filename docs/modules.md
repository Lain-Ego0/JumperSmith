# 模块库 · 常用传感器/驱动/显示

> 由 `modules/catalog.json` 生成；修改 JSON 后运行 `python modules/build_docs.py`。

**版本**：0.1 · **更新**：2026-12-10

JumperSmith V1 的目标不是支持所有模块，而是把**常用模块的真实总线/地址/电压/协议**先定义清楚，让 WebUI、Agent、固件用同一份契约。

## 1. 总线速查

| 总线 | JumperSmith V1 | 典型引脚 | 注意 |
|---|---|---|---|
| I2C | 支持（Qwiic/Grove/排针） | SDA/SCL/3V3/GND | 地址冲突、上拉、电平 |
| SPI | 支持（2×10 排针/扩展） | SCK/MOSI/MISO/CS | 3.3V 逻辑、CS 数量 |
| UART | 支持（排针/扩展） | TX/RX/GND | 交叉 TX/RX、波特率 |
| 1-Wire | 支持（GPIO） | DQ/GND/3V3 | 4.7k 上拉、长线 |
| Analog | 支持（ADC 分压） | AO/GND/3V3 | 0–3.3V、非线性校准 |
| PWM | 支持（GPIO/PCA9685） | PWM/GND/电源 | 舵机/电机电源直连 |

> **V1 是 5V/3.3V 信号级**：电机、继电器、灯带、舵机电源必须直连电源，不经过 CH446Q。

## 2. 模块总表

| ID | 模块 | 类别 | 总线 | 地址/引脚 | 电压 | 协议 | 规格书 | 备注 |
|---|---|---|---|---|---|---|---|---|
| `aht20` | AHT20 温湿度 | sensor | `i2c` | 0x38 | 2.2–5.5V | I2C 400kHz；上电 40ms；触发测量 0xAC | [规格书](https://files.seeedstudio.com/wiki/Grove-AHT20_I2C_Industrial_Grade_Temperature_and_Humidity_Sensor/AHT20.pdf) | 地址固定 0x38；与 VL53L0X/TCS34725 同地址，需分时供电或换总线 |
| `sht30` | SHT30 温湿度 | sensor | `i2c` | 0x44 / 0x45 | 2.4–5.5V | I2C 1MHz；单次测量 0x2C06；CRC8 | [规格书](https://sensirion.com/media/documents/213E6A3B/61641DC3/Sensirion_Humidity_Sensors_SHT3x_Datasheet_digital.pdf) | ADDR 引脚选 0x44/0x45；比 AHT20 贵，精度更好 |
| `bmp280` | BMP280 气压/温度 | sensor | `i2c` | 0x76 / 0x77 | 1.71–3.6V | I2C 400kHz 或 SPI；ID 0x58；补偿算法必需 | [规格书](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bmp280-ds001.pdf) | 3.3V 器件；模块板常带 LDO，确认 VCC 耐受 |
| `mpu6050` | MPU6050 六轴 IMU | sensor | `i2c` | 0x68 / 0x69 | 2.375–3.46V | I2C 400kHz；WHO_AM_I 0x75=0x68；±2g/±250°/s 默认 | [规格书](https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6000-Datasheet1.pdf) | 模块板多带 3.3V LDO；原始数据需 DMP/互补滤波 |
| `vl53l0x` | VL53L0X ToF 测距 | sensor | `i2c` | 0x29 | 2.6–3.5V | I2C 400kHz；默认 0x29；XSHUT 改地址 | [规格书](https://www.st.com/resource/en/datasheet/vl53l0x.pdf) | 与 TCS34725 同地址 0x29；多颗需 XSHUT 分时改址 |
| `tcs34725` | TCS34725 RGB 颜色 | sensor | `i2c` | 0x29 | 3.3V | I2C 400kHz；ID 0x44/0x4D；RGBC 16-bit | [规格书](https://ams.com/documents/20143/36005/TCS3472_DS000390_3-00.pdf) | 与 VL53L0X 同地址；模块板常带白光 LED |
| `apds9960` | APDS-9960 手势/颜色 | sensor | `i2c` | 0x39 | 3.3V | I2C 400kHz；手势 FIFO； proximity/color | [规格书](https://docs.broadcom.com/doc/AV02-4191EN) | 手势算法需 IR LED 与阈值校准 |
| `ina219` | INA219 电流/电压 | sensor | `i2c` | 0x40–0x4F | 3–5.5V | I2C 400kHz；12-bit；0–26V 共模 | [规格书](https://www.ti.com/lit/ds/symlink/ina219.pdf) | JumperSmith V1 板载 1 颗；外接需注意共模范围 |
| `ads1115` | ADS1115 16-bit ADC | sensor | `i2c` | 0x48–0x4B | 2–5.5V | I2C 400kHz；4 通道；PGA；860SPS | [规格书](https://www.ti.com/lit/ds/symlink/ads1115.pdf) | 专业版测量扩展；教育版可省 |
| `ssd1306` | SSD1306 OLED 128×64 | display | `i2c` | 0x3C / 0x3D | 3.3V | I2C 400kHz；命令 0x00/数据 0x40；页寻址 | [规格书](https://cdn-shop.adafruit.com/datasheets/SSD1306.pdf) | JumperSmith V1 板载 0.91" 128×32；地址 0x3C |
| `sh1106` | SH1106 OLED 128×64 | display | `i2c` | 0x3C / 0x3D | 3.3V | I2C 400kHz；132 列 RAM；页寻址 | [规格书](https://www.displayfuture.com/Display/datasheet/controller/SH1106.pdf) | 与 SSD1306 指令接近但不完全兼容；偏移 2 列 |
| `pca9685` | PCA9685 16 路 PWM | driver | `i2c` | 0x40–0x7F | 2.3–5.5V | I2C 1MHz；12-bit PWM；50Hz 舵机模式 | [规格书](https://www.nxp.com/docs/en/data-sheet/PCA9685.pdf) | 舵机/多路 LED；V+ 独立供电 |
| `pcf8574` | PCF8574 8 位 IO | driver | `i2c` | 0x20–0x27 | 2.5–6V | I2C 100kHz；准双向 IO；上电高 | [规格书](https://www.ti.com/lit/ds/symlink/pcf8574.pdf) | 适合按键/LED；驱动能力弱 |
| `mcp23017` | MCP23017 16 位 IO | driver | `i2c` | 0x20–0x27 | 1.8–5.5V | I2C 1.7MHz；16 GPIO；中断 | [规格书](https://ww1.microchip.com/downloads/en/DeviceDoc/MCP23017-Data-Sheet-DS20001952C.pdf) | 比 PCF8574 更强；Jumperless V5 用 MCP23S17 SPI 版 |
| `mcp3008` | MCP3008 8 通道 ADC | sensor | `spi` | CS | 2.7–5.5V | SPI Mode 0/1；10-bit；最高 200kSPS | [规格书](https://ww1.microchip.com/downloads/en/DeviceDoc/21295d.pdf) | 模拟传感器扩展；VREF 决定量程 |
| `max7219` | MAX7219 8×8 LED | display | `spi` | CS | 4–5.5V | SPI Mode 0；16-bit 帧；扫描 8 位 | [规格书](https://www.analog.com/media/en/technical-documentation/data-sheets/MAX7219-MAX7221.pdf) | 级联 DOUT→DIN；5V 供电 |
| `rc522` | RC522 RFID 13.56MHz | sensor | `spi` | CS | 2.5–3.3V | SPI Mode 0；ISO14443A；MIFARE Classic | [规格书](https://www.nxp.com/docs/en/data-sheet/MFRC522.pdf) | 3.3V！5V 会损坏；天线附近禁止覆铜 |
| `w25q64` | W25Q64 SPI Flash | storage | `spi` | CS | 2.7–3.6V | SPI Mode 0/3；64Mbit；4KB 扇区 | [规格书](https://www.winbond.com/resource-files/w25q64jv%20revj%2003272018%20plus.pdf) | 项目/日志存储；JEDEC ID 0xEF4017 |
| `neo6m` | NEO-6M GPS | sensor | `uart` | 9600 8N1 | 3.3–5V | UART 9600 8N1；NMEA 0183；1Hz | [规格书](https://www.u-blox.com/sites/default/files/products/documents/NEO-6_DataSheet_%28GPS.G6-HW-09005%29.pdf) | 冷启动 27s；室内无星；天线需室外 |
| `hc05` | HC-05 蓝牙 SPP | communication | `uart` | 9600/38400 8N1 | 3.3–5V | UART AT 模式 38400；SPP 透传 | [规格书](https://www.sparkfun.com/datasheets/Wireless/Bluetooth/HC-05.pdf) | 模块板多带 LDO；TX 3.3V 电平 |
| `dfplayer` | DFPlayer Mini MP3 | audio | `uart` | 9600 8N1 | 3.2–5V | UART 9600；10-byte 帧；0x7E 开头 | [规格书](https://wiki.dfrobot.com/DFPlayer_Mini_SKU_DFR0299) | TF 卡 FAT16/32；喇叭直连；串口电阻 1k |
| `pms5003` | PMS5003 颗粒物 | sensor | `uart` | 9600 8N1 | 5V | UART 9600；32-byte 帧；0x42 0x4D 开头 | [规格书](https://www.plantower.com/content/2022/09/27/20220927152640963.pdf) | 5V 风扇；需独立供电/滤波 |
| `ds18b20` | DS18B20 防水温度 | sensor | `onewire` | 64-bit ROM | 3–5.5V | 1-Wire；4.7k 上拉；12-bit 0.0625°C | [规格书](https://www.analog.com/media/en/technical-documentation/data-sheets/DS18B20.pdf) | 长线需强上拉；ROM 搜索多颗 |
| `sg90` | SG90 舵机 | actuator | `pwm` | PWM 50Hz | 4.8–6V | PWM 50Hz；0.5–2.5ms → 0–180° | [规格书](http://www.ee.ic.ac.uk/pcheung/teaching/DE1_EE/stores/sg90_datasheet.pdf) | 堵转电流大；电源直连，不要走 CH446Q |
| `l298n` | L298N 双 H 桥 | actuator | `gpio` | IN1–IN4 / ENA/ENB | 5–35V | GPIO + PWM；方向/使能 | [规格书](https://www.st.com/resource/en/datasheet/l298.pdf) | 大电流；电机电源与逻辑电源分离 |
| `tb6612` | TB6612FNG 双电机 | actuator | `gpio` | AIN1/AIN2/PWMA | 2.7–5.5V 逻辑；VM 15V | GPIO + PWM；1.2A 连续 | [规格书](https://www.toshiba-semicon-storage.com/info/TB6612FNG_datasheet_en_20141001.pdf) | 比 L298N 效率高；电机电源直连 |
| `ws2812b` | WS2812B 灯带 | actuator | `gpio` | 单线 800kHz | 5V | 单线归零码 800kHz；GRB；5V 电平 | [规格书](https://cdn-shop.adafruit.com/datasheets/WS2812B.pdf) | 3.3V 数据需电平转换/首颗 5V；大电流独立供电 |
| `ldr` | LDR 光敏电阻 | sensor | `analog` | ADC | 3.3–5V | 模拟分压；ADC 12-bit | [规格书](https://www.ladyada.net/media/sensors/GL5528.pdf) | 需串联固定电阻；光照-阻值非线性 |
| `thermistor` | NTC 热敏电阻 | sensor | `analog` | ADC | 3.3–5V | 模拟分压；Beta 公式/查表 | [规格书](https://www.thermistors.com/) | 10k NTC + 10k 分压；非线性 |
| `soil_moisture` | 土壤湿度 | sensor | `analog` | ADC | 3.3–5V | 模拟分压；电容式更耐腐蚀 | [规格书](https://www.dfrobot.com/product-1025.html) | 电阻式易电解腐蚀；建议电容式 |
| `relay` | 5V 继电器模块 | actuator | `gpio` | GPIO | 5V | GPIO 高/低电平触发；光耦隔离 | [规格书](https://www.omron.com/ecb/products/pdf/en-g5le.pdf) | 线圈电流大；不要走 CH446Q；高压侧注意安规 |
| `led` | LED 指示灯 | actuator | `gpio` | GPIO | 3.3–5V | GPIO 高电平点亮；串 220Ω 限流 | [规格书](https://www.vishay.com/docs/83000/tlur6400.pdf) | 必须限流；极性 A/K |
| `buzzer` | 有源蜂鸣器 | actuator | `gpio` | GPIO | 3.3–5V | GPIO 高电平响；有源/无源需区分 | [规格书](https://www.dfrobot.com/product-1259.html) | 无源需 PWM 方波；有源直接 GPIO |
| `button` | 轻触按键 | input | `gpio` | GPIO | 3.3–5V | GPIO 上拉/下拉；软件消抖 20ms | [规格书](https://www.omron.com/ecb/products/pdf/en-b3f.pdf) | 10k 上拉/下拉；机械抖动 |
| `potentiometer` | 旋转电位器 | input | `analog` | ADC | 3.3–5V | 模拟分压；ADC 12-bit | [规格书](https://www.bourns.com/docs/Product-Datasheets/PDB12.pdf) | 10k 推荐；两端 VCC/GND，中间 AO |

## 3. 按总线分组

### I2C 模块

- **AHT20 温湿度** (`aht20`) — I2C 400kHz；上电 40ms；触发测量 0xAC
  - 地址/选择：`0x38`；电压：2.2–5.5V
  - 规格书：https://files.seeedstudio.com/wiki/Grove-AHT20_I2C_Industrial_Grade_Temperature_and_Humidity_Sensor/AHT20.pdf
  - 备注：地址固定 0x38；与 VL53L0X/TCS34725 同地址，需分时供电或换总线
- **SHT30 温湿度** (`sht30`) — I2C 1MHz；单次测量 0x2C06；CRC8
  - 地址/选择：`0x44 / 0x45`；电压：2.4–5.5V
  - 规格书：https://sensirion.com/media/documents/213E6A3B/61641DC3/Sensirion_Humidity_Sensors_SHT3x_Datasheet_digital.pdf
  - 备注：ADDR 引脚选 0x44/0x45；比 AHT20 贵，精度更好
- **BMP280 气压/温度** (`bmp280`) — I2C 400kHz 或 SPI；ID 0x58；补偿算法必需
  - 地址/选择：`0x76 / 0x77`；电压：1.71–3.6V
  - 规格书：https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bmp280-ds001.pdf
  - 备注：3.3V 器件；模块板常带 LDO，确认 VCC 耐受
- **MPU6050 六轴 IMU** (`mpu6050`) — I2C 400kHz；WHO_AM_I 0x75=0x68；±2g/±250°/s 默认
  - 地址/选择：`0x68 / 0x69`；电压：2.375–3.46V
  - 规格书：https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6000-Datasheet1.pdf
  - 备注：模块板多带 3.3V LDO；原始数据需 DMP/互补滤波
- **VL53L0X ToF 测距** (`vl53l0x`) — I2C 400kHz；默认 0x29；XSHUT 改地址
  - 地址/选择：`0x29`；电压：2.6–3.5V
  - 规格书：https://www.st.com/resource/en/datasheet/vl53l0x.pdf
  - 备注：与 TCS34725 同地址 0x29；多颗需 XSHUT 分时改址
- **TCS34725 RGB 颜色** (`tcs34725`) — I2C 400kHz；ID 0x44/0x4D；RGBC 16-bit
  - 地址/选择：`0x29`；电压：3.3V
  - 规格书：https://ams.com/documents/20143/36005/TCS3472_DS000390_3-00.pdf
  - 备注：与 VL53L0X 同地址；模块板常带白光 LED
- **APDS-9960 手势/颜色** (`apds9960`) — I2C 400kHz；手势 FIFO； proximity/color
  - 地址/选择：`0x39`；电压：3.3V
  - 规格书：https://docs.broadcom.com/doc/AV02-4191EN
  - 备注：手势算法需 IR LED 与阈值校准
- **INA219 电流/电压** (`ina219`) — I2C 400kHz；12-bit；0–26V 共模
  - 地址/选择：`0x40–0x4F`；电压：3–5.5V
  - 规格书：https://www.ti.com/lit/ds/symlink/ina219.pdf
  - 备注：JumperSmith V1 板载 1 颗；外接需注意共模范围
- **ADS1115 16-bit ADC** (`ads1115`) — I2C 400kHz；4 通道；PGA；860SPS
  - 地址/选择：`0x48–0x4B`；电压：2–5.5V
  - 规格书：https://www.ti.com/lit/ds/symlink/ads1115.pdf
  - 备注：专业版测量扩展；教育版可省
- **SSD1306 OLED 128×64** (`ssd1306`) — I2C 400kHz；命令 0x00/数据 0x40；页寻址
  - 地址/选择：`0x3C / 0x3D`；电压：3.3V
  - 规格书：https://cdn-shop.adafruit.com/datasheets/SSD1306.pdf
  - 备注：JumperSmith V1 板载 0.91" 128×32；地址 0x3C
- **SH1106 OLED 128×64** (`sh1106`) — I2C 400kHz；132 列 RAM；页寻址
  - 地址/选择：`0x3C / 0x3D`；电压：3.3V
  - 规格书：https://www.displayfuture.com/Display/datasheet/controller/SH1106.pdf
  - 备注：与 SSD1306 指令接近但不完全兼容；偏移 2 列
- **PCA9685 16 路 PWM** (`pca9685`) — I2C 1MHz；12-bit PWM；50Hz 舵机模式
  - 地址/选择：`0x40–0x7F`；电压：2.3–5.5V
  - 规格书：https://www.nxp.com/docs/en/data-sheet/PCA9685.pdf
  - 备注：舵机/多路 LED；V+ 独立供电
- **PCF8574 8 位 IO** (`pcf8574`) — I2C 100kHz；准双向 IO；上电高
  - 地址/选择：`0x20–0x27`；电压：2.5–6V
  - 规格书：https://www.ti.com/lit/ds/symlink/pcf8574.pdf
  - 备注：适合按键/LED；驱动能力弱
- **MCP23017 16 位 IO** (`mcp23017`) — I2C 1.7MHz；16 GPIO；中断
  - 地址/选择：`0x20–0x27`；电压：1.8–5.5V
  - 规格书：https://ww1.microchip.com/downloads/en/DeviceDoc/MCP23017-Data-Sheet-DS20001952C.pdf
  - 备注：比 PCF8574 更强；Jumperless V5 用 MCP23S17 SPI 版

### SPI 模块

- **MCP3008 8 通道 ADC** (`mcp3008`) — SPI Mode 0/1；10-bit；最高 200kSPS
  - 地址/选择：`CS`；电压：2.7–5.5V
  - 规格书：https://ww1.microchip.com/downloads/en/DeviceDoc/21295d.pdf
  - 备注：模拟传感器扩展；VREF 决定量程
- **MAX7219 8×8 LED** (`max7219`) — SPI Mode 0；16-bit 帧；扫描 8 位
  - 地址/选择：`CS`；电压：4–5.5V
  - 规格书：https://www.analog.com/media/en/technical-documentation/data-sheets/MAX7219-MAX7221.pdf
  - 备注：级联 DOUT→DIN；5V 供电
- **RC522 RFID 13.56MHz** (`rc522`) — SPI Mode 0；ISO14443A；MIFARE Classic
  - 地址/选择：`CS`；电压：2.5–3.3V
  - 规格书：https://www.nxp.com/docs/en/data-sheet/MFRC522.pdf
  - 备注：3.3V！5V 会损坏；天线附近禁止覆铜
- **W25Q64 SPI Flash** (`w25q64`) — SPI Mode 0/3；64Mbit；4KB 扇区
  - 地址/选择：`CS`；电压：2.7–3.6V
  - 规格书：https://www.winbond.com/resource-files/w25q64jv%20revj%2003272018%20plus.pdf
  - 备注：项目/日志存储；JEDEC ID 0xEF4017

### UART 模块

- **NEO-6M GPS** (`neo6m`) — UART 9600 8N1；NMEA 0183；1Hz
  - 地址/选择：`9600 8N1`；电压：3.3–5V
  - 规格书：https://www.u-blox.com/sites/default/files/products/documents/NEO-6_DataSheet_%28GPS.G6-HW-09005%29.pdf
  - 备注：冷启动 27s；室内无星；天线需室外
- **HC-05 蓝牙 SPP** (`hc05`) — UART AT 模式 38400；SPP 透传
  - 地址/选择：`9600/38400 8N1`；电压：3.3–5V
  - 规格书：https://www.sparkfun.com/datasheets/Wireless/Bluetooth/HC-05.pdf
  - 备注：模块板多带 LDO；TX 3.3V 电平
- **DFPlayer Mini MP3** (`dfplayer`) — UART 9600；10-byte 帧；0x7E 开头
  - 地址/选择：`9600 8N1`；电压：3.2–5V
  - 规格书：https://wiki.dfrobot.com/DFPlayer_Mini_SKU_DFR0299
  - 备注：TF 卡 FAT16/32；喇叭直连；串口电阻 1k
- **PMS5003 颗粒物** (`pms5003`) — UART 9600；32-byte 帧；0x42 0x4D 开头
  - 地址/选择：`9600 8N1`；电压：5V
  - 规格书：https://www.plantower.com/content/2022/09/27/20220927152640963.pdf
  - 备注：5V 风扇；需独立供电/滤波

### 1-Wire 模块

- **DS18B20 防水温度** (`ds18b20`) — 1-Wire；4.7k 上拉；12-bit 0.0625°C
  - 地址/选择：`64-bit ROM`；电压：3–5.5V
  - 规格书：https://www.analog.com/media/en/technical-documentation/data-sheets/DS18B20.pdf
  - 备注：长线需强上拉；ROM 搜索多颗

### 模拟传感器

- **LDR 光敏电阻** (`ldr`) — 模拟分压；ADC 12-bit
  - 地址/选择：`ADC`；电压：3.3–5V
  - 规格书：https://www.ladyada.net/media/sensors/GL5528.pdf
  - 备注：需串联固定电阻；光照-阻值非线性
- **NTC 热敏电阻** (`thermistor`) — 模拟分压；Beta 公式/查表
  - 地址/选择：`ADC`；电压：3.3–5V
  - 规格书：https://www.thermistors.com/
  - 备注：10k NTC + 10k 分压；非线性
- **土壤湿度** (`soil_moisture`) — 模拟分压；电容式更耐腐蚀
  - 地址/选择：`ADC`；电压：3.3–5V
  - 规格书：https://www.dfrobot.com/product-1025.html
  - 备注：电阻式易电解腐蚀；建议电容式
- **旋转电位器** (`potentiometer`) — 模拟分压；ADC 12-bit
  - 地址/选择：`ADC`；电压：3.3–5V
  - 规格书：https://www.bourns.com/docs/Product-Datasheets/PDB12.pdf
  - 备注：10k 推荐；两端 VCC/GND，中间 AO

### PWM 执行器

- **SG90 舵机** (`sg90`) — PWM 50Hz；0.5–2.5ms → 0–180°
  - 地址/选择：`PWM 50Hz`；电压：4.8–6V
  - 规格书：http://www.ee.ic.ac.uk/pcheung/teaching/DE1_EE/stores/sg90_datasheet.pdf
  - 备注：堵转电流大；电源直连，不要走 CH446Q

### GPIO/执行器

- **L298N 双 H 桥** (`l298n`) — GPIO + PWM；方向/使能
  - 地址/选择：`IN1–IN4 / ENA/ENB`；电压：5–35V
  - 规格书：https://www.st.com/resource/en/datasheet/l298.pdf
  - 备注：大电流；电机电源与逻辑电源分离
- **TB6612FNG 双电机** (`tb6612`) — GPIO + PWM；1.2A 连续
  - 地址/选择：`AIN1/AIN2/PWMA`；电压：2.7–5.5V 逻辑；VM 15V
  - 规格书：https://www.toshiba-semicon-storage.com/info/TB6612FNG_datasheet_en_20141001.pdf
  - 备注：比 L298N 效率高；电机电源直连
- **WS2812B 灯带** (`ws2812b`) — 单线归零码 800kHz；GRB；5V 电平
  - 地址/选择：`单线 800kHz`；电压：5V
  - 规格书：https://cdn-shop.adafruit.com/datasheets/WS2812B.pdf
  - 备注：3.3V 数据需电平转换/首颗 5V；大电流独立供电
- **5V 继电器模块** (`relay`) — GPIO 高/低电平触发；光耦隔离
  - 地址/选择：`GPIO`；电压：5V
  - 规格书：https://www.omron.com/ecb/products/pdf/en-g5le.pdf
  - 备注：线圈电流大；不要走 CH446Q；高压侧注意安规
- **LED 指示灯** (`led`) — GPIO 高电平点亮；串 220Ω 限流
  - 地址/选择：`GPIO`；电压：3.3–5V
  - 规格书：https://www.vishay.com/docs/83000/tlur6400.pdf
  - 备注：必须限流；极性 A/K
- **有源蜂鸣器** (`buzzer`) — GPIO 高电平响；有源/无源需区分
  - 地址/选择：`GPIO`；电压：3.3–5V
  - 规格书：https://www.dfrobot.com/product-1259.html
  - 备注：无源需 PWM 方波；有源直接 GPIO
- **轻触按键** (`button`) — GPIO 上拉/下拉；软件消抖 20ms
  - 地址/选择：`GPIO`；电压：3.3–5V
  - 规格书：https://www.omron.com/ecb/products/pdf/en-b3f.pdf
  - 备注：10k 上拉/下拉；机械抖动

## 4. 地址冲突表（I2C）

| 地址 | 模块 | 处理 |
|---|---|---|
| `0x29` | VL53L0X / TCS34725 | 同地址；分时供电、XSHUT 改址或换总线 |
| `0x38` | AHT20 | 固定；与 VL53L0X/TCS34725 不冲突（地址不同） |
| `0x3C` | SSD1306 / SH1106 | 显示默认；一般只挂一颗 |
| `0x40` | INA219 / PCA9685 | 可通过地址脚改；注意别撞 |
| `0x68` | MPU6050 | AD0 选 0x68/0x69 |
| `0x76` | BMP280 | SDO 选 0x76/0x77 |

## 5. 真实可用协议（固件侧）

JumperSmith 固件不直接“驱动所有模块”，而是提供：

1. **总线路由**：I2C/SPI/UART/GPIO 到任意面包板列。
2. **模块驱动注册表**：每个模块一个 driver id（见 `driver` 字段）。
3. **Agent 能力**：Agent 通过 CLI/MCP 调用 `place_module`、`connect_bus`、`read_sensor`。
4. **安全校验**：电压/电流/地址冲突/总线占用；不通过则拒绝。

> 模块驱动/协议细节以厂家规格书为准；本表用于选型、布线和 Agent 规划。

