"""JumperSmith agent CLI.

Examples:
    python -m agent list
    python -m agent spec aht20
    python -m agent ask "读取温湿度并显示到 OLED"
    python -m agent serve --port 8125
    python -m agent mcp
    python -m agent --url http://127.0.0.1:8125 ask "RFID 刷卡开锁"
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from typing import Any

from . import catalog
from .device import Device, DeviceError


# ----------------------------------------------------------------------
# HTTP client (for --url)
# ----------------------------------------------------------------------
def _request(url: str, method: str = "GET", payload: dict[str, Any] | None = None) -> Any:
    data = None
    headers = {"Accept": "application/json"}
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise DeviceError(f"HTTP {exc.code}: {body}") from exc
    except urllib.error.URLError as exc:
        raise DeviceError(f"cannot reach {url}: {exc}") from exc


def _join(base: str, path: str) -> str:
    return base.rstrip("/") + path


# ----------------------------------------------------------------------
# formatting
# ----------------------------------------------------------------------
def print_modules(modules: list[dict[str, Any]]) -> None:
    if not modules:
        print("no modules")
        return
    print(f"{'ID':<16}{'NAME':<26}{'BUS':<9}{'ADDRESS':<18}VOLTAGE")
    print("-" * 92)
    for m in modules:
        print(f"{m['id']:<16}{m['name']:<26}{m['bus']:<9}{str(m.get('address','')):<18}{m.get('voltage','')}")


def print_spec(module: dict[str, Any]) -> None:
    print(f"{module['name']}  ({module['id']})")
    print("-" * 72)
    for key in ("category", "bus", "address", "voltage", "pins", "protocol", "driver", "datasheet", "notes"):
        value = module.get(key)
        if isinstance(value, list):
            value = ", ".join(value)
        print(f"{key:<10} {value}")


def print_plan(plan: dict[str, Any]) -> None:
    print()
    print(f"JumperSmith · {plan.get('title','')}")
    print(f"prompt: {plan.get('prompt','')}")
    recognition = plan.get("recognition") or {}
    if recognition:
        print(f"intent: {recognition.get('template') or 'custom'}  confidence {recognition.get('confidence', 0):.2f}")
    print("-" * 72)
    print("MODULES")
    for m in plan.get("modules", []):
        addr = f" @ {m['address']}" if m.get("address") else ""
        pin = f" pin={m['pin']}" if m.get("pin") else ""
        print(f"  {m['uid']:<4} {m['name']:<22} {m['bus']:<8}{addr}{pin}")
    print("\nBUSES")
    for bus, state in plan.get("buses", {}).items():
        pins = ", ".join(f"{k}={v}" for k, v in state.get("pins", {}).items())
        devs = ", ".join(d["uid"] for d in state.get("devices", []))
        print(f"  {state.get('label', bus):<8} {pins}  devices=[{devs}]")
    print("\nNETS")
    for net in plan.get("nets", []):
        print(f"  {net['name']:<14} {' <-> '.join(net['nodes'])}")

    route = plan.get("route") or {}
    stats = route.get("stats") or {}
    if stats:
        placement = route.get("placement", {}).get("components", [])
        print("\nROUTE")
        columns = "  ".join(f"{c['ref']}={c['start']}-{c['end']}/{c['half']}" for c in placement)
        print(f"  placement  {columns}")
        buses_used = stats.get("buses_used", 0)
        print(f"  buses      {buses_used} used, {stats.get('buses_free', 0)} free")
        print(f"  switches   {stats.get('switches', 0)} closed (~{stats.get('path_ohm', [90, 130])[0]}Ω per 2-switch path)")
        for net in route.get("nets", []):
            if net.get("hardwired"):
                continue
            print(f"  bus {net['bus']:<3} {net['name']:<10} {' <-> '.join(net['nodes'])}")
        for switch in route.get("switches", [])[:6]:
            print(f"  SW CH{switch['chip']} Y{switch['y']} X{switch['bus']}  node {switch['node']}")
        if len(route.get("switches", [])) > 6:
            print(f"  ... {len(route['switches']) - 6} more switches")
    print("\nINIT")
    for step in plan.get("init", []):
        print(f"  - {step}")
    print("\nMEASUREMENTS")
    for key, val in plan.get("measurements", {}).items():
        print(f"  {key:<16} {val.get('value')} {val.get('unit','')}  ({val.get('module','')})")
    print("\nOLED")
    for line in plan.get("oled", []):
        print(f"  | {line}")
    warnings = plan.get("warnings") or []
    if warnings:
        print("\nWARNINGS")
        for w in warnings:
            print(f"  ! {w}")
    print()


def print_state(state: dict[str, Any]) -> None:
    print(json.dumps(state, ensure_ascii=False, indent=2))


# ----------------------------------------------------------------------
# command handlers
# ----------------------------------------------------------------------
def cmd_list(args: argparse.Namespace) -> int:
    if args.url:
        data = _request(_join(args.url, "/api/modules" + (f"?bus={args.bus}" if args.bus else "")))
        print_modules(data["modules"])
    else:
        print_modules([m for m in catalog.modules() if not args.bus or m["bus"] == args.bus])
    return 0


def cmd_spec(args: argparse.Namespace) -> int:
    if args.url:
        module = _request(_join(args.url, f"/api/modules/{args.module_id}"))["module"]
    else:
        module = catalog.get(args.module_id)
        if not module:
            raise DeviceError(f"unknown module: {args.module_id}")
    print_spec(module)
    return 0


def cmd_templates(args: argparse.Namespace) -> int:
    from . import templates
    for t in templates.list_templates():
        print(f"{t['id']:<18} {t['title']:<20} modules={','.join(m['id'] for m in t['modules'])}")
    return 0


def cmd_ask(args: argparse.Namespace) -> int:
    prompt = " ".join(args.prompt).strip()
    if args.url:
        plan = _request(_join(args.url, "/api/ask"), "POST", {"prompt": prompt})["plan"]
    else:
        plan = Device().ask(prompt)
    if args.json:
        print(json.dumps(plan, ensure_ascii=False, indent=2))
    else:
        print_plan(plan)
    return 0


def cmd_state(args: argparse.Namespace) -> int:
    if args.url:
        state = _request(_join(args.url, "/api/state"))["state"]
    else:
        state = Device().state()
    print_state(state)
    return 0


def cmd_measure(args: argparse.Namespace) -> int:
    if args.url:
        data = _request(_join(args.url, "/api/measure"), "POST", {})
    else:
        data = Device().measure()
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0


def cmd_power(args: argparse.Namespace) -> int:
    if args.url:
        data = _request(_join(args.url, "/api/power"), "POST", {"on": args.on == "on"})
    else:
        data = Device().set_power(args.on == "on")
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0


def cmd_place(args: argparse.Namespace) -> int:
    if args.url:
        data = _request(_join(args.url, "/api/place"), "POST", {"module": args.module, "bus": args.bus, "pin": args.pin})
    else:
        device = Device()
        data = device.place(args.module, bus=args.bus, pin=args.pin)
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0


def cmd_connect(args: argparse.Namespace) -> int:
    if args.url:
        data = _request(_join(args.url, "/api/connect"), "POST", {"a": args.a, "b": args.b})
    else:
        data = Device().connect(args.a, args.b)
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0


def cmd_oled(args: argparse.Namespace) -> int:
    lines = [s.strip() for s in args.lines.split("|") if s.strip()]
    if args.url:
        data = _request(_join(args.url, "/api/oled"), "POST", {"lines": lines})
    else:
        data = Device().oled_write(lines)
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0


def cmd_reset(args: argparse.Namespace) -> int:
    if args.url:
        data = _request(_join(args.url, "/api/reset"), "POST", {})
    else:
        device = Device()
        device.reset()
        data = device.state()
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0


def cmd_recognize(args: argparse.Namespace) -> int:
    from . import recognize

    prompt = " ".join(args.prompt).strip()
    result = recognize.recognize(prompt).to_dict()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["supported"] else 3


def cmd_route(args: argparse.Namespace) -> int:
    prompt = " ".join(args.prompt).strip()
    if args.url:
        data = _request(_join(args.url, "/api/route"), "POST", {"prompt": prompt})
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return 0
    plan = Device().ask(prompt)
    print(json.dumps(plan.get("route"), ensure_ascii=False, indent=2))
    return 0


def cmd_serve(args: argparse.Namespace) -> int:
    from .server import run
    run(host=args.host, port=args.port)
    return 0


def cmd_mcp(args: argparse.Namespace) -> int:
    from .mcp_server import main
    main()
    return 0


# ----------------------------------------------------------------------
# parser
# ----------------------------------------------------------------------
def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="agent", description="JumperSmith V1 agent CLI")
    p.add_argument("--url", help="operate a running device server, e.g. http://127.0.0.1:8125")
    sub = p.add_subparsers(dest="cmd", required=True)

    q = sub.add_parser("list", help="list modules")
    q.add_argument("--bus", choices=["i2c", "spi", "uart", "onewire", "analog", "pwm", "gpio"])
    q.set_defaults(func=cmd_list)

    q = sub.add_parser("spec", help="show module protocol/datasheet")
    q.add_argument("module_id")
    q.set_defaults(func=cmd_spec)

    q = sub.add_parser("templates", help="list agent circuit templates")
    q.set_defaults(func=cmd_templates)

    q = sub.add_parser("ask", help="natural language -> module plan/route/measure")
    q.add_argument("prompt", nargs="+")
    q.add_argument("--json", action="store_true")
    q.set_defaults(func=cmd_ask)

    q = sub.add_parser("recognize", help="only run intent recognition (modules/confidence/refusal)")
    q.add_argument("prompt", nargs="+")
    q.set_defaults(func=cmd_recognize)

    q = sub.add_parser("route", help="auto-route a prompt and print the switch bitmap")
    q.add_argument("prompt", nargs="+")
    q.set_defaults(func=cmd_route)

    q = sub.add_parser("state", help="dump device state")
    q.set_defaults(func=cmd_state)

    q = sub.add_parser("measure", help="read measurements")
    q.set_defaults(func=cmd_measure)

    q = sub.add_parser("power", help="power on/off")
    q.add_argument("on", choices=["on", "off"])
    q.set_defaults(func=cmd_power)

    q = sub.add_parser("place", help="place a module")
    q.add_argument("module")
    q.add_argument("--bus")
    q.add_argument("--pin")
    q.set_defaults(func=cmd_place)

    q = sub.add_parser("connect", help="manual net between two nodes")
    q.add_argument("a")
    q.add_argument("b")
    q.set_defaults(func=cmd_connect)

    q = sub.add_parser("oled", help="write OLED lines separated by |")
    q.add_argument("lines")
    q.set_defaults(func=cmd_oled)

    q = sub.add_parser("reset", help="reset device")
    q.set_defaults(func=cmd_reset)

    q = sub.add_parser("serve", help="run HTTP API for agents/WebUI")
    q.add_argument("--host", default="127.0.0.1")
    q.add_argument("--port", type=int, default=8125)
    q.set_defaults(func=cmd_serve)

    q = sub.add_parser("mcp", help="run MCP stdio server")
    q.set_defaults(func=cmd_mcp)

    return p


def main(argv: list[str] | None = None) -> int:
    # Windows PowerShell/cmd may default to GBK; avoid UnicodeEncodeError on arrows/Chinese.
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:  # noqa: BLE001
            pass
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        return args.func(args)
    except DeviceError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
