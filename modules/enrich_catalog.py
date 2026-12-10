"""Enrich modules/catalog.json with the machine-readable data the agent needs.

The original catalog answered "what is this module and how do I talk to it".
Routing and recognition additionally need, per module:

* ``aliases``    - how people actually name it in a prompt (Chinese + English)
* ``senses``     - what it measures (drives plan/measurement generation)
* ``actuates``   - what it does (display / sound / motor / relay ...)
* ``pin_roles``  - power, ground, i2c_sda, spi_mosi, gpio, analog_in ...
* ``supply_v``   - numeric supply range parsed from the human-readable voltage
* ``current_ma`` - typical current draw, for the 500 mA budget
* ``width``      - breadboard columns occupied by the breakout

Run from the repository root::

    python modules/enrich_catalog.py

The script is idempotent: it only rewrites the generated fields.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

CATALOG = Path(__file__).resolve().parent / "catalog.json"

#: id -> curated data.  Order matches the catalog so diffs stay readable.
EXTRA: dict[str, dict] = {
    "aht20": {
        "aliases": ["aht20", "温湿度", "温湿度传感器", "温湿度模块", "温湿", "温度", "湿度", "测温测湿", "temperature humidity", "humid"],
        "senses": ["temperature", "humidity"],
        "actuates": [],
        "current_ma": 1.5,
    },
    "sht30": {
        "aliases": ["sht30", "sht3x", "高精度温湿度", "温湿度", "湿度"],
        "senses": ["temperature", "humidity"],
        "actuates": [],
        "current_ma": 1.0,
    },
    "bmp280": {
        "aliases": ["bmp280", "气压", "大气压", "气压计", "海拔", "天气气压"],
        "senses": ["pressure", "temperature"],
        "actuates": [],
        "current_ma": 1.0,
    },
    "mpu6050": {
        "aliases": ["mpu6050", "mpu", "陀螺仪", "加速度计", "姿态", "imu", "倾斜", "摇晃", "震动", "六轴"],
        "senses": ["acceleration", "gyro", "tilt", "motion"],
        "actuates": [],
        "current_ma": 4.0,
    },
    "vl53l0x": {
        "aliases": ["vl53l0x", "vl53", "测距", "距离", "激光测距", "tof", "避障"],
        "senses": ["distance"],
        "actuates": [],
        "current_ma": 20.0,
    },
    "tcs34725": {
        "aliases": ["tcs34725", "颜色", "颜色识别", "rgb", "色温", "辨色"],
        "senses": ["color"],
        "actuates": [],
        "current_ma": 3.0,
    },
    "apds9960": {
        "aliases": ["apds9960", "手势", "接近", "手势识别", "环境光"],
        "senses": ["gesture", "proximity", "ambient_light", "color"],
        "actuates": [],
        "current_ma": 2.0,
    },
    "ina219": {
        "aliases": ["ina219", "电流", "电压", "功率", "电流检测", "功耗"],
        "senses": ["voltage", "current", "power"],
        "actuates": [],
        "current_ma": 1.0,
    },
    "ads1115": {
        "aliases": ["ads1115", "adc", "模拟输入", "采集电压", "16位adc"],
        "senses": ["analog"],
        "actuates": [],
        "current_ma": 0.2,
    },
    "ssd1306": {
        "aliases": ["ssd1306", "oled", "屏幕", "显示屏", "显示", "0.91寸", "小屏"],
        "senses": [],
        "actuates": ["display"],
        "current_ma": 10.0,
    },
    "sh1106": {
        "aliases": ["sh1106", "oled", "屏幕", "显示屏", "1.3寸"],
        "senses": [],
        "actuates": ["display"],
        "current_ma": 12.0,
    },
    "pca9685": {
        "aliases": ["pca9685", "pwm驱动", "16路pwm", "舵机驱动板"],
        "senses": [],
        "actuates": ["pwm"],
        "current_ma": 10.0,
    },
    "pcf8574": {
        "aliases": ["pcf8574", "io扩展", "8位io", "端口扩展"],
        "senses": [],
        "actuates": ["io"],
        "current_ma": 0.1,
    },
    "mcp23017": {
        "aliases": ["mcp23017", "io扩展", "16位io"],
        "senses": [],
        "actuates": ["io"],
        "current_ma": 1.0,
    },
    "mcp3008": {
        "aliases": ["mcp3008", "adc", "8通道adc", "模拟采集"],
        "senses": ["analog"],
        "actuates": [],
        "current_ma": 0.5,
    },
    "max7219": {
        "aliases": ["max7219", "点阵", "led点阵", "数码管", "8x8"],
        "senses": [],
        "actuates": ["display", "led"],
        "current_ma": 100.0,
    },
    "rc522": {
        "aliases": ["rc522", "rfid", "nfc", "刷卡", "读卡", "门禁", "id卡"],
        "senses": ["card"],
        "actuates": [],
        "current_ma": 26.0,
    },
    "w25q64": {
        "aliases": ["w25q64", "flash", "存储", "spi flash", "记录"],
        "senses": [],
        "actuates": ["storage"],
        "current_ma": 4.0,
    },
    "neo6m": {
        "aliases": ["neo6m", "neo-6m", "gps", "定位", "经纬度", "北斗", "卫星定位"],
        "senses": ["location"],
        "actuates": [],
        "current_ma": 40.0,
    },
    "hc05": {
        "aliases": ["hc05", "hc-05", "蓝牙", "串口蓝牙", "无线串口"],
        "senses": [],
        "actuates": ["comm"],
        "current_ma": 40.0,
    },
    "dfplayer": {
        "aliases": ["dfplayer", "mp3", "语音", "播放", "音乐", "喇叭"],
        "senses": [],
        "actuates": ["audio"],
        "current_ma": 20.0,
    },
    "pms5003": {
        "aliases": ["pms5003", "粉尘", "pm2.5", "空气质量", "颗粒物"],
        "senses": ["dust"],
        "actuates": [],
        "current_ma": 100.0,
    },
    "ds18b20": {
        "aliases": ["ds18b20", "水温", "防水温度", "单总线温度", "温度探头", "体温", "温度"],
        "senses": ["temperature"],
        "actuates": [],
        "current_ma": 1.5,
    },
    "sg90": {
        "aliases": ["sg90", "舵机", "伺服", "转角", "扫动"],
        "senses": [],
        "actuates": ["servo", "motion"],
        "current_ma": 200.0,
    },
    "l298n": {
        "aliases": ["l298n", "电机", "马达", "电机驱动", "正反转", "小车"],
        "senses": [],
        "actuates": ["motor"],
        "current_ma": 10.0,
    },
    "tb6612": {
        "aliases": ["tb6612", "tb6612fng", "电机驱动", "电机", "马达"],
        "senses": [],
        "actuates": ["motor"],
        "current_ma": 1.0,
    },
    "ws2812b": {
        "aliases": ["ws2812", "ws2812b", "灯带", "彩灯", "rgb灯", "呼吸灯带"],
        "senses": [],
        "actuates": ["light", "color"],
        "current_ma": 300.0,
    },
    "ldr": {
        "aliases": ["ldr", "光敏", "光敏电阻", "光照", "亮度", "天黑"],
        "senses": ["light"],
        "actuates": [],
        "current_ma": 0.1,
    },
    "thermistor": {
        "aliases": ["热敏", "热敏电阻", "ntc", "温度电阻", "温度"],
        "senses": ["temperature"],
        "actuates": [],
        "current_ma": 0.1,
    },
    "soil_moisture": {
        "aliases": ["土壤湿度", "土壤", "浇花", "水分", "湿度传感器"],
        "senses": ["soil_moisture"],
        "actuates": [],
        "current_ma": 5.0,
    },
    "relay": {
        "aliases": ["继电器", "relay", "开锁", "大电流开关", "水泵", "电磁锁"],
        "senses": [],
        "actuates": ["relay", "switch"],
        "current_ma": 70.0,
    },
    "led": {
        "aliases": ["led", "灯", "指示灯", "发光二极管", "点亮"],
        "senses": [],
        "actuates": ["light"],
        "current_ma": 12.0,
    },
    "buzzer": {
        "aliases": ["蜂鸣器", "buzzer", "报警", "响声", "滴滴", "提示音"],
        "senses": [],
        "actuates": ["sound"],
        "current_ma": 30.0,
    },
    "button": {
        "aliases": ["按键", "按钮", "button", "轻触", "开关量"],
        "senses": ["button"],
        "actuates": [],
        "current_ma": 0.0,
    },
    "potentiometer": {
        "aliases": ["电位器", "旋钮", "可调电阻", "滑变", "调节"],
        "senses": ["position", "analog"],
        "actuates": [],
        "current_ma": 0.0,
    },
}

POWER = {"VCC", "VDD", "3.3V", "5V", "VM", "VIN+", "VREF", "VIN"}
GROUND = {"GND", "AGND", "DGND", "VIN-"}
I2C = {"SDA": "i2c_sda", "SCL": "i2c_scl"}
SPI = {
    "MOSI": "spi_mosi",
    "DIN": "spi_mosi",
    "DI": "spi_mosi",
    "MISO": "spi_miso",
    "DOUT": "spi_miso",
    "DO": "spi_miso",
    "SCK": "spi_sck",
    "CLK": "spi_sck",
    "CS": "spi_cs",
    "SDA/CS": "spi_cs",
}
UART = {"TX": "uart_tx", "RX": "uart_rx"}
OTHER = {"DQ": "onewire", "AO": "analog_in", "PWM": "pwm", "SPK1": "audio", "SPK2": "audio"}


def pin_role(pin: str) -> str:
    needle = pin.strip().upper()
    if needle in POWER:
        return "power"
    if needle in GROUND:
        return "ground"
    if needle in I2C:
        return I2C[needle]
    if needle in SPI:
        return SPI[needle]
    if needle in UART:
        return UART[needle]
    if needle in OTHER:
        return OTHER[needle]
    return "gpio"


def supply_range(text: str) -> list[float] | None:
    """Parse ``"2.2–5.5V"`` / ``"3.3V"`` into ``[2.2, 5.5]``."""
    numbers = [float(n) for n in re.findall(r"\d+(?:\.\d+)?", text or "")]
    if not numbers:
        return None
    if len(numbers) == 1:
        return [numbers[0], numbers[0]]
    return [min(numbers[0], numbers[1]), max(numbers[0], numbers[1])]


def enrich() -> dict:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    missing = [m["id"] for m in data["modules"] if m["id"] not in EXTRA]
    if missing:
        raise SystemExit(f"catalog modules without curated data: {missing}")

    for module in data["modules"]:
        extra = EXTRA[module["id"]]
        pins = module.get("pins", [])
        module["aliases"] = list(extra["aliases"])
        module["senses"] = list(extra.get("senses", []))
        module["actuates"] = list(extra.get("actuates", []))
        module["pin_roles"] = {pin: pin_role(pin) for pin in pins}
        module["width"] = int(extra.get("width") or max(1, len(pins)))
        module["current_ma"] = float(extra.get("current_ma", 0))
        module["supply_v"] = supply_range(module.get("voltage", ""))
        module["tier"] = "首发" if module["id"] in {"aht20", "vl53l0x", "ssd1306", "rc522", "sg90"} else "扩展"

    data["version"] = "0.2"
    data["updated"] = "2026-12-10"
    data["note"] = (
        "JumperSmith V1 module catalog. Voltages are module-board typical values; "
        "check your breakout's regulator/level shifters. Datasheet links are for reference; "
        "always use the vendor's latest revision. 'senses'/'actuates'/'aliases' drive the "
        "intent recognizer; 'pin_roles' drive the router."
    )
    CATALOG.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return data


if __name__ == "__main__":
    catalog = enrich()
    print(f"enriched {len(catalog['modules'])} modules -> catalog v{catalog['version']}")
