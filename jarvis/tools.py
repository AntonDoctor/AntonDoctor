"""
JARVIS verktyg — lokala funktioner som Claude kan anropa.

Varje verktyg har en JSON-schema-definition (skickas till API:et) och en
Python-funktion som körs lokalt på din dator.
"""

from __future__ import annotations

import ast
import json
import math
import operator
import os
import platform
import shutil
import webbrowser
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

# ---------------------------------------------------------------------------
# Persistent minne (sparas i ~/.jarvis/memory.json)
# ---------------------------------------------------------------------------

DATA_DIR = Path(os.environ.get("JARVIS_HOME", Path.home() / ".jarvis"))
MEMORY_FILE = DATA_DIR / "memory.json"


def _load() -> dict[str, list[dict]]:
    if MEMORY_FILE.exists():
        try:
            return json.loads(MEMORY_FILE.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            pass
    return {"memories": [], "notes": []}


def _save(data: dict[str, list[dict]]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    MEMORY_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def load_memories() -> list[str]:
    """Används vid uppstart för att ge JARVIS det den redan vet om dig."""
    return [m["fact"] for m in _load().get("memories", [])]


# ---------------------------------------------------------------------------
# Verktygsimplementationer
# ---------------------------------------------------------------------------


def get_datetime() -> dict:
    now = datetime.now().astimezone()
    return {
        "iso": now.isoformat(timespec="seconds"),
        "weekday": now.strftime("%A"),
        "timezone": str(now.tzinfo),
    }


def system_status() -> dict:
    total, used, free = shutil.disk_usage(Path.home())
    status: dict[str, Any] = {
        "os": f"{platform.system()} {platform.release()}",
        "machine": platform.machine(),
        "python": platform.python_version(),
        "cpu_cores": os.cpu_count(),
        "disk_free_gb": round(free / 1e9, 1),
        "disk_total_gb": round(total / 1e9, 1),
    }
    if hasattr(os, "getloadavg"):
        status["load_avg_1_5_15min"] = [round(x, 2) for x in os.getloadavg()]
    try:  # psutil är valfritt
        import psutil

        mem = psutil.virtual_memory()
        status["ram_used_percent"] = mem.percent
        status["cpu_percent"] = psutil.cpu_percent(interval=0.3)
        battery = psutil.sensors_battery()
        if battery:
            status["battery_percent"] = round(battery.percent)
            status["charging"] = battery.power_plugged
    except Exception:
        pass
    return status


def remember(fact: str) -> dict:
    data = _load()
    data.setdefault("memories", []).append(
        {"fact": fact, "saved_at": datetime.now().isoformat(timespec="seconds")}
    )
    _save(data)
    return {"ok": True, "total_memories": len(data["memories"])}


def recall() -> dict:
    return {"memories": _load().get("memories", [])}


def forget(text: str) -> dict:
    data = _load()
    before = len(data.get("memories", []))
    data["memories"] = [m for m in data.get("memories", []) if text.lower() not in m["fact"].lower()]
    _save(data)
    return {"removed": before - len(data["memories"])}


def add_note(title: str, content: str) -> dict:
    data = _load()
    data.setdefault("notes", []).append(
        {"title": title, "content": content, "created_at": datetime.now().isoformat(timespec="seconds")}
    )
    _save(data)
    return {"ok": True, "total_notes": len(data["notes"])}


def list_notes() -> dict:
    return {"notes": _load().get("notes", [])}


def open_website(url: str) -> dict:
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    opened = webbrowser.open(url)
    return {"opened": opened, "url": url}


_OPS: dict[type, Callable] = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}
_FUNCS = {name: getattr(math, name) for name in ("sqrt", "sin", "cos", "tan", "log", "log10", "exp", "floor", "ceil")}
_FUNCS.update({"abs": abs, "round": round})
_CONSTS = {"pi": math.pi, "e": math.e}


def _eval(node: ast.AST) -> float:
    if isinstance(node, ast.Expression):
        return _eval(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.Name) and node.id in _CONSTS:
        return _CONSTS[node.id]
    if isinstance(node, ast.BinOp) and type(node.op) in _OPS:
        if isinstance(node.op, ast.Pow) and abs(_eval(node.right)) > 1000:
            raise ValueError("Exponenten är för stor.")
        return _OPS[type(node.op)](_eval(node.left), _eval(node.right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _OPS:
        return _OPS[type(node.op)](_eval(node.operand))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in _FUNCS:
        return _FUNCS[node.func.id](*[_eval(a) for a in node.args])
    raise ValueError("Otillåtet uttryck.")


def calculate(expression: str) -> dict:
    result = _eval(ast.parse(expression.replace("^", "**"), mode="eval"))
    return {"expression": expression, "result": result}


# ---------------------------------------------------------------------------
# Register: namn -> (funktion, schema)
# ---------------------------------------------------------------------------


def _schema(name: str, description: str, properties: dict | None = None) -> dict:
    properties = properties or {}
    return {
        "name": name,
        "description": description,
        "strict": True,
        "input_schema": {
            "type": "object",
            "properties": properties,
            "required": list(properties),
            "additionalProperties": False,
        },
    }


_STR = {"type": "string"}

TOOLS: dict[str, tuple[Callable[..., dict], dict]] = {
    "get_datetime": (get_datetime, _schema("get_datetime", "Hämta aktuellt datum, tid, veckodag och tidszon.")),
    "system_status": (
        system_status,
        _schema("system_status", "Diagnostik för användarens dator: OS, CPU, RAM, disk, batteri."),
    ),
    "remember": (
        remember,
        _schema(
            "remember",
            "Spara ett bestående faktum om användaren (preferenser, namn, mål, viktiga datum) "
            "så att du minns det i framtida sessioner. Använd när användaren delar något "
            "värt att komma ihåg eller ber dig minnas något.",
            {"fact": {**_STR, "description": "Faktumet, formulerat som en fristående mening."}},
        ),
    ),
    "recall": (recall, _schema("recall", "Lista allt du har sparat i långtidsminnet.")),
    "forget": (
        forget,
        _schema(
            "forget",
            "Radera minnen som innehåller en viss text.",
            {"text": {**_STR, "description": "Text som ska matcha minnen att radera."}},
        ),
    ),
    "add_note": (
        add_note,
        _schema(
            "add_note",
            "Skapa en anteckning (t.ex. att-göra, idé, inköpslista).",
            {"title": _STR, "content": _STR},
        ),
    ),
    "list_notes": (list_notes, _schema("list_notes", "Lista alla sparade anteckningar.")),
    "open_website": (
        open_website,
        _schema(
            "open_website",
            "Öppna en webbsida i användarens webbläsare.",
            {"url": {**_STR, "description": "Fullständig URL eller domän."}},
        ),
    ),
    "calculate": (
        calculate,
        _schema(
            "calculate",
            "Räkna ut ett matematiskt uttryck exakt. Stöder + - * / ** % samt sqrt, sin, cos, tan, log, exp, pi, e.",
            {"expression": _STR},
        ),
    ),
}

# Verktyg som körs på Anthropics servrar (ingen lokal kod behövs)
SERVER_TOOLS = [
    {"type": "web_search_20260209", "name": "web_search", "max_uses": 5},
    {"type": "web_fetch_20260209", "name": "web_fetch", "max_uses": 5},
]


def tool_definitions() -> list[dict]:
    return [schema for _, schema in TOOLS.values()] + SERVER_TOOLS


def run_tool(name: str, tool_input: dict) -> tuple[str, bool]:
    """Kör ett lokalt verktyg. Returnerar (resultat som JSON, is_error)."""
    if name not in TOOLS:
        return json.dumps({"error": f"Okänt verktyg: {name}"}), True
    func, _ = TOOLS[name]
    try:
        return json.dumps(func(**tool_input), ensure_ascii=False), False
    except Exception as exc:  # felet skickas tillbaka till Claude
        return json.dumps({"error": f"{type(exc).__name__}: {exc}"}, ensure_ascii=False), True
