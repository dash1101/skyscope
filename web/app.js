/* SkyScope: a retro radar for live local flight tracking.
   Talks to the launcher (skyscope.py) for the flight feed; the map is vector
   data from Natural Earth (world-atlas) and the US Census (us-atlas). */
"use strict";

const VERSION = "1.0.0";
const CDN = "https://cdn.jsdelivr.net/npm/";
const ZIP_URL = "https://api.zippopotam.us/us/";
const LAUNCHER_PORT = 8784;
const POLL_MS = 6000;
const MIN_RANGE = 2, MAX_RANGE = 250;
const ALT_STOPS = [0, 2000, 5000, 10000, 20000, 30000, 40000, 45000];

const THEMES = [
  { name: "SYNTHWAVE",
    css: { "--bg": "#05060d", "--panel": "#090b18", "--line": "#2b3170", "--line-hi": "#5560d8", "--text": "#dfe7ff", "--dim": "#7681bd",
           "--c1": "#22e5ff", "--c2": "#ff3df2", "--c3": "#ffb020", "--c4": "#7dff5a" },
    alt: ["#ff5a36", "#ffb020", "#f4ff3a", "#7dff5a", "#22e5ff", "#5b7bff", "#b26bff", "#ff3df2"],
    bg: "#05060d", land: "#0c0f2b", coast: "#22e5ffaa", border: "#ff3df2", state: "#ff3df277", county: "#6b5bd633",
    grid: "#20285a", gridText: "#4a5494", ring: "#ffb020", ringText: "#ffb020cc", sweep: [34, 229, 255],
    airport: "#ffffff", apText: "#c9d2ff", center: "#7dff5a", ground: "#7d86a8", select: "#ff3df2" },
  { name: "PHOSPHOR",
    css: { "--bg": "#020a04", "--panel": "#03100a", "--line": "#0f4a22", "--line-hi": "#1fa64a", "--text": "#b6ffc8", "--dim": "#3f9a5c",
           "--c1": "#39ff6a", "--c2": "#b6ff3a", "--c3": "#e6ff8a", "--c4": "#39ff6a" },
    alt: ["#2d8a45", "#39b85a", "#45d86c", "#5cff80", "#86ff9e", "#b0ffbe", "#d4ffdc", "#ffffff"],
    bg: "#020a04", land: "#04170b", coast: "#39ff6aaa", border: "#39ff6a", state: "#39ff6a66", county: "#39ff6a22",
    grid: "#0c3318", gridText: "#2c7a44", ring: "#39ff6a", ringText: "#39ff6acc", sweep: [57, 255, 106],
    airport: "#e6ffec", apText: "#9cffb4", center: "#b6ff3a", ground: "#2c7a44", select: "#e6ff8a" },
  { name: "AMBER",
    css: { "--bg": "#0a0602", "--panel": "#120a03", "--line": "#4a2c08", "--line-hi": "#b86a12", "--text": "#ffe0b0", "--dim": "#a8742e",
           "--c1": "#ffb020", "--c2": "#ff7a1a", "--c3": "#ffd36b", "--c4": "#ffc04a" },
    alt: ["#b8520f", "#d8680f", "#ff7a1a", "#ff9a2a", "#ffb020", "#ffc84d", "#ffdc85", "#fff0c4"],
    bg: "#0a0602", land: "#170d03", coast: "#ffb020aa", border: "#ffb020", state: "#ffb02066", county: "#ffb02022",
    grid: "#3a2306", gridText: "#8a5a1e", ring: "#ff7a1a", ringText: "#ff9a2acc", sweep: [255, 176, 32],
    airport: "#fff0d8", apText: "#ffd59a", center: "#ffd36b", ground: "#8a5a1e", select: "#fff0c4" },
  { name: "ICE",
    css: { "--bg": "#03070d", "--panel": "#06101c", "--line": "#183a5e", "--line-hi": "#3f8ad8", "--text": "#e4f3ff", "--dim": "#6f9cc4",
           "--c1": "#7fd8ff", "--c2": "#ffffff", "--c3": "#a8c8ff", "--c4": "#7fffe0" },
    alt: ["#6f9cc4", "#7fb6e8", "#7fd8ff", "#7fffe0", "#a8e8ff", "#c8d8ff", "#e0e8ff", "#ffffff"],
    bg: "#03070d", land: "#081626", coast: "#7fd8ffaa", border: "#7fd8ff", state: "#7fd8ff66", county: "#7fd8ff22",
    grid: "#122a44", gridText: "#3f6c94", ring: "#a8c8ff", ringText: "#a8c8ffcc", sweep: [127, 216, 255],
    airport: "#ffffff", apText: "#c8e4ff", center: "#7fffe0", ground: "#3f6c94", select: "#ffffff" },
];

// Major US airports as landmarks: [code, lat, lon]
const AIRPORTS = [
  ["ATL", 33.6407, -84.4277], ["LAX", 33.9416, -118.4085], ["ORD", 41.9742, -87.9073], ["DFW", 32.8998, -97.0403],
  ["DEN", 39.8561, -104.6737], ["JFK", 40.6413, -73.7781], ["SFO", 37.6213, -122.3790], ["SEA", 47.4502, -122.3088],
  ["LAS", 36.0840, -115.1537], ["MCO", 28.4312, -81.3081], ["EWR", 40.6895, -74.1745], ["CLT", 35.2144, -80.9473],
  ["PHX", 33.4342, -112.0116], ["IAH", 29.9902, -95.3368], ["MIA", 25.7959, -80.2870], ["BOS", 42.3656, -71.0096],
  ["MSP", 44.8848, -93.2223], ["FLL", 26.0742, -80.1506], ["DTW", 42.2162, -83.3554], ["PHL", 39.8744, -75.2424],
  ["LGA", 40.7769, -73.8740], ["BWI", 39.1774, -76.6684], ["SLC", 40.7899, -111.9791], ["SAN", 32.7338, -117.1933],
  ["IAD", 38.9531, -77.4565], ["DCA", 38.8512, -77.0402], ["MDW", 41.7868, -87.7522], ["TPA", 27.9755, -82.5332],
  ["PDX", 45.5898, -122.5951], ["HNL", 21.3245, -157.9251], ["STL", 38.7499, -90.3748], ["BNA", 36.1263, -86.6774],
  ["AUS", 30.1975, -97.6664], ["DAL", 32.8471, -96.8518], ["HOU", 29.6454, -95.2789], ["OAK", 37.7126, -122.2197],
  ["SJC", 37.3639, -121.9289], ["SMF", 38.6951, -121.5908], ["SNA", 33.6762, -117.8675], ["BUR", 34.1975, -118.3585],
  ["LGB", 33.8177, -118.1516], ["ONT", 34.0560, -117.6012], ["MCI", 39.2976, -94.7139], ["RDU", 35.8801, -78.7880],
  ["CLE", 41.4058, -81.8539], ["CMH", 39.9980, -82.8919], ["IND", 39.7173, -86.2944], ["PIT", 40.4915, -80.2329],
  ["CVG", 39.0489, -84.6678], ["MKE", 42.9472, -87.8966], ["SAT", 29.5337, -98.4698], ["MSY", 29.9934, -90.2580],
  ["ABQ", 35.0402, -106.6092], ["TUS", 32.1161, -110.9410], ["ANC", 61.1743, -149.9962], ["JAX", 30.4941, -81.6879],
  ["RSW", 26.5362, -81.7552], ["PBI", 26.6832, -80.0956], ["MEM", 35.0421, -89.9792], ["SDF", 38.1744, -85.7360],
  ["OKC", 35.3931, -97.6007], ["OMA", 41.3032, -95.8941], ["BOI", 43.5644, -116.2228], ["RNO", 39.4991, -119.7681],
  ["BDL", 41.9389, -72.6832], ["PVD", 41.7240, -71.4282], ["BUF", 42.9405, -78.7322], ["ALB", 42.7483, -73.8017],
  ["ORF", 36.8946, -76.2012], ["RIC", 37.5052, -77.3197], ["CHS", 32.8986, -80.0405], ["SAV", 32.1276, -81.2021],
  ["BHM", 33.5629, -86.7535], ["TUL", 36.1984, -95.8881], ["LIT", 34.7294, -92.2243], ["ELP", 31.8072, -106.3776],
  ["GEG", 47.6199, -117.5338], ["DSM", 41.5340, -93.6631], ["VNY", 34.2098, -118.4897], ["SMO", 34.0158, -118.4513],
  ["HPN", 41.0670, -73.7076], ["TEB", 40.8501, -74.0608], ["ISP", 40.7952, -73.1002], ["PAE", 47.9063, -122.2816],
];

// Top-down airliner silhouette pointing north, roughly 20 units long.
const PLANE = [[0, -10], [1.4, -7], [1.4, -2], [9.5, 2.2], [9.5, 3.6], [1.4, 1.6], [1.1, 6], [4, 8.4], [4, 9.6], [0, 8.7],
  [-4, 9.6], [-4, 8.4], [-1.1, 6], [-1.4, 1.6], [-9.5, 3.6], [-9.5, 2.2], [-1.4, -2], [-1.4, -7]];
const HELI_TYPES = new Set(("AS50 AS55 AS65 AS32 AS3B B06 B06T B407 B412 B427 B429 B430 B47G B505 BK17 EC20 EC25 EC30 EC35 EC45 EC55 EC75 " +
  "EXPL H125 H130 H135 H145 H155 H160 H175 H500 H60 UH1 UH60 R22 R44 R66 S76 S92 S61 S70 A109 A119 A139 A149 A169 A189 AW09 MD52 MD60 " +
  "NH90 HUCO GAZL ALO3 CH47 V22").split(" "));
const isHeli = (ac) => ac.category === "A7" || HELI_TYPES.has(ac.t);
const CAT_SCALE = { A1: 0.62, A2: 0.78, A3: 0.95, A4: 1.05, A5: 1.25, A6: 0.9 };

// ---------------------------------------------------------------- storage
const store = {
  get(k, d) { try { const v = localStorage.getItem("skyscope." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("skyscope." + k, JSON.stringify(v)); } catch { /* private window */ } },
};

// ---------------------------------------------------------------- state
const S = {
  lat: 39.8283, lon: -98.5795, range: 250,
  home: null, place: "NO LOCATION SET", zip: "",
  aircraft: new Map(), fetchedAt: 0, trails: new Map(), lastSeen: new Map(),
  selected: null, follow: false, labels: true, showTrails: true, mapMode: 0, // 0 full, 1 borders only, 2 off
  theme: 0, sweep: 0, link: "WAIT", linkErr: "", api: null, offline: false, dismissed: false,
  msg: "", msgUntil: 0, backoff: 0,
};
const saved = store.get("home", null);
if (saved && typeof saved.lat === "number") {
  S.home = { lat: saved.lat, lon: saved.lon }; S.lat = saved.lat; S.lon = saved.lon;
  S.place = saved.place || S.place; S.zip = saved.zip || "";
  S.range = 40;
}
S.range = clamp(store.get("range", S.range), MIN_RANGE, MAX_RANGE);
S.theme = clamp(store.get("theme", 0) | 0, 0, THEMES.length - 1);
S.mapMode = clamp(store.get("mapMode", 0) | 0, 0, 2);
S.labels = store.get("labels", true);
S.showTrails = store.get("trails", true);
const T = () => THEMES[S.theme];

// ---------------------------------------------------------------- helpers
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rad = (d) => d * Math.PI / 180;

function haversineNm(a1, o1, a2, o2) {
  const p1 = rad(a1), p2 = rad(a2), dp = p2 - p1, dl = rad(o2 - o1);
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 3440.065 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}
function bearing(a1, o1, a2, o2) {
  const p1 = rad(a1), p2 = rad(a2), dl = rad(o2 - o1);
  const x = Math.sin(dl) * Math.cos(p2), y = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
}
function hexToRgb(h) { const n = parseInt(h.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function altOf(ac) { const a = ac.alt_baro ?? ac.alt_geom; return a === "ground" ? "ground" : (typeof a === "number" ? a : null); }
function onGround(ac) { return altOf(ac) === "ground"; }
function altColor(ac) {
  const a = altOf(ac);
  if (a === "ground") return T().ground;
  if (a == null) return T().alt[0];
  const pal = T().alt;
  if (a <= ALT_STOPS[0]) return pal[0];
  for (let i = 1; i < ALT_STOPS.length; i++) {
    if (a <= ALT_STOPS[i]) {
      const f = (a - ALT_STOPS[i - 1]) / (ALT_STOPS[i] - ALT_STOPS[i - 1]);
      const c1 = hexToRgb(pal[i - 1]), c2 = hexToRgb(pal[i]);
      return `rgb(${c1.map((v, k) => Math.round(v + (c2[k] - v) * f)).join(",")})`;
    }
  }
  return pal[pal.length - 1];
}
function callsign(ac) { return (ac.flight || "").trim() || ac.r || (ac.hex || "??????").toUpperCase(); }
function altText(ac) { const a = altOf(ac); return a === "ground" ? "GND" : a == null ? "----" : a.toLocaleString("en-US"); }
function flText(ac) {
  const a = altOf(ac);
  if (a === "ground") return "GND";
  if (a == null) return "---";
  const vr = ac.baro_rate ?? ac.geom_rate ?? 0;
  return String(Math.max(0, Math.round(a / 100))).padStart(3, "0") + (vr > 300 ? "↑" : vr < -300 ? "↓" : " ");
}
function isEmergency(ac) { return ["7500", "7600", "7700"].includes(ac.squawk) || (ac.emergency && ac.emergency !== "none"); }
function flash(text, ms = 3500) { S.msg = text; S.msgUntil = Date.now() + ms; }

function predicted(ac) {
  let { lat, lon } = ac;
  const gs = ac.gs, trk = ac.track ?? ac.true_heading;
  if (gs == null || trk == null || onGround(ac)) return [lat, lon];
  const dt = Math.min(20, (Date.now() - S.fetchedAt) / 1000 + (ac.seen_pos || 0));
  const d = gs * dt / 3600;
  lat += d * Math.cos(rad(trk)) / 60;
  lon += d * Math.sin(rad(trk)) / (60 * Math.max(0.01, Math.cos(rad(ac.lat))));
  return [lat, lon];
}

// ---------------------------------------------------------------- canvas & projection
const canvas = $("map"), ctx = canvas.getContext("2d");
const geoCanvas = document.createElement("canvas"), gctx = geoCanvas.getContext("2d");
let W = 0, H = 0, DPR = 1, geoKey = "";

function resize() {
  const r = canvas.getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = Math.max(1, r.width); H = Math.max(1, r.height);
  for (const c of [canvas, geoCanvas]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
  geoKey = "";
}
new ResizeObserver(resize).observe(canvas);

function view() {
  const R = Math.min(W, H) / 2 * 0.9;          // radius of the scope ring, px
  const scale = R / S.range;                     // px per nm
  const kx = 60 * Math.cos(rad(S.lat)) * scale, ky = 60 * scale;
  return { cx: W / 2, cy: H / 2, R, scale, kx, ky };
}
function toXY(v, lat, lon) { return [v.cx + (lon - S.lon) * v.kx, v.cy - (lat - S.lat) * v.ky]; }
function toLatLon(v, x, y) { return [S.lat - (y - v.cy) / v.ky, S.lon + (x - v.cx) / v.kx]; }
function visRadiusNm() { const v = view(); return Math.hypot(W, H) / 2 / v.scale; }

// ---------------------------------------------------------------- vector map data
const GEO = { land: null, world: null, states: null, counties: null, loading: false, countiesLoading: false };

function toLines(geom) {
  const out = [];
  const add = (coords) => {
    if (coords.length < 2) return;
    const pts = new Float64Array(coords.length * 2);
    let a0 = 90, a1 = -90, o0 = 180, o1 = -180;
    coords.forEach(([lo, la], i) => {
      pts[i * 2] = lo; pts[i * 2 + 1] = la;
      if (la < a0) a0 = la; if (la > a1) a1 = la; if (lo < o0) o0 = lo; if (lo > o1) o1 = lo;
    });
    out.push({ pts, a0, a1, o0, o1 });
  };
  const walk = (g) => {
    if (!g) return;
    if (g.type === "FeatureCollection") g.features.forEach((f) => walk(f.geometry));
    else if (g.type === "Feature") walk(g.geometry);
    else if (g.type === "LineString") add(g.coordinates);
    else if (g.type === "MultiLineString" || g.type === "Polygon") g.coordinates.forEach(add);
    else if (g.type === "MultiPolygon") g.coordinates.forEach((p) => p.forEach(add));
  };
  walk(geom);
  return out;
}
async function getJSON(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.json(); }
async function loadGeo() {
  if (GEO.loading || typeof topojson === "undefined") return;
  GEO.loading = true;
  try {
    const [w, us] = await Promise.all([getJSON(CDN + "world-atlas@2.0.2/countries-50m.json"), getJSON(CDN + "us-atlas@3.0.1/states-10m.json")]);
    GEO.land = toLines(topojson.feature(w, w.objects.land));
    GEO.world = toLines(topojson.mesh(w, w.objects.countries));
    GEO.states = toLines(topojson.mesh(us, us.objects.states, (a, b) => a !== b));
    geoKey = "";
  } catch (e) { flash("MAP DATA UNAVAILABLE"); GEO.loading = false; }
}
async function loadCounties() {
  if (GEO.counties || GEO.countiesLoading || typeof topojson === "undefined") return;
  GEO.countiesLoading = true;
  try {
    const c = await getJSON(CDN + "us-atlas@3.0.1/counties-10m.json");
    GEO.counties = toLines(topojson.mesh(c, c.objects.counties, (a, b) => a !== b && ((a.id / 1000) | 0) === ((b.id / 1000) | 0)));
    geoKey = "";
  } catch { GEO.countiesLoading = false; }
}

function tracePaths(g, v, lines, b, close) {
  g.beginPath();
  for (const L of lines) {
    if (L.a1 < b.a0 || L.a0 > b.a1 || L.o1 < b.o0 || L.o0 > b.o1) continue;
    const p = L.pts;
    let [px, py] = [v.cx + (p[0] - S.lon) * v.kx, v.cy - (p[1] - S.lat) * v.ky];
    g.moveTo(px, py);
    for (let i = 2; i < p.length; i += 2) {
      const x = v.cx + (p[i] - S.lon) * v.kx, y = v.cy - (p[i + 1] - S.lat) * v.ky;
      if (Math.abs(x - px) + Math.abs(y - py) < 0.8 && i < p.length - 2) continue;
      g.lineTo(x, y); px = x; py = y;
    }
    if (close) g.closePath();
  }
}

function niceStep(x) {
  const steps = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10];
  return steps.find((s) => s >= x) || 10;
}

function drawGeo(v) {
  const key = [S.lat.toFixed(5), S.lon.toFixed(5), S.range.toFixed(3), W, H, S.theme, S.mapMode, !!GEO.states, !!GEO.counties].join("|");
  if (key === geoKey) return;
  geoKey = key;
  const g = gctx, th = T();
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.fillStyle = th.bg; g.fillRect(0, 0, W, H);
  const dLat = H / 2 / v.ky, dLon = W / 2 / v.kx;
  const b = { a0: S.lat - dLat, a1: S.lat + dLat, o0: S.lon - dLon, o1: S.lon + dLon };

  // graticule
  const step = niceStep(dLat / 3);
  g.strokeStyle = th.grid; g.lineWidth = 1; g.setLineDash([2, 6]);
  g.beginPath();
  for (let a = Math.ceil(b.a0 / step) * step; a <= b.a1; a += step) { const y = v.cy - (a - S.lat) * v.ky; g.moveTo(0, y); g.lineTo(W, y); }
  for (let o = Math.ceil(b.o0 / step) * step; o <= b.o1; o += step) { const x = v.cx + (o - S.lon) * v.kx; g.moveTo(x, 0); g.lineTo(x, H); }
  g.stroke(); g.setLineDash([]);
  g.fillStyle = th.gridText; g.font = "15px VT323, monospace"; g.textBaseline = "top";
  const fmt = (n, p, q) => `${Math.abs(n).toFixed(step < 1 ? 2 : 0)}°${n >= 0 ? p : q}`;
  for (let a = Math.ceil(b.a0 / step) * step; a <= b.a1; a += step) g.fillText(fmt(a, "N", "S"), 4, v.cy - (a - S.lat) * v.ky + 2);
  for (let o = Math.ceil(b.o0 / step) * step; o <= b.o1; o += step) g.fillText(fmt(o, "E", "W"), v.cx + (o - S.lon) * v.kx + 3, H - 18);

  if (S.mapMode === 2 || !GEO.world) return;
  if (S.mapMode === 0 && GEO.land) {
    tracePaths(g, v, GEO.land, b, true);
    g.fillStyle = th.land; g.fill("evenodd");
  }
  if (S.mapMode === 0 && GEO.counties && S.range <= 70) {
    tracePaths(g, v, GEO.counties, b, false);
    g.strokeStyle = th.county; g.lineWidth = 1; g.stroke();
  }
  if (GEO.states) {
    tracePaths(g, v, GEO.states, b, false);
    g.strokeStyle = th.state; g.lineWidth = 1.2; g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]);
  }
  tracePaths(g, v, GEO.world, b, false);
  g.strokeStyle = th.coast; g.lineWidth = 1.6;
  g.shadowColor = th.coast; g.shadowBlur = 6; g.stroke(); g.shadowBlur = 0;
}

// ---------------------------------------------------------------- frame
const screenPos = new Map();
let lastFrame = performance.now();

function frame(now) {
  const dt = Math.min(100, now - lastFrame); lastFrame = now;
  S.sweep = (S.sweep + dt * 0.06) % 360;           // one turn every 6 s
  if (S.follow && S.selected && S.aircraft.has(S.selected)) [S.lat, S.lon] = predicted(S.aircraft.get(S.selected));
  if (S.mapMode === 0 && S.range <= 70) loadCounties();
  const v = view(), th = T();
  drawGeo(v);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(geoCanvas, 0, 0);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawScope(v, th);
  drawAirports(v, th);
  drawTraffic(v, th);
  requestAnimationFrame(frame);
}

function drawScope(v, th) {
  const { cx, cy, R } = v;
  // range rings across the whole screen
  const ringNm = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => s >= S.range / 4) || 100;
  const maxR = Math.hypot(W, H) / 2;
  ctx.font = "16px VT323, monospace"; ctx.textBaseline = "bottom"; ctx.textAlign = "left";
  for (let d = ringNm; d * v.scale <= maxR; d += ringNm) {
    const r = d * v.scale;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = th.ring + (r <= R + 1 ? "66" : "2a"); ctx.lineWidth = 1; ctx.setLineDash([3, 5]); ctx.stroke();
    ctx.fillStyle = th.ringText; ctx.fillText(`${d}NM`, cx + r * 0.7071 + 3, cy - r * 0.7071 - 1);
  }
  ctx.setLineDash([]);
  // main scope ring and bearing ticks
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.strokeStyle = th.ring + "cc"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.beginPath();
  for (let b = 0; b < 360; b += 5) {
    const a = rad(b - 90), len = b % 30 === 0 ? 10 : b % 10 === 0 ? 6 : 3;
    ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.lineTo(cx + Math.cos(a) * (R - len), cy + Math.sin(a) * (R - len));
  }
  ctx.stroke();
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "17px VT323, monospace";
  for (let b = 0; b < 360; b += 30) {
    const a = rad(b - 90), lbl = { 0: "N", 90: "E", 180: "S", 270: "W" }[b] || String(b).padStart(3, "0");
    ctx.fillStyle = lbl.length === 1 ? th.ring : th.ringText;
    ctx.fillText(lbl, cx + Math.cos(a) * (R + 13), cy + Math.sin(a) * (R + 13));
  }
  // crosshair
  ctx.strokeStyle = th.ring + "40"; ctx.lineWidth = 1; ctx.beginPath();
  ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();

  // sweep
  const [r, g, b] = th.sweep, a = rad(S.sweep - 90), tail = rad(70);
  if (ctx.createConicGradient) {
    const grad = ctx.createConicGradient(a - tail, cx, cy);
    const f = tail / (Math.PI * 2);
    grad.addColorStop(0, `rgba(${r},${g},${b},0)`);
    grad.addColorStop(f, `rgba(${r},${g},${b},0.28)`);
    grad.addColorStop(Math.min(1, f + 0.0005), `rgba(${r},${g},${b},0)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a - tail, a); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = `rgba(${r},${g},${b},0.9)`; ctx.lineWidth = 2;
  ctx.shadowColor = `rgb(${r},${g},${b})`; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke();
  ctx.shadowBlur = 0;

  // home marker (when panned away) and centre
  if (S.home) {
    const [hx, hy] = toXY(v, S.home.lat, S.home.lon);
    if (Math.hypot(hx - cx, hy - cy) > 4) {
      ctx.strokeStyle = th.center; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(hx, hy - 7); ctx.lineTo(hx + 6, hy - 1); ctx.lineTo(hx + 4, hy - 1); ctx.lineTo(hx + 4, hy + 5);
      ctx.lineTo(hx - 4, hy + 5); ctx.lineTo(hx - 4, hy - 1); ctx.lineTo(hx - 6, hy - 1); ctx.closePath(); ctx.stroke();
    }
  }
  ctx.strokeStyle = th.center; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 10, cy); ctx.lineTo(cx - 6, cy); ctx.moveTo(cx + 6, cy); ctx.lineTo(cx + 10, cy);
  ctx.moveTo(cx, cy - 10); ctx.lineTo(cx, cy - 6); ctx.moveTo(cx, cy + 6); ctx.lineTo(cx, cy + 10); ctx.stroke();
}

function drawAirports(v, th) {
  if (S.mapMode === 2) return;
  ctx.font = "16px VT323, monospace"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  for (const [code, la, lo] of AIRPORTS) {
    const [x, y] = toXY(v, la, lo);
    if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    ctx.strokeStyle = th.airport; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 2, y); ctx.lineTo(x + 2, y); ctx.stroke();
    ctx.fillStyle = th.apText; ctx.fillText(code, x + 8, y);
  }
}

function planePath(c, x, y, trk, s) {
  const a = rad(trk || 0), cs = Math.cos(a), sn = Math.sin(a);
  c.beginPath();
  PLANE.forEach(([px, py], i) => {
    const X = x + (px * cs - py * sn) * s, Y = y + (px * sn + py * cs) * s;
    i ? c.lineTo(X, Y) : c.moveTo(X, Y);
  });
  c.closePath();
}

function drawTraffic(v, th) {
  screenPos.clear();
  const placed = [];
  const now = Date.now();
  const blink = Math.floor(now / 500) % 2 === 0;

  // trails
  if (S.showTrails) {
    ctx.lineWidth = 1.4;
    for (const [hex, trail] of S.trails) {
      const ac = S.aircraft.get(hex);
      if (!ac || trail.length < 2) continue;
      const col = altColor(ac);
      const pts = trail.map(([la, lo]) => toXY(v, la, lo));
      pts.push(toXY(v, ...predicted(ac)));
      for (let i = 1; i < pts.length; i++) {
        ctx.globalAlpha = 0.08 + 0.55 * (i / pts.length);
        ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(...pts[i - 1]); ctx.lineTo(...pts[i]); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // aircraft
  const list = [...S.aircraft.values()];
  for (const ac of list) {
    const [la, lo] = predicted(ac);
    const [x, y] = toXY(v, la, lo);
    if (x < -30 || y < -30 || x > W + 30 || y > H + 30) continue;
    screenPos.set(ac.hex, [x, y]);
    const sel = ac.hex === S.selected, emg = isEmergency(ac), gnd = onGround(ac);
    const col = emg ? (blink ? "#ff3355" : "#ffffff") : altColor(ac);
    const brg = bearing(S.lat, S.lon, la, lo);
    const since = (S.sweep - brg + 360) % 360;
    const glow = Math.max(0, 1 - since / 140);
    const trk = ac.track ?? ac.true_heading;
    ctx.lineWidth = 1.3;
    ctx.shadowColor = col; ctx.shadowBlur = sel || emg ? 14 : 3 + glow * 12;
    if (isHeli(ac)) {                       // helicopter: body and rotor
      ctx.strokeStyle = col; ctx.fillStyle = col + "";
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
      const ra = now / 80;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(ra) * 8, y + Math.sin(ra) * 8); ctx.lineTo(x - Math.cos(ra) * 8, y - Math.sin(ra) * 8);
      ctx.moveTo(x + Math.cos(ra + 1.57) * 8, y + Math.sin(ra + 1.57) * 8); ctx.lineTo(x - Math.cos(ra + 1.57) * 8, y - Math.sin(ra + 1.57) * 8);
      ctx.stroke();
    } else if (trk == null) {
      ctx.strokeStyle = col; ctx.beginPath(); ctx.rect(x - 4, y - 4, 8, 8); ctx.stroke();
    } else {
      const s = (CAT_SCALE[ac.category] || 0.85) * (gnd ? 0.6 : 0.9) * (sel ? 1.25 : 1);
      planePath(ctx, x, y, trk, s);
      ctx.globalAlpha = gnd ? 0.35 : 0.3 + glow * 0.4;
      ctx.fillStyle = col; ctx.fill();
      ctx.globalAlpha = gnd ? 0.7 : 1;
      ctx.strokeStyle = col; ctx.stroke();
      ctx.globalAlpha = 1;
      // speed vector: where it will be in one minute
      if (!gnd && ac.gs && S.range <= 120) {
        const d = ac.gs / 60 * v.scale, a = rad(trk);
        ctx.shadowBlur = 0; ctx.globalAlpha = 0.6;
        ctx.beginPath(); ctx.moveTo(x + Math.sin(a) * 10, y - Math.cos(a) * 10);
        ctx.lineTo(x + Math.sin(a) * (10 + d), y - Math.cos(a) * (10 + d)); ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
    ctx.shadowBlur = 0;
    if (sel) {
      ctx.strokeStyle = th.select; ctx.lineWidth = 1.5;
      const r = 17, k = 6;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(x + sx * r, y + sy * (r - k)); ctx.lineTo(x + sx * r, y + sy * r); ctx.lineTo(x + sx * (r - k), y + sy * r);
      }
      ctx.stroke();
      ctx.setLineDash([4, 4]); ctx.lineDashOffset = -now / 60;
      ctx.beginPath(); ctx.arc(x, y, 23, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    placed.push({ ac, x, y, col, sel, emg, gnd });
  }

  // data blocks: selected and emergencies first, then nearest; skip any that would overlap
  ctx.font = "17px VT323, monospace"; ctx.textBaseline = "top"; ctx.textAlign = "left";
  const boxes = [];
  const pri = (p) => (p.sel ? 0 : p.emg ? 1 : 2) * 1e6 + Math.hypot(p.x - v.cx, p.y - v.cy);
  placed.sort((a, b) => pri(a) - pri(b));
  for (const p of placed) {
    boxes.push([p.x - 9, p.y - 9, p.x + 9, p.y + 9]);
  }
  for (const p of placed) {
    if (!(p.sel || p.emg || (S.labels && !p.gnd))) continue;
    const l1 = callsign(p.ac), l2 = `${flText(p.ac)} ${String(Math.round(p.ac.gs || 0)).padStart(3, "0")}`;
    const w = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + 4, h = 32;
    let spot = null;
    for (const [ox, oy] of [[14, -34], [14, 4], [-14 - w, -34], [-14 - w, 4]]) {
      const r = [p.x + ox, p.y + oy, p.x + ox + w, p.y + oy + h];
      const hit = boxes.some((b) => !(b[2] < r[0] || b[0] > r[2] || b[3] < r[1] || b[1] > r[3]) && !(Math.abs(b[0] + 9 - p.x) < 0.5 && Math.abs(b[1] + 9 - p.y) < 0.5));
      if (!hit || p.sel) { spot = r; break; }
    }
    if (!spot) continue;
    boxes.push(spot);
    const lx = spot[0] < p.x ? spot[2] : spot[0], ly = spot[1] < p.y ? spot[3] - 6 : spot[1] + 6;
    ctx.strokeStyle = p.col; ctx.globalAlpha = 0.6; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(p.x + Math.sign(lx - p.x) * 8, p.y + Math.sign(ly - p.y) * 8); ctx.lineTo(lx, ly); ctx.stroke();
    ctx.globalAlpha = 1;
    if (p.sel) { ctx.fillStyle = "#000c"; ctx.fillRect(spot[0] - 2, spot[1] - 1, w + 2, h + 1); }
    ctx.fillStyle = p.sel ? T().select : p.col;
    ctx.fillText(l1, spot[0], spot[1]);
    ctx.globalAlpha = 0.75; ctx.fillText(l2, spot[0], spot[1] + 15); ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- feed
let pollTimer = null, inFlight = false, again = false;

function candidateBases() {
  const host = location.hostname, local = [`http://127.0.0.1:${LAUNCHER_PORT}`, `http://localhost:${LAUNCHER_PORT}`];
  if (location.protocol.startsWith("http") && !host.endsWith("github.io")) return ["", ...local];
  return local;
}
async function findApi() {
  for (const base of candidateBases()) {
    try {
      const r = await fetch(base + "/api/hello", { cache: "no-store" });
      if (r.ok && (await r.json()).skyscope) { S.api = base; return true; }
    } catch { /* not there */ }
  }
  return false;
}
function schedule(ms) { clearTimeout(pollTimer); pollTimer = setTimeout(poll, ms); }
function refreshSoon() { schedule(600); }

async function poll() {
  if (inFlight) { again = true; return; }
  inFlight = true;
  try {
    if (S.api == null && !(await findApi())) {
      S.offline = true; S.link = "NONE"; showOverlay();
      return schedule(8000);
    }
    if (S.offline) { S.offline = false; S.dismissed = false; showOverlay(); }
    if (!S.home) { S.link = "WAIT"; return schedule(POLL_MS); }   // nothing to scan until there's a ZIP
    const r = Math.max(1, Math.min(250, Math.ceil(visRadiusNm())));
    let res;
    try {
      res = await fetch(`${S.api}/api/feed?lat=${S.lat.toFixed(4)}&lon=${S.lon.toFixed(4)}&r=${r}`, { cache: "no-store" });
    } catch {
      S.api = null; S.link = "ERR"; S.linkErr = "LAUNCHER LOST";
      return schedule(4000);
    }
    if (!res.ok) {
      S.link = "ERR"; S.linkErr = res.status === 429 ? "FEED BUSY, WAITING" : `HTTP ${res.status}`;
      S.backoff = Math.min(60000, (S.backoff || 4000) * 2);
      return schedule(POLL_MS + S.backoff);
    }
    const j = await res.json();
    S.link = "OK"; S.linkErr = ""; S.backoff = 0;
    schedule(POLL_MS);
    ingest(j.ac || j.aircraft || []);
  } catch (e) {
    console.error(e);
    schedule(POLL_MS + 5000);
  } finally {
    inFlight = false;
    if (again) { again = false; refreshSoon(); }
  }
}

function ingest(list) {
  const now = Date.now();
  const next = new Map();
  for (const a of list) {
    if (typeof a.lat !== "number" || typeof a.lon !== "number" || !a.hex) continue;
    next.set(a.hex, a);
    let t = S.trails.get(a.hex);
    if (!t) S.trails.set(a.hex, (t = []));
    const last = t[t.length - 1];
    if (!last || last[0] !== a.lat || last[1] !== a.lon) { t.push([a.lat, a.lon]); if (t.length > 40) t.shift(); }
    S.lastSeen.set(a.hex, now);
  }
  for (const [hex, ts] of S.lastSeen) if (now - ts > 120000) { S.lastSeen.delete(hex); S.trails.delete(hex); }
  S.aircraft = next; S.fetchedAt = now;
  if (S.selected && !next.has(S.selected)) S.follow = false;
  renderSide(true);
}

async function lookupZip(zip) {
  if (!/^\d{5}$/.test(zip)) { flash("ZIP MUST BE 5 DIGITS"); return; }
  flash(`LOCATING ${zip}…`, 8000);
  try {
    let j;
    try { j = await getJSON(ZIP_URL + zip); }
    catch { if (!S.api) throw new Error("no route"); j = await getJSON(`${S.api}/api/zip/${zip}`); }
    const p = j.places[0];
    S.lat = +p.latitude; S.lon = +p.longitude;
    S.home = { lat: S.lat, lon: S.lon }; S.zip = zip;
    S.place = `${p["place name"].toUpperCase()}, ${p["state abbreviation"]} ${zip}`;
    if (S.range > 80) S.range = 40;
    S.aircraft = new Map(); S.trails = new Map(); S.selected = null; S.follow = false;
    store.set("home", { lat: S.lat, lon: S.lon, place: S.place, zip }); store.set("range", S.range);
    flash(`LOCKED ON ${S.place}`);
    $("zip").value = ""; $("zip").blur();
    renderSide(true); refreshSoon();
  } catch { flash(`ZIP ${zip} NOT FOUND`); }
}

// ---------------------------------------------------------------- side panels
let sideAt = 0;
function sortedAircraft() {
  return [...S.aircraft.values()].map((ac) => ({ ac, d: haversineNm(S.lat, S.lon, ac.lat, ac.lon) })).sort((a, b) => a.d - b.d);
}
function renderSide(force) {
  if (!force && Date.now() - sideAt < 500) return;
  sideAt = Date.now();
  const rows = sortedAircraft();
  $("tgtCount").textContent = `${rows.length} TGT`;
  const tb = $("traffic").tBodies[0];
  if (!rows.length) {
    tb.innerHTML = `<tr class="empty"><td colspan="5">${S.offline ? "NO UPLINK" : S.link === "OK" ? "NO TRAFFIC ON SCOPE" : "ACQUIRING SIGNAL…"}</td></tr>`;
  } else {
    tb.innerHTML = rows.map(({ ac, d }) => {
      const cls = [ac.hex === S.selected ? "sel" : "", isEmergency(ac) ? "emg" : ""].join(" ");
      return `<tr class="${cls}" data-hex="${esc(ac.hex)}"><td class="cs" style="color:${altColor(ac)}">${esc(callsign(ac).slice(0, 8))}</td>` +
        `<td class="ty">${esc((ac.t || "----").slice(0, 4))}</td><td class="r" style="color:${altColor(ac)}">${esc(altText(ac))}</td>` +
        `<td class="r">${Math.round(ac.gs || 0)}</td><td class="r">${d.toFixed(d < 10 ? 1 : 0)}</td></tr>`;
    }).join("");
    const selRow = tb.querySelector("tr.sel");
    if (selRow && force) selRow.scrollIntoView({ block: "nearest" });
  }
  renderTarget();
  renderStats(rows);
}

function silhouetteSvg(ac) {
  const col = altColor(ac), trk = ac.track ?? ac.true_heading ?? 0;
  const pts = PLANE.map(([x, y]) => `${x},${y}`).join(" ");
  return `<svg width="64" height="64" viewBox="-14 -14 28 28" aria-hidden="true">
    <circle r="13" fill="none" stroke="${col}" stroke-opacity=".35" stroke-dasharray="1.5 2"/>
    <g transform="rotate(${trk})" style="filter:drop-shadow(0 0 2px ${col})">${isHeli(ac)
      ? `<ellipse rx="2.6" ry="4.2" fill="${col}" fill-opacity=".35" stroke="${col}" stroke-width=".8"/><line y1="3" y2="10" stroke="${col}" stroke-width=".9"/><line x1="-2" x2="2" y1="10" y2="10" stroke="${col}" stroke-width=".9"/><g stroke="${col}" stroke-width=".7"><line x1="-10" y1="-10" x2="10" y2="10"/><line x1="10" y1="-10" x2="-10" y2="10"/></g>`
      : `<polygon points="${pts}" fill="${col}" fill-opacity=".3" stroke="${col}" stroke-width=".8"/>`}</g></svg>`;
}

function renderTarget() {
  const box = $("target"), ac = S.selected && S.aircraft.get(S.selected);
  if (!ac) {
    $("targetTitle").textContent = "[ TARGET ]";
    box.innerHTML = `<div class="none">CLICK A PLANE OR PRESS TAB TO LOCK ON</div>`;
    return;
  }
  $("targetTitle").textContent = `[ TARGET ${callsign(ac)} ]`;
  const ref = S.home || { lat: S.lat, lon: S.lon };
  const d = haversineNm(ref.lat, ref.lon, ac.lat, ac.lon), b = bearing(ref.lat, ref.lon, ac.lat, ac.lon);
  const vr = ac.baro_rate ?? ac.geom_rate;
  const trk = ac.track ?? ac.true_heading;
  const kv = [
    ["REG", ac.r || "—", "HEX", (ac.hex || "").toUpperCase()],
    ["TYPE", ac.t || "—", "SQWK", ac.squawk || "—"],
    ["ALT", `${altText(ac)} FT`, "V/S", vr == null ? "—" : `${vr > 0 ? "+" : ""}${vr.toLocaleString("en-US")}`],
    ["GS", `${Math.round(ac.gs || 0)} KT`, "TRK", trk == null ? "—" : `${String(Math.round(trk)).padStart(3, "0")}°`],
    [S.home ? "FROM ⌂" : "RNG", `${d.toFixed(1)} NM`, "BRG", `${String(Math.round(b)).padStart(3, "0")}°`],
    ["POS", `${ac.lat.toFixed(3)}, ${ac.lon.toFixed(3)}`, "SRC", (ac.type || "—").split("_")[0].toUpperCase()],
  ];
  const desc = [ac.desc, ac.ownOp, ac.year].filter(Boolean).join(" · ");
  box.innerHTML = `<div class="thead">${silhouetteSvg(ac)}<div><div class="big" style="color:${altColor(ac)}">${esc(callsign(ac))}</div>` +
    `<div class="desc">${esc(desc || "NO AIRFRAME DATA")}</div></div></div>` +
    `<div class="kv">${kv.map(([k1, v1, k2, v2]) => `<span class="k">${k1}</span><span class="v">${esc(v1)}</span><span class="k">${k2}</span><span class="v">${esc(v2)}</span>`).join("")}</div>` +
    (isEmergency(ac) ? `<div class="emgbanner">!!! EMERGENCY SQUAWK ${esc(ac.squawk || "")} !!!</div>` : "") +
    `<div class="acts"><button data-act="follow" class="${S.follow ? "on" : ""}">F FOLLOW</button><button data-act="center">C CENTER</button><button data-act="clear">ESC CLEAR</button></div>`;
}

function renderStats(rows) {
  const air = rows.filter(({ ac }) => !onGround(ac));
  const hi = air.reduce((m, r) => (!m || (altOf(r.ac) ?? -1) > (altOf(m.ac) ?? -1) ? r : m), null);
  const fast = air.reduce((m, r) => (!m || (r.ac.gs || 0) > (m.ac.gs || 0) ? r : m), null);
  const near = air[0];
  const cell = (k, r, f) => `<span><span class="k">${k}</span> ${r ? `<span style="color:${altColor(r.ac)}">${esc(callsign(r.ac))}</span> ${f(r)}` : "—"}</span>`;
  $("stats").innerHTML =
    cell("HIGH", hi, (r) => altText(r.ac)) + cell("FAST", fast, (r) => `${Math.round(r.ac.gs)}KT`) +
    cell("NEAR", near, (r) => `${r.d.toFixed(1)}NM`) + `<span><span class="k">AIR/GND</span> ${air.length}/${rows.length - air.length}</span>`;
}

function renderStatus() {
  const age = S.fetchedAt ? Math.round((Date.now() - S.fetchedAt) / 1000) : null;
  const link = S.link === "OK" ? `<span class="ok">LINK ■ OK ${age}s</span>`
    : S.link === "ERR" ? `<span class="err">LINK ■ ${esc(S.linkErr || "ERR")}</span>`
    : S.link === "NONE" ? `<span class="err">LINK ■ NO LAUNCHER</span>` : `<span class="wait">LINK ■ WAIT</span>`;
  const ns = S.lat >= 0 ? "N" : "S", ew = S.lon >= 0 ? "E" : "W";
  const mapName = ["MAP FULL", "MAP LINES", "MAP OFF"][S.mapMode];
  const msg = S.msg && Date.now() < S.msgUntil ? `<span class="msg">» ${esc(S.msg)}</span>` : (!S.home ? `<span class="msg">» ENTER A ZIP CODE TO BEGIN</span>` : "");
  $("status").innerHTML = `<span>RNG ${S.range.toFixed(S.range < 10 ? 1 : 0)}NM</span><span>TGT ${S.aircraft.size}</span>${link}` +
    `<span>${T().name}</span><span>${mapName}</span>${S.follow ? `<span class="ok">FOLLOW</span>` : ""}${msg}`;
  $("hudCenter").textContent = `CTR ${Math.abs(S.lat).toFixed(3)}°${ns} ${Math.abs(S.lon).toFixed(3)}°${ew}`;
  $("hudRange").textContent = `SCOPE ${S.range.toFixed(S.range < 10 ? 1 : 0)} NM`;
  $("rangeTitle").textContent = `${S.range.toFixed(S.range < 10 ? 1 : 0)} NM`;
  $("place").textContent = `◄ ${S.place} ►`;
  const d = new Date();
  $("clockUtc").textContent = d.toISOString().slice(11, 19) + "Z";
  $("clockLocal").textContent = d.toTimeString().slice(0, 8) + " LCL";
  for (const [act, on] of [["follow", S.follow], ["labels", S.labels], ["trails", S.showTrails], ["map", S.mapMode !== 2]]) {
    document.querySelector(`.keys [data-act="${act}"]`)?.classList.toggle("on", on);
  }
}

function showOverlay() {
  const o = $("overlay");
  if (!S.offline || S.dismissed) { o.classList.add("hidden"); return; }
  const hosted = location.hostname.endsWith("github.io");
  o.innerHTML = `<div class="card">
    <h2>▓ NO UPLINK ▓</h2>
    <p>SkyScope reaches the flight feed through a small launcher that runs on your computer. The feeds don't let web pages call them directly.</p>
    <p class="dim">Linux / macOS</p>
    <pre>curl -fsSL https://raw.githubusercontent.com/dash1101/skyscope/main/scripts/get.sh | bash</pre>
    <p class="dim">Windows (PowerShell)</p>
    <pre>irm https://raw.githubusercontent.com/dash1101/skyscope/main/scripts/get.ps1 | iex</pre>
    <p>Then run <code>skyscope</code>. It opens the radar in your browser.</p>
    ${hosted ? `<p class="dim">Already running it? Open <a href="http://127.0.0.1:${LAUNCHER_PORT}/">127.0.0.1:${LAUNCHER_PORT}</a>, or allow this page to reach your local network if the browser asks.</p>` : ""}
    <p><button data-act="retry">RETRY</button> <button data-act="dismiss">LOOK AROUND ANYWAY</button></p>
  </div>`;
  o.classList.remove("hidden");
}

// ---------------------------------------------------------------- input
function zoomBy(f, ax, ay) {
  const v0 = view();
  const anchor = ax != null ? toLatLon(v0, ax, ay) : null;
  const next = clamp(S.range * f, MIN_RANGE, MAX_RANGE);
  if (next === S.range) return;
  S.range = next;
  if (anchor && !S.follow) {
    const v1 = view();
    S.lat = anchor[0] + (ay - v1.cy) / v1.ky;
    S.lon = anchor[1] - (ax - v1.cx) / v1.kx;
  }
  store.set("range", S.range);
  refreshSoon();
}
function panNm(north, east) {
  S.follow = false;
  S.lat = clamp(S.lat + north / 60, -85, 85);
  S.lon += east / (60 * Math.max(0.01, Math.cos(rad(S.lat))));
  S.lon = ((S.lon + 540) % 360) - 180;
  refreshSoon();
}
function select(hex) { S.selected = hex; if (!hex) S.follow = false; renderSide(true); }
function cycle(dir) {
  const rows = sortedAircraft();
  if (!rows.length) return;
  const i = rows.findIndex((r) => r.ac.hex === S.selected);
  select(rows[i < 0 ? (dir > 0 ? 0 : rows.length - 1) : (i + dir + rows.length) % rows.length].ac.hex);
}
function act(a) {
  const ac = S.selected && S.aircraft.get(S.selected);
  switch (a) {
    case "zoomin": zoomBy(1 / 1.5); break;
    case "zoomout": zoomBy(1.5); break;
    case "pan": flash("DRAG THE MAP, OR USE THE ARROW KEYS / WASD"); break;
    case "zip": $("zip").focus(); break;
    case "home": if (S.home) { S.lat = S.home.lat; S.lon = S.home.lon; S.follow = false; flash("RETURNED HOME"); refreshSoon(); } else $("zip").focus(); break;
    case "next": cycle(1); break;
    case "follow": if (ac) { S.follow = !S.follow; flash(S.follow ? `FOLLOWING ${callsign(ac)}` : "FOLLOW OFF"); renderTarget(); } else flash("SELECT A PLANE FIRST"); break;
    case "center": if (ac) { [S.lat, S.lon] = predicted(ac); refreshSoon(); } break;
    case "clear": select(null); break;
    case "labels": S.labels = !S.labels; store.set("labels", S.labels); break;
    case "trails": S.showTrails = !S.showTrails; store.set("trails", S.showTrails); break;
    case "map": S.mapMode = (S.mapMode + 1) % 3; store.set("mapMode", S.mapMode); break;
    case "theme": S.theme = (S.theme + 1) % THEMES.length; store.set("theme", S.theme); applyTheme(); flash(`PALETTE ${T().name}`); break;
    case "retry": S.api = null; S.dismissed = false; flash("SEARCHING FOR LAUNCHER…"); schedule(0); break;
    case "dismiss": S.dismissed = true; showOverlay(); break;
  }
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (b) { act(b.dataset.act); return; }
  const row = e.target.closest("tr[data-hex]");
  if (row) {
    select(row.dataset.hex);
    const p = screenPos.get(row.dataset.hex);
    if (!p || p[0] < 0 || p[1] < 0 || p[0] > W || p[1] > H) act("center");
  }
});
$("zipForm").addEventListener("submit", (e) => { e.preventDefault(); lookupZip($("zip").value.trim()); });
$("zip").addEventListener("input", (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 5); });

document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") { if (e.key === "Escape") e.target.blur(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const step = S.range / 4, k = e.key.toLowerCase();
  const map = {
    arrowup: () => panNm(step, 0), w: () => panNm(step, 0), arrowdown: () => panNm(-step, 0), s: () => panNm(-step, 0),
    arrowleft: () => panNm(0, -step), a: () => panNm(0, -step), arrowright: () => panNm(0, step), d: () => panNm(0, step),
    "+": () => act("zoomin"), "=": () => act("zoomin"), "-": () => act("zoomout"), "_": () => act("zoomout"),
    z: () => act("zip"), h: () => act("home"), f: () => act("follow"), c: () => act("center"), l: () => act("labels"),
    t: () => act("trails"), m: () => act("map"), p: () => act("theme"), r: () => { refreshSoon(); flash("REFRESH"); },
    escape: () => act("clear"), tab: () => cycle(e.shiftKey ? -1 : 1),
  };
  if (map[k]) { e.preventDefault(); map[k](); }
});

// drag to pan, wheel / pinch to zoom, click to select
const pointers = new Map();
let dragMoved = 0, pinchDist = 0;
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
  dragMoved = 0;
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchDist = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  canvas.classList.add("dragging");
});
canvas.addEventListener("pointermove", (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const cur = [e.offsetX, e.offsetY];
  pointers.set(e.pointerId, cur);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinchDist > 0 && d > 0) zoomBy(pinchDist / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    pinchDist = d; dragMoved += 10; return;
  }
  const dx = cur[0] - prev[0], dy = cur[1] - prev[1];
  dragMoved += Math.abs(dx) + Math.abs(dy);
  if (dragMoved > 3) {
    const v = view();
    S.follow = false;
    S.lon -= dx / v.kx; S.lat = clamp(S.lat + dy / v.ky, -85, 85);
    refreshSoon();
  }
});
function endPointer(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  if (!pointers.size) canvas.classList.remove("dragging");
  if (e.type === "pointerup" && dragMoved <= 3 && !pointers.size) {
    let best = null, bd = 18;
    for (const [hex, [x, y]] of screenPos) { const d = Math.hypot(x - e.offsetX, y - e.offsetY); if (d < bd) { bd = d; best = hex; } }
    select(best);
  }
}
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomBy(Math.pow(1.0015, e.deltaY), e.offsetX, e.offsetY); }, { passive: false });

// ---------------------------------------------------------------- theme, boot, start
function applyTheme() {
  const th = T();
  for (const [k, v] of Object.entries(th.css)) document.documentElement.style.setProperty(k, v);
  document.querySelector('meta[name="theme-color"]').content = th.bg;
  $("altbar").style.background = `linear-gradient(90deg, ${th.ground} 0 8%, ${th.alt.map((c, i) => `${c} ${8 + i / (th.alt.length - 1) * 92}%`).join(", ")})`;
  geoKey = "";
  renderSide(true);
}

function boot() {
  const el = $("boot");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || sessionStorage.getItem("skyscope.booted")) { el.remove(); return; }
  try { sessionStorage.setItem("skyscope.booted", "1"); } catch { /* fine */ }
  const lines = [
    `<span class="c2">SKYSCOPE ${VERSION}</span>  (C) NOVALABS AIRSPACE SYSTEMS`, "",
    "MEMORY TEST .............. <span class='c4'>640K OK</span>",
    "VECTOR DISPLAY ........... <span class='c4'>READY</span>",
    "1090 MHZ RECEIVER ........ <span class='c4'>ONLINE</span>",
    "ADS-B UPLINK ............. <span class='c3'>ADSB.LOL NETWORK</span>",
    "CARTOGRAPHY .............. <span class='c3'>NATURAL EARTH / US CENSUS</span>", "",
    "INITIALIZING RADAR SCOPE <span class='c2'>████████████████</span>",
  ];
  let i = 0;
  const done = () => { el.classList.add("gone"); setTimeout(() => el.remove(), 400); removeEventListener("keydown", done); };
  addEventListener("keydown", done, { once: true });
  el.addEventListener("click", done);
  const tick = () => { if (i <= lines.length) { el.innerHTML = lines.slice(0, i++).join("\n"); setTimeout(tick, 110); } else setTimeout(done, 350); };
  tick();
}

applyTheme();
boot();
resize();
loadGeo();
renderSide(true);
setInterval(() => { renderStatus(); renderSide(false); }, 250);
renderStatus();
const qzip = new URLSearchParams(location.search).get("zip");
if (qzip && /^\d{5}$/.test(qzip) && qzip !== S.zip) lookupZip(qzip);
else if (!S.home) setTimeout(() => $("zip").focus(), 300);
document.fonts?.ready.then(() => { geoKey = ""; });
schedule(0);
requestAnimationFrame(frame);
