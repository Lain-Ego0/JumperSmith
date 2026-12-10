/* JumperSmith V1 Web Simulator — demo data
 * 说明：这是交互演示数据，不是电气仿真。netlist/测量值为“接近真机体验”的模拟值。
 * 模块总线/地址/协议与 modules/catalog.json 保持同一套契约。
 */

const NET_COLORS = {
  power: '#E86A33',
  ground: '#3A3E42',
  teal: '#26B5A8',
  yellow: '#E8B848',
  blue: '#4A90D9',
  purple: '#8E6BD6',
  red: '#D9534F',
  green: '#5FAF6A',
};

const COMPONENT_DEFS = {
  led:       { name: 'LED',    pins: 2, icon: '●', color: '#E8B848', protocol: 'GPIO', desc: '发光二极管' },
  resistor:  { name: '电阻',   pins: 2, icon: '▭', color: '#8B8477', protocol: '—', desc: '限流/分压' },
  ldr:       { name: '光敏',   pins: 2, icon: '☀', color: '#E8B848', protocol: 'Analog', desc: '光敏电阻' },
  button:    { name: '按键',   pins: 2, icon: '◉', color: '#4A90D9', protocol: 'GPIO', desc: '轻触开关' },
  buzzer:    { name: '蜂鸣器', pins: 2, icon: '♪', color: '#8E6BD6', protocol: 'GPIO', desc: '有源蜂鸣器' },
  pot:       { name: '电位器', pins: 3, icon: '◌', color: '#26B5A8', protocol: 'Analog', desc: '可调电阻' },
  aht20:     { name: 'AHT20', pins: 4, icon: 'T/H', color: '#26B5A8', protocol: 'I2C 0x38', desc: '温湿度' },
  vl53l0x:   { name: 'VL53L0X', pins: 4, icon: '↔', color: '#4A90D9', protocol: 'I2C 0x29', desc: 'ToF 测距' },
  mpu6050:   { name: 'MPU6050', pins: 4, icon: 'IMU', color: '#8E6BD6', protocol: 'I2C 0x68', desc: '六轴姿态' },
  tcs34725:  { name: 'TCS34725', pins: 4, icon: 'RGB', color: '#E8B848', protocol: 'I2C 0x29', desc: '颜色识别' },
  rc522:     { name: 'RC522', pins: 4, icon: 'RFID', color: '#D9534F', protocol: 'SPI 3.3V', desc: '13.56MHz' },
  ds18b20:   { name: 'DS18B20', pins: 3, icon: 'T°', color: '#26B5A8', protocol: '1-Wire', desc: '防水温度' },
  neo6m:     { name: 'NEO-6M', pins: 4, icon: 'GPS', color: '#4A90D9', protocol: 'UART 9600', desc: 'GPS 定位' },
  ssd1306:   { name: 'SSD1306', pins: 4, icon: 'OLED', color: '#5FAF6A', protocol: 'I2C 0x3C', desc: '128×32' },
  pca9685:   { name: 'PCA9685', pins: 4, icon: 'PWM', color: '#8E6BD6', protocol: 'I2C 0x40', desc: '16 路 PWM' },
  sg90:      { name: 'SG90', pins: 3, icon: 'SRV', color: '#E86A33', protocol: 'PWM 50Hz', desc: '舵机' },
  ws2812b:   { name: 'WS2812B', pins: 3, icon: 'RGB', color: '#D9534F', protocol: '单线 800k', desc: '灯带' },
  relay:     { name: '继电器', pins: 3, icon: 'RLY', color: '#8E6BD7', protocol: 'GPIO 5V', desc: '光耦隔离' },
};

const CIRCUITS = {
  blink: {
    id: 'blink',
    title: '点亮第一颗 LED',
    goal: '5V → 220Ω 限流 → LED → GND。先建立“电流要回路”的直觉。',
    components: [
      { type: 'led', col: 6, label: 'LED', value: '红' },
      { type: 'resistor', col: 10, label: 'R1', value: '220Ω' },
    ],
    nets: [
      { id: '5v', name: '5V', color: NET_COLORS.power, nodes: [1, 10], voltage: 5.0, current: 12 },
      { id: 'led_a', name: 'LED_A', color: NET_COLORS.yellow, nodes: [7, 11], voltage: 2.0, current: 12 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [8, 30], voltage: 0.0, current: 12 },
    ],
    sensor: [{ label: 'LED', value: 'ON', unit: '' }],
  },

  nightLight: {
    id: 'nightLight',
    title: '天黑自动亮的小夜灯',
    goal: 'LDR + 10k 分压，ADC 读到“天黑”；5V 经 220Ω 点亮 LED。',
    components: [
      { type: 'ldr', col: 4, label: 'LDR', value: '光敏' },
      { type: 'resistor', col: 6, label: 'R1', value: '10k' },
      { type: 'led', col: 12, label: 'LED', value: '暖白' },
      { type: 'resistor', col: 14, label: 'R2', value: '220Ω' },
    ],
    nets: [
      { id: '5v', name: '5V', color: NET_COLORS.power, nodes: [1, 4, 6, 14], voltage: 5.0, current: 42 },
      { id: 'ldr_out', name: 'LDR_OUT', color: NET_COLORS.teal, nodes: [5, 6, 8], voltage: 2.4, current: 0.2 },
      { id: 'led_a', name: 'LED_A', color: NET_COLORS.yellow, nodes: [12, 15], voltage: 1.9, current: 12 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [7, 13, 15, 30], voltage: 0.0, current: 42 },
    ],
    sensor: [{ label: 'LIGHT', value: '860', unit: 'counts' }, { label: 'LED', value: 'ON', unit: '' }],
  },

  buttonLed: {
    id: 'buttonLed',
    title: '按键控制 LED',
    goal: '按键把 5V 接到 GPIO；按下为高，松开为低。LED 做状态指示。',
    components: [
      { type: 'button', col: 4, label: 'SW1', value: '轻触' },
      { type: 'resistor', col: 8, label: 'R1', value: '10k' },
      { type: 'led', col: 14, label: 'LED', value: '绿' },
      { type: 'resistor', col: 16, label: 'R2', value: '220Ω' },
    ],
    nets: [
      { id: '5v', name: '5V', color: NET_COLORS.power, nodes: [1, 4], voltage: 5.0, current: 18 },
      { id: 'btn_out', name: 'BTN_OUT', color: NET_COLORS.blue, nodes: [5, 8], voltage: 5.0, current: 0.1 },
      { id: 'led_a', name: 'LED_A', color: NET_COLORS.yellow, nodes: [15, 17], voltage: 2.0, current: 12 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [9, 16, 30], voltage: 0.0, current: 18 },
    ],
    sensor: [{ label: 'BUTTON', value: 'PRESSED', unit: '' }],
  },

  breathing: {
    id: 'breathing',
    title: '让 LED 呼吸',
    goal: 'GPIO 输出 PWM，占空比从 0 到 100% 再回来；人眼看到“呼吸”。',
    components: [
      { type: 'led', col: 6, label: 'LED', value: '青' },
      { type: 'resistor', col: 10, label: 'R1', value: '220Ω' },
    ],
    nets: [
      { id: 'gpio', name: 'GPIO5', color: NET_COLORS.purple, nodes: [1, 10], voltage: 3.3, current: 8 },
      { id: 'led_a', name: 'LED_A', color: NET_COLORS.teal, nodes: [7, 11], voltage: 2.1, current: 8 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [8, 30], voltage: 0.0, current: 8 },
    ],
    sensor: [{ label: 'PWM', value: '50', unit: '%' }],
  },

  tempAlarm: {
    id: 'tempAlarm',
    title: '温度过高报警',
    goal: '热敏电阻 + 10k 分压；温度超过阈值时，蜂鸣器 + LED 报警。',
    components: [
      { type: 'ldr', col: 4, label: 'NTC', value: '10k' },
      { type: 'resistor', col: 8, label: 'R1', value: '10k' },
      { type: 'buzzer', col: 14, label: 'BZ1', value: '有源' },
      { type: 'led', col: 18, label: 'LED', value: '红' },
      { type: 'resistor', col: 22, label: 'R2', value: '220Ω' },
    ],
    nets: [
      { id: '5v', name: '5V', color: NET_COLORS.power, nodes: [1, 4, 8, 14, 18, 22], voltage: 5.0, current: 48 },
      { id: 'temp_out', name: 'TEMP_OUT', color: NET_COLORS.teal, nodes: [5, 8, 10], voltage: 1.8, current: 0.2 },
      { id: 'buzz', name: 'BUZZ', color: NET_COLORS.purple, nodes: [15, 30], voltage: 0.0, current: 0 },
      { id: 'led_a', name: 'LED_A', color: NET_COLORS.yellow, nodes: [19, 23], voltage: 2.0, current: 8 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [9, 15, 19, 23, 30], voltage: 0.0, current: 48 },
    ],
    sensor: [{ label: 'TEMP', value: '31.2', unit: '°C' }, { label: 'ALARM', value: 'ON', unit: '' }],
  },

  weatherOled: {
    id: 'weatherOled',
    title: '温湿度显示',
    goal: 'AHT20 I2C 0x38 读温湿度，SSD1306 I2C 0x3C 显示。两条 I2C 设备共用 SDA/SCL。',
    components: [
      { type: 'aht20', col: 4, label: 'AHT20', value: '0x38' },
      { type: 'ssd1306', col: 10, label: 'OLED', value: '0x3C' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3', color: NET_COLORS.power, nodes: [1, 4, 10], voltage: 3.3, current: 22 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [8, 14, 30], voltage: 0.0, current: 22 },
      { id: 'sda', name: 'SDA', color: NET_COLORS.teal, nodes: [5, 11], voltage: 3.3, current: 0.1 },
      { id: 'scl', name: 'SCL', color: NET_COLORS.blue, nodes: [6, 12], voltage: 3.3, current: 0.1 },
    ],
    sensor: [{ label: 'TEMP', value: '24.6', unit: '°C' }, { label: 'HUM', value: '52.1', unit: '%RH' }],
  },

  distanceAlarm: {
    id: 'distanceAlarm',
    title: '距离过近报警',
    goal: 'VL53L0X I2C 0x29 测距；距离 < 20cm 时蜂鸣器 + LED 报警。',
    components: [
      { type: 'vl53l0x', col: 4, label: 'VL53L0X', value: '0x29' },
      { type: 'buzzer', col: 12, label: 'BZ1', value: '有源' },
      { type: 'led', col: 16, label: 'LED', value: '红' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3', color: NET_COLORS.power, nodes: [1, 4, 12, 16], voltage: 3.3, current: 26 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [8, 13, 17, 30], voltage: 0.0, current: 26 },
      { id: 'sda', name: 'SDA', color: NET_COLORS.teal, nodes: [5], voltage: 3.3, current: 0.1 },
      { id: 'scl', name: 'SCL', color: NET_COLORS.blue, nodes: [6], voltage: 3.3, current: 0.1 },
      { id: 'alarm', name: 'ALARM', color: NET_COLORS.red, nodes: [12, 13, 16, 17], voltage: 3.3, current: 18 },
    ],
    sensor: [{ label: 'DIST', value: '18.4', unit: 'cm' }, { label: 'ALARM', value: 'ON', unit: '' }],
  },

  motionAlarm: {
    id: 'motionAlarm',
    title: '姿态/摇晃报警',
    goal: 'MPU6050 I2C 0x68 读三轴加速度；摇晃超过阈值时蜂鸣器响。',
    components: [
      { type: 'mpu6050', col: 4, label: 'MPU6050', value: '0x68' },
      { type: 'buzzer', col: 12, label: 'BZ1', value: '有源' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3', color: NET_COLORS.power, nodes: [1, 4, 12], voltage: 3.3, current: 20 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [8, 13, 30], voltage: 0.0, current: 20 },
      { id: 'sda', name: 'SDA', color: NET_COLORS.teal, nodes: [5], voltage: 3.3, current: 0.1 },
      { id: 'scl', name: 'SCL', color: NET_COLORS.blue, nodes: [6], voltage: 3.3, current: 0.1 },
      { id: 'buzz', name: 'BUZZ', color: NET_COLORS.purple, nodes: [12, 13], voltage: 3.3, current: 12 },
    ],
    sensor: [{ label: 'ACC', value: '0.14', unit: 'g' }, { label: 'ALARM', value: 'ON', unit: '' }],
  },

  colorOled: {
    id: 'colorOled',
    title: '颜色识别',
    goal: 'TCS34725 I2C 0x29 读 RGBC；SSD1306 显示 RGB 值与颜色块。',
    components: [
      { type: 'tcs34725', col: 4, label: 'TCS34725', value: '0x29' },
      { type: 'ssd1306', col: 10, label: 'OLED', value: '0x3C' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3', color: NET_COLORS.power, nodes: [1, 4, 10], voltage: 3.3, current: 18 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [8, 14, 30], voltage: 0.0, current: 18 },
      { id: 'sda', name: 'SDA', color: NET_COLORS.teal, nodes: [5, 11], voltage: 3.3, current: 0.1 },
      { id: 'scl', name: 'SCL', color: NET_COLORS.blue, nodes: [6, 12], voltage: 3.3, current: 0.1 },
    ],
    sensor: [{ label: 'RGB', value: '182/94/61', unit: '' }, { label: 'HEX', value: '#B65E3D', unit: '' }],
  },

  rfidRelay: {
    id: 'rfidRelay',
    title: 'RFID 刷卡开锁',
    goal: 'RC522 SPI 读 UID；白名单卡命中后继电器吸合 2 秒。',
    components: [
      { type: 'rc522', col: 4, label: 'RC522', value: '3.3V SPI' },
      { type: 'relay', col: 14, label: 'RLY1', value: '5V' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3', color: NET_COLORS.power, nodes: [1, 4], voltage: 3.3, current: 24 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [8, 15, 30], voltage: 0.0, current: 24 },
      { id: 'sck', name: 'SCK', color: NET_COLORS.blue, nodes: [5], voltage: 3.3, current: 1 },
      { id: 'mosi', name: 'MOSI', color: NET_COLORS.teal, nodes: [6], voltage: 3.3, current: 1 },
      { id: 'miso', name: 'MISO', color: NET_COLORS.green, nodes: [7], voltage: 3.3, current: 1 },
      { id: 'cs', name: 'CS', color: NET_COLORS.yellow, nodes: [4], voltage: 3.3, current: 1 },
      { id: 'relay', name: 'RELAY', color: NET_COLORS.red, nodes: [14, 15], voltage: 5.0, current: 70 },
    ],
    sensor: [{ label: 'UID', value: 'A1B2C3D4', unit: '' }, { label: 'RELAY', value: 'ON 2s', unit: '' }],
  },

  gpsOled: {
    id: 'gpsOled',
    title: 'GPS 定位显示',
    goal: 'NEO-6M UART 9600 解析 NMEA；SSD1306 显示经纬度。',
    components: [
      { type: 'neo6m', col: 4, label: 'NEO-6M', value: '9600' },
      { type: 'ssd1306', col: 10, label: 'OLED', value: '0x3C' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3', color: NET_COLORS.power, nodes: [1, 4, 10], voltage: 3.3, current: 45 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [8, 14, 30], voltage: 0.0, current: 45 },
      { id: 'tx', name: 'UART_TX', color: NET_COLORS.teal, nodes: [5, 11], voltage: 3.3, current: 1 },
      { id: 'rx', name: 'UART_RX', color: NET_COLORS.blue, nodes: [6, 12], voltage: 3.3, current: 1 },
    ],
    sensor: [{ label: 'LAT', value: '31.2304', unit: '°N' }, { label: 'LON', value: '121.4737', unit: '°E' }],
  },

  ds18b20Oled: {
    id: 'ds18b20Oled',
    title: '防水温度显示',
    goal: 'DS18B20 1-Wire 读温度；4.7k 上拉；SSD1306 显示。',
    components: [
      { type: 'ds18b20', col: 4, label: 'DS18B20', value: '1-Wire' },
      { type: 'ssd1306', col: 10, label: 'OLED', value: '0x3C' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3', color: NET_COLORS.power, nodes: [1, 4, 10], voltage: 3.3, current: 16 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [7, 14, 30], voltage: 0.0, current: 16 },
      { id: 'dq', name: 'DQ', color: NET_COLORS.teal, nodes: [5, 11], voltage: 3.3, current: 0.5 },
      { id: 'sda', name: 'SDA', color: NET_COLORS.blue, nodes: [12], voltage: 3.3, current: 0.1 },
    ],
    sensor: [{ label: 'TEMP', value: '23.7', unit: '°C' }],
  },

  servoSweep: {
    id: 'servoSweep',
    title: '舵机扫动',
    goal: 'PCA9685 I2C 0x40 输出 50Hz PWM，SG90 0–180° 扫动。',
    components: [
      { type: 'pca9685', col: 4, label: 'PCA9685', value: '0x40' },
      { type: 'sg90', col: 12, label: 'SG90', value: '50Hz' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3', color: NET_COLORS.power, nodes: [1, 4], voltage: 3.3, current: 18 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [8, 13, 30], voltage: 0.0, current: 18 },
      { id: 'sda', name: 'SDA', color: NET_COLORS.teal, nodes: [5], voltage: 3.3, current: 0.1 },
      { id: 'scl', name: 'SCL', color: NET_COLORS.blue, nodes: [6], voltage: 3.3, current: 0.1 },
      { id: 'pwm', name: 'PWM', color: NET_COLORS.yellow, nodes: [12, 13], voltage: 5.0, current: 220 },
    ],
    sensor: [{ label: 'ANGLE', value: '90', unit: '°' }, { label: 'PULSE', value: '1500', unit: 'us' }],
  },

  ledNightlight: {
    id: 'ledNightlight',
    title: '天黑亮灯（灯带）',
    goal: 'LDR 模拟分压；天黑后 WS2812B 灯带亮起。5V 灯带独立供电。',
    components: [
      { type: 'ldr', col: 4, label: 'LDR', value: '光敏' },
      { type: 'ws2812b', col: 10, label: 'WS2812B', value: '5V' },
    ],
    nets: [
      { id: 'p3v3', name: '3V3', color: NET_COLORS.power, nodes: [1, 4], voltage: 3.3, current: 12 },
      { id: 'gnd', name: 'GND', color: NET_COLORS.ground, nodes: [6, 12, 30], voltage: 0.0, current: 620 },
      { id: 'ao', name: 'AO', color: NET_COLORS.teal, nodes: [5], voltage: 1.4, current: 0.2 },
      { id: 'din', name: 'DIN', color: NET_COLORS.yellow, nodes: [10, 11], voltage: 5.0, current: 600 },
    ],
    sensor: [{ label: 'LIGHT', value: '860', unit: 'counts' }, { label: 'LED', value: 'ON', unit: '' }],
  },
};

const EXAMPLES = [
  { label: '温湿度显示', prompt: '读取 AHT20 温湿度并显示到 OLED' },
  { label: '距离报警', prompt: 'VL53L0X 检测到距离小于 20cm 时蜂鸣器报警并亮 LED' },
  { label: '姿态报警', prompt: 'MPU6050 检测到摇晃时蜂鸣器报警' },
  { label: '颜色识别', prompt: 'TCS34725 读取颜色并显示 RGB 到 OLED' },
  { label: 'RFID 开锁', prompt: 'RC522 读到白名单卡后继电器吸合 2 秒' },
  { label: 'GPS 定位', prompt: 'NEO-6M 读取 NMEA 并显示经纬度到 OLED' },
  { label: '防水温度', prompt: 'DS18B20 读取温度并显示到 OLED' },
  { label: '舵机扫动', prompt: 'PCA9685 驱动 SG90 舵机来回扫动' },
  { label: '天黑亮灯', prompt: 'LDR 检测到天黑后 WS2812B 灯带亮起' },
  { label: '第一颗 LED', prompt: '先点亮一颗 LED，用 220Ω 电阻限流' },
];

const COURSES = [
  {
    id: 'lesson-1',
    no: '01',
    title: '点亮第一颗 LED',
    subtitle: '5 分钟 · 电流回路',
    prompt: '点亮一颗 LED，用 220Ω 电阻限流',
    circuit: 'blink',
    steps: [
      '在列 6 放一颗 LED，长脚（A）朝 5V 侧。',
      '在列 10 放 220Ω 电阻，跨接 5V 与 LED。',
      '点击“生成并布线”，让 AI 闭合 CH446Q。',
      '测量 LED_A 与 GND，确认 2V / 12mA。',
    ],
  },
  {
    id: 'lesson-2',
    no: '02',
    title: '按键控制 LED',
    subtitle: '10 分钟 · 数字输入',
    prompt: '按键按下时点亮一颗 LED',
    circuit: 'buttonLed',
    steps: [
      '放按键 SW1（列 4）与 10k 下拉/限流电阻（列 8）。',
      '放 LED（列 14）与 220Ω 电阻（列 16）。',
      'AI 布线：5V → 按键 → GPIO → LED → GND。',
      '测量 BTN_OUT：按下 5V，松开 0V。',
    ],
  },
  {
    id: 'lesson-3',
    no: '03',
    title: '天黑自动亮',
    subtitle: '15 分钟 · 模拟传感',
    prompt: '做一个天黑自动亮的小夜灯，5V 供电',
    circuit: 'nightLight',
    steps: [
      '放 LDR（列 4）与 10k 分压电阻（列 6）。',
      '放 LED（列 12）与 220Ω 限流电阻（列 14）。',
      'AI 布线：LDR_OUT 接 ADC，LED 接 5V。',
      '遮住 LDR，观察 LDR_OUT 电压变化。',
    ],
  },
  {
    id: 'lesson-4',
    no: '04',
    title: '温湿度显示',
    subtitle: '15 分钟 · I2C 双设备',
    prompt: '读取 AHT20 温湿度并显示到 OLED',
    circuit: 'weatherOled',
    steps: [
      'AHT20 接 I2C：SDA/SCL，地址 0x38。',
      'SSD1306 接同一 I2C，地址 0x3C。',
      '扫描 I2C，确认 0x38 与 0x3C 都在。',
      '读取温湿度并在 OLED 显示。',
    ],
  },
  {
    id: 'lesson-5',
    no: '05',
    title: '距离报警',
    subtitle: '15 分钟 · ToF + GPIO',
    prompt: 'VL53L0X 检测到距离小于 20cm 时蜂鸣器报警并亮 LED',
    circuit: 'distanceAlarm',
    steps: [
      'VL53L0X 接 I2C 0x29；3.3V 供电。',
      '蜂鸣器/ LED 接 GPIO；电源直连。',
      '设置阈值 20cm；读取距离。',
      '距离 < 20cm 时报警，否则关闭。',
    ],
  },
  {
    id: 'lesson-6',
    no: '06',
    title: 'RFID 开锁',
    subtitle: '20 分钟 · SPI + 继电器',
    prompt: 'RC522 读到白名单卡后继电器吸合 2 秒',
    circuit: 'rfidRelay',
    steps: [
      'RC522 接 SPI，CS=GPIO10，RST=GPIO9。',
      '确认 RC522 是 3.3V，不要接 5V。',
      '读取 UID，查白名单。',
      '命中后继电器吸合 2 秒。',
    ],
  },
];

const FAULTS = [
  {
    id: 'none',
    label: '正常',
    status: 'DEVICE READY',
    oled: 'READY',
    message: '系统正常。',
  },
  {
    id: 'led_reverse',
    label: 'LED 接反',
    status: 'DIAGNOSIS',
    oled: 'LED REVERSED',
    message: 'LED 极性接反：A/K 对调。测量 LED_A ≈ 0V，AI 建议“反转 LED 或改 net”。',
    patch: { 'led_a': { voltage: 0.0, current: 0.0 } },
  },
  {
    id: 'missing_resistor',
    label: '缺限流电阻',
    status: 'OVERCURRENT',
    oled: 'NO RESISTOR',
    message: '缺少 220Ω 限流电阻：LED 电流过高，已触发 500mA 轨限流。AI 建议“补 220Ω”。',
    patch: { '5v': { current: 180 }, 'led_a': { voltage: 2.0, current: 180 } },
  },
  {
    id: 'short',
    label: '5V 短路',
    status: 'PROTECTED',
    oled: 'E-FUSE TRIP',
    message: '检测到 5V-GND 短路：e-fuse 在 3ms 内切断。请检查电源轨。',
    powerOff: true,
    patch: { '5v': { voltage: 0.0, current: 0 }, 'gnd': { voltage: 0.0, current: 0 } },
  },
];
