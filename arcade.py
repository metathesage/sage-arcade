#!/usr/bin/env python3
"""SAGE ARCADE — local offline game library & launcher. Stdlib only.

Serves the arcade UI on http://127.1:8123/ . Web games are spawned on-demand
on their own 'bay' ports (8901+) rooted at their folder, so absolute asset paths
work exactly as in their own dev servers. Native games launch via their .bat/.exe.

Endpoints:
  GET  /                  -> arcade UI
  GET  /api/games         -> catalog JSON (with live bay status)
  GET  /thumb/<id>        -> thumbnail image
  POST /api/launch/<id>   -> web: start bay, return bay URL · native: spawn launcher
  GET  /api/health        -> {"ok": true}

Everything binds 127.1 — nothing leaves this PC unless a native game does its own thing.
"""
import json, mimetypes, os, socket, subprocess, sys, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler, BaseHTTPRequestHandler

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")
CATALOG = os.path.join(ROOT, "games.json")
ARCADE_PORT = 8123

MIME = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8", ".map": "application/json; charset=utf-8",
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
    ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".bmp": "image/bmp",
    ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".vrm": "model/gltf-binary",
    ".bin": "application/octet-stream", ".wasm": "application/wasm",
    ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".flac": "audio/flac",
    ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
    ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf",
    ".unity3d": "application/octet-stream", ".data": "application/octet-stream",
    ".pck": "application/octet-stream", ".jsgz": "application/gzip",
    ".unityweb": "application/octet-stream",
}

def load_catalog():
    with open(CATALOG, "r", encoding="utf-8") as f:
        doc = json.load(f)
    return doc.get("games", []), doc.get("generated", "")

_G, GENERATED = load_catalog()
GAMES = {g["id"]: g for g in _G}


class BayHandler(SimpleHTTPRequestHandler):
    """Static file handler rooted at a game folder, with game-ish MIME types."""
    extensions_map = MIME

    def end_headers(self):
        if getattr(self, "path", "").endswith(".unityweb"):
            self.send_header("Content-Encoding", "gzip")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


class SingleFileHandler(BaseHTTPRequestHandler):
    """Serves ONE file at / — for self-contained single-HTML games."""
    single_file = None  # class attr set per-bay via subclass

    def do_GET(self):
        if self.path == "/" or self.path.split("?")[0] in ("/index.html",):
            try:
                with open(self.single_file, "rb") as f:
                    body = f.read()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except OSError as e:
                self.send_error(500, str(e))
        else:
            self.send_error(404)

    def log_message(self, fmt, *args):
        pass


_bays = {}           # id -> port
_bays_lock = threading.Lock()

def ensure_bay(game):
    """Start (or return) the bay port serving this web game. Retries around the
    intermittent Winsock resolver flap; a successful bind IS the port test."""
    gid = game["id"]
    with _bays_lock:
        if gid in _bays:
            return _bays[gid]
        base = game.get("port") or 8901
        last_err = None
        for candidate in range(base, base + 25):
            for attempt in range(12):
                try:
                    if game["kind"] == "web-single":
                        handler_cls = type("SingleFileHandler_%s" % gid.replace("-", "_"), (SingleFileHandler,),
                                           {"single_file": game["single_file"]})
                        server = ThreadingHTTPServer(("127.0.0.1", candidate), handler_cls)
                    else:
                        root = game["path"]
                        handler = lambda *a, **kw: BayHandler(*a, directory=root, **kw)  # noqa: E731
                        server = ThreadingHTTPServer(("127.0.0.1", candidate), handler)
                    threading.Thread(target=server.serve_forever, daemon=True, name="bay-%s" % gid).start()
                    _bays[gid] = candidate
                    print("[bay] %s -> http://127.0.0.1:%d/" % (gid, candidate), flush=True)
                    return candidate
                except socket.gaierror as e:
                    last_err = e  # resolver flap — wait and retry the same port
                    time.sleep(0.4)
                except OSError as e:
                    last_err = e  # port busy — move to the next candidate
                    break
        raise RuntimeError("bay spawn failed near %d: %r" % (base, last_err))

def launch_native(game):
    target = game.get("launch")
    if not target or not os.path.exists(target):
        return False, "launcher not found: %s" % target
    try:
        if target.lower().endswith((".bat", ".cmd")):
            subprocess.Popen(["cmd", "/c", "start", "", target], cwd=os.path.dirname(target))
        else:
            subprocess.Popen([target], cwd=os.path.dirname(target))
        return True, None
    except OSError as e:
        return False, str(e)

class ArcadeHandler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=WEB, **kw)

    extensions_map = dict(MIME, **{"": "application/octet-stream"})

    def log_message(self, fmt, *args):
        pass

    def _send_json(self, obj, code=200):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/api/health":
            return self._send_json({"ok": True, "games": len(GAMES), "bays": dict(_bays)})
        if path == "/api/games":
            games = []
            for g in GAMES.values():
                g = dict(g)
                g["bay_live"] = g["id"] in _bays
                g["bay_port"] = _bays.get(g["id"])
                games.append(g)
            return self._send_json({"ok": True, "generated": GENERATED, "games": games})
        if path.startswith("/thumb/"):
            gid = path[len("/thumb/"):]
            g = GAMES.get(gid)
            thumb = (g or {}).get("thumb")
            if thumb and os.path.isfile(thumb):
                try:
                    with open(thumb, "rb") as f:
                        body = f.read()
                    ctype = MIME.get(os.path.splitext(thumb)[1].lower(), "application/octet-stream")
                    self.send_response(200)
                    self.send_header("Content-Type", ctype)
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "max-age=3600")
                    self.end_headers()
                    self.wfile.write(body)
                    return
                except OSError:
                    pass
            self.send_error(404)
            return
        return super().do_GET()

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path.startswith("/api/launch/"):
            gid = path[len("/api/launch/"):]
            g = GAMES.get(gid)
            if not g:
                return self._send_json({"ok": False, "error": "unknown game"}, 404)
            if g["kind"] in ("web", "web-single"):
                try:
                    port = ensure_bay(g)
                    return self._send_json({"ok": True, "kind": "web", "url": "http://127.1:%d/%s" % (port, g.get("page", ""))})
                except Exception as e:
                    return self._send_json({"ok": False, "error": str(e)}, 500)
            if g["kind"] == "native":
                ok, err = launch_native(g)
                return self._send_json({"ok": ok, "kind": "native", "error": err})
            # kind == "none": in-dev — open the project folder so the visit reaches the workbench
            target = g.get("path") or g.get("launch")
            if target and os.path.isdir(target):
                try:
                    os.startfile(target)  # Windows: Explorer
                    return self._send_json({"ok": True, "kind": "folder", "path": target})
                except OSError as e:
                    return self._send_json({"ok": False, "error": str(e)}, 500)
            return self._send_json({"ok": False, "error": "no project path on file"}, 404)
        self.send_error(404)

if __name__ == "__main__":
    print("SAGE ARCADE -> http://127.0.0.1:%d/" % ARCADE_PORT, flush=True)
    import socket, time as _time
    # Winsock resolver in this sandbox can flake with AI_ADDRCONFIG on the first lookup —
    # warm up getaddrinfo and retry the bind a few times instead of dying silently.
    last = None
    for attempt in range(8):
        try:
            socket.getaddrinfo("127.0.0.1", ARCADE_PORT, socket.AF_INET, socket.SOCK_STREAM, 6, socket.AI_PASSIVE)
            ThreadingHTTPServer(("127.0.0.1", ARCADE_PORT), ArcadeHandler).serve_forever()
            break
        except socket.gaierror as e:
            last = e
            print("resolver warm-up attempt %d failed: %s — retrying" % (attempt + 1, e), flush=True)
            _time.sleep(0.5)
    else:
        raise SystemExit("resolver would not cooperate: %s" % last)
