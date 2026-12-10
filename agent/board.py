"""Physical model of the JumperSmith V1 breadboard and its CH446Q switch fabric.

The model is deliberately small but electrically meaningful:

* 60 breadboard columns (30 per half) -> nodes ``C1``..``C60``.
* Global rails: ``5V``, ``3V3``, ``GND`` (hardwired copper, no switch needed).
* 8 ESP32 GPIO pins broken out to the board: ``G4``..``G11``.
* 4 measurement/excitation nodes: ``M0``..``M3``.
* 16 shared analogue buses (the CH446Q ``X`` lines).
* 10 CH446Q chips, 8 ``Y`` lines each -> 80 switchable nodes.

A switch is therefore ``(chip, y, bus)`` and is addressed through the node it
connects: ``node -> (chip, y)``.  Closing ``(node, bus)`` ties that node to the
shared bus; two nodes on the same bus are connected (~45-65 ohm per switch,
~90 ohm for a two-switch A->bus->B path).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Iterable

COLUMNS_PER_HALF = 30
HALVES = ("upper", "lower")
MAX_BUSES = 16
RAILS = ("5V", "3V3", "GND")

#: ESP32 GPIO number -> board node.  Chosen so the documented SPI/I2C defaults
#: (GPIO8/9 for I2C, GPIO11/12/13 for SPI) exist on the board.
GPIO_NODE = {
    "GPIO4": "G4",
    "GPIO5": "G5",
    "GPIO6": "G6",
    "GPIO7": "G7",
    "GPIO8": "G8",
    "GPIO9": "G9",
    "GPIO10": "G10",
    "GPIO11": "G11",
}
NODE_GPIO = {v: k for k, v in GPIO_NODE.items()}

MEASUREMENT_NODES = ("M0", "M1", "M2", "M3")

#: Switchable nodes in CH446Q order (10 chips x 8 Y lines = 80 slots).
NODE_ORDER: list[str] = (
    [f"C{i}" for i in range(1, 60 + 1)]
    + list(RAILS)
    + list(GPIO_NODE.values())
    + list(MEASUREMENT_NODES)
)
NODE_INDEX: dict[str, int] = {node: i for i, node in enumerate(NODE_ORDER, start=1)}
CHIP_COUNT = 10
Y_PER_CHIP = 8


class BoardError(RuntimeError):
    """Raised when a circuit cannot be placed or the model is misused."""


def column_node(col: int, half: str = "upper") -> str:
    """Return the node name for a breadboard column, e.g. ``(12, 'lower') -> C42``."""
    if half not in HALVES:
        raise BoardError(f"unknown half: {half!r} (expected one of {HALVES})")
    if not 1 <= col <= COLUMNS_PER_HALF:
        raise BoardError(f"column {col} outside 1..{COLUMNS_PER_HALF}")
    return f"C{col}" if half == "upper" else f"C{col + COLUMNS_PER_HALF}"


def node_switch_address(node: str) -> tuple[int, int]:
    """Map a node to its (chip, y) coordinates in the CH446Q fabric."""
    index = NODE_INDEX.get(node)
    if index is None:
        raise BoardError(f"unknown node: {node}")
    zero = index - 1
    return zero // Y_PER_CHIP, zero % Y_PER_CHIP


def is_rail(node: str) -> bool:
    return node in RAILS


def resolve_terminal(terminal: Any) -> str:
    """Resolve a circuit terminal into a board node.

    Accepted forms::

        "5V" / "GND" / "3V3"          -> rail node
        ("ESP32", "GPIO8")            -> "G8"
        ("RAIL", "5V")                -> "5V"
        "G8"                          -> already a node
    """
    if isinstance(terminal, str):
        if terminal in NODE_INDEX:
            return terminal
        if terminal in RAILS:
            return terminal
        raise BoardError(f"unknown node: {terminal!r}")
    if isinstance(terminal, (tuple, list)) and len(terminal) == 2:
        owner, pin = terminal
        if owner == "RAIL":
            if pin not in RAILS:
                raise BoardError(f"unknown rail: {pin!r}")
            return pin
        if owner == "ESP32":
            node = GPIO_NODE.get(str(pin))
            if not node:
                raise BoardError(f"ESP32 pin {pin!r} is not broken out on the board")
            return node
        raise BoardError(f"cannot resolve terminal ({owner!r}, {pin!r}) without placement")
    raise BoardError(f"unsupported terminal: {terminal!r}")


@dataclass
class PlacedComponent:
    """A component placed across breadboard columns."""

    ref: str
    module: str
    pins: list[str]
    start: int
    half: str = "upper"
    kind: str = ""

    @property
    def width(self) -> int:
        return len(self.pins)

    @property
    def end(self) -> int:
        return self.start + self.width - 1

    def columns(self) -> dict[str, str]:
        """Pin name -> column node."""
        return {pin: column_node(self.start + i, self.half) for i, pin in enumerate(self.pins)}

    def node(self, pin: str) -> str:
        columns = self.columns()
        if pin not in columns:
            raise BoardError(f"{self.ref} ({self.module}) has no pin {pin!r}; pins={self.pins}")
        return columns[pin]

    def to_dict(self) -> dict[str, Any]:
        return {
            "ref": self.ref,
            "module": self.module,
            "half": self.half,
            "start": self.start,
            "end": self.end,
            "pins": list(self.pins),
            "nodes": self.columns(),
        }


@dataclass
class Placement:
    """Auto-placement result."""

    components: list[PlacedComponent] = field(default_factory=list)

    def by_ref(self, ref: str) -> PlacedComponent:
        for component in self.components:
            if component.ref == ref:
                return component
        raise BoardError(f"unknown component ref: {ref}")

    def to_dict(self) -> dict[str, Any]:
        return {"components": [c.to_dict() for c in self.components]}


def place_components(
    components: Iterable[dict[str, Any]],
    order: list[str] | None = None,
) -> Placement:
    """Place components left-to-right with a one-column gap.

    ``components`` items: ``{"ref": "U1", "module": "aht20", "pins": [...], "kind": "sensor"}``.
    ``order`` optionally fixes the placement order (refs); otherwise components are
    placed largest first, which packs 4-pin breakouts better than arrival order.
    """
    specs = [dict(c) for c in components]
    seen: set[str] = set()
    for spec in specs:
        ref = str(spec.get("ref") or "")
        if not ref:
            raise BoardError("component is missing a ref")
        if ref in seen:
            raise BoardError(f"duplicate component ref: {ref}")
        seen.add(ref)
        if not spec.get("pins"):
            raise BoardError(f"component {ref} has no pins")

    if order is not None:
        rank = {ref: i for i, ref in enumerate(order)}
        specs.sort(key=lambda s: (rank.get(s["ref"], len(rank)), s["ref"]))
    else:
        specs.sort(key=lambda s: (-len(s["pins"]), s["ref"]))

    cursors = {half: 1 for half in HALVES}
    placed: list[PlacedComponent] = []
    for spec in specs:
        width = len(spec["pins"])
        if width > COLUMNS_PER_HALF:
            raise BoardError(f"component {spec['ref']} is wider than half a board ({width} > {COLUMNS_PER_HALF})")
        for half in HALVES:
            start = cursors[half]
            if start + width - 1 <= COLUMNS_PER_HALF:
                cursors[half] = start + width + 1
                placed.append(
                    PlacedComponent(
                        ref=spec["ref"],
                        module=spec.get("module", ""),
                        pins=list(spec["pins"]),
                        start=start,
                        half=half,
                        kind=spec.get("kind", ""),
                    )
                )
                break
        else:
            raise BoardError(
                f"no room left on the breadboard for {spec['ref']} ({width} columns); "
                f"reduce the component count or use a module with a smaller footprint"
            )
    return Placement(components=placed)


def switch_address(node: str, bus: int) -> dict[str, Any]:
    """Return the CH446Q switch that ties ``node`` to ``bus``."""
    if not 1 <= bus <= MAX_BUSES:
        raise BoardError(f"bus {bus} outside 1..{MAX_BUSES}")
    chip, y = node_switch_address(node)
    return {"node": node, "bus": bus, "chip": chip, "y": y, "x": bus - 1}


def bitmap(switches: list[dict[str, Any]]) -> dict[str, Any]:
    """Render the closed switches as 10 chips x 8 Y x 16 X bitmaps."""
    chips = [[[0] * MAX_BUSES for _ in range(Y_PER_CHIP)] for _ in range(CHIP_COUNT)]
    for switch in switches:
        chips[switch["chip"]][switch["y"]][switch["x"]] = 1
    return {
        "chips": [{"chip": i, "rows": rows} for i, rows in enumerate(chips)],
        "closed": len(switches),
        "size": [CHIP_COUNT, Y_PER_CHIP, MAX_BUSES],
    }
