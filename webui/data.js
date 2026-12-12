/* JumperSmith V1.1 Web Simulator — demo data (Topology B: 8+2 Full Double-Line Mesh)
 * 说明：交互体验模拟数据，与 modules/catalog.json 保持一致的模块契约与典型电流（current_ma）。
 * 节点编号：上排 C1–C30（1..30），下排 C31–C60（31..60）。
 */

const NET_COLORS = {
  power: '#E86A33',
  power3v3: '#D9822B',
  ground: '#4B5259',
  teal: '#1FA99A',
  yellow: '#E2A93B',
  blue: '#3F84D1',
  purple: '#8262CE',
  red: '#D94F4B',
  green: '#4FA362',
};

const USB_TIERS = {
  usb_a: {
    id: 'usb_a',
    label: 'USB-A 0.5A',
    short: '0.5A',
    ccV: '0.42V',
    limitMa: 250,
    ledCap: 0.1,
    ledPct: 10,
    note: '电脑 USB-A 口：LED 硬限 10%，用户侧软限流 250 mA',
  },
  usb_c: {
    id: 'usb_c',
    label: 'USB-C 1.5A',
    short: '1.5A',
    ccV: '0.92V',
    limitMa: 500,
    ledCap: 0.3,
    ledPct: 30,
    note: '常规 USB-C：LED 限 30%，用户侧开放 500 mA',
  },
  usb_c_3a: {
    id: 'usb_c_3a',
    label: 'USB-C 3.0A',
    short: '3.0A',
    ccV: '1.68V',
    limitMa: 1000,
    ledCap: 1.0,
    ledPct: 100,
    note: '满血 C-to-C / 充电头：全功率解锁，用户侧开放 1000 mA',
  },
};

const COMPONENT_DEFS = {
  led:       { name: 'LED',      pins: 2, pinNames: ['正极 (+)', '负极 (−)'], icon: '●', color: '#E2A93B', protocol: 'GPIO', currentMa: 10, desc: '指示灯', forwardVoltage: 2 },
  resistor:  { name: '电阻',     pins: 2, pinNames: ['端 1', '端 2'], icon: '▭', color: '#7E796F', protocol: 'Passive', currentMa: 0, desc: '限流/分压', resistanceOhm: 220 },
  ldr:       { name: '光敏',     pins: 2, pinNames: ['端 1', '端 2'], icon: '☀', color: '#E2A93B', protocol: 'ADC', currentMa: 0.5, desc: '光敏电阻' },
  button:    { name: '按键',     pins: 2, icon: '◉',    color: '#3F84D1', protocol: 'GPIO',      currentMa: 0.2, desc: '轻触开关' },
  buzzer:    { name: '蜂鸣器',   pins: 3, pinNames: ['VCC', 'GND', 'IN'], icon: '♪', color: '#8262CE', protocol: 'GPIO', currentMa: 25, desc: '有源蜂鸣器模块' },
  pot:       { name: '电位器',   pins: 3, icon: '◌',    color: '#1FA99A', protocol: 'ADC',       currentMa: 0.5, desc: '可调分压' },
  aht20:     { name: 'AHT20',    pins: 4, icon: 'T/H',  color: '#1FA99A', protocol: 'I2C 0x38',  currentMa: 1.5, desc: '温湿度' },
  vl53l0x:   { name: 'VL53L0X',  pins: 4, icon: '↔',    color: '#3F84D1', protocol: 'I2C 0x29',  currentMa: 19,  desc: 'ToF 测距' },
  mpu6050:   { name: 'MPU6050',  pins: 4, icon: 'IMU',  color: '#8262CE', protocol: 'I2C 0x68',  currentMa: 3.9, desc: '六轴姿态' },
  tcs34725:  { name: 'TCS34725', pins: 4, icon: 'RGB',  color: '#E2A93B', protocol: 'I2C 0x29',  currentMa: 12,  desc: '颜色识别' },
  rc522:     { name: 'RC522',    pins: 7, pinNames: ['3.3V', 'GND', 'MOSI', 'MISO', 'SCK', 'CS', 'RST'], icon: 'RFID', color: '#D94F4B', protocol: 'SPI 3.3V', currentMa: 26, desc: '13.56MHz' },
  ds18b20:   { name: 'DS18B20',  pins: 3, icon: 'T°',   color: '#1FA99A', protocol: '1-Wire',    currentMa: 1.5, desc: '防水温度' },
  neo6m:     { name: 'NEO-6M',   pins: 4, icon: 'GPS',  color: '#3F84D1', protocol: 'UART 9600', currentMa: 45,  desc: 'GPS 定位' },
  ssd1306:   { name: 'SSD1306',  pins: 4, icon: 'OLED', color: '#4FA362', protocol: 'I2C 0x3C',  currentMa: 20,  desc: '0.91" 显示' },
  pca9685:   { name: 'PCA9685',  pins: 4, icon: 'PWM',  color: '#8262CE', protocol: 'I2C 0x40',  currentMa: 10,  desc: '16 路 PWM' },
  sg90:      { name: 'SG90',     pins: 3, icon: 'SRV',  color: '#E86A33', protocol: 'PWM 50Hz',  currentMa: 220, desc: '舵机' },
  ws2812b:   { name: 'WS2812B',  pins: 3, icon: 'LEDs', color: '#D94F4B', protocol: '1-Wire',    currentMa: 320, desc: '外接灯带' },
  relay:     { name: '继电器',   pins: 3, icon: 'RLY',  color: '#8262CE', protocol: 'GPIO 5V',   currentMa: 70,  desc: '光耦隔离' },
};

for (const type of ['aht20', 'vl53l0x', 'mpu6050', 'ssd1306', 'pca9685']) {
  COMPONENT_DEFS[type].pinNames = ['VCC', 'GND', 'SDA', 'SCL'];
}
COMPONENT_DEFS.neo6m.pinNames = ['VCC', 'GND', 'TX', 'RX'];
COMPONENT_DEFS.ds18b20.pinNames = ['VCC', 'GND', 'DQ'];
COMPONENT_DEFS.sg90.pinNames = ['VCC', 'GND', 'PWM'];
COMPONENT_DEFS.ws2812b.pinNames = ['VCC', 'GND', 'DIN'];
COMPONENT_DEFS.relay.pinNames = ['VCC', 'GND', 'IN'];

const CIRCUITS = {
  weatherOled: {
    id: 'weatherOled',
    title: 'AHT20 温湿度 + OLED 显示',
    goal: 'AHT20 与 SSD1306 共用 I2C。按所选供电方案连接各自的电源脚和地脚。',
    components: [
      { type: 'aht20', col: 4, half: 'upper', label: 'AHT20', value: '0x38' },
      { type: 'ssd1306', col: 16, half: 'upper', label: 'OLED', value: '0x3C' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3_USER', color: NET_COLORS.power3v3, nodes: ['3V3_USER', 4, 16], voltage: 3.3, current: 21.5 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: ['GND', 5, 17], voltage: 0.0, current: 21.5 },
      { id: 'sda', name: 'I2C_SDA', color: NET_COLORS.teal, nodes: [6, 18, 'G8'], voltage: 3.3, current: 0.2 },
      { id: 'scl', name: 'I2C_SCL', color: NET_COLORS.blue, nodes: [7, 19, 'G9'], voltage: 3.3, current: 0.2 },
    ],
    sensor: [{ label: 'TEMP', value: '24.6', unit: '°C' }, { label: 'HUM', value: '52.1', unit: '%RH' }],
  },

  blink: {
    id: 'blink',
    title: '点亮第一颗 LED',
    goal: '从 5V_USER 接限流电阻，经 Mesh 到 LED 正极，LED 负极接 GND。',
    components: [
      { type: 'led', col: 5, half: 'upper', label: 'LED1', value: '红 10mA' },
      { type: 'resistor', col: 11, half: 'upper', label: 'R1', value: '220Ω' },
    ],
    nets: [
      { id: '5v', name: '5V_USER', color: NET_COLORS.power, nodes: ['5V_USER', 11], voltage: 5.0, current: 10.0 },
      { id: 'led_a', name: 'LED_A', color: NET_COLORS.yellow, nodes: [5, 12], voltage: 2.0, current: 10.0 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: ['GND', 6], voltage: 0.0, current: 10.0 },
    ],
    sensor: [{ label: 'LED', value: 'ON', unit: '' }],
  },

  nightLight: {
    id: 'nightLight',
    title: '天黑自动亮小夜灯',
    goal: '上排光敏分压接 Hub J ADC，下排 LED 通过限流电阻接 GPIO。',
    components: [
      { type: 'ldr', col: 3, half: 'upper', label: 'LDR', value: '光敏' },
      { type: 'resistor', col: 9, half: 'upper', label: 'R1', value: '10k' },
      { type: 'led', col: 5, half: 'lower', label: 'LED', value: '暖白' },
      { type: 'resistor', col: 11, half: 'lower', label: 'R2', value: '220Ω' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3_USER', color: NET_COLORS.power3v3, nodes: ['3V3_USER', 3], voltage: 3.3, current: 0.2 },
      { id: 'ldr_adc', name: 'ADC_LDR', color: NET_COLORS.teal, nodes: [4, 9, 'M0'], voltage: 2.4, current: 0.2 },
      { id: 'led_a', name: 'LED_A', color: NET_COLORS.yellow, nodes: [35, 42], voltage: 1.9, current: 11.0 },
      { id: 'led_ctrl', name: 'GPIO_LED', color: NET_COLORS.blue, nodes: [41, 'G10'], voltage: 3.3, current: 11.0 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: ['GND', 10, 36], voltage: 0.0, current: 11.2 },
    ],
    sensor: [{ label: 'LIGHT', value: '860', unit: 'ADC' }, { label: 'LED', value: 'ON', unit: '' }],
  },

  distanceAlarm: {
    id: 'distanceAlarm',
    title: 'VL53L0X 测距报警',
    goal: 'VL53L0X 与蜂鸣器模块走低阻供电，I2C 与报警信号走 8+2 Mesh。',
    components: [
      { type: 'vl53l0x', col: 3, half: 'upper', label: 'VL53L0X', value: '0x29' },
      { type: 'buzzer', col: 16, half: 'upper', label: 'BZ1', value: '25mA' },
      { type: 'led', col: 9, half: 'lower', label: 'LED', value: '红' },
      { type: 'resistor', col: 11, half: 'lower', label: 'R1', value: '220Ω' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3_USER', color: NET_COLORS.power3v3, nodes: ['3V3_USER', 3, 16], voltage: 3.3, current: 44.0 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: ['GND', 4, 17, 40], voltage: 0.0, current: 48.0 },
      { id: 'sda', name: 'I2C_SDA', color: NET_COLORS.teal, nodes: [5, 'G8'], voltage: 3.3, current: 0.2 },
      { id: 'scl', name: 'I2C_SCL', color: NET_COLORS.blue, nodes: [6, 'G9'], voltage: 3.3, current: 0.2 },
      { id: 'alarm', name: 'GPIO_ALARM', color: NET_COLORS.red, nodes: [18, 41, 'G10'], voltage: 3.3, current: 4.0 },
      { id: 'led_a', name: 'LED_A', color: NET_COLORS.yellow, nodes: [39, 42], voltage: 2.0, current: 4.0 },
    ],
    sensor: [{ label: 'DIST', value: '18.4', unit: 'cm' }, { label: 'ALARM', value: 'ON', unit: '' }],
  },

  rfidRelay: {
    id: 'rfidRelay',
    title: 'RFID 刷卡开锁（双电源域分流）',
    goal: 'RC522 用 3.3 V，继电器模块用 5 V，SPI 信号走 8+2 Mesh。',
    components: [
      { type: 'rc522', col: 3, half: 'upper', label: 'RC522', value: 'SPI 3.3V' },
      { type: 'relay', col: 17, half: 'lower', label: 'RLY1', value: '5V 70mA' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3_USER', color: NET_COLORS.power3v3, nodes: ['3V3_USER', 3], voltage: 3.3, current: 26.0 },
      { id: 'p5v', name: '5V_USER', color: NET_COLORS.power, nodes: ['5V_USER', 47], voltage: 5.0, current: 70.0 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: ['GND', 4, 48], voltage: 0.0, current: 96.0 },
      { id: 'mosi', name: 'SPI_MOSI', color: NET_COLORS.teal, nodes: [5, 'G4'], voltage: 3.3, current: 0.5 },
      { id: 'miso', name: 'SPI_MISO', color: NET_COLORS.green, nodes: [6, 'G5'], voltage: 3.3, current: 0.5 },
      { id: 'sck', name: 'SPI_SCK', color: NET_COLORS.blue, nodes: [7, 'G6'], voltage: 3.3, current: 0.5 },
      { id: 'cs', name: 'SPI_CS', color: NET_COLORS.purple, nodes: [8, 'G7'], voltage: 3.3, current: 0.2 },
      { id: 'reset', name: 'GPIO_RST', color: NET_COLORS.yellow, nodes: [9, 'G8'], voltage: 3.3, current: 0.2 },
      { id: 'rly_ctrl', name: 'GPIO_RLY', color: NET_COLORS.purple, nodes: [49, 'G10'], voltage: 3.3, current: 2.0 },
    ],
    sensor: [{ label: 'UID', value: 'A1B2C3D4', unit: '' }, { label: 'RELAY', value: 'ON 2s', unit: '' }],
  },

  servoSweep: {
    id: 'servoSweep',
    title: 'PCA9685 + SG90 舵机扫动',
    goal: 'SG90 的供电与回流走低阻路径，PWM 信号走 CH446Q。220 mA 为示例负载。',
    components: [
      { type: 'pca9685', col: 4, half: 'upper', label: 'PCA9685', value: '0x40' },
      { type: 'sg90', col: 16, half: 'lower', label: 'SG90', value: '220mA' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3_USER', color: NET_COLORS.power3v3, nodes: ['3V3_USER', 4], voltage: 3.3, current: 10.0 },
      { id: 'p5v', name: '5V_USER', color: NET_COLORS.power, nodes: ['5V_USER', 46], voltage: 5.0, current: 220.0 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: ['GND', 5, 47], voltage: 0.0, current: 230.0 },
      { id: 'sda', name: 'I2C_SDA', color: NET_COLORS.teal, nodes: [6, 'G8'], voltage: 3.3, current: 0.2 },
      { id: 'scl', name: 'I2C_SCL', color: NET_COLORS.blue, nodes: [7, 'G9'], voltage: 3.3, current: 0.2 },
      { id: 'pwm', name: 'PWM_CH0', color: NET_COLORS.yellow, nodes: [8, 48], voltage: 3.3, current: 1.0 },
    ],
    sensor: [{ label: 'ANGLE', value: '90', unit: '°' }, { label: 'PULSE', value: '1500', unit: 'µs' }],
  },

  buttonLed: {
    id: 'buttonLed',
    title: '按键控制 LED',
    goal: '全轻载（<15 mA），上下排跨芯片 A→E 双线 Mesh 连接。',
    components: [
      { type: 'button', col: 3, half: 'upper', label: 'SW1', value: '轻触' },
      { type: 'resistor', col: 9, half: 'upper', label: 'R1', value: '10k' },
      { type: 'led', col: 15, half: 'lower', label: 'LED', value: '绿' },
      { type: 'resistor', col: 20, half: 'lower', label: 'R2', value: '220Ω' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3_USER', color: NET_COLORS.power3v3, nodes: ['3V3_USER', 10], voltage: 3.3, current: 0.2 },
      { id: 'btn_in', name: 'GPIO_BTN', color: NET_COLORS.blue, nodes: [4, 9, 'G5'], voltage: 3.3, current: 0.2 },
      { id: 'led_a', name: 'LED_A', color: NET_COLORS.yellow, nodes: [45, 51], voltage: 2.0, current: 10.0 },
      { id: 'led_ctrl', name: 'GPIO_LED', color: NET_COLORS.green, nodes: [50, 'G6'], voltage: 3.3, current: 10.0 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: ['GND', 3, 46], voltage: 0.0, current: 10.2 },
    ],
    sensor: [{ label: 'BTN', value: 'PRESSED', unit: '' }, { label: 'LED', value: 'ON', unit: '' }],
  },

  gpsOled: {
    id: 'gpsOled',
    title: 'NEO-6M GPS + OLED 定位',
    goal: 'GPS 与 OLED 用 3V3_USER 供电，UART 与 I2C 走 Mesh。',
    components: [
      { type: 'neo6m', col: 3, half: 'upper', label: 'NEO-6M', value: '45mA' },
      { type: 'ssd1306', col: 16, half: 'lower', label: 'OLED', value: '0x3C' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3_USER', color: NET_COLORS.power3v3, nodes: ['3V3_USER', 3, 46], voltage: 3.3, current: 65.0 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: ['GND', 4, 47], voltage: 0.0, current: 65.0 },
      { id: 'tx', name: 'UART_TX', color: NET_COLORS.teal, nodes: [5, 'G10'], voltage: 3.3, current: 0.5 },
      { id: 'rx', name: 'UART_RX', color: NET_COLORS.blue, nodes: [6, 'G11'], voltage: 3.3, current: 0.5 },
      { id: 'sda', name: 'I2C_SDA', color: NET_COLORS.green, nodes: [48, 'G8'], voltage: 3.3, current: 0.2 },
      { id: 'scl', name: 'I2C_SCL', color: NET_COLORS.purple, nodes: [49, 'G9'], voltage: 3.3, current: 0.2 },
    ],
    sensor: [{ label: 'LAT', value: '31.2304', unit: '°N' }, { label: 'LON', value: '121.4737', unit: '°E' }],
  },

  motionAlarm: {
    id: 'motionAlarm',
    title: 'MPU6050 摇晃报警',
    goal: 'MPU6050 和蜂鸣器模块都从 3V3_USER 取电，I2C 与蜂鸣器控制信号由 Mesh 连接。',
    components: [
      { type: 'mpu6050', col: 4, half: 'upper', label: 'MPU6050', value: '0x68' },
      { type: 'buzzer', col: 18, half: 'lower', label: 'BZ1', value: '25mA' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3_USER', color: NET_COLORS.power3v3, nodes: ['3V3_USER', 4, 48], voltage: 3.3, current: 28.9 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: ['GND', 5, 49], voltage: 0.0, current: 28.9 },
      { id: 'sda', name: 'I2C_SDA', color: NET_COLORS.teal, nodes: [6, 'G8'], voltage: 3.3, current: 0.2 },
      { id: 'scl', name: 'I2C_SCL', color: NET_COLORS.blue, nodes: [7, 'G9'], voltage: 3.3, current: 0.2 },
      { id: 'buzz', name: 'GPIO_BZ', color: NET_COLORS.purple, nodes: [50, 'G10'], voltage: 3.3, current: 1.5 },
    ],
    sensor: [{ label: 'ACCEL', value: '1.84', unit: 'g' }, { label: 'ALARM', value: 'ON', unit: '' }],
  },

  ledNightlight: {
    id: 'ledNightlight',
    title: 'LDR + WS2812B 外部灯带（超 USB-A 演示）',
    goal: 'WS2812B 负载 320 mA，接 USB-A (250 mA 档) 会触发软限流告警，切 USB-C 1.5A / AUX 即可满载。',
    components: [
      { type: 'ldr', col: 4, half: 'upper', label: 'LDR', value: '0.5mA' },
      { type: 'resistor', col: 8, half: 'upper', label: 'R1', value: '10k' },
      { type: 'ws2812b', col: 15, half: 'lower', label: 'WS2812B', value: '320mA' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3_USER', color: NET_COLORS.power3v3, nodes: ['3V3_USER', 4], voltage: 3.3, current: 0.5 },
      { id: 'p5v', name: '5V_USER', color: NET_COLORS.power, nodes: ['5V_USER', 45], voltage: 5.0, current: 320.0 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: ['GND', 9, 46], voltage: 0.0, current: 320.5 },
      { id: 'ao', name: 'ADC_LDR', color: NET_COLORS.teal, nodes: [5, 8, 'M0'], voltage: 1.4, current: 0.2 },
      { id: 'din', name: 'GPIO_DIN', color: NET_COLORS.yellow, nodes: [47, 'G10'], voltage: 3.3, current: 0.5 },
    ],
    sensor: [{ label: 'LIGHT', value: '210', unit: 'ADC' }, { label: 'STRIP', value: '320', unit: 'mA' }],
  },
};

const EXAMPLES = [
  { label: '温湿度 + OLED', prompt: '读取 AHT20 温湿度并显示到 OLED' },
  { label: '点亮 LED', prompt: '先点亮一颗 LED，用 220Ω 电阻限流' },
  { label: '测距报警', prompt: 'VL53L0X 检测到距离小于 20cm 时蜂鸣器报警并亮 LED' },
  { label: 'RFID 开锁', prompt: 'RC522 读到白名单卡后继电器吸合 2 秒' },
  { label: '舵机大电流', prompt: 'PCA9685 驱动 SG90 舵机来回扫动' },
  { label: '天黑亮灯带', prompt: 'LDR 检测到天黑后 WS2812B 灯带亮起' },
];

const COURSES = [
  {
    id: 'lesson-1',
    no: '01',
    title: '逐排供电 · 第一颗 LED',
    subtitle: '5 分钟 · MOS 供电与 Mesh',
    prompt: '先点亮一颗 LED，用 220Ω 电阻限流',
    circuit: 'blink',
    steps: [
      '上排 C5 放 LED（10 mA），C11 放 220Ω 电阻。',
      '选择 C 档，5V_USER → 电阻 C11 和 LED 负极 C6 → GND 都由 MOS 接通；Mesh 连接 C12 与 LED 正极 C5。',
      '观察下方 8+2 Mesh 视图中的并联通道与 60 颗逐排 RGB 灯。',
      '点击任意列用探针回读电压与等效内阻。',
    ],
  },
  {
    id: 'lesson-2',
    no: '02',
    title: '跨半区传感 · 天黑小夜灯',
    subtitle: '10 分钟 · 上下排双线 Mesh',
    prompt: '做一个天黑自动亮的小夜灯',
    circuit: 'nightLight',
    steps: [
      '上排核心 A/B 放 LDR + 10k 分压，信号送入 Hub J 的 ADC。',
      '下排核心 E/F 放暖白 LED，由 8+2 跨核心双线自动联通。',
      '对比单 5V 与 +5V/-7V 偏置下的开关内阻差异。',
    ],
  },
  {
    id: 'lesson-3',
    no: '03',
    title: '电源分流 · AHT20 + OLED',
    subtitle: '15 分钟 · 电源走低阻路径，I2C 走 Mesh',
    prompt: '读取 AHT20 温湿度并显示到 OLED',
    circuit: 'weatherOled',
    steps: [
      '将 AHT20 和 OLED 的 VCC 分别接到 3V3_USER。',
      '将两块模块的地脚分别接 GND，比较 A、B、C 档的供电路径。',
      'SDA/SCL 共用低电容 Mesh 通道接入 Hub I。',
    ],
  },
  {
    id: 'lesson-4',
    no: '04',
    title: '双电源域 · RFID 门禁',
    subtitle: '15 分钟 · 3.3V SPI + 5V 继电器',
    prompt: 'RC522 读到白名单卡后继电器吸合 2 秒',
    circuit: 'rfidRelay',
    steps: [
      'RC522 接 3V3_USER，继电器线圈（70 mA）接 5V_USER。',
      '固件拦截 5V 进 3.3V GPIO，SPI 走独立核心-枢纽通道。',
      '刷卡命中白名单，INA219 实时监测 96 mA 瞬态电流。',
    ],
  },
  {
    id: 'lesson-5',
    no: '05',
    title: '弱供电保护 · 舵机与灯带',
    subtitle: '15 分钟 · USB-C CC 档位限功',
    prompt: 'LDR 检测到天黑后 WS2812B 灯带亮起',
    circuit: 'ledNightlight',
    steps: [
      '先切到顶部 USB-A 0.5A 档（250 mA 限流），观察软限流预警与 10% LED 亮度限制。',
      '切到 USB-C 1.5A 或开启 AUX 辅助供电口，验证理想二极管无倒灌扩容。',
    ],
  },
];

const FAULTS = [
  {
    id: 'none',
    label: '正常',
    status: 'READY',
    oled: 'SYSTEM OK',
    message: '三域电源正常，+5V / -7V 偏置稳定。',
  },
  {
    id: 'over_15ma_matrix',
    label: '超 15mA 矩阵拦截',
    status: 'SHUNT GUARD',
    oled: 'I > 15mA RAIL',
    message: '演示超过 15 mA 的负载被矩阵拦截，供电应走 MOS 或物理电源轨。',
  },
  {
    id: 'backfeed',
    label: '外接 USB 防反灌',
    status: 'TRUE RCB',
    oled: 'RCB BLOCKED',
    message: '演示 5V_USER 遇到外部电源时由反向阻断开关隔离。倒灌电流待样板实测。',
  },
  {
    id: 'short_vuser',
    label: 'V_USER 短路抗拉垮',
    status: 'V_USER TRIP',
    oled: '3V3_SYS ALIVE',
    message: '模拟 5V_USER 短路后关断用户电源，系统逻辑域继续运行。关断时间及主控是否重启待样板实测。',
    tripUserRail: true,
  },
];
