"""Module catalog loader for JumperSmith agent/CLI."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT / "modules" / "catalog.json"

_cache: dict[str, Any] | None = None


def load() -> dict[str, Any]:
    global _cache
    if _cache is None:
        _cache = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    return _cache


def modules() -> list[dict[str, Any]]:
    return load()["modules"]


def get(module_id: str) -> dict[str, Any] | None:
    for module in modules():
        if module["id"] == module_id:
            return module
    return None


def ids() -> list[str]:
    return [m["id"] for m in modules()]


def by_bus(bus: str) -> list[dict[str, Any]]:
    return [m for m in modules() if m.get("bus") == bus]
