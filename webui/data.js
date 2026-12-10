/* JumperSmith V1 Web Simulator — demo data
 * 说明：这是交互演示数据，不是电气仿真。netlist/测量值为“接近真机体验”的模拟值。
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
  led:      { name: 'LED',    pins: 2, icon: '●', color: '#E8B848', desc: '发光二极管' },
  resistor: { name: '电阻',   pins: 2, icon: '▭', color: '#8B8477', desc: '限流/分压' },
  ldr:      { name: '光敏',   pins: 2, icon: '☀', color: '#E8B848', desc: '光敏电阻' },
  button:   { name: '按键',   pins: 2, icon: '◉', color: '#4A90D9', desc: '轻触开关' },
  buzzer:   { name: '蜂鸣器', pins: 2, icon: '♪', color: '#8E6BD6', desc: '有源蜂鸣器' },
  pot:      { name: '电位器', pins: 3, icon: '◌', color: '#26B5A8', desc: '可调电阻' },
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
  },
};

const EXAMPLES = [
  { label: '天黑自动亮', prompt: '做一个天黑自动亮的小夜灯，5V 供电' },
  { label: '按键点灯', prompt: '按键按下时点亮一颗 LED' },
  { label: 'LED 呼吸', prompt: '让 LED 像呼吸一样渐变亮灭' },
  { label: '温度报警', prompt: '温度过高时蜂鸣器报警，同时亮红灯' },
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
