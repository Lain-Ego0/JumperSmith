"""JumperSmith V1 virtual device + agent operations.

This is the shared state machine behind the CLI, HTTP API, and MCP server.
It models module placement, bus assignment, address conflicts, an init
sequence, sensor readings, OLED content, and a simple manual net list.
"""
from __future__ import annotations

import copy
import json
from datetime import datetime
from typing import Any

from . import catalog, templates


class DeviceError(RuntimeError):
    """Raised when an agent operation is invalid (address conflict, bad bus...)."""


BUS_DEFAULTS: dict[str, dict[str, Any]] = {
    "i2c": {"pins": {"SDA": "GPIO8", "SCL": "GPIO9", "3V3": "3V3", "GND": "GND"}},
    "spi": {"pins": {"SCK": "GPIO12", "MOSI": "GPIO11", "MISO": "GPIO13", "3V3": "3V3", "GND": "GND"}},
    "uart": {"pins": {"TX": "GPIO17", "RX": "GPIO18", "3V3": "3V3", "GND": "GND"}},
    "onewire": {"pins": {"DQ": "GPIO4", "3V3": "3V3", "GND": "GND"}},
    "analog": {"pins": {"AO": "GPIO1", "3V3": "3V3", "GND": "GND"}},
    "pwm": {"pins": {"PWM": "GPIO5", "5V": "5V", "GND": "GND"}},
    "gpio": {"pins": {"IN": "GPIO6", "3V3": "3V3", "GND": "GND"}},
}

BUS_LABELS = {
    "i2c": "I2C",
    "spi": "SPI",
    "uart": "UART",
    "onewire": "1-Wire",
    "analog": "Analog",
    "pwm": "PWM",
    "gpio": "GPIO",
}


class Device:
    def __init__(self) -> None:
        self.power = True
        self.modules: list[dict[str, Any]] = []
        self.buses: dict[str, dict[str, Any]] = {}
        self.nets: list[dict[str, Any]] = []
        self.measurements: dict[str, Any] = {}
        self.oled: list[str] = []
        self.log: list[str] = []
        self.last_plan: dict[str, Any] | None = None

    # ------------------------------------------------------------------
    # helpers
    # ------------------------------------------------------------------
    def _log(self, message: str) -> None:
        stamp = datetime.now().strftime("%H:%M:%S")
        self.log.append(f"{stamp}  {message}")
        if len(self.log) > 80:
            self.log = self.log[-80:]

    def _assert_power(self) -> None:
        if not self.power:
            raise DeviceError("device is powered off; call power(on=True) first")

    def _next_uid(self) -> str:
        return f"U{len(self.modules) + 1}"

    def reset(self) -> None:
        self.power = True
        self.modules = []
        self.buses = {}
        self.nets = []
        self.measurements = {}
        self.oled = []
        self.log = []
        self.last_plan = None
        self._log("device reset")

    # ------------------------------------------------------------------
    # catalog / modules
    # ------------------------------------------------------------------
    def list_modules(self, bus: str | None = None) -> list[dict[str, Any]]:
        return catalog.by_bus(bus) if bus else catalog.modules()

    def spec(self, module_id: str) -> dict[str, Any]:
        spec = catalog.get(module_id)
        if not spec:
            raise DeviceError(f"unknown module: {module_id}")
        return spec

    def place(self, module_id: str, bus: str | None = None, pin: str | None = None, addr: str | None = None) -> dict[str, Any]:
        """Place a module and attach it to a bus; validate address conflicts."""
        self._assert_power()
        spec = self.spec(module_id)
        bus = bus or spec.get("bus")
        if bus not in BUS_DEFAULTS:
            raise DeviceError(f"unsupported bus: {bus}")
        if bus != spec.get("bus"):
            raise DeviceError(f"{module_id} is a {spec.get('bus')} module, not {bus}")

        address = addr or spec.get("address", "")
        if bus == "i2c":
            for existing in self.modules:
                if existing["bus"] != "i2c":
                    continue
                if str(existing.get("address", "")).lower() == str(address).lower():
                    raise DeviceError(
                        f"I2C address conflict: {module_id} and {existing['module_id']} both {address}; "
                        "change address or use another bus"
                    )

        uid = self._next_uid()
        module = {
            "uid": uid,
            "module_id": module_id,
            "name": spec["name"],
            "bus": bus,
            "address": address,
            "voltage": spec.get("voltage", ""),
            "driver": spec.get("driver", ""),
            "pins": list(spec.get("pins", [])),
            "pin": pin,
            "protocol": spec.get("protocol", ""),
        }
        self.modules.append(module)

        bus_state = self.buses.setdefault(bus, {"bus": bus, "label": BUS_LABELS[bus], "pins": copy.deepcopy(BUS_DEFAULTS[bus]["pins"]), "devices": []})
        bus_state["devices"].append({"uid": uid, "module_id": module_id, "address": address, "pin": pin})
        if pin:
            for key in ("IN", "AO", "PWM", "DQ", "CS", "TX", "RX"):
                if key in bus_state["pins"] and bus in ("gpio", "analog", "pwm", "onewire"):
                    bus_state["pins"][key] = pin
        self._log(f"place {module_id} -> {uid} on {bus}" + (f" @ {address}" if address else ""))
        return module

    def connect(self, a: str, b: str, name: str | None = None) -> dict[str, Any]:
        """Manual connection between two node names (for debugging/probing)."""
        self._assert_power()
        net = {"name": name or f"NET{len(self.nets) + 1}", "nodes": [a, b]}
        self.nets.append(net)
        self._log(f"connect {a} <-> {b}")
        return net

    # ------------------------------------------------------------------
    # agent ask / plan
    # ------------------------------------------------------------------
    def ask(self, prompt: str) -> dict[str, Any]:
        if not prompt or not prompt.strip():
            raise DeviceError("prompt is empty")
        template_id = templates.detect(prompt)
        template = templates.get(template_id)
        if not template:
            raise DeviceError(f"no template for: {prompt}")
        self.reset()
        self._log(f"ask: {prompt}")
        self._log(f"intent: {template_id} ({template['title']})")

        for item in template["modules"]:
            self.place(
                item["id"],
                bus=item.get("bus"),
                pin=item.get("pin"),
                addr=item.get("addr"),
            )

        self.measurements = copy.deepcopy(template.get("measurements", {}))
        self.oled = list(template.get("oled", []))
        self._log(f"init: {len(template.get('init', []))} steps")
        self._log(f"oled: {' | '.join(self.oled)}")

        plan = {
            "template": template_id,
            "title": template["title"],
            "prompt": prompt,
            "modules": copy.deepcopy(self.modules),
            "buses": copy.deepcopy(self.buses),
            "nets": self._build_nets(template),
            "init": list(template.get("init", [])),
            "measurements": copy.deepcopy(self.measurements),
            "oled": list(self.oled),
            "warnings": list(template.get("warnings", [])),
        }
        self.last_plan = plan
        return plan

    def _build_nets(self, template: dict[str, Any]) -> list[dict[str, Any]]:
        nets: list[dict[str, Any]] = []
        for bus, state in self.buses.items():
            pins = state["pins"]
            if bus == "i2c":
                nets.append({"name": "I2C_SDA", "nodes": ["ESP32." + pins["SDA"]] + [f"{d['uid']}.SDA" for d in state["devices"]]})
                nets.append({"name": "I2C_SCL", "nodes": ["ESP32." + pins["SCL"]] + [f"{d['uid']}.SCL" for d in state["devices"]]})
            elif bus == "spi":
                nets.append({"name": "SPI_SCK", "nodes": ["ESP32." + pins["SCK"]] + [f"{d['uid']}.SCK" for d in state["devices"]]})
                nets.append({"name": "SPI_MOSI", "nodes": ["ESP32." + pins["MOSI"]] + [f"{d['uid']}.MOSI" for d in state["devices"]]})
                nets.append({"name": "SPI_MISO", "nodes": ["ESP32." + pins["MISO"]] + [f"{d['uid']}.MISO" for d in state["devices"]]})
                for d in state["devices"]:
                    nets.append({"name": f"CS_{d['uid']}", "nodes": [f"ESP32.{d.get('pin') or 'GPIO10'}", f"{d['uid']}.CS"]})
            elif bus == "uart":
                first = state["devices"][0]
                nets.append({"name": "UART_TX", "nodes": ["ESP32." + pins["TX"], f"{first['uid']}.RX"]})
                nets.append({"name": "UART_RX", "nodes": ["ESP32." + pins["RX"], f"{first['uid']}.TX"]})
            elif bus == "onewire":
                nets.append({"name": "1WIRE_DQ", "nodes": ["ESP32." + pins["DQ"]] + [f"{d['uid']}.DQ" for d in state["devices"]]})
            elif bus == "analog":
                for d in state["devices"]:
                    nets.append({"name": f"AO_{d['uid']}", "nodes": [f"ESP32.{pins['AO']}", f"{d['uid']}.AO"]})
            elif bus in ("pwm", "gpio"):
                for d in state["devices"]:
                    nets.append({"name": f"IO_{d['uid']}", "nodes": [f"ESP32.{d.get('pin') or pins.get('IN') or pins.get('PWM')}", f"{d['uid']}.IN"]})
        return nets

    # ------------------------------------------------------------------
    # runtime
    # ------------------------------------------------------------------
    def measure(self) -> dict[str, Any]:
        self._assert_power()
        return {
            "measurements": copy.deepcopy(self.measurements),
            "oled": list(self.oled),
            "power": self.power,
        }

    def set_power(self, on: bool) -> dict[str, Any]:
        self.power = bool(on)
        self._log(f"power {'on' if self.power else 'off'}")
        return {"power": self.power}

    def oled_write(self, lines: list[str] | str) -> dict[str, Any]:
        if isinstance(lines, str):
            lines = [lines]
        self.oled = [str(x)[:20] for x in lines][:3]
        self._log(f"oled: {' | '.join(self.oled)}")
        return {"oled": self.oled}

    def state(self) -> dict[str, Any]:
        return {
            "power": self.power,
            "modules": copy.deepcopy(self.modules),
            "buses": copy.deepcopy(self.buses),
            "nets": copy.deepcopy(self.nets),
            "measurements": copy.deepcopy(self.measurements),
            "oled": list(self.oled),
            "log": list(self.log),
            "last_plan": copy.deepcopy(self.last_plan),
        }

    def dump(self) -> str:
        return json.dumps(self.state(), ensure_ascii=False, indent=2)
