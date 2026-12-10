"""Automatic router for the JumperSmith V1 switch fabric.

The router answers one question: *given these components and these connections,
which column does each component sit on, which shared bus carries each net, and
which CH446Q switches close?*

Model
-----
* Each component occupies ``len(pins)`` breadboard columns; pin *i* sits on
  column ``start + i`` so a 4-pin breakout spans 4 columns.
* Rails (``5V``/``3V3``/``GND``) are hardwired copper and cost no switch.
* Every signal net needs one dedicated bus: two nets sharing a bus would short
  them together.  The fabric has 16 buses, so **at most 16 signal nets** can be
  live at once (page 1 of the hardware design).
* A net with *k* terminals closes *k* switches (star topology through the bus),
  which is the documented ``A -> bus -> B`` 2-switch / ~90 ohm path.

The router is deterministic: same circuit in, same columns and buses out.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Iterable

from .board import (
    MAX_BUSES,
    NODE_INDEX,
    RAILS,
    BoardError,
    Placement,
    bitmap,
    place_components,
    resolve_terminal,
    switch_address,
)

#: A two-switch path (terminal -> bus -> terminal), datasheet typical.
PATH_OHM = (90, 130)


class RouteError(RuntimeError):
    """Raised when a circuit cannot be routed; ``code`` is stable for tests."""

    def __init__(self, code: str, message: str, hints: list[str] | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.hints = list(hints or [])

    def to_dict(self) -> dict[str, Any]:
        return {"code": self.code, "message": str(self), "hints": self.hints}


def _is_node(value: str) -> bool:
    return value in NODE_INDEX or value in RAILS


def parse_terminal(value: Any) -> Any:
    """Normalise a terminal written as ``"ESP32.GPIO8"`` / ``"U1.SDA"`` / ``"5V"``."""
    if isinstance(value, str):
        if _is_node(value):
            return value
        if "." in value:
            owner, pin = value.split(".", 1)
            if owner.upper() == "ESP32":
                return ("ESP32", pin)
            return (owner, pin)
        return value
    return value


@dataclass
class RoutedNet:
    name: str
    nodes: list[str]
    bus: int | None = None
    hardwired: bool = False
    resistance_ohm: tuple[int, int] | None = None

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {"name": self.name, "nodes": list(self.nodes), "bus": self.bus, "hardwired": self.hardwired}
        if self.resistance_ohm:
            out["resistance_ohm"] = list(self.resistance_ohm)
        return out


@dataclass
class RouteResult:
    placement: Placement
    nets: list[RoutedNet] = field(default_factory=list)
    switches: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @property
    def stats(self) -> dict[str, Any]:
        signal = [n for n in self.nets if not n.hardwired]
        return {
            "components": len(self.placement.components),
            "nets": len(self.nets),
            "signal_nets": len(signal),
            "hardwired_nets": len(self.nets) - len(signal),
            "buses_used": len({n.bus for n in signal}),
            "buses_free": MAX_BUSES - len({n.bus for n in signal}),
            "switches": len(self.switches),
            "path_ohm": list(PATH_OHM),
        }

    def to_dict(self) -> dict[str, Any]:
        return {
            "placement": self.placement.to_dict(),
            "nets": [n.to_dict() for n in self.nets],
            "switches": list(self.switches),
            "bitmap": bitmap(self.switches),
            "stats": self.stats,
            "warnings": list(self.warnings),
        }


def _resolve(placement: Placement, terminal: Any) -> str:
    if isinstance(terminal, str):
        return resolve_terminal(terminal)
    if isinstance(terminal, (tuple, list)) and len(terminal) == 2:
        owner, pin = terminal
        if str(owner).upper() == "ESP32":
            return resolve_terminal(("ESP32", pin))
        component = placement.by_ref(str(owner))
        return component.node(str(pin))
    raise BoardError(f"unsupported terminal: {terminal!r}")


def _validate(net_nodes: dict[str, list[str]]) -> None:
    """Electrical sanity checks that must fail loudly, never silently."""
    for name, nodes in net_nodes.items():
        rails = {n for n in nodes if n in RAILS}
        if "5V" in rails and "3V3" in rails:
            raise RouteError(
                "E_RAIL_SHORT",
                f"net {name!r} ties 5V to 3V3",
                ["split it into two nets; a level shifter is required for a shared signal"],
            )
        if "GND" in rails and ("5V" in rails or "3V3" in rails):
            raise RouteError(
                "E_GROUND_SHORT",
                f"net {name!r} ties a supply rail to GND",
                ["check the wiring; a supply-to-ground net is a short"],
            )
        gpio = [n for n in nodes if n.startswith("G") and n[1:].isdigit()]
        if "5V" in rails and gpio:
            raise RouteError(
                "E_5V_ON_GPIO",
                f"net {name!r} puts 5V on GPIO {gpio[0]}",
                ["use a level shifter or drive the pin from 3V3 only"],
            )

    seen: dict[str, str] = {}
    for name, nodes in net_nodes.items():
        for node in nodes:
            if node in seen and seen[node] != name:
                raise RouteError(
                    "E_NODE_CONFLICT",
                    f"node {node} is used by both {seen[node]!r} and {name!r}",
                    ["a breadboard column carries one net; move one of the terminals"],
                )
            seen[node] = name


def route(
    components: Iterable[dict[str, Any]],
    connections: Iterable[dict[str, Any]],
    order: list[str] | None = None,
) -> RouteResult:
    """Route a circuit.

    ``components``: ``[{"ref": "U1", "module": "aht20", "pins": ["VCC", ...]}]``
    ``connections``: ``[{"name": "I2C_SDA", "terminals": ["ESP32.GPIO8", "U1.SDA", "U2.SDA"]}]``
    """
    try:
        placement = place_components(components, order=order)
    except BoardError as exc:
        raise RouteError("E_PLACEMENT", str(exc)) from exc

    net_nodes: dict[str, list[str]] = {}
    for connection in connections:
        name = str(connection.get("name") or f"NET{len(net_nodes) + 1}")
        terminals = connection.get("terminals") or []
        if not terminals:
            raise RouteError("E_EMPTY_NET", f"net {name!r} has no terminals")
        resolved: list[str] = []
        for terminal in terminals:
            try:
                node = _resolve(placement, parse_terminal(terminal))
            except BoardError as exc:
                raise RouteError("E_UNKNOWN_TERMINAL", f"net {name!r}: {exc}", [f"terminal was {terminal!r}"]) from exc
            if node not in resolved:
                resolved.append(node)
        net_nodes[name] = resolved

    _validate(net_nodes)

    warnings: list[str] = []
    # Any net that touches a rail is a power/ground net: the rails are continuous
    # copper, so it costs no switch and no bus.
    signal_nets = [(name, nodes) for name, nodes in net_nodes.items() if not (set(nodes) & set(RAILS))]
    if len(signal_nets) > MAX_BUSES:
        raise RouteError(
            "E_BUS_CAPACITY",
            f"{len(signal_nets)} signal nets need {len(signal_nets)} buses, but the fabric has {MAX_BUSES}",
            [
                "merge nets that share the same signal",
                "move slow signals to free GPIO pins instead of the switch fabric",
            ],
        )

    for name, nodes in net_nodes.items():
        if len(nodes) == 1:
            warnings.append(f"net {name!r} has a single terminal (dangling)")

    nets: list[RoutedNet] = []
    switches: list[dict[str, Any]] = []
    bus = 0
    for name, nodes in sorted(net_nodes.items(), key=lambda item: (-len(item[1]), item[0])):
        if set(nodes) & set(RAILS):
            nets.append(RoutedNet(name=name, nodes=nodes, hardwired=True))
            continue
        bus += 1
        nets.append(RoutedNet(name=name, nodes=nodes, bus=bus, resistance_ohm=PATH_OHM))
        for node in nodes:
            switches.append(switch_address(node, bus))

    nets.sort(key=lambda n: (n.bus is None, n.bus or 0, n.name))
    if len(signal_nets) >= MAX_BUSES - 2:
        warnings.append(f"{len(signal_nets)} of {MAX_BUSES} buses used; little headroom left")
    if any(len(n.nodes) > 8 for n in nets):
        warnings.append("a net has more than 8 terminals; check the star topology and total current")

    return RouteResult(placement=placement, nets=nets, switches=switches, warnings=warnings)


def route_plan(plan: dict[str, Any]) -> dict[str, Any]:
    """Route an agent plan (``Device.ask`` output) and return the route dict."""
    components = [
        {"ref": m["uid"], "module": m["module_id"], "pins": list(m.get("pins", [])), "kind": m.get("category", "")}
        for m in plan.get("modules", [])
    ]
    connections = [{"name": net["name"], "terminals": list(net["nodes"])} for net in plan.get("nets", [])]
    result = route(components, connections)
    return result.to_dict()
