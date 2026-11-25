#!/usr/bin/env python3
"""
SkyScope launcher: serves the radar web app on this computer and relays the
live flight feed to it (the feeds don't allow browsers to call them directly).
Python 3.8+ standard library only.

    python3 skyscope.py               open the radar in the browser
    python3 skyscope.py --tui [ZIP]   the terminal version instead
    python3 skyscope.py --help        every option
"""
import argparse
import http.server
import json
import os
import re
import socketserver
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser

VERSION = "1.0.0"
HERE = os.path.dirname(os.path.abspath(__file__))
WEB_DIR = os.path.join(HERE, "web")
FEED_URL = "https://api.adsb.lol/v2/point/{lat:.4f}/{lon:.4f}/{r}"
ZIP_URL = "https://api.zippopotam.us/us/{zip}"
USER_AGENT = f"skyscope/{VERSION} (+https://github.com/dash1101/skyscope)"
# The hosted page may call a launcher running on the viewer's own computer.
ALLOWED_ORIGINS = {"https://dash1101.github.io"}
CACHE_SECONDS = 3.0
MIN_UPSTREAM_GAP = 3.0

_cache = {}
_cache_lock = threading.Lock()
_last_upstream = [0.0]
_blocked_until = [0.0]


def fetch_upstream(url):
    """Fetch from the feed, sharing answers between tabs and backing off when it says so."""
    with _cache_lock:
        hit = _cache.get(url)
        now = time.time()
        if hit and now - hit[0] < CACHE_SECONDS:
            return hit[1], hit[2]
        if now < _blocked_until[0]:  # the feed asked us to wait
            if hit and now - hit[0] < 60:
                return hit[1], hit[2]
            return 429, json.dumps({"error": "feed busy", "retry": round(_blocked_until[0] - now, 1)}).encode()
        wait = MIN_UPSTREAM_GAP - (now - _last_upstream[0])
        if wait > 0:
            time.sleep(wait)
        _last_upstream[0] = time.time()
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            status, body = resp.status, resp.read()
    except urllib.error.HTTPError as e:
        status, body = e.code, json.dumps({"error": f"upstream HTTP {e.code}"}).encode()
        if e.code == 429:
            try:
                retry = float(e.headers.get("Retry-After", "5"))
            except ValueError:
                retry = 5.0
            _blocked_until[0] = time.time() + max(2.0, min(60.0, retry))
    except Exception as e:  # network down, timeout
        status, body = 502, json.dumps({"error": f"upstream unreachable: {type(e).__name__}"}).encode()
    if status != 200 and hit and time.time() - hit[0] < 60:
        return hit[1], hit[2]  # feed busy: hand back the last good answer for a little while
    if status == 200:
        with _cache_lock:
            _cache[url] = (time.time(), status, body)
            if len(_cache) > 64:
                for k in sorted(_cache, key=lambda k: _cache[k][0])[:32]:
                    _cache.pop(k, None)
    return status, body


class Handler(http.server.SimpleHTTPRequestHandler):
    server_version = f"SkyScope/{VERSION}"

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=WEB_DIR, **kw)

    def log_message(self, fmt, *args):
        if self.server.verbose:
            super().log_message(fmt, *args)

    def cors(self):
        origin = self.headers.get("Origin")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Private-Network", "true")

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.send_header("Access-Control-Allow-Methods", "GET")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def send_json(self, status, body):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.cors()
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        if url.path == "/api/feed":
            q = urllib.parse.parse_qs(url.query)
            try:
                lat = float(q["lat"][0])
                lon = float(q["lon"][0])
                r = int(float(q.get("r", ["40"])[0]))
                if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                    raise ValueError
            except (KeyError, ValueError, IndexError):
                return self.send_json(400, b'{"error":"lat, lon and r are required"}')
            r = max(1, min(250, r))
            return self.send_json(*fetch_upstream(FEED_URL.format(lat=lat, lon=lon, r=r)))
        m = re.fullmatch(r"/api/zip/(\d{5})", url.path)
        if m:
            return self.send_json(*fetch_upstream(ZIP_URL.format(zip=m.group(1))))
        if url.path == "/api/hello":
            return self.send_json(200, json.dumps({"skyscope": VERSION}).encode())
        if url.path.startswith("/api/"):
            return self.send_json(404, b'{"error":"not found"}')
        return super().do_GET()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    ap = argparse.ArgumentParser(prog="skyscope", description="SkyScope: a retro radar for live local flight tracking.")
    ap.add_argument("--port", type=int, default=8784, help="port to serve on (default 8784)")
    ap.add_argument("--host", default="127.0.0.1",
                    help="address to listen on (default 127.0.0.1, this computer only; 0.0.0.0 shares it on your network)")
    ap.add_argument("--no-browser", action="store_true", help="don't open the browser")
    ap.add_argument("--verbose", action="store_true", help="log every request")
    ap.add_argument("--tui", nargs="?", const="", metavar="ZIP", help="run the terminal version instead")
    ap.add_argument("--version", action="version", version=f"SkyScope {VERSION}")
    args = ap.parse_args()

    if args.tui is not None:
        sys.path.insert(0, HERE)
        import tui
        sys.argv = [sys.argv[0]] + ([args.tui] if args.tui else [])
        return tui.main()

    try:
        httpd = Server((args.host, args.port), Handler)
    except OSError as e:
        print(f"skyscope: can't listen on {args.host}:{args.port} ({e.strerror}). Already running? Try --port.")
        sys.exit(1)
    httpd.verbose = args.verbose
    shown = "127.0.0.1" if args.host in ("0.0.0.0", "::", "") else args.host
    link = f"http://{shown}:{args.port}/"
    print(f"\n  ▓▒░ SKYSCOPE {VERSION} ░▒▓\n\n  radar online at {link}")
    if args.host in ("0.0.0.0", "::", ""):
        print("  shared on your network: anyone who can reach this computer can open it")
    print("  ctrl+c to shut down\n")
    if not args.no_browser:
        threading.Timer(0.4, lambda: webbrowser.open(link)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  skyscope offline. 73.")


if __name__ == "__main__":
    main()
