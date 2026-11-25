#!/usr/bin/env python3
"""
SkyScope terminal edition: the radar in a terminal
Live ADS-B traffic from adsb.lol, ZIP geocoding from zippopotam.us.
Python 3 standard library only.  Usage:  python3 skyscope.py --tui [ZIP]
"""
import curses
import json
import locale
import math
import os
import sys
import threading
import time
import urllib.error
import urllib.request
from collections import deque

FEED_URL = "https://api.adsb.lol/v2/point/{lat:.4f}/{lon:.4f}/{r}"
ZIP_URL = "https://api.zippopotam.us/us/{zip}"
USER_AGENT = "skyscope/1.0.0 (+https://github.com/dash1101/skyscope)"
CONFIG = os.path.expanduser("~/.config/skyscope/tui.json")
RANGES = [5, 10, 20, 40, 80, 150, 250]  # nautical miles
POLL_SECONDS = 5.0
MIN_GAP = 2.0  # seconds between API calls
ARROWS = "↑↗→↘↓↙←↖"
PHOSPHORS = [("GREEN", curses.COLOR_GREEN), ("AMBER", curses.COLOR_YELLOW),
             ("CYAN", curses.COLOR_CYAN), ("WHITE", curses.COLOR_WHITE)]

# Major US airports as map landmarks: (code, lat, lon)
AIRPORTS = [
    ("ATL", 33.6407, -84.4277), ("LAX", 33.9416, -118.4085), ("ORD", 41.9742, -87.9073),
    ("DFW", 32.8998, -97.0403), ("DEN", 39.8561, -104.6737), ("JFK", 40.6413, -73.7781),
    ("SFO", 37.6213, -122.3790), ("SEA", 47.4502, -122.3088), ("LAS", 36.0840, -115.1537),
    ("MCO", 28.4312, -81.3081), ("EWR", 40.6895, -74.1745), ("CLT", 35.2144, -80.9473),
    ("PHX", 33.4342, -112.0116), ("IAH", 29.9902, -95.3368), ("MIA", 25.7959, -80.2870),
    ("BOS", 42.3656, -71.0096), ("MSP", 44.8848, -93.2223), ("FLL", 26.0742, -80.1506),
    ("DTW", 42.2162, -83.3554), ("PHL", 39.8744, -75.2424), ("LGA", 40.7769, -73.8740),
    ("BWI", 39.1774, -76.6684), ("SLC", 40.7899, -111.9791), ("SAN", 32.7338, -117.1933),
    ("IAD", 38.9531, -77.4565), ("DCA", 38.8512, -77.0402), ("MDW", 41.7868, -87.7522),
    ("TPA", 27.9755, -82.5332), ("PDX", 45.5898, -122.5951), ("HNL", 21.3245, -157.9251),
    ("STL", 38.7499, -90.3748), ("BNA", 36.1263, -86.6774), ("AUS", 30.1975, -97.6664),
    ("DAL", 32.8471, -96.8518), ("HOU", 29.6454, -95.2789), ("OAK", 37.7126, -122.2197),
    ("SJC", 37.3639, -121.9289), ("SMF", 38.6951, -121.5908), ("SNA", 33.6762, -117.8675),
    ("BUR", 34.1975, -118.3585), ("LGB", 33.8177, -118.1516), ("ONT", 34.0560, -117.6012),
    ("MCI", 39.2976, -94.7139), ("RDU", 35.8801, -78.7880), ("CLE", 41.4058, -81.8539),
    ("CMH", 39.9980, -82.8919), ("IND", 39.7173, -86.2944), ("PIT", 40.4915, -80.2329),
    ("CVG", 39.0489, -84.6678), ("MKE", 42.9472, -87.8966), ("SAT", 29.5337, -98.4698),
    ("MSY", 29.9934, -90.2580), ("ABQ", 35.0402, -106.6092), ("TUS", 32.1161, -110.9410),
    ("ANC", 61.1743, -149.9962), ("JAX", 30.4941, -81.6879), ("RSW", 26.5362, -81.7552),
    ("PBI", 26.6832, -80.0956), ("MEM", 35.0421, -89.9792), ("SDF", 38.1744, -85.7360),
    ("OKC", 35.3931, -97.6007), ("OMA", 41.3032, -95.8941), ("BOI", 43.5644, -116.2228),
    ("RNO", 39.4991, -119.7681), ("BDL", 41.9389, -72.6832), ("PVD", 41.7240, -71.4282),
    ("BUF", 42.9405, -78.7322), ("ALB", 42.7483, -73.8017), ("ORF", 36.8946, -76.2012),
    ("RIC", 37.5052, -77.3197), ("CHS", 32.8986, -80.0405), ("SAV", 32.1276, -81.2021),
    ("BHM", 33.5629, -86.7535), ("TUL", 36.1984, -95.8881), ("LIT", 34.7294, -92.2243),
    ("ELP", 31.8072, -106.3776), ("GEG", 47.6199, -117.5338), ("DSM", 41.5340, -93.6631),
]


def get_json(url, timeout=10):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def haversine_nm(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 3440.065 * 2 * math.asin(math.sqrt(min(1.0, a)))


def bearing_deg(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    x = math.sin(dl) * math.cos(p2)
    y = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def callsign(ac):
    return (ac.get("flight") or "").strip() or ac.get("r") or ac.get("hex", "??????").upper()


def alt_text(ac):
    alt = ac.get("alt_baro", ac.get("alt_geom"))
    if alt == "ground":
        return "GND"
    if alt is None:
        return "----"
    return f"{int(alt):,}"


def fl_text(ac):
    alt = ac.get("alt_baro", ac.get("alt_geom"))
    if alt == "ground":
        return "GND"
    if alt is None:
        return "---"
    rate = ac.get("baro_rate", ac.get("geom_rate")) or 0
    arrow = "▲" if rate > 300 else "▼" if rate < -300 else " "
    return f"{int(alt) // 100:03d}{arrow}"


def is_emergency(ac):
    return ac.get("squawk") in ("7500", "7600", "7700") or ac.get("emergency", "none") not in ("none", None)


class App:
    def __init__(self, scr, zip_arg):
        self.scr = scr
        self.lock = threading.Lock()
        self.running = True
        self.lat, self.lon = 39.8283, -98.5795  # geographic center of the US
        self.home = None
        self.place = "NO LOCATION SET"
        self.range_idx = len(RANGES) - 1
        self.aircraft = {}
        self.fetched_at = 0.0
        self.trails = {}
        self.last_seen = {}
        self.link = "WAIT"
        self.link_err = ""
        self.message = ""
        self.message_until = 0
        self.selected = None
        self.follow = False
        self.labels = True
        self.show_trails = True
        self.show_airports = True
        self.show_panel = True
        self.phosphor = 0
        self.sweep = 0.0
        self.mode = "radar"
        self.zip_buf = ""
        self.view_radius = 250
        self.screen_pos = {}
        self.drag = None
        self.geom = None
        self.wake = threading.Event()
        self.last_request = 0.0
        self.load_config()
        if zip_arg:
            self.lookup_zip(zip_arg)
        elif self.home is None:
            self.mode = "zip"

    # ---------- persistence ----------
    def load_config(self):
        try:
            with open(CONFIG) as f:
                cfg = json.load(f)
            self.lat, self.lon = cfg["lat"], cfg["lon"]
            self.home = (self.lat, self.lon)
            self.place = cfg.get("place", self.place)
            self.range_idx = cfg.get("range_idx", 3)
            self.phosphor = cfg.get("phosphor", 0) % len(PHOSPHORS)
        except Exception:
            pass

    def save_config(self):
        if not self.home:
            return
        try:
            os.makedirs(os.path.dirname(CONFIG), exist_ok=True)
            with open(CONFIG, "w") as f:
                json.dump({"lat": self.home[0], "lon": self.home[1], "place": self.place,
                           "range_idx": self.range_idx, "phosphor": self.phosphor}, f)
        except Exception:
            pass

    # ---------- network ----------
    def flash(self, text, secs=4):
        self.message = text
        self.message_until = time.time() + secs

    def lookup_zip(self, zipcode):
        def work():
            self.flash(f"LOCATING {zipcode}...", 10)
            try:
                data = get_json(ZIP_URL.format(zip=zipcode))
                p = data["places"][0]
                with self.lock:
                    self.lat, self.lon = float(p["latitude"]), float(p["longitude"])
                    self.home = (self.lat, self.lon)
                    self.place = f"{p['place name'].upper()} {p['state abbreviation']} {zipcode}"
                    if RANGES[self.range_idx] > 80:
                        self.range_idx = 3
                    self.aircraft, self.trails, self.selected, self.follow = {}, {}, None, False
                self.save_config()
                self.flash(f"LOCKED ON {self.place}")
                self.wake.set()
            except Exception:
                self.flash(f"ZIP {zipcode} NOT FOUND", 5)
        threading.Thread(target=work, daemon=True).start()

    def feed_loop(self):
        while self.running:
            self.wake.wait(POLL_SECONDS)
            self.wake.clear()
            if not self.running:
                break
            gap = time.time() - self.last_request
            need = MIN_GAP + getattr(self, "backoff", 0)
            if gap < need:
                time.sleep(need - gap)
            self.last_request = time.time()
            with self.lock:
                lat, lon = self.lat, self.lon
                radius = max(1, min(250, int(math.ceil(self.view_radius))))
            try:
                data = get_json(FEED_URL.format(lat=lat, lon=lon, r=radius))
                now = time.time()
                fresh = {a["hex"]: a for a in (data.get("ac") or []) if "lat" in a and "lon" in a}
                with self.lock:
                    self.aircraft = fresh
                    self.fetched_at = now
                    for hx, a in fresh.items():
                        trail = self.trails.setdefault(hx, deque(maxlen=20))
                        pt = (a["lat"], a["lon"])
                        if not trail or trail[-1] != pt:
                            trail.append(pt)
                        self.last_seen[hx] = now
                    for hx in [h for h, t in self.last_seen.items() if now - t > 120]:
                        self.last_seen.pop(hx, None)
                        self.trails.pop(hx, None)
                    if self.selected and self.selected not in fresh:
                        self.follow = False
                    self.link, self.link_err = "OK", ""
                self.backoff = 0
            except urllib.error.HTTPError as e:
                self.link, self.link_err = "ERR", f"HTTP {e.code} RETRY"
                self.backoff = min(30, (getattr(self, "backoff", 0) or 2) * 2)
                self.wake.set()
            except Exception as e:
                self.link, self.link_err = "ERR", type(e).__name__.upper()[:16]
                self.backoff = min(30, (getattr(self, "backoff", 0) or 2) * 2)
                self.wake.set()

    # ---------- geometry ----------
    def predicted(self, ac):
        """Dead-reckon the position forward so blips glide between updates."""
        lat, lon = ac["lat"], ac["lon"]
        gs, trk = ac.get("gs"), ac.get("track")
        if gs is None or trk is None or ac.get("alt_baro") == "ground":
            return lat, lon
        dt = min(20.0, (time.time() - self.fetched_at) + (ac.get("seen_pos") or 0))
        dist = gs * dt / 3600.0
        t = math.radians(trk)
        lat2 = lat + dist * math.cos(t) / 60.0
        lon2 = lon + dist * math.sin(t) / (60.0 * max(0.01, math.cos(math.radians(lat))))
        return lat2, lon2

    def to_screen(self, lat, lon):
        g = self.geom
        dy = (lat - self.lat) * 60.0
        dx = (lon - self.lon) * 60.0 * math.cos(math.radians(self.lat))
        return g["cy"] - int(round(dy / g["npr"])), g["cx"] + int(round(dx / g["npc"]))

    def in_map(self, r, c):
        g = self.geom
        return g["top"] <= r <= g["bot"] and g["left"] <= c <= g["right"]

    def pan_cells(self, drow, dcol):
        g = self.geom
        if not g:
            return
        with self.lock:
            self.lat = max(-85, min(85, self.lat + drow * g["npr"] / 60.0))
            self.lon += dcol * g["npc"] / (60.0 * max(0.01, math.cos(math.radians(self.lat))))
            self.lon = (self.lon + 180) % 360 - 180
            self.follow = False
        self.wake.set()

    def pan_nm(self, north, east):
        with self.lock:
            self.lat = max(-85, min(85, self.lat + north / 60.0))
            self.lon += east / (60.0 * max(0.01, math.cos(math.radians(self.lat))))
            self.lon = (self.lon + 180) % 360 - 180
            self.follow = False
        self.wake.set()

    def zoom(self, d):
        self.range_idx = max(0, min(len(RANGES) - 1, self.range_idx + d))
        self.save_config()
        self.wake.set()

    def sorted_aircraft(self):
        with self.lock:
            acs = list(self.aircraft.values())
        return sorted(acs, key=lambda a: haversine_nm(self.lat, self.lon, a["lat"], a["lon"]))

    def cycle(self, d):
        acs = self.sorted_aircraft()
        if not acs:
            return
        hexes = [a["hex"] for a in acs]
        if self.selected in hexes:
            i = (hexes.index(self.selected) + d) % len(hexes)
        else:
            i = 0 if d > 0 else len(hexes) - 1
        self.selected = hexes[i]

    # ---------- drawing ----------
    def put(self, y, x, s, attr=0, maxx=None):
        h, w = self.scr.getmaxyx()
        if y < 0 or y >= h or x >= w:
            return
        if x < 0:
            s, x = s[-x:], 0
        limit = (maxx + 1 if maxx is not None else w) - x
        if y == h - 1:
            limit = min(limit, w - 1 - x)
        if limit <= 0:
            return
        try:
            self.scr.addstr(y, x, s[:limit], attr)
        except curses.error:
            pass

    def box(self, y, x, hgt, wid, title, attr, tattr):
        self.put(y, x, "╔" + "═" * (wid - 2) + "╗", attr)
        for r in range(y + 1, y + hgt - 1):
            self.put(r, x, "║", attr)
            self.put(r, x + wid - 1, "║", attr)
        self.put(y + hgt - 1, x, "╚" + "═" * (wid - 2) + "╝", attr)
        self.put(y, x + 3, f"[ {title} ]", tattr)

    def setup_colors(self):
        fg = PHOSPHORS[self.phosphor][1]
        acc = curses.COLOR_CYAN if fg == curses.COLOR_YELLOW else curses.COLOR_YELLOW
        curses.init_pair(1, fg, curses.COLOR_BLACK)
        curses.init_pair(2, acc, curses.COLOR_BLACK)
        curses.init_pair(3, curses.COLOR_BLACK, fg)
        curses.init_pair(4, curses.COLOR_RED, curses.COLOR_BLACK)
        curses.init_pair(5, curses.COLOR_BLACK, acc)
        curses.init_pair(6, curses.COLOR_WHITE, curses.COLOR_BLACK)
        self.scr.bkgd(" ", curses.color_pair(1))

    def draw(self):
        scr = self.scr
        scr.erase()
        h, w = scr.getmaxyx()
        P = curses.color_pair(1)
        B = P | curses.A_BOLD
        D = P | curses.A_DIM
        INV = curses.color_pair(3) | curses.A_BOLD
        ACC = curses.color_pair(2) | curses.A_BOLD
        ACCINV = curses.color_pair(5) | curses.A_BOLD
        RED = curses.color_pair(4) | curses.A_BOLD
        WHITE = curses.color_pair(6) | curses.A_BOLD
        if h < 16 or w < 60:
            self.put(0, 0, "TERMINAL TOO SMALL - NEED 60x16", B)
            return

        panel = self.show_panel and w >= 100
        pw = 42 if panel else 0
        mw = w - pw
        R = RANGES[self.range_idx]

        # header
        self.put(0, 0, " " * w, INV)
        self.put(0, 0, " ▓▒░ SKYSCOPE ░▒▓  LOCAL AIRSPACE MONITOR", INV)
        clock = time.strftime(" %H:%M:%S UTC ", time.gmtime())
        self.put(0, w - len(clock), clock, INV)
        loc = f"◄ {self.place} ►"
        if w > 100:
            self.put(0, max(47, (w - len(loc)) // 2), loc, INV)

        # frames
        self.box(1, 0, h - 3, mw, f"RADAR  {R}NM", P, B)
        if panel:
            self.box(1, mw, h - 3, pw, "TRAFFIC", P, B)

        top, bot, left, right = 2, h - 5, 1, mw - 2
        cy, cx = (top + bot) // 2, (left + right) // 2
        half_h = max(1, min(cy - top, bot - cy))
        half_w = max(1, min(cx - left, right - cx))
        npr = max(R / half_h, 2.0 * R / half_w)
        npc = npr / 2.0
        self.geom = dict(top=top, bot=bot, left=left, right=right, cy=cy, cx=cx, npr=npr, npc=npc)
        vis_h = (bot - top) / 2 * npr
        vis_w = (right - left) / 2 * npc
        self.view_radius = math.hypot(vis_h, vis_w)

        # range rings
        for frac in (0.25, 0.5, 0.75, 1.0):
            rr = R * frac
            steps = max(24, int(2 * math.pi * rr / npc))
            for i in range(steps):
                a = 2 * math.pi * i / steps
                r = cy - int(round(rr * math.cos(a) / npr))
                c = cx + int(round(rr * math.sin(a) / npc))
                if self.in_map(r, c):
                    self.put(r, c, "·", D if frac < 1 else P)
            lr = cy - int(round(rr / npr))
            if self.in_map(lr, cx + 1):
                self.put(lr, cx + 1, f"{rr:g}", D)
        # crosshair and compass
        for c in range(left, right + 1, 4):
            self.put(cy, c, "-", D)
        for r in range(top, bot + 1, 2):
            self.put(r, cx, "¦", D)
        for label, a in (("N", 0), ("E", 90), ("S", 180), ("W", 270)):
            r = cy - int(round(R * 1.0 * math.cos(math.radians(a)) / npr))
            c = cx + int(round(R * 1.0 * math.sin(math.radians(a)) / npc))
            r, c = max(top, min(bot, r)), max(left, min(right, c))
            self.put(r, c, label, B)

        # sweep
        for k, attr in ((0, B), (4, P), (8, D)):
            a = math.radians(self.sweep - k)
            d = 0.0
            while d <= R:
                r = cy - int(round(d * math.cos(a) / npr))
                c = cx + int(round(d * math.sin(a) / npc))
                if self.in_map(r, c):
                    self.put(r, c, "∙" if k else "•", attr)
                d += npc

        with self.lock:
            acs = list(self.aircraft.values())
            trails = {k: list(v) for k, v in self.trails.items()}

        # trails
        if self.show_trails:
            for ac in acs:
                for (tl, tn) in trails.get(ac["hex"], [])[:-1]:
                    r, c = self.to_screen(tl, tn)
                    if self.in_map(r, c):
                        self.put(r, c, "∙", D)

        # pass 1: aircraft glyphs (record occupied cells for label placement)
        occupied = set()
        self.screen_pos = {}
        sel_ac = None
        placed = []
        for ac in acs:
            plat, plon = self.predicted(ac)
            r, c = self.to_screen(plat, plon)
            if not self.in_map(r, c):
                continue
            self.screen_pos[ac["hex"]] = (r, c)
            occupied.add((r, c))
            trk = ac.get("track")
            glyph = ARROWS[int(((trk + 22.5) % 360) // 45)] if trk is not None else "◘"
            on_ground = ac.get("alt_baro") == "ground"
            if on_ground:
                glyph = "▪"
            brg = bearing_deg(self.lat, self.lon, plat, plon)
            swept = (self.sweep - brg) % 360 < 70
            selected = ac["hex"] == self.selected
            if is_emergency(ac):
                attr = RED | curses.A_BLINK
            elif selected:
                attr = ACC
                sel_ac = ac
            elif on_ground:
                attr = D
            else:
                attr = B if swept else P
            placed.append((ac, r, c, glyph, attr, selected, on_ground))

        # airports (drawn under aircraft)
        if self.show_airports:
            for code, alat, alon in AIRPORTS:
                r, c = self.to_screen(alat, alon)
                if self.in_map(r, c):
                    self.put(r, c, "◆", WHITE)
                    if not any((r, c + k) in occupied for k in range(1, 4)):
                        self.put(r, c + 1, code, curses.color_pair(6), maxx=right)
                        occupied.update((r, c + k) for k in range(0, 4))

        self.put(cy, cx, "╋", B)

        for ac, r, c, glyph, attr, selected, _ in placed:
            if selected:
                self.put(r, c - 1, "[", ACC)
                self.put(r, c + 1, "]", ACC)
            self.put(r, c, glyph, attr | (curses.A_REVERSE if selected else 0))

        # pass 2: data blocks, selected/emergency first, skipping any that would collide
        def prio(item):
            ac, r, c, _, _, selected, on_ground = item
            return (not selected, not is_emergency(ac), on_ground,
                    haversine_nm(self.lat, self.lon, ac["lat"], ac["lon"]))
        for ac, r, c, glyph, attr, selected, on_ground in sorted(placed, key=prio):
            if not (selected or is_emergency(ac) or (self.labels and not on_ground)):
                continue
            l1 = callsign(ac)
            l2 = f"{fl_text(ac)} {int(ac.get('gs') or 0):03d}"
            width = max(len(l1), len(l2)) + 1
            cells = {(r + dr, c + 2 + k) for dr in (0, 1) for k in range(width)}
            if not selected and (cells & occupied or c + 2 + width > right + 1 or r + 1 > bot):
                continue
            occupied |= cells
            self.put(r, c + 2, l1, attr, maxx=right)
            if r + 1 <= bot:
                self.put(r + 1, c + 2, l2, ACC if selected else attr & ~curses.A_BOLD, maxx=right)

        if self.selected and self.follow and sel_ac is None:
            for ac in acs:
                if ac["hex"] == self.selected:
                    sel_ac = ac

        # follow mode: keep the selected aircraft centered
        if self.follow and self.selected:
            for ac in acs:
                if ac["hex"] == self.selected:
                    with self.lock:
                        self.lat, self.lon = self.predicted(ac)

        # coordinates readout inside the map box
        ns = "N" if self.lat >= 0 else "S"
        ew = "E" if self.lon >= 0 else "W"
        self.put(bot + 1, left, f" CTR {abs(self.lat):07.3f}{ns} {abs(self.lon):08.3f}{ew} ", D)

        # traffic panel
        if panel:
            self.draw_panel(mw, h, B, P, D, ACC, ACCINV, RED)

        # status line
        age = int(time.time() - self.fetched_at) if self.fetched_at else -1
        link_attr = B if self.link == "OK" else RED if self.link == "ERR" else P
        st = f" RNG {R:>3}NM │ TGT {len(acs):>3} │ "
        self.put(h - 2, 0, " " * (w - 1), P)
        self.put(h - 2, 0, st, B)
        x = len(st)
        lt = f"LINK ■ {self.link}" + (f" {self.link_err}" if self.link_err else f" {age}s" if age >= 0 else "")
        self.put(h - 2, x, lt, link_attr | (curses.A_BLINK if self.link == "ERR" else 0))
        x += len(lt)
        flags = f" │ {PHOSPHORS[self.phosphor][0]}" + (" │ FOLLOW" if self.follow else "")
        self.put(h - 2, x, flags, P)
        x += len(flags)
        if self.message and time.time() < self.message_until:
            self.put(h - 2, x, f" │ {self.message}", ACC)

        # bottom line: help or zip prompt
        self.put(h - 1, 0, " " * (w - 1), INV)
        if self.mode == "zip":
            cursor = "█" if int(time.time() * 2) % 2 else " "
            self.put(h - 1, 0, f" ENTER ZIP CODE ▶ {self.zip_buf}{cursor}   [ENTER] CONFIRM  [ESC] CANCEL", ACCINV)
        else:
            help_txt = (" ←↑↓→ PAN  DRAG MOUSE  +/- ZOOM  Z ZIP  H HOME  TAB SELECT  F FOLLOW  "
                        "L LABELS  T TRAILS  X APTS  P PHOSPHOR  I PANEL  Q QUIT")
            self.put(h - 1, 0, help_txt, INV)

    def draw_panel(self, x0, h, B, P, D, ACC, ACCINV, RED):
        x = x0 + 2
        inner = 38
        acs = self.sorted_aircraft()
        sel = next((a for a in acs if a["hex"] == self.selected), None)
        detail_h = 12 if sel else 0
        list_top = 2
        list_bot = h - 5 - detail_h
        self.put(list_top, x, f"{'CALLSIGN':<8} {'TYPE':<4} {'ALT':>6} {'GS':>3} {'HDG':>3} {'DST':>4}", B)
        self.put(list_top + 1, x, "─" * inner, D)
        rows = list_bot - (list_top + 2) + 1
        start = 0
        if sel:
            idx = acs.index(sel)
            if idx >= rows:
                start = idx - rows + 1
        for i, ac in enumerate(acs[start:start + max(0, rows)]):
            r = list_top + 2 + i
            d = haversine_nm(self.lat, self.lon, ac["lat"], ac["lon"])
            trk = ac.get("track")
            line = (f"{callsign(ac)[:8]:<8} {(ac.get('t') or '----')[:4]:<4} {alt_text(ac):>6} "
                    f"{int(ac.get('gs') or 0):>3} {int(trk) if trk is not None else 0:03d} {d:>4.0f}")
            if ac["hex"] == self.selected:
                attr = ACCINV
            elif is_emergency(ac):
                attr = RED
            else:
                attr = P
            self.put(r, x, line.ljust(inner), attr)
        if not acs:
            self.put(list_top + 3, x, "  NO TRAFFIC ON SCOPE" if self.link == "OK" else "  ACQUIRING SIGNAL...", D)
        if sel:
            y = h - 4 - detail_h
            self.put(y, x0 + 1, "═" * (inner + 2), P)
            self.put(y, x + 1, f"[ TARGET {callsign(sel)} ]", ACC)
            d = haversine_nm(self.lat, self.lon, sel["lat"], sel["lon"])
            b = bearing_deg(self.lat, self.lon, sel["lat"], sel["lon"])
            if self.home:
                d = haversine_nm(self.home[0], self.home[1], sel["lat"], sel["lon"])
                b = bearing_deg(self.home[0], self.home[1], sel["lat"], sel["lon"])
            rate = sel.get("baro_rate", sel.get("geom_rate"))
            rows = [
                ("REG", sel.get("r") or "-", "HEX", sel["hex"].upper()),
                ("TYPE", sel.get("t") or "-", "SQWK", sel.get("squawk") or "-"),
                ("ALT", alt_text(sel) + " FT", "V/S", f"{int(rate):+,}" if rate is not None else "-"),
                ("GS", f"{int(sel.get('gs') or 0)} KT", "TRK", f"{int(sel.get('track') or 0):03d}°"),
                ("LAT", f"{sel['lat']:.4f}", "LON", f"{sel['lon']:.4f}"),
                ("RNG", f"{d:.1f} NM", "BRG", f"{b:03.0f}°"),
                ("CAT", sel.get("category") or "-", "SRC", (sel.get("type") or "-").split("_")[0].upper()),
            ]
            for i, (k1, v1, k2, v2) in enumerate(rows):
                self.put(y + 2 + i, x, f"{k1:<4}", P)
                self.put(y + 2 + i, x + 5, f"{v1:<14}", B)
                self.put(y + 2 + i, x + 20, f"{k2:<4}", P)
                self.put(y + 2 + i, x + 25, f"{v2}", B)
            if is_emergency(sel):
                self.put(y + 10, x, "!!! EMERGENCY SQUAWK !!!", RED | curses.A_BLINK)
            else:
                self.put(y + 10, x, "F FOLLOW  C CENTER  ESC CLEAR", D)

    # ---------- input ----------
    def handle_key(self, ch):
        if self.mode == "zip":
            if ch in (27,):
                self.mode = "radar"
                self.zip_buf = ""
            elif ch in (curses.KEY_BACKSPACE, 127, 8):
                self.zip_buf = self.zip_buf[:-1]
            elif ch in (10, 13, curses.KEY_ENTER):
                if len(self.zip_buf) == 5:
                    self.lookup_zip(self.zip_buf)
                    self.mode = "radar"
                    self.zip_buf = ""
                else:
                    self.flash("ZIP MUST BE 5 DIGITS")
            elif 48 <= ch <= 57 and len(self.zip_buf) < 5:
                self.zip_buf += chr(ch)
            return

        step = RANGES[self.range_idx] / 4.0
        k = chr(ch).lower() if 0 <= ch < 256 else None
        if k == "q":
            self.running = False
        elif ch in (curses.KEY_UP,) or k in ("w", "k"):
            self.pan_nm(step, 0)
        elif ch in (curses.KEY_DOWN,) or k in ("s", "j"):
            self.pan_nm(-step, 0)
        elif ch in (curses.KEY_LEFT,) or k in ("a",):
            self.pan_nm(0, -step)
        elif ch in (curses.KEY_RIGHT,) or k in ("d",):
            self.pan_nm(0, step)
        elif k in ("+", "="):
            self.zoom(-1)
        elif k in ("-", "_"):
            self.zoom(1)
        elif k == "z":
            self.mode = "zip"
            self.zip_buf = ""
        elif k == "h":
            if self.home:
                with self.lock:
                    self.lat, self.lon = self.home
                    self.follow = False
                self.wake.set()
                self.flash("RETURNED HOME")
        elif ch == 9:
            self.cycle(1)
        elif ch == curses.KEY_BTAB:
            self.cycle(-1)
        elif ch == 27:
            self.selected = None
            self.follow = False
        elif k == "f" and self.selected:
            self.follow = not self.follow
            self.flash("FOLLOW ON" if self.follow else "FOLLOW OFF")
        elif k == "c" and self.selected:
            ac = self.aircraft.get(self.selected)
            if ac:
                with self.lock:
                    self.lat, self.lon = self.predicted(ac)
                self.wake.set()
        elif k == "l":
            self.labels = not self.labels
        elif k == "t":
            self.show_trails = not self.show_trails
        elif k == "i":
            self.show_panel = not self.show_panel
        elif k == "p":
            self.phosphor = (self.phosphor + 1) % len(PHOSPHORS)
            self.setup_colors()
            self.save_config()
        elif k == "r":
            self.wake.set()
            self.flash("REFRESH")
        elif k == "x":
            self.show_airports = not self.show_airports
        elif ch == curses.KEY_MOUSE:
            self.handle_mouse()

    def handle_mouse(self):
        try:
            _, mx, my, _, bs = curses.getmouse()
        except curses.error:
            return
        b4 = getattr(curses, "BUTTON4_PRESSED", 0)
        b5 = getattr(curses, "BUTTON5_PRESSED", 0x200000)
        if bs & b4:
            self.zoom(-1)
            return
        if b5 and bs & b5:
            self.zoom(1)
            return
        if bs & curses.BUTTON1_PRESSED:
            self.drag = (my, mx, my, mx)
            return
        if bs & curses.REPORT_MOUSE_POSITION and self.drag:
            sy, sx, ly, lx = self.drag
            if (my, mx) != (ly, lx):
                self.pan_cells(my - ly, -(mx - lx))
                self.drag = (sy, sx, my, mx)
            return
        if bs & (curses.BUTTON1_RELEASED | curses.BUTTON1_CLICKED):
            if self.drag:
                sy, sx, ly, lx = self.drag
                if (my, mx) != (ly, lx):
                    self.pan_cells(my - ly, -(mx - lx))
                moved = (my, mx) != (sy, sx)
            else:
                moved = False
            self.drag = None
            if not moved:
                best, bd = None, 9
                for hx, (r, c) in self.screen_pos.items():
                    dd = abs(r - my) * 2 + abs(c - mx)
                    if dd < bd:
                        best, bd = hx, dd
                if best:
                    self.selected = best
                elif self.geom and self.geom["left"] <= mx <= self.geom["right"]:
                    pass

    # ---------- main ----------
    def boot(self):
        lines = [
            "SKYSCOPE TERMINAL 1.0.0  (C) NOVALABS AIRSPACE SYSTEMS",
            "",
            "MEMORY TEST ............ 640K OK",
            "VECTOR DISPLAY ......... PHOSPHOR READY",
            "1090 MHZ RECEIVER ...... ONLINE",
            "ADS-B UPLINK ........... ADSB.LOL NETWORK",
            "GEOCODER ............... ZIPPOPOTAM",
            "",
            "INITIALIZING RADAR SCOPE",
        ]
        B = curses.color_pair(1) | curses.A_BOLD
        self.scr.erase()
        self.scr.timeout(0)
        for i, line in enumerate(lines):
            self.put(2 + i, 4, line, B)
            self.scr.refresh()
            time.sleep(0.12)
            if self.scr.getch() != -1:
                return
        for n in range(24):
            self.put(2 + len(lines), 29, "█" * n, B)
            self.scr.refresh()
            time.sleep(0.02)
        time.sleep(0.25)

    def run(self):
        curses.curs_set(0)
        curses.start_color()
        self.setup_colors()
        self.scr.keypad(True)
        curses.mousemask(curses.ALL_MOUSE_EVENTS | curses.REPORT_MOUSE_POSITION)
        curses.mouseinterval(0)
        sys.stdout.write("\033[?1002h")  # report mouse motion while a button is held
        sys.stdout.flush()
        self.boot()
        threading.Thread(target=self.feed_loop, daemon=True).start()
        self.wake.set()
        self.scr.timeout(100)
        try:
            while self.running:
                self.sweep = (self.sweep + 6) % 360
                self.draw()
                self.scr.refresh()
                ch = self.scr.getch()
                while ch != -1 and self.running:
                    if ch != curses.KEY_RESIZE:
                        self.handle_key(ch)
                    self.scr.timeout(0)
                    ch = self.scr.getch()
                self.scr.timeout(100)
        finally:
            self.running = False
            self.wake.set()
            sys.stdout.write("\033[?1002l")
            sys.stdout.flush()


def main():
    zip_arg = None
    if len(sys.argv) > 1:
        z = sys.argv[1].strip()
        if not (len(z) == 5 and z.isdigit()):
            print("usage: skyscope --tui [5-DIGIT ZIP]")
            sys.exit(1)
        zip_arg = z
    locale.setlocale(locale.LC_ALL, "")
    os.environ.setdefault("ESCDELAY", "25")
    curses.wrapper(lambda scr: App(scr, zip_arg).run())
    print("SKYSCOPE OFFLINE. 73.")


if __name__ == "__main__":
    main()
