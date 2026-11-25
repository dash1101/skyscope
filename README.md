<div align="center">

# <img src="web/icon.svg" width="48" height="48" alt="" align="top"> SkyScope

**A retro 80s radar for the planes over your house.**

Type in a ZIP code and a glowing vector radar lights up with every aircraft around you, live. Drag the map
anywhere, zoom from the runway to 250 miles out, lock on to a plane and follow it across the scope. It looks like
a terminal from 1984, but it's in full color.

![License: source-available](https://img.shields.io/badge/license-source--available-ff3df2)
![Python 3.8+](https://img.shields.io/badge/python-3.8%2B-22e5ff)
![Platforms](https://img.shields.io/badge/platforms-Linux%20%7C%20macOS%20%7C%20Windows-ffb020)
[![Web](https://img.shields.io/badge/web-dash1101.github.io%2Fskyscope-7dff5a)](https://dash1101.github.io/skyscope/)

![The radar over Los Angeles: a glowing amber scope with range rings and a cyan sweep over the coastline, about 130 aircraft as colored silhouettes with callsigns, the traffic list and a locked-on target card](docs/hero.png)

</div>

## ✨ Highlights

- **Live traffic, near you**: every plane the [adsb.lol](https://adsb.lol) receiver network can hear, updated every
  few seconds and moved smoothly between updates along its heading and speed.
- **Enter a ZIP, go**: any US ZIP code centers the scope there and becomes home (**H** brings you back). A link
  like `?zip=90210` opens straight onto that place.
- **A map you can move**: drag to pan, scroll or pinch to zoom from 2 to 250 nautical miles, or use the arrow keys.
  Coastlines, borders, state lines and (zoomed in) county lines are drawn as vector outlines.
- **Colors that mean something**: each plane is colored by altitude, from orange on approach through green and cyan
  to violet and magenta at cruise, with a legend to match. Planes on the ground fade to grey.
- **Drawn, not dotted**: real top-down silhouettes, sized by aircraft class and turned to their heading, a line
  showing where each one will be in a minute, helicopters with spinning rotors, and fading trails behind them.
- **A proper radar scope**: range rings, bearing ticks, a sweep that lights up the planes it passes, and data blocks
  (callsign, flight level, climbing or descending, ground speed) that move out of each other's way.
- **Lock on**: click a plane, or **Tab** through them nearest first, to see its registration, type, operator,
  squawk, climb rate, speed and how far it is from home. **F** follows it across the map. Emergency squawks
  (7500, 7600, 7700) flash red.
- **Four palettes** (**P**): Synthwave, Phosphor green, Amber and Ice.
- **Works on a phone**: the layout stacks on a narrow screen, with touch drag and pinch zoom.
- **A terminal edition too**: `skyscope --tui` runs the same radar as a real text-mode TUI, in your terminal.

## 📸 A look around

<table>
<tr>
<td width="62%"><img src="docs/palettes.png" alt="The Amber palette over New York City: Manhattan, the rivers and Long Island in amber outlines, planes at JFK, LaGuardia and Newark, and a target card"><br><sub><b>Amber</b>, zoomed in over New York. Press P to switch palettes.</sub></td>
<td width="38%"><img src="docs/mobile.png" alt="The Ice palette on a phone-sized screen, centered on O'Hare, with the traffic list underneath"><br><sub><b>On a phone</b>: Ice palette at O'Hare.</sub></td>
</tr>
</table>

## 📦 Install

SkyScope runs on your own computer: a small launcher serves the radar to your browser and relays the flight feed to
it (the feeds don't allow web pages to call them directly). All it needs is **Python 3.8 or newer**. Nothing else
to install, no accounts, no keys.

**Linux / macOS** (no sudo; installs to `~/.local/share/skyscope` and adds a `skyscope` command):
```bash
curl -fsSL https://raw.githubusercontent.com/dash1101/skyscope/main/scripts/get.sh | bash
```
**Windows**, in PowerShell (per-user, no admin; adds a Start menu shortcut and a `skyscope` command, then starts it):
```powershell
irm https://raw.githubusercontent.com/dash1101/skyscope/main/scripts/get.ps1 | iex
```
Then run `skyscope`. It opens the radar at `http://127.0.0.1:8784`. Remove it on Linux and macOS with the same
command plus `-s -- --remove`, or on Windows by deleting `%LOCALAPPDATA%\skyscope` and the Start menu shortcut.

**Or straight from the repo:**
```bash
git clone https://github.com/dash1101/skyscope && cd skyscope
python3 skyscope.py
```

The page is also at **[dash1101.github.io/skyscope](https://dash1101.github.io/skyscope/)**. It shows live
traffic when the launcher is running on the same computer (the browser may ask to let it reach your local
network). Without the launcher it shows the map only.

### Options

| Command | What it does |
|---|---|
| `skyscope` | Start the launcher and open the radar in your browser |
| `skyscope --tui [ZIP]` | The terminal edition instead |
| `skyscope --port 9000` | Serve on another port (default 8784) |
| `skyscope --host 0.0.0.0` | Share it with other devices on your home network, like a phone or a TV. Anyone who can reach the computer can open it |
| `skyscope --no-browser` | Don't open a browser (for a home server) |

## 🕹 Controls

| Key | | Key | |
|---|---|---|---|
| Drag, ← ↑ ↓ →, WASD | Move the map | **Tab** / **Shift+Tab** | Next / previous plane, nearest first |
| Scroll, pinch, **+** **−** | Zoom | Click a plane or row | Lock on |
| **Z** | Enter a ZIP | **F** | Follow the locked-on plane |
| **H** | Back home | **C** | Center on it |
| **L** | Labels on/off | **Esc** | Let go |
| **T** | Trails on/off | **P** | Next palette |
| **M** | Map: full, outlines, off | **R** | Refresh now |

The terminal edition uses the same keys (**X** shows or hides airports, **I** the side panel), and the mouse to drag,
click and scroll.

## 🛠 How it works

`skyscope.py` is a Python standard-library web server. It serves `web/` and answers `/api/feed` by asking the
[adsb.lol](https://adsb.lol) API for aircraft within a radius of the view's center, caching each answer for a few
seconds so several tabs share one request. The feed allows one request every few seconds from each address, and the
launcher keeps to that (it waits when the feed says to, and serves its last answer meanwhile). ZIP codes are looked
up with [Zippopotam.us](https://zippopotam.us).

The page is plain HTML, CSS and JavaScript on a canvas, no build step. Map outlines come from
[world-atlas](https://github.com/topojson/world-atlas) (Natural Earth) and [us-atlas](https://github.com/topojson/us-atlas)
(US Census Bureau), and the font is [VT323](https://fonts.google.com/specimen/VT323).

## 🔒 Privacy

No accounts, no ads, no analytics or tracking, no cookies. Your home ZIP and settings stay in your browser. To work,
SkyScope sends the area you're looking at (a latitude, longitude and radius) to adsb.lol, the ZIP you type to
Zippopotam.us, and loads the map outlines and font from jsDelivr and Google Fonts.

## 📜 License

Source-available, all rights reserved: see [LICENSE](LICENSE). The code is here to read and learn from, and SkyScope
is free to use for personal, non-commercial use. Copying, redistributing, publishing modified versions or passing it
off as someone else's work is not allowed without written permission. Flight data is from adsb.lol under the
[Open Database License](https://opendatacommons.org/licenses/odbl/). SkyScope is for fun: never use it for
navigation or safety.

## 🤖 LLM notice

A Large Language Model was used to assist in the development of this project.
