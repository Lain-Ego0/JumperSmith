"""HTTP API for JumperSmith agent/CLI/WebUI bridge.

Run:
    python -m agent serve --port 8125

Endpoints:
    GET  /api/health
    GET  /api/modules?bus=i2c
    GET  /api/modules/<id>
    GET  /api/state
    POST /api/ask        {"prompt": "..."}
    POST /api/power      {"on": true}
    POST /api/place      {"module": "aht20", "bus": "i2c"}
    POST /api/connect    {"a": "col1", "b": "col2"}
    POST /api/measure
    POST /api/oled       {"lines": ["TEMP 24.6", "HUM 52%"]}
    POST /api/reset
"""
from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlparse

from . import catalog
from .device import Device, DeviceError


class Api:
    def __init__(self) -> None:
        self.device = Device()
        self.lock = threading.Lock()

    def get_modules(self, bus: str | None = None) -> dict[str, Any]:
        modules = catalog.by_bus(bus) if bus else catalog.modules()
        return {"modules": modules, "count": len(modules)}

    def get_module(self, module_id: str) -> dict[str, Any]:
        module = catalog.get(module_id)
        if not module:
            raise DeviceError(f"unknown module: {module_id}")
        return {"module": module}


API = Api()


class Handler(BaseHTTPRequestHandler):
    server_version = "JumperSmithAgent/0.1"

    def log_message(self, fmt: str, *args: Any) -> None:
        # keep the console clean; set JSMITH_HTTP_LOG=1 to see requests
        import os
        if os.environ.get("JSMITH_HTTP_LOG"):
            super().log_message(fmt, *args)

    def _send(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError as exc:
            raise DeviceError(f"invalid JSON: {exc}") from exc
        if not isinstance(data, dict):
            raise DeviceError("JSON body must be an object")
        return data

    def do_OPTIONS(self) -> None:  # noqa: N802
        self._send(200, {"ok": True})

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        query = parse_qs(parsed.query)
        try:
            if path == "/api/health":
                self._send(200, {"ok": True, "service": "jumpersmith-agent", "version": "0.1"})
            elif path == "/api/modules":
                bus = (query.get("bus") or [None])[0]
                self._send(200, API.get_modules(bus))
            elif path.startswith("/api/modules/"):
                module_id = path.split("/api/modules/", 1)[1]
                self._send(200, API.get_module(module_id))
            elif path == "/api/state":
                with API.lock:
                    self._send(200, {"state": API.device.state()})
            elif path == "/api/recognize":
                from . import recognize as recognizer

                prompt = (query.get("q") or [""])[0]
                self._send(200, recognizer.recognize(prompt).to_dict())
            else:
                self._send(404, {"error": "not found", "path": path})
        except DeviceError as exc:
            self._send(400, {"error": str(exc)})
        except Exception as exc:  # noqa: BLE001
            self._send(500, {"error": f"{type(exc).__name__}: {exc}"})

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path.rstrip("/") or "/"
        try:
            data = self._read_json()
            with API.lock:
                device = API.device
                if path == "/api/ask":
                    prompt = str(data.get("prompt", "")).strip()
                    plan = device.ask(prompt)
                    self._send(200, {"ok": True, "plan": plan, "state": device.state()})
                elif path == "/api/recognize":
                    from . import recognize as recognizer

                    result = recognizer.recognize(str(data.get("prompt", "")))
                    self._send(200, result.to_dict())
                elif path == "/api/route":
                    plan = device.ask(str(data.get("prompt", "")))
                    self._send(200, {"ok": True, "route": plan.get("route"), "nets": plan.get("nets")})
                elif path == "/api/power":
                    self._send(200, {"ok": True, **device.set_power(bool(data.get("on", True)))})
                elif path == "/api/place":
                    module = device.place(str(data.get("module", "")), bus=data.get("bus"), pin=data.get("pin"))
                    self._send(200, {"ok": True, "module": module, "state": device.state()})
                elif path == "/api/connect":
                    net = device.connect(str(data.get("a", "")), str(data.get("b", "")))
                    self._send(200, {"ok": True, "net": net, "state": device.state()})
                elif path == "/api/measure":
                    self._send(200, {"ok": True, **device.measure()})
                elif path == "/api/oled":
                    lines = data.get("lines", [])
                    if isinstance(lines, str):
                        lines = [lines]
                    self._send(200, {"ok": True, **device.oled_write(list(lines))})
                elif path == "/api/reset":
                    device.reset()
                    self._send(200, {"ok": True, "state": device.state()})
                else:
                    self._send(404, {"error": "not found", "path": path})
        except DeviceError as exc:
            self._send(400, {"error": str(exc)})
        except Exception as exc:  # noqa: BLE001
            self._send(500, {"error": f"{type(exc).__name__}: {exc}"})


def run(host: str = "127.0.0.1", port: int = 8125) -> None:
    server = ThreadingHTTPServer((host, port), Handler)
    print(f"JumperSmith agent API: http://{host}:{port}")
    print("  GET  /api/state | /api/modules | /api/modules/<id>")
    print("  POST /api/ask  | /api/measure | /api/oled | /api/reset")
    print("Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nbye")
    finally:
        server.server_close()


if __name__ == "__main__":
    run()
