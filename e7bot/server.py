"""Servidor local: python -m e7bot.server  ->  http://localhost:8777"""
from __future__ import annotations

import json
import sys
import threading
import traceback
import webbrowser
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

from .data import default_target, ensure_data, hero_list, update_data
from .gear import owned_heroes, parse_gear
from .optimizer import optimize_many

WEB = Path(__file__).resolve().parent.parent / "web"
STATE = {"items": [], "file": None, "owned": []}
LOCK = threading.Lock()


def gear_summary() -> dict:
    items = STATE["items"]
    return {
        "file": STATE["file"],
        "total": len(items),
        "plus15": sum(i.enhance >= 15 for i in items),
        "by_slot": Counter(i.slot for i in items),
        "by_set": Counter(i.set for i in items),
        "equipped": sum(1 for i in items if i.equipped_by),
        "owned": STATE["owned"],
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):  # silencia o log padrão
        pass

    def _send(self, code: int, body: bytes, ctype: str):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _json(self, obj, code: int = 200):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def _body(self) -> bytes:
        n = int(self.headers.get("Content-Length") or 0)
        return self.rfile.read(n) if n else b""

    def do_GET(self):
        u = urlparse(self.path)
        try:
            if u.path in ("/", "/index.html"):
                return self._send(200, (WEB / "index.html").read_bytes(), "text/html; charset=utf-8")
            if u.path == "/api/heroes":
                return self._json(hero_list())
            if u.path == "/api/target":
                code = parse_qs(u.query).get("code", [""])[0]
                return self._json(default_target(code))
            if u.path == "/api/gear":
                return self._json(gear_summary())
            return self._json({"error": "não encontrado"}, 404)
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            return self._json({"error": str(e)}, 500)

    def do_POST(self):
        u = urlparse(self.path)
        try:
            if u.path == "/api/gear":
                body = self._body()
                items = parse_gear(body)
                with LOCK:
                    STATE["items"] = items
                    STATE["owned"] = owned_heroes(body)
                    STATE["file"] = unquote(self.headers.get("X-File-Name") or "gear")
                return self._json(gear_summary())
            if u.path == "/api/optimize":
                req = json.loads(self._body() or b"{}")
                if not STATE["items"]:
                    return self._json({"error": "Envie um arquivo de gear primeiro."}, 400)
                res = optimize_many(req.get("targets") or [], STATE["items"], req.get("options") or {})
                return self._json({"results": res})
            if u.path == "/api/update-data":
                return self._json(update_data())
            return self._json({"error": "não encontrado"}, 404)
        except json.JSONDecodeError as e:
            return self._json({"error": f"Arquivo/JSON inválido: {e}"}, 400)
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            return self._json({"error": str(e)}, 500)


def main():
    nums = [a for a in sys.argv[1:] if a.isdigit()]
    port = int(nums[0]) if nums else 8777
    ensure_data()
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    url = f"http://localhost:{port}"
    print(f"Bot de builds rodando em {url}  (Ctrl+C para parar)")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
