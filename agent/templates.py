"""Agent circuit templates for JumperSmith V1.

These are not SPICE netlists. They describe the module set, bus assignment,
init sequence, simulated sensor readings, and OLED content that the CLI/HTTP/MCP
agent uses to operate the virtual board.
"""

TEMPLATES = {
    "weather_oled": {
        "id": "weather_oled",
        "title": "温湿度显示",
        "prompt": "读取 AHT20 温湿度并显示到 OLED",
        "keywords": ["温湿度", "温度", "湿度", "aht20", "sht30", "天气", "weather", "humid"],
        "modules": [
            {"id": "aht20", "bus": "i2c"},
            {"id": "ssd1306", "bus": "i2c"},
        ],
        "init": [
            "i2c.scan() -> [0x38, 0x3C]",
            "aht20.trigger_measurement()  # 0xAC 0x33 0x00",
            "aht20.read(6 bytes) -> T/H + CRC",
            "ssd1306.init(0x3C, 128x32)",
        ],
        "measurements": {
            "temperature": {"value": 24.6, "unit": "°C", "module": "aht20"},
            "humidity": {"value": 52.1, "unit": "%RH", "module": "aht20"},
        },
        "oled": ["TEMP 24.6 C", "HUM  52.1 %", "AHT20 0x38"],
        "warnings": ["AHT20 与 SSD1306 共用 I2C；SDA/SCL 4.7k 上拉"],
    },
    "distance_alarm": {
        "id": "distance_alarm",
        "title": "距离过近报警",
        "prompt": "VL53L0X 检测到距离小于 20cm 时蜂鸣器报警并亮 LED",
        "keywords": ["距离", "测距", "vl53", "tof", "避障", "distance"],
        "modules": [
            {"id": "vl53l0x", "bus": "i2c"},
            {"id": "buzzer", "bus": "gpio", "pin": "GPIO6"},
            {"id": "led", "bus": "gpio", "pin": "GPIO7"},
        ],
        "init": [
            "i2c.scan() -> [0x29]",
            "vl53l0x.init()  # 2.8V mode, 33ms timing budget",
            "buzzer.set(GPIO6, LOW)",
            "led.set(GPIO7, LOW)",
        ],
        "measurements": {
            "distance": {"value": 18.4, "unit": "cm", "module": "vl53l0x"},
            "threshold": {"value": 20.0, "unit": "cm", "module": "cfg"},
        },
        "oled": ["DIST 18.4 cm", "ALARM ON", "VL53L0X"],
        "warnings": ["VL53L0X 默认 0x29；与 TCS34725 同地址，需分时/改址", "蜂鸣器/LED 用 GPIO，不走 CH446Q"],
    },
    "motion_alarm": {
        "id": "motion_alarm",
        "title": "姿态/摇晃报警",
        "prompt": "MPU6050 检测到摇晃时蜂鸣器报警",
        "keywords": ["姿态", "摇晃", "加速度", "mpu6050", "imu", "motion", "倾斜"],
        "modules": [
            {"id": "mpu6050", "bus": "i2c"},
            {"id": "buzzer", "bus": "gpio", "pin": "GPIO6"},
        ],
        "init": [
            "i2c.scan() -> [0x68]",
            "mpu6050.who_am_i() -> 0x68",
            "mpu6050.set_accel_range(±2g)",
            "mpu6050.read_accel() -> ax,ay,az",
        ],
        "measurements": {
            "accel_x": {"value": 0.12, "unit": "g", "module": "mpu6050"},
            "accel_y": {"value": -0.08, "unit": "g", "module": "mpu6050"},
            "accel_z": {"value": 1.01, "unit": "g", "module": "mpu6050"},
        },
        "oled": ["MOTION 0.14 g", "BUZZER ON", "MPU6050"],
        "warnings": ["MPU6050 模块板常带 3.3V LDO；原始数据需滤波"],
    },
    "color_oled": {
        "id": "color_oled",
        "title": "颜色识别",
        "prompt": "TCS34725 读取颜色并显示 RGB 到 OLED",
        "keywords": ["颜色", "rgb", "tcs34725", "color", "色彩"],
        "modules": [
            {"id": "tcs34725", "bus": "i2c"},
            {"id": "ssd1306", "bus": "i2c"},
        ],
        "init": [
            "i2c.scan() -> [0x29, 0x3C]",
            "tcs34725.init()  # 0x29, 4x gain, 50ms",
            "tcs34725.read_rgbc() -> R,G,B,C",
            "ssd1306.show(rgb)",
        ],
        "measurements": {
            "red": {"value": 182, "unit": "counts", "module": "tcs34725"},
            "green": {"value": 94, "unit": "counts", "module": "tcs34725"},
            "blue": {"value": 61, "unit": "counts", "module": "tcs34725"},
        },
        "oled": ["R182 G94 B61", "COLOR #B65E3D", "TCS34725"],
        "warnings": ["TCS34725 与 VL53L0X 默认同为 0x29；不要同时挂"],
    },
    "rfid_relay": {
        "id": "rfid_relay",
        "title": "RFID 刷卡开锁",
        "prompt": "RC522 读到白名单卡后继电器吸合 2 秒",
        "keywords": ["rfid", "rc522", "刷卡", "门禁", "nfc", "继电器"],
        "modules": [
            {"id": "rc522", "bus": "spi", "cs": "GPIO10"},
            {"id": "relay", "bus": "gpio", "pin": "GPIO6"},
        ],
        "init": [
            "spi.begin(SCK=12, MOSI=11, MISO=13)",
            "rc522.init(CS=10, RST=9) -> version 0x92",
            "rc522.read_uid() -> 4/7 bytes",
            "relay.pulse(GPIO6, 2000ms)",
        ],
        "measurements": {
            "uid": {"value": "A1 B2 C3 D4", "unit": "", "module": "rc522"},
            "relay": {"value": "ON 2s", "unit": "", "module": "relay"},
        },
        "oled": ["UID A1B2C3D4", "ACCESS GRANTED", "RELAY 2s"],
        "warnings": ["RC522 是 3.3V 器件，5V 会损坏", "继电器线圈电流大，电源直连"],
    },
    "gps_oled": {
        "id": "gps_oled",
        "title": "GPS 定位显示",
        "prompt": "NEO-6M 读取 NMEA 并显示经纬度到 OLED",
        "keywords": ["gps", "定位", "neo6m", "nmea", "经纬度"],
        "modules": [
            {"id": "neo6m", "bus": "uart"},
            {"id": "ssd1306", "bus": "i2c"},
        ],
        "init": [
            "uart.begin(9600, RX=18, TX=17)",
            "nmea.parse('$GPRMC')",
            "ssd1306.show(lat, lon)",
        ],
        "measurements": {
            "latitude": {"value": 31.2304, "unit": "°N", "module": "neo6m"},
            "longitude": {"value": 121.4737, "unit": "°E", "module": "neo6m"},
            "fix": {"value": 1, "unit": "bool", "module": "neo6m"},
        },
        "oled": ["LAT 31.2304", "LON 121.4737", "NEO-6M 9600"],
        "warnings": ["室内无星；冷启动约 27s", "UART TX/RX 交叉"],
    },
    "ds18b20_oled": {
        "id": "ds18b20_oled",
        "title": "防水温度显示",
        "prompt": "DS18B20 读取温度并显示到 OLED",
        "keywords": ["ds18b20", "防水", "水温", "1wire", "单总线"],
        "modules": [
            {"id": "ds18b20", "bus": "onewire"},
            {"id": "ssd1306", "bus": "i2c"},
        ],
        "init": [
            "onewire.begin(DQ=4)",
            "onewire.search() -> 64-bit ROM",
            "ds18b20.convert(12-bit)",
            "ssd1306.show(temp)",
        ],
        "measurements": {
            "temperature": {"value": 23.7, "unit": "°C", "module": "ds18b20"},
        },
        "oled": ["TEMP 23.7 C", "DS18B20", "1-Wire DQ4"],
        "warnings": ["DQ 需 4.7k 上拉；长线需强上拉"],
    },
    "servo_sweep": {
        "id": "servo_sweep",
        "title": "舵机扫动",
        "prompt": "PCA9685 驱动 SG90 舵机来回扫动",
        "keywords": ["舵机", "servo", "sg90", "pca9685", "扫动"],
        "modules": [
            {"id": "pca9685", "bus": "i2c"},
            {"id": "sg90", "bus": "pwm", "pin": "PCA9685.CH0"},
        ],
        "init": [
            "i2c.scan() -> [0x40]",
            "pca9685.init(50Hz)",
            "pca9685.set_pulse(0, 500us)",
            "sweep 0..180..0",
        ],
        "measurements": {
            "angle": {"value": 90, "unit": "°", "module": "sg90"},
            "pulse": {"value": 1500, "unit": "us", "module": "pca9685"},
        },
        "oled": ["SERVO 90 deg", "1500 us", "PCA9685"],
        "warnings": ["舵机电源直连 5V，不要走 CH446Q", "堵转电流大"],
    },
    "led_nightlight": {
        "id": "led_nightlight",
        "title": "天黑自动亮灯",
        "prompt": "LDR 检测到天黑后 WS2812B 灯带亮起",
        "keywords": ["夜灯", "天黑", "光敏", "ldr", "灯带", "ws2812", "night"],
        "modules": [
            {"id": "ldr", "bus": "analog"},
            {"id": "ws2812b", "bus": "gpio", "pin": "GPIO6"},
        ],
        "init": [
            "adc.read(GPIO1) -> 0..4095",
            "if light < 1200: ws2812.fill(#FFB46B)",
            "else: ws2812.clear()",
        ],
        "measurements": {
            "light": {"value": 860, "unit": "counts", "module": "ldr"},
            "led": {"value": "ON", "unit": "", "module": "ws2812b"},
        },
        "oled": ["LIGHT 860", "LED ON", "LDR + WS2812"],
        "warnings": ["WS2812B 5V 供电；3.3V 数据需电平转换", "灯带电流大，独立供电"],
    },
}

INTENT_RULES = [
    (["rfid", "rc522", "刷卡", "门禁", "nfc"], "rfid_relay"),
    (["ds18b20", "防水", "水温", "1wire", "单总线"], "ds18b20_oled"),
    (["温湿度", "温度", "湿度", "aht20", "sht30", "天气", "humid"], "weather_oled"),
    (["距离", "测距", "vl53", "tof", "避障"], "distance_alarm"),
    (["姿态", "摇晃", "加速度", "mpu6050", "imu", "倾斜"], "motion_alarm"),
    (["颜色", "rgb", "tcs34725", "color", "色彩"], "color_oled"),
    (["gps", "定位", "neo6m", "nmea", "经纬度"], "gps_oled"),
    (["舵机", "servo", "sg90", "pca9685", "扫动"], "servo_sweep"),
    (["夜灯", "天黑", "光敏", "ldr", "灯带", "ws2812", "night"], "led_nightlight"),
]


def detect(prompt: str) -> str:
    text = (prompt or "").lower()
    for keywords, template_id in INTENT_RULES:
        if any(k.lower() in text for k in keywords):
            return template_id
    return "weather_oled"


def get(template_id: str):
    return TEMPLATES.get(template_id)


def list_templates():
    return list(TEMPLATES.values())
