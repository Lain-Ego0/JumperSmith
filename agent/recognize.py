"""Intent recognition: free-form Chinese prompt -> components + connections.

This replaces the old "match a keyword, otherwise silently return AHT20+OLED"
behaviour.  The recognizer is deliberately deterministic and explainable:

1. match every catalog module against its curated ``aliases`` (model codes score
   higher than generic Chinese words);
2. collapse candidates that answer the same capability (sense / actuate) so
   "温湿度" does not place both AHT20 *and* SHT30;
3. add the outputs the phrasing implies ("…并显示到 OLED", "…时蜂鸣器报警");
4. allocate ESP32 pins and build the physical connections;
5. refuse explicitly when nothing matched, and say what it *could* do instead.

Everything it needs comes from ``modules/catalog.json`` (v0.2+), so adding a
module there automatically teaches the recognizer about it.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from . import catalog

#: ESP32 pins broken out on the board (agent/board.py maps them to G4..G11).
PIN_POOL = ["GPIO8", "GPIO9", "GPIO10", "GPIO11", "GPIO6", "GPIO7", "GPIO4", "GPIO5"]

#: Preferred pins per bus signal; the allocator falls back to PIN_POOL.
PREFERRED = {
    "i2c_sda": "GPIO8",
    "i2c_scl": "GPIO9",
    "spi_sck": "GPIO10",
    "spi_mosi": "GPIO11",
    "spi_miso": "GPIO6",
    "spi_cs": "GPIO7",
    "uart_tx": "GPIO6",
    "uart_rx": "GPIO7",
    "onewire": "GPIO4",
    "analog_in": "GPIO5",
    "pwm": "GPIO4",
}

#: Signal nets that the bus pins above produce.
SIGNAL_LABEL = {
    "i2c_sda": "I2C_SDA",
    "i2c_scl": "I2C_SCL",
    "spi_sck": "SPI_SCK",
    "spi_mosi": "SPI_MOSI",
    "spi_miso": "SPI_MISO",
    "spi_cs": "SPI_CS",
    "uart_tx": "UART_TX",
    "uart_rx": "UART_RX",
    "onewire": "1WIRE_DQ",
    "analog_in": "ANALOG_IN",
    "pwm": "PWM_OUT",
}

SENSE_SAMPLES: dict[str, tuple[Any, str]] = {
    "temperature": (24.6, "°C"),
    "humidity": (52.1, "%RH"),
    "pressure": (1013.2, "hPa"),
    "acceleration": (0.12, "g"),
    "gyro": (1.4, "°/s"),
    "tilt": (3.2, "°"),
    "motion": ("SHAKE", ""),
    "distance": (18.4, "cm"),
    "color": ("R120 G64 B32", ""),
    "gesture": ("LEFT", ""),
    "proximity": (12.0, "cm"),
    "ambient_light": (860, "counts"),
    "light": (860, "counts"),
    "voltage": (3.30, "V"),
    "current": (22.0, "mA"),
    "power": (0.073, "W"),
    "analog": (2048, "counts"),
    "card": ("A1 B2 C3 D4", ""),
    "location": ("31.2304, 121.4737", ""),
    "dust": (12, "µg/m³"),
    "soil_moisture": (42.0, "%"),
    "button": ("PRESSED", ""),
    "position": (50.0, "%"),
}

#: Phrases that imply an output even when no module name is written.
OUTPUT_RULES: list[tuple[str, list[str], str]] = [
    ("display", ["显示", "屏幕", "oled", "显示屏", "显示到", "展示"], "ssd1306"),
    ("sound", ["报警", "蜂鸣", "响", "滴滴", "提示音", "鸣叫"], "buzzer"),
    ("light", ["点亮", "亮灯", "指示灯", "照亮", "发光"], "led"),
    ("relay", ["开锁", "水泵", "电磁锁", "加热", "大电流", "开关电器"], "relay"),
    ("servo", ["来回转", "扫动", "摆臂"], "sg90"),
    ("audio", ["播放", "语音", "音乐", "说话"], "dfplayer"),
]

#: Module sets that still answer to their historical template id.
KNOWN_TEMPLATES = {
    frozenset({"aht20", "ssd1306"}): "weather_oled",
    frozenset({"vl53l0x", "buzzer", "led"}): "distance_alarm",
    frozenset({"mpu6050", "buzzer"}): "motion_alarm",
    frozenset({"tcs34725", "ssd1306"}): "color_oled",
    frozenset({"rc522", "relay"}): "rfid_relay",
    frozenset({"neo6m", "ssd1306"}): "gps_oled",
    frozenset({"ds18b20", "ssd1306"}): "ds18b20_oled",
    frozenset({"pca9685", "sg90"}): "servo_sweep",
    frozenset({"ldr", "ws2812b"}): "led_nightlight",
}

EXAMPLE_PROMPTS = [
    "读取 AHT20 温湿度并显示到 OLED",
    "VL53L0X 检测到距离小于 20cm 时蜂鸣器报警并亮 LED",
    "RC522 读到卡后继电器吸合 2 秒",
    "土壤湿度低于 30% 时继电器打开水泵",
]


class RecognitionError(RuntimeError):
    """Raised when a prompt cannot be turned into a circuit."""

    def __init__(self, message: str, suggestions: list[str] | None = None) -> None:
        super().__init__(message)
        self.suggestions = list(suggestions or [])


@dataclass
class Matched:
    module: dict[str, Any]
    score: float
    alias: str
    explicit: bool
    reason: str
    qty: int = 1


@dataclass
class RecognizedModule:
    module_id: str
    bus: str
    pin: str | None
    role: str
    reason: str

    def to_dict(self) -> dict[str, Any]:
        return {"id": self.module_id, "bus": self.bus, "pin": self.pin, "role": self.role, "reason": self.reason}


@dataclass
class Recognition:
    prompt: str
    supported: bool
    confidence: float
    modules: list[RecognizedModule] = field(default_factory=list)
    connections: list[dict[str, Any]] = field(default_factory=list)
    bus_pins: dict[str, str] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)
    unsupported_reason: str = ""
    suggestions: list[str] = field(default_factory=list)
    matches: list[Matched] = field(default_factory=list)

    @property
    def module_ids(self) -> list[str]:
        return [m.module_id for m in self.modules]

    @property
    def template(self) -> str:
        return KNOWN_TEMPLATES.get(frozenset(self.module_ids), "custom")

    @property
    def title(self) -> str:
        if not self.modules:
            return "未识别"
        sensors = [m.module["name"] for m in self._catalog_modules() if m.module.get("senses")]
        outputs = [m.module["name"] for m in self._catalog_modules() if not m.module.get("senses")]
        parts = []
        if sensors:
            parts.append("、".join(sensors))
        if outputs:
            parts.append("、".join(outputs))
        return " → ".join(parts)

    def _catalog_modules(self) -> list[Matched]:
        return [m for m in self.matches if m.module["id"] in self.module_ids]

    def to_dict(self) -> dict[str, Any]:
        return {
            "supported": self.supported,
            "confidence": round(self.confidence, 3),
            "template": self.template if self.supported else None,
            "modules": [m.to_dict() for m in self.modules],
            "connections": list(self.connections),
            "bus_pins": dict(self.bus_pins),
            "warnings": list(self.warnings),
            "unsupported_reason": self.unsupported_reason,
            "suggestions": list(self.suggestions),
        }


# ----------------------------------------------------------------------
# matching
# ----------------------------------------------------------------------
def _normalise(text: str) -> str:
    text = (text or "").lower()
    return (
        text.replace("（", "(")
        .replace("）", ")")
        .replace("，", ",")
        .replace("。", ".")
        .replace("：", ":")
    )


def _is_ascii(value: str) -> bool:
    return all(ord(ch) < 128 for ch in value)


def _alias_score(alias: str, module: dict[str, Any]) -> tuple[float, bool]:
    """Score one alias hit; the bool marks an explicit model-code match."""
    alias = alias.lower()
    if alias == module["id"].lower():
        return 1.0, True
    if _is_ascii(alias) and any(ch.isdigit() for ch in alias):
        return 0.9, True
    if _is_ascii(alias) and len(alias) >= 3:
        return 0.8, False
    return 0.55 + min(len(alias), 8) * 0.01, False


def _alias_hit(text: str, alias: str) -> bool:
    alias = alias.lower()
    if not alias:
        return False
    if _is_ascii(alias):
        return re.search(rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])", text) is not None
    return alias in text


_CN_NUMBERS = {"一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10}
_QUANTITY_RE = re.compile(r"(\d+|[一二两三四五六七八九十])\s*(个|颗|只|路|条|块|片)?\s*$")


def _quantity_near(text: str, alias: str) -> int:
    """Read a quantity written right before an alias: "两个按钮" -> 2."""
    needle = alias.lower()
    position = text.find(needle)
    while position != -1:
        window = text[max(0, position - 4):position]
        match = _QUANTITY_RE.search(window)
        if match:
            token = match.group(1)
            qty = int(token) if token.isdigit() else _CN_NUMBERS.get(token, 1)
            if 1 <= qty <= 4:
                return qty
        position = text.find(needle, position + 1)
    return 1


def _match_modules(text: str) -> list[Matched]:
    hits: list[Matched] = []
    for module in catalog.modules():
        best: Matched | None = None
        for alias in module.get("aliases") or [module["id"], module["name"]]:
            if not _alias_hit(text, alias):
                continue
            score, explicit = _alias_score(alias, module)
            if best is None or score > best.score:
                best = Matched(module=module, score=score, alias=alias, explicit=explicit, reason=f"匹配“{alias}”")
        if best:
            best.qty = _quantity_near(text, best.alias)
            hits.append(best)

    # "土壤湿度" must beat the generic "湿度" alias on AHT20: drop a hit whose
    # alias is contained in a longer matched alias (e.g. 湿度 ⊂ 土壤湿度).
    hits = [
        hit
        for hit in hits
        if not any(
            other is not hit and hit.alias in other.alias and len(other.alias) > len(hit.alias)
            for other in hits
        )
    ]

    # Collapse candidates that answer the same capability, keeping the strongest.
    # Explicit quantities ("两个按钮") are kept as separate instances.
    groups: dict[tuple[str, str], list[Matched]] = {}
    winners: list[Matched] = []
    for hit in hits:
        if hit.qty > 1:
            winners.append(hit)
            continue
        senses = hit.module.get("senses") or []
        actuates = hit.module.get("actuates") or []
        key = ("sense", senses[0]) if senses else ("actuate", actuates[0]) if actuates else ("module", hit.module["id"])
        groups.setdefault(key, []).append(hit)

    for key, candidates in groups.items():
        candidates.sort(key=lambda m: (-m.score, catalog.modules().index(m.module)))
        winner = candidates[0]
        winners.append(winner)
        others = [c for c in candidates[1:] if c.module["id"] != winner.module["id"]]
        if others:
            names = "、".join(c.module["name"] for c in others)
            winner.reason += f"（另有 {names} 候选，按匹配度选中）"
    return winners


def _apply_output_rules(text: str, matched: list[Matched]) -> list[Matched]:
    have = {m.module["id"] for m in matched}
    have_groups = set()
    for m in matched:
        have_groups.update(m.module.get("actuates") or [])
    for group, words, module_id in OUTPUT_RULES:
        if group in have_groups:
            continue
        if not any(word in text for word in words):
            continue
        module = catalog.get(module_id)
        if not module or module_id in have:
            continue
        matched.append(Matched(module=module, score=0.5, alias=words[0], explicit=False, reason=f"“{words[0]}”需要一个输出"))
        have.add(module_id)
        have_groups.add(group)
    return matched


# ----------------------------------------------------------------------
# pin allocation
# ----------------------------------------------------------------------
class _PinAllocator:
    def __init__(self) -> None:
        self.free = list(PIN_POOL)
        self.used: dict[str, str] = {}

    def take(self, signal: str, owner: str) -> str:
        preferred = PREFERRED.get(signal)
        if preferred and preferred in self.free:
            self.free.remove(preferred)
            self.used[preferred] = owner
            return preferred
        if not self.free:
            raise RecognitionError(
                "ESP32 上可用的 GPIO 不够了",
                ["减少模块数量", "用 PCF8574/MCP23017 做 IO 扩展", "把慢速信号改到未占用的引脚"],
            )
        pin = self.free.pop(0)
        self.used[pin] = owner
        return pin


def _rail_for(module: dict[str, Any]) -> str:
    supply = module.get("supply_v") or [3.3, 5.0]
    return "3V3" if float(supply[0]) <= 3.3 else "5V"


# ----------------------------------------------------------------------
# main entry
# ----------------------------------------------------------------------
def recognize(prompt: str) -> Recognition:
    text = _normalise(prompt)
    if not text.strip():
        return Recognition(prompt=prompt, supported=False, confidence=0.0, unsupported_reason="提示词为空")

    matched = _match_modules(text)
    matched = _apply_output_rules(text, matched)

    if not matched:
        suggestions = _suggest(text)
        return Recognition(
            prompt=prompt,
            supported=False,
            confidence=0.0,
            unsupported_reason="没有识别出任何 JumperSmith 支持的元件",
            suggestions=suggestions,
            matches=[],
        )

    allocator = _PinAllocator()
    modules: list[RecognizedModule] = []
    bus_pins: dict[str, str] = {}
    net_terminals: dict[str, list[str]] = {}
    warnings: list[str] = list()
    addresses: dict[str, str] = {}
    total_ma = 0.0

    # Deterministic order: sensors first, then outputs; stable within a group.
    order = sorted(matched, key=lambda m: (not m.module.get("senses"), catalog.modules().index(m.module)))
    instances = [hit for hit in order for _ in range(hit.qty)]

    for index, hit in enumerate(instances, start=1):
        module = hit.module
        ref = f"U{index}"
        bus = module["bus"]
        role = "sensor" if module.get("senses") else "actuator"
        pin: str | None = None

        shared_signals = {
            "i2c_sda",
            "i2c_scl",
            "spi_sck",
            "spi_mosi",
            "spi_miso",
            "uart_tx",
            "uart_rx",
            "onewire",
        }
        for pin_name, pin_role in (module.get("pin_roles") or {}).items():
            terminal = f"{ref}.{pin_name}"
            if pin_role == "power":
                rail = _rail_for(module)
                net_terminals.setdefault(rail, [rail]).append(terminal)
            elif pin_role == "ground":
                net_terminals.setdefault("GND", ["GND"]).append(terminal)
            elif pin_role in shared_signals:
                if pin_role not in bus_pins:
                    bus_pins[pin_role] = allocator.take(pin_role, bus)
                net_terminals.setdefault(SIGNAL_LABEL[pin_role], [f"ESP32.{bus_pins[pin_role]}"]).append(terminal)
            elif pin_role in ("spi_cs", "gpio", "pwm", "analog_in"):
                # Chip-select, GPIO, PWM and ADC inputs each need their own pin
                # and their own net; sharing them would short two devices.
                own_pin = allocator.take(pin_role, f"{ref}.{pin_name}")
                if pin is None:
                    pin = own_pin
                net_terminals[f"IO_{ref}_{pin_name}"] = [f"ESP32.{own_pin}", terminal]
            else:
                continue

        if module.get("address"):
            first = str(module["address"]).split("/")[0].split("–")[0].strip().lower()
            if bus == "i2c":
                if first in addresses and addresses[first] != module["id"]:
                    raise RecognitionError(
                        f"{module['name']} 与 {addresses[first]} 默认地址都是 {first}",
                        ["给其中一个模块改地址（ADDR 引脚）", "两者不同时使用", "换一个同功能但地址不同的模块"],
                    )
                addresses[first] = module["id"]

        total_ma += float(module.get("current_ma") or 0)
        modules.append(RecognizedModule(module_id=module["id"], bus=bus, pin=pin, role=role, reason=hit.reason))
        if module.get("notes"):
            warnings.append(f"{module['name']}：{module['notes']}")

    if sum(1 for m in modules if m.bus == "i2c") >= 2:
        warnings.append("多个 I2C 设备共用 SDA/SCL，需要 4.7k 上拉")
    if sum(1 for m in modules if m.bus == "uart") > 1:
        warnings.append("多个 UART 设备共用一组 TX/RX；需要软串口或分时使用")

    if total_ma > 400:
        warnings.append(f"模块合计约 {total_ma:.0f}mA，接近 500mA 限流；请确认电源余量")

    connections = [{"name": name, "terminals": terminals} for name, terminals in net_terminals.items()]

    strong = sum(1 for m in matched if m.explicit)
    confidence = min(0.95, 0.45 + 0.25 * min(strong, 2) + 0.1 * min(len(matched) - strong, 2))

    return Recognition(
        prompt=prompt,
        supported=True,
        confidence=confidence,
        modules=modules,
        connections=connections,
        bus_pins=bus_pins,
        warnings=warnings,
        matches=matched,
    )


def _suggest(text: str) -> list[str]:
    """Fuzzy suggestions for an unsupported prompt, based on character overlap."""
    scored: list[tuple[float, str]] = []
    for module in catalog.modules():
        haystack = " ".join([module["id"], module["name"], *module.get("aliases", [])]).lower()
        overlap = sum(1 for ch in set(text) if ch.strip() and ch in haystack)
        scored.append((overlap / max(len(set(text)), 1), module["name"]))
    scored.sort(reverse=True)
    names = [name for score, name in scored[:3] if score > 0]
    if names:
        return [f"可以试试：{example}" for example in EXAMPLE_PROMPTS[:2]] + [f"支持的元件例如：{'、'.join(names)}"]
    return [f"可以试试：{example}" for example in EXAMPLE_PROMPTS]
