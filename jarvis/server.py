"""
Liten webbserver för JARVIS-HUD:en (bara standardbiblioteket).

Lyssnar endast på 127.0.0.1 — HUD:en är tänkt att köras på din egen dator.
"""

from __future__ import annotations

import json
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import anthropic

from .core import Jarvis

STATIC = Path(__file__).parent / "static"


def run_server(port: int = 8765, open_browser: bool = True) -> None:
    tool_log: list[str] = []
    jarvis = Jarvis(on_tool=lambda name, _: tool_log.append(name))

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args) -> None:  # tyst logg
            pass

        def _send(self, status: int, body: bytes, ctype: str) -> None:
            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _json(self, status: int, data: dict) -> None:
            self._send(status, json.dumps(data, ensure_ascii=False).encode(), "application/json; charset=utf-8")

        def do_GET(self) -> None:
            if self.path in ("/", "/index.html"):
                self._send(200, (STATIC / "hud.html").read_bytes(), "text/html; charset=utf-8")
            else:
                self._send(404, b"Not found", "text/plain")

        def do_POST(self) -> None:
            if self.path == "/api/reset":
                jarvis.reset()
                return self._json(200, {"ok": True})
            if self.path != "/api/chat":
                return self._send(404, b"Not found", "text/plain")
            try:
                length = int(self.headers.get("Content-Length", 0))
                message = json.loads(self.rfile.read(length) or b"{}").get("message", "").strip()
            except (ValueError, json.JSONDecodeError):
                return self._json(400, {"error": "Ogiltig förfrågan."})
            if not message:
                return self._json(400, {"error": "Tomt meddelande."})

            tool_log.clear()
            try:
                reply = jarvis.ask(message)
                self._json(200, {"reply": reply, "tools": list(tool_log)})
            except anthropic.AuthenticationError:
                self._json(401, {"error": "Ogiltig API-nyckel — kontrollera ANTHROPIC_API_KEY."})
            except anthropic.APIConnectionError:
                self._json(503, {"error": "Ingen anslutning till Anthropic."})
            except anthropic.APIStatusError as e:
                self._json(502, {"error": f"API-fel ({e.status_code}): {e.message}"})

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    url = f"http://127.0.0.1:{port}"
    print(f"JARVIS HUD online på {url}  (Ctrl+C för att stänga)")
    if open_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nJARVIS offline.")
    finally:
        server.server_close()
