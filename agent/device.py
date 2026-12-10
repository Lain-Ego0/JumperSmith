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

from . import catalog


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
        """Recognise a prompt, place the modules, route the board, return a plan.

        Refuses loudly (``DeviceError``) when the prompt cannot be mapped to a
        circuit; the previous behaviour of silently returning AHT20+OLED is gone.
        """
        from . import recognize, router

        if not prompt or not prompt.strip():
            raise DeviceError("prompt is empty")

        try:
            rec = recognize.recognize(prompt)
        except recognize.RecognitionError as exc:
            raise DeviceError(f"{exc}；建议：{'；'.join(exc.suggestions)}") from exc

        if not rec.supported:
            hints = "；".join(rec.suggestions) if rec.suggestions else "换个说法再试"
            raise DeviceError(f"没有识别出电路：{rec.unsupported_reason}。建议：{hints}")

        self.reset()
        self._log(f"ask: {prompt}")
        self._log(f"recognized: {rec.template} (confidence {rec.confidence:.2f})")

        for item in rec.modules:
            self.place(item.module_id, bus=item.bus, pin=item.pin)

        for signal, pin in rec.bus_pins.items():
            bus = signal.split("_")[0]
            key = {
                "i2c_sda": "SDA",
                "i2c_scl": "SCL",
                "spi_sck": "SCK",
                "spi_mosi": "MOSI",
                "spi_miso": "MISO",
                "uart_tx": "TX",
                "uart_rx": "RX",
                "onewire": "DQ",
            }.get(signal)
            if key and bus in self.buses:
                self.buses[bus]["pins"][key] = pin

        nets = [{"name": net["name"], "nodes": list(net["terminals"])} for net in rec.connections]
        self.nets = nets
        self.measurements = self._measurements(rec)
        self.oled = self._oled(rec)

        plan: dict[str, Any] = {
            "template": rec.template,
            "title": rec.title,
            "prompt": prompt,
            "modules": copy.deepcopy(self.modules),
            "buses": copy.deepcopy(self.buses),
            "nets": nets,
            "init": self._init_steps(rec),
            "measurements": copy.deepcopy(self.measurements),
            "oled": list(self.oled),
            "warnings": list(rec.warnings),
            "recognition": rec.to_dict(),
        }

        components = [
            {"ref": m["uid"], "module": m["module_id"], "pins": list(m.get("pins", []))}
            for m in self.modules
        ]
        try:
            result = router.route(components, rec.connections)
        except router.RouteError as exc:
            raise DeviceError(f"无法自动布线（{exc.code}）：{exc}；建议：{'；'.join(exc.hints) or '简化电路'}") from exc

        plan["route"] = result.to_dict()
        plan["switches"] = result.switches
        plan["warnings"].extend(result.warnings)
        self._log(f"routed: {result.stats['signal_nets']} nets, {result.stats['switches']} switches")
        self.last_plan = plan
        return plan

    # -- generated plan sections ---------------------------------------
    def _measurements(self, rec: Any) -> dict[str, Any]:
        from .recognize import SENSE_SAMPLES

        out: dict[str, Any] = {}
        for item in rec.modules:
            spec = self.spec(item.module_id)
            for sense in spec.get("senses", []):
                value, unit = SENSE_SAMPLES.get(sense, ("—", ""))
                key = sense
                suffix = 2
                while key in out:
                    key = f"{sense}_{suffix}"
                    suffix += 1
                out[key] = {"value": value, "unit": unit, "module": item.module_id}
        return out

    def _oled(self, rec: Any) -> list[str]:
        has_display = any(
            "display" in (self.spec(item.module_id).get("actuates") or []) for item in rec.modules
        )
        if not has_display:
            return []
        lines: list[str] = []
        labels = {
            "temperature": "TEMP",
            "humidity": "HUM",
            "pressure": "PRESS",
            "distance": "DIST",
            "light": "LIGHT",
            "soil_moisture": "SOIL",
            "voltage": "VOLT",
            "current": "CURR",
            "dust": "PM2.5",
            "color": "COLOR",
            "accelerometer": "ACCEL",
        }
        for item in rec.modules:
            spec = self.spec(item.module_id)
            for sense in (spec.get("senses") or [])[:2]:
                sample = self.measurements.get(sense)
                if not sample:
                    continue
                label = labels.get(sense, sense.upper()[:5])
                lines.append(f"{label} {sample['value']} {sample['unit']}".strip())
            if lines:
                break
        if lines:
            lines.append("JumperSmith V1")
        return lines[:3]

    def _init_steps(self, rec: Any) -> list[str]:
        steps: list[str] = []
        i2c_modules = [m for m in rec.modules if m.bus == "i2c"]
        if i2c_modules:
            addresses = []
            for item in i2c_modules:
                spec = self.spec(item.module_id)
                addresses.append(str(spec.get("address", "")).split("/")[0].strip())
            steps.append(f"i2c.scan() -> [{', '.join(addresses)}]")
        for item in rec.modules:
            spec = self.spec(item.module_id)
            driver = spec.get("driver") or spec["id"]
            protocol = spec.get("protocol", "")
            steps.append(f"{driver}.init()  # {protocol}")
        return steps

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
