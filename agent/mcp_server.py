"""Minimal MCP (Model Context Protocol) stdio server for JumperSmith.

Run:
    python -m agent mcp

Then point an MCP client (Claude Desktop / Cursor / etc.) at:
{
  "mcpServers": {
    "jumpersmith": {
      "command": "python",
      "args": ["-m", "agent", "mcp"],
      "cwd": "E:/JumperSmith"
    }
  }
}

The server exposes tools: list_modules, get_module_spec, list_templates, ask,
get_state, set_power, place_module, connect, measure, oled_write, reset.
"""
from __future__ import annotations

import json
import sys
from typing import Any

from . import catalog, templates
from .device import Device, DeviceError

DEVICE = Device()


def _text(payload: Any) -> list[dict[str, str]]:
    if isinstance(payload, str):
        text = payload
    else:
        text = json.dumps(payload, ensure_ascii=False, indent=2)
    return [{"type": "text", "text": text}]


def _tool_result(payload: Any, is_error: bool = False) -> dict[str, Any]:
    return {"content": _text(payload), "isError": is_error}


TOOLS: list[dict[str, Any]] = [
    {
        "name": "list_modules",
        "description": "List JumperSmith modules, optionally filtered by bus (i2c/spi/uart/onewire/analog/pwm/gpio).",
        "inputSchema": {
            "type": "object",
            "properties": {"bus": {"type": "string", "enum": ["i2c", "spi", "uart", "onewire", "analog", "pwm", "gpio"]}},
            "additionalProperties": False,
        },
    },
    {
        "name": "get_module_spec",
        "description": "Get bus/address/voltage/protocol/datasheet for a module id (e.g. aht20, vl53l0x, ssd1306).",
        "inputSchema": {
            "type": "object",
            "properties": {"module_id": {"type": "string"}},
            "required": ["module_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "list_templates",
        "description": "List built-in agent circuit templates (weather_oled, distance_alarm, rfid_relay, ...).",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "ask",
        "description": "Natural language -> recognised modules, physical auto-route (columns, buses, CH446Q switches), init sequence, measurements, OLED. Refuses clearly when the prompt is not supported.",
        "inputSchema": {
            "type": "object",
            "properties": {"prompt": {"type": "string"}},
            "required": ["prompt"],
            "additionalProperties": False,
        },
    },
    {
        "name": "recognize",
        "description": "Only run intent recognition: which modules a prompt implies, confidence, warnings, or an explicit refusal with suggestions.",
        "inputSchema": {
            "type": "object",
            "properties": {"prompt": {"type": "string"}},
            "required": ["prompt"],
            "additionalProperties": False,
        },
    },
    {
        "name": "route",
        "description": "Auto-route a prompt: component columns, bus assignment, CH446Q switch bitmap and electrical warnings.",
        "inputSchema": {
            "type": "object",
            "properties": {"prompt": {"type": "string"}},
            "required": ["prompt"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_state",
        "description": "Return current virtual device state (modules, buses, nets, measurements, OLED, log).",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "set_power",
        "description": "Turn virtual device power on/off.",
        "inputSchema": {
            "type": "object",
            "properties": {"on": {"type": "boolean"}},
            "required": ["on"],
            "additionalProperties": False,
        },
    },
    {
        "name": "place_module",
        "description": "Place a module on a bus and validate voltage/address conflicts.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "module_id": {"type": "string"},
                "bus": {"type": "string"},
                "pin": {"type": "string"},
            },
            "required": ["module_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "connect",
        "description": "Create a manual net between two node names (debug/probe).",
        "inputSchema": {
            "type": "object",
            "properties": {"a": {"type": "string"}, "b": {"type": "string"}},
            "required": ["a", "b"],
            "additionalProperties": False,
        },
    },
    {
        "name": "measure",
        "description": "Read simulated sensor measurements and OLED content.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "oled_write",
        "description": "Write up to 3 lines to the virtual OLED.",
        "inputSchema": {
            "type": "object",
            "properties": {"lines": {"type": "array", "items": {"type": "string"}}},
            "required": ["lines"],
            "additionalProperties": False,
        },
    },
    {
        "name": "reset",
        "description": "Reset the virtual device (power on, modules/nets/measurements cleared).",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
]


def _dispatch(name: str, args: dict[str, Any]) -> Any:
    if name == "list_modules":
        bus = args.get("bus")
        mods = catalog.by_bus(bus) if bus else catalog.modules()
        return {"modules": mods, "count": len(mods)}
    if name == "get_module_spec":
        module = catalog.get(str(args.get("module_id", "")))
        if not module:
            raise DeviceError(f"unknown module: {args.get('module_id')}")
        return {"module": module}
    if name == "list_templates":
        return {"templates": [
            {"id": t["id"], "title": t["title"], "modules": [m["id"] for m in t["modules"]]}
            for t in templates.list_templates()
        ]}
    if name == "ask":
        return {"plan": DEVICE.ask(str(args.get("prompt", ""))), "state": DEVICE.state()}
    if name == "recognize":
        from . import recognize as recognizer

        return recognizer.recognize(str(args.get("prompt", ""))).to_dict()
    if name == "route":
        plan = DEVICE.ask(str(args.get("prompt", "")))
        return {"route": plan.get("route"), "nets": plan.get("nets")}
    if name == "get_state":
        return {"state": DEVICE.state()}
    if name == "set_power":
        return DEVICE.set_power(bool(args.get("on", True)))
    if name == "place_module":
        return {"module": DEVICE.place(str(args.get("module_id", "")), bus=args.get("bus"), pin=args.get("pin"))}
    if name == "connect":
        return {"net": DEVICE.connect(str(args.get("a", "")), str(args.get("b", "")))}
    if name == "measure":
        return DEVICE.measure()
    if name == "oled_write":
        lines = args.get("lines", [])
        if isinstance(lines, str):
            lines = [lines]
        return DEVICE.oled_write(list(lines))
    if name == "reset":
        DEVICE.reset()
        return {"state": DEVICE.state()}
    raise DeviceError(f"unknown tool: {name}")


def _handle(req: dict[str, Any]) -> dict[str, Any] | None:
    method = req.get("method")
    req_id = req.get("id")
    if req_id is None and method and method.startswith("notifications/"):
        return None
    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": "2024-11-05",
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "jumpersmith", "version": "0.1"},
            },
        }
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}
    if method == "tools/call":
        params = req.get("params") or {}
        name = params.get("name", "")
        arguments = params.get("arguments") or {}
        try:
            result = _dispatch(name, arguments)
            return {"jsonrpc": "2.0", "id": req_id, "result": _tool_result(result)}
        except DeviceError as exc:
            return {"jsonrpc": "2.0", "id": req_id, "result": _tool_result(f"error: {exc}", is_error=True)}
        except Exception as exc:  # noqa: BLE001
            return {"jsonrpc": "2.0", "id": req_id, "result": _tool_result(f"error: {type(exc).__name__}: {exc}", is_error=True)}
    if method == "ping":
        return {"jsonrpc": "2.0", "id": req_id, "result": {}}
    return {
        "jsonrpc": "2.0",
        "id": req_id,
        "error": {"code": -32601, "message": f"method not found: {method}"},
    }


def main() -> int:
    print("jumpersmith MCP server on stdio", file=sys.stderr)
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError as exc:
            print(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": f"parse error: {exc}"}}, ensure_ascii=False), flush=True)
            continue
        response = _handle(req)
        if response is not None:
            print(json.dumps(response, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
