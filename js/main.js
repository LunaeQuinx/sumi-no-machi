/* Sumi no Machi: camera, input, rendering and glue between Sim, Art, UI and Audio. */
window.SUMI = window.SUMI || {};
(function () {
  "use strict";
  const { DATA, Sim, Art, UI, Audio: Snd } = SUMI;
  const TAU = Math.PI * 2, HW = 32, HH = 16;
  const Dev = SUMI.Dev || null;        // js/dev.js, only there when the address ends in ?dev. It has saves of its own
  const SAVE_KEY = Dev ? Dev.saveKey : 'sumi-no-machi-ink-v1';   // its own save, apart from the first edition
  const DAY_MS = 240000;
  // the ground is one big picture; phones get a slightly softer one to spare their memory
  const GROUND_SCALE = Math.min(screen.width, screen.height) < 700 ? 1.4 : 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rnd = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const cv = document.getElementById('c'), ctx = cv.getContext('2d');
  const back = document.createElement('canvas'), ground = document.createElement('canvas');
  const N = DATA.GRID, PLOTS = N / DATA.PLOT;
  const WORLD = { x: -N * HW, y: -HH - 8, w: N * HW * 2, h: N * HH * 2 + 24 };

  let W = 0, H = 0, DPR = 1, g = null;
  const cam = { x: 0, y: 11 * 32, z: 1 };
  let groundDirty = true, order = [], stack = [], orderKey = '', floats = [], people = [];
  let mode = { mode: 'normal' }, ghost = null, selected = null, resetting = false, dayStart = Date.now();
  let plan = null;                       // the road being slid out, not built yet
  let guest = null, tour = 9;          // tour: 0 the opening, 1..8 Genbei's lessons, 9 finished
  let wash = null;                     // the pale town of the opening: null, or { t0 } with t0 = when the colour starts to spread
  const WASH_MS = 3200;

  const iso = (x, y) => [(x - y) * HW, (x + y) * HH];
  const toWorld = (sx, sy) => [(sx - W / 2) / cam.z + cam.x, (sy - H / 2) / cam.z + cam.y];
  const toScreen = (wx, wy) => [(wx - cam.x) * cam.z + W / 2, (wy - cam.y) * cam.z + H / 2];
  function tileOf(wx, wy) {
    const a = wx / HW, b = wy / HH;
    return [Math.round((a + b) / 2), Math.round((b - a) / 2)];
  }
  const inGrid = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const plotOf = (x, y) => Math.floor(x / DATA.PLOT) + PLOTS * Math.floor(y / DATA.PLOT);
  const isRoad = (x, y) => !!g.roads[x + ',' + y];
  const size = b => b.arch ? b : Sim.dim(b.type, b.flip);   // a turned gate has a turned footprint
  const centre = b => { const d = size(b); return iso(b.x + (d.w - 1) / 2, b.y + (d.h - 1) / 2); };
  const now = () => Date.now();

  /* ---------- saving ---------- */
  let town = '';                        // the name the player gave the village
  const tidy = n => String(n == null ? '' : n).replace(/\s+/g, ' ').trim().slice(0, 20);
  function save() {
    if (!g || resetting) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ at: now(), g: Sim.serialize(g), tour, town })); } catch (e) { /* storage blocked */ }
  }
  function load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { s = null; }
    const t = now();
    town = s && typeof s.town === 'string' ? tidy(s.town) : '';
    g = Sim.create(s && s.g ? s.g : null, t);
    tour = !(s && s.g) ? 0 : s.tour >= 0 && s.tour < 9 ? Math.floor(s.tour) : 9;   // towns saved before the opening existed never see it
    Sim.tick(g, t);
    return s && s.g && s.at ? Math.max(0, (t - s.at) / 1000) : 0;
  }

  /* ---------- layout ---------- */
  function limitCam() {
    cam.z = clamp(cam.z, 0.45, 2.4);
    cam.x = clamp(cam.x, -N * HW * 0.8, N * HW * 0.8);
    cam.y = clamp(cam.y, 0, N * HH * 2);
  }
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.floor(W * DPR); cv.height = Math.floor(H * DPR);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    back.width = W; back.height = H;
    Art.paper(back.getContext('2d'), W, H);
  }
  function zoomAt(sx, sy, k) {
    const [wx, wy] = toWorld(sx, sy);
    cam.z = clamp(cam.z * k, 0.45, 2.4);
    cam.x = wx - (sx - W / 2) / cam.z;
    cam.y = wy - (sy - H / 2) / cam.z;
    limitCam();
  }
  function lookAt(wx, wy) { cam.x = wx; cam.y = wy; limitCam(); }

  /* ---------- ground: baked once per change ---------- */
  function bakeGround() { groundDirty = false; Art.ground(ground, WORLD, GROUND_SCALE, g); }

  /* ---------- painter's order: a true occlusion sort, since footprints differ. An arched bridge is one long thing in it,
     so its own pieces can never land on each other: stack = buildings and bridges, order = only the buildings ---------- */
  function sortBuildings() {
    findSpans();
    const key = g.buildings.map(b => b.id + ':' + b.x + ',' + b.y + (b.flip ? 'f' : '')).join('|') + '/' + [...spans].join();
    if (key === orderKey) return;
    orderKey = key;
    const list = g.buildings.concat([...spans].map(x => ({ arch: true, id: 'arch' + x, x, y: DATA.RIVER.y, w: 1, h: DATA.RIVER.h }))).sort((a, b) => (a.x + a.y) - (b.x + b.y));
    const seen = new Set(), out = [];
    const visit = b => {
      if (seen.has(b.id)) return;
      seen.add(b.id);
      for (const a of list) if (a !== b && behind(a, b)) visit(a);
      out.push(b);
    };
    list.forEach(visit);
    stack = out; order = out.filter(b => !b.arch);
  }
  function behind(a, b) {
    const da = size(a), db = size(b);
    const aBefore = a.x + da.w <= b.x || a.y + da.h <= b.y;
    const bBefore = b.x + db.w <= a.x || b.y + db.h <= a.y;
    return aBefore && !bBefore;
  }

  /* ---------- people ---------- */
  function stepPeople(dt) {
    const roads = Object.keys(g.roads);
    const want = Dev && Dev.crowd ? (roads.length ? Dev.crowd : 0) : Math.min(26, Math.ceil(Sim.info(g).pop / 3), Math.floor(roads.length * 0.7));
    people = people.filter(p => isRoad(p.x, p.y) && isRoad(p.tx, p.ty));
    if (people.length > want) people.length = want;
    while (people.length < want) {
      const [x, y] = roads[Math.floor(Math.random() * roads.length)].split(',').map(Number);
      people.push({ x, y, tx: x, ty: y, t: 1, kind: Math.floor(Math.random() * 5), sp: 0.55 + Math.random() * 0.35, side: Math.random() < 0.5 ? -4 : 4, ph: Math.random() * 9 });
    }
    for (const p of people) {
      p.t += dt * p.sp; p.ph += dt * p.sp;
      if (p.t < 1) continue;
      const px = p.x, py = p.y;
      p.x = p.tx; p.y = p.ty; p.t = 0;
      let opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(d => [p.x + d[0], p.y + d[1]]).filter(q => isRoad(q[0], q[1]));
      if (opts.length > 1) opts = opts.filter(q => q[0] !== px || q[1] !== py);
      if (opts.length) [p.tx, p.ty] = opts[Math.floor(Math.random() * opts.length)];
    }
  }

  /* ---------- the traveller: walks in from the far end of the road, waits near the middle, walks out again ---------- */
  function wayIn() {
    const roads = Object.keys(g.roads); if (!roads.length) return null;
    const c = g.buildings.reduce((a, b) => [a[0] + b.x, a[1] + b.y], [0, 0]).map(v => v / g.buildings.length), near = k => { const p = k.split(',').map(Number); return Math.hypot(p[0] - c[0], p[1] - c[1]); };
    const goal = roads.reduce((a, k) => near(k) < near(a) ? k : a), from = { [goal]: null }, line = [goal]; let last = goal;
    for (let i = 0; i < line.length; i++) { last = line[i]; const [x, y] = last.split(',').map(Number); for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + d[0]) + ',' + (y + d[1]); if (g.roads[k] && !(k in from)) { from[k] = last; line.push(k); } } }
    const path = []; for (let k = last; k; k = from[k]) path.push(k.split(',').map(Number)); return path;   // first tile = the edge of town, last = the waiting place
  }
  let firstLook = true;                  // someone already waiting when the game opens is not made to walk in again
  /* helpers walk round buildings to the nearest roof that needs them, do what is in reach, rest, and go again */
  const hands = {};
  // cheapest way from a tile to the side of a building: roads are quickest, walls are only crossed when there is no way round
  function route(sx, sy, b) {
    const wall = new Set();
    for (const o of g.buildings) { const d = size(o), p = Sim.passOf(o.type, o.x, o.y, o.flip); for (let x = o.x; x < o.x + d.w; x++) for (let y = o.y; y < o.y + d.h; y++) if (!p || p[0] !== x || p[1] !== y) wall.add(x + y * N); }
    const d = size(b), goals = new Set(), dry = (x, y) => !Sim.wet(x, y) || isRoad(x, y);
    for (let x = b.x - 1; x <= b.x + d.w; x++) for (let y = b.y - 1; y <= b.y + d.h; y++) {
      const side = (x < b.x || x >= b.x + d.w) !== (y < b.y || y >= b.y + d.h);
      if (side && dry(x, y) && x >= 0 && y >= 0 && x < N && y < N && !wall.has(x + y * N)) goals.add(x + y * N);
    }
    if (!goals.size) goals.add(b.x + b.y * N);
    const R = DATA.RIVER; if (R) for (let y = R.y; y < R.y + R.h; y++) for (let x = 0; x < N; x++) if (!isRoad(x, y)) wall.add(x + y * N);   // nobody walks on water
    const start = sx + sy * N, cost = new Map([[start, 0]]), from = new Map(), open = [[0, start]], push = (c, k) => {   // a small binary heap
      let i = open.push([c, k]) - 1; while (i) { const u = (i - 1) >> 1; if (open[u][0] <= c) break; open[i] = open[u]; i = u; } open[i] = [c, k];
    }, pop = () => {
      const top = open[0], last = open.pop(); if (!open.length) return top; let i = 0;
      for (;;) { let c = i * 2 + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1][0] < open[c][0]) c++; if (open[c][0] >= last[0]) break; open[i] = open[c]; i = c; }
      open[i] = last; return top;
    };
    while (open.length) {
      const [c, k] = pop(); if (c > cost.get(k)) continue;
      if (goals.has(k)) { const path = []; for (let p = k; p !== start; p = from.get(p)) path.unshift([p % N, Math.floor(p / N)]); return path; }
      const x = k % N, y = Math.floor(k / N);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = x + dx, z = y + dy; if (a < 0 || z < 0 || a >= N || z >= N) continue;
        const nk = a + z * N, nc = c + (wall.has(nk) ? 40 : isRoad(a, z) ? 1 : 1.6);
        if (nc < (cost.has(nk) ? cost.get(nk) : Infinity)) { cost.set(nk, nc); from.set(nk, k); push(nc, nk); }
      }
    }
    return [];
  }
  /* arched bridges: which columns, the pieces to draw, and how high someone on one stands */
  let spans = new Set(), spansKey = null, decks = [];
  function findSpans() {
    const R = DATA.RIVER; if (!R) return; const key = Object.keys(g.roads).filter(k => Sim.wet(0, +k.split(',')[1])).join(' '); if (key === spansKey) return;
    spansKey = key; spans = Art.arches(g.roads); decks = [];
    for (const x of spans) for (let y = R.y; y < R.y + R.h; y++) decks.push({ x, y });
  }
  const onSpan = p => spans.has(p.x) && Sim.wet(0, p.y) ? p.x : spans.has(p.tx) && Sim.wet(0, p.ty) ? p.tx : null;
  function bridge(b, part) { for (let y = b.y; y < b.y + b.h; y++) Art.drawBridge(ctx, b.x, y, part, [spans.has(b.x - 1), spans.has(b.x + 1)]); }
  const rise = (x, y) => spans.has(Math.round(x)) ? Art.archAt(y + 0.5) : 0;
  /* one boat goes up and down the middle of the river, under the arches and round whatever stands in the water */
  let lane = null, laneKey = '';
  function ferry(t) {
    const R = DATA.RIVER; if (!R) return []; const key = Object.keys(g.roads).filter(k => Sim.wet(0, +k.split(',')[1])).join() + '|' + spans.size, low = x => [0, 1, 2, 3].some(i => isRoad(x, R.y + i)) && !spans.has(x);
    if (!lane || key !== laneKey) { laneKey = key; lane = [0, 0]; for (let x = -3, from = -3; x <= N + 2; x++) if (x === N + 2 || low(x)) { if (x - from > lane[1] - lane[0]) lane = [from, x]; from = x + 1; } }
    const len = lane[1] - lane[0] - 3.4; if (len < 3) return [];
    const u = reduced ? 0.7 : (t / 1000 * 0.28 % (len * 2)) / len, back = u > 1, x = lane[0] + 1.2 + len * (back ? 2 - u : u);
    let near = 9; for (const b of g.buildings) if (DATA.BUILDINGS[b.type].shore) near = Math.min(near, Math.max(0, b.x - x, x - b.x - size(b).w + 1));
    const q = clamp((2 - near) / 0.8, 0, 1), mid = R.y + R.h / 2 - 0.5, y = mid + (R.y + R.h - 1 - mid) * q * q * (3 - 2 * q);
    return [{ boat: back ? -1 : 1, x, y, tx: x, ty: y, t: 0 }];
  }
  function stepHelpers(dt) {
    const skill = Sim.helperSkill(g);
    let side = -8;
    for (const h of DATA.HELPERS || []) {
      side += 4;
      if (!g.helpers[h.id] || !Sim.working(g, h.id)) { delete hands[h.id]; continue; }
      let p = hands[h.id];
      if (!p) { const k = Object.keys(g.roads)[0], [x, y] = k ? k.split(',').map(Number) : [8, 12]; p = hands[h.id] = { x, y, tx: x, ty: y, t: 0, ph: 0, side, kind: h.kind, wait: 0.5, job: null, key: '', path: [] }; }
      if (p.wait > 0) { p.wait -= dt; continue; }
      if (p.x !== p.tx || p.y !== p.ty) {                       // part way along a tile
        p.t += dt * skill.speed; p.ph += dt * 0.9;
        if (p.t < 1) continue;
        p.x = p.tx; p.y = p.ty; p.t = 0;
      }
      const jobs = Sim.helperJobs(g, h.id);
      const b = jobs.find(j => j.id === p.job) || Sim.helperJob(g, h.id, [p.x, p.y]);
      if (!b) { p.job = null; continue; }
      const key = b.id + '|' + orderKey;
      if (p.job !== b.id || p.key !== key) { p.job = b.id; p.key = key; p.path = route(p.x, p.y, b); }
      if (p.path.length) { [p.tx, p.ty] = p.path.shift(); p.t = 0; continue; }
      p.wait = skill.rest; p.job = null;
      let did = false;
      for (const j of jobs) {                                   // and everything else of the kind within reach
        if (j.id !== b.id && Sim.distance(b, j) > skill.reach) continue;
        const r = Sim.act(g, j.id, now());
        if (r.ok) { did = true; if (r.kind === 'collect') addFloat(j, words(r.gain)); }
      }
      if (did) refresh();
    }
  }
  function stepGuest(dt) {
    const v = g.visit, key = Object.keys(g.roads).length, settled = firstLook; firstLook = false;
    if (v && (!guest || guest.id !== v.id)) guest = { id: v.id, kind: (Sim.visitor(g).person.kind) || 0, at: 0, way: 1, key: -1, settled, ph: 0, side: 0, fade: reduced ? 1 : 0 };
    if (!guest) return;
    if (!v || v.id !== guest.id) guest.way = -1;
    if (guest.key !== key) { const p = wayIn(); if (!p) { guest = v ? guest : null; if (guest) guest.path = null; return; } guest.at = guest.path ? Math.min(guest.at, p.length - 1) : guest.settled || reduced ? p.length - 1 : 0; guest.path = p; guest.key = key; }
    const end = guest.path.length - 1, from = guest.at;
    if (reduced) { if (guest.way < 0) { guest = null; return; } guest.at = end; } else guest.at = clamp(guest.at + dt * 1.15 * guest.way, 0, end);
    guest.moving = guest.at !== from; if (guest.moving) guest.ph += dt * 0.8;
    guest.fade = clamp(guest.fade + dt * (guest.way < 0 && guest.at < 0.5 ? -1.6 : 1.6), 0, 1);
    if (guest.way < 0 && !guest.at && !guest.fade) { guest = null; return; }
    const i = Math.min(Math.floor(guest.at), Math.max(0, end - 1)), a = guest.path[i], b = guest.path[Math.min(i + 1, end)];
    guest.t = guest.at - i; [guest.x, guest.y] = a; [guest.tx, guest.ty] = b;
  }
  /* villagers on a trip: they walk out along the road, and stand near its end when they are home again */
  const treks = new Map(); let trail = null, trailKey = -1;
  function stepTreks(dt) {
    const key = Object.keys(g.roads).length; if (key !== trailKey) { trailKey = key; trail = wayIn(); }
    for (const t of g.trips) {
      const home = now() >= t.t1; let k = treks.get(t.id);
      if (!k) treks.set(t.id, k = { id: t.id, kind: DATA.TRIPS.people[t.who].kind, at: home ? 1e9 : 0, way: 0, fade: 0, ph: 0, side: 5 });
      if (home && k.way < 1) { if (k.way < 0) k.at = 0; k.way = 1; }
    }
    let n = 0;
    for (const k of treks.values()) {
      const gone = !g.trips.some(t => t.id === k.id); if (!trail || (gone && k.fade <= 0)) { treks.delete(k.id); continue; }
      const last = Math.max(0, trail.length - 1), end = k.way > 0 ? Math.max(0, last - 1 - n++) : last, was = k.at;
      k.at = reduced ? (k.way < 0 ? 0 : end) : clamp(k.at + dt * 1.4 * k.way, 0, k.way < 0 ? last : end);
      if (k.at !== was) k.ph += dt * 0.9;
      k.fade = clamp(k.fade + dt * (gone || k.way === 0 || (k.way < 0 && k.at < 0.4) ? -1.6 : 1.6), 0, 1);
      if (k.way < 0 && k.at <= 0 && k.fade <= 0) k.way = 0;
      const i = Math.min(Math.floor(k.at), Math.max(0, last - 1)), a = trail[i], b = trail[Math.min(i + 1, last)];
      k.t = k.at - i; [k.x, k.y] = a; [k.tx, k.ty] = b;
    }
  }
  const trekSpot = k => { const x = k.x + (k.tx - k.x) * k.t, y = k.y + (k.ty - k.y) * k.t, w = iso(x, y); return [w[0] + k.side, w[1] - rise(x, y)]; };
  const trekkers = () => [...treks.values()].filter(k => k.fade > 0 && k.x !== undefined);
  function trekHit(wx, wy) {
    return trekkers().find(k => { if (k.way < 1 || !g.trips.some(t => t.id === k.id)) return false; const [x, y] = trekSpot(k); return Math.hypot(wx - x, wy - (y - 37)) < Math.max(16, 22 / cam.z) || (Math.abs(wx - x) < 11 && wy > y - 26 && wy < y + 5); });
  }
  const guestSpot = () => { const x = guest.x + (guest.tx - guest.x) * guest.t, y = guest.y + (guest.ty - guest.y) * guest.t, w = iso(x, y); return [w[0], w[1] - rise(x, y)]; };
  function guestHit(wx, wy) {
    if (!guest || !guest.path || guest.way < 0 || !g.visit) return false;
    const [x, y] = guestSpot(); return Math.hypot(wx - x, wy - (y - 37)) < Math.max(16, 22 / cam.z) || (Math.abs(wx - x) < 11 && wy > y - 26 && wy < y + 5);
  }

  /* ---------- drawing ---------- */
  const festK = t => g.fest && !g.fest.kind ? smooth(g.fest.t0, g.fest.t0 + 5000, t) * (1 - smooth(g.fest.t1 - 5000, g.fest.t1, t)) : 0;   // a festival brings its own night
  /* weather: which, how strong (it comes and goes over a few seconds), and the clock its drops move by */
  let calm = false; try { calm = localStorage.getItem('sumi-weather') === 'off'; } catch (e) { /* storage blocked */ }
  function skyNow(t) {
    const w = !calm && !titled && !wash && Sim.sky(g); if (!w) return null;
    const k = smooth(g.sky.t0, g.sky.t0 + 6000, t) * (1 - smooth(g.sky.t1 - 6000, g.sky.t1, t)); return k > 0.004 ? { id: w.id, k, s: reduced ? null : t / 1000 % 1e5 } : null;
  }
  const airView = box => ({ iso, river: DATA.RIVER, grid: N, box, mine: (x, y) => g.plots.includes(Math.floor(y / DATA.PLOT) * PLOTS + Math.floor(x / DATA.PLOT)) });
  const SWAY = { pine: 0.6, sakura: 1, maple: 1, bamboo: 1.7, plum: 0.8, cedar: 0.25, koinobori: 1.6, wisteria: 0.5 };
  const fresh = new Map();              // buildings finished a moment ago, for the puff of dust
  let knocks = false;                   // somebody in view is building
  let titled = null;                    // the title screen is up: null, or the camera to drift round { x, y }
  function nightNow(t) {
    if (wash) return { night: 0, dusk: 0, fest: 0 };
    if (titled) return { night: 1, dusk: 0, fest: 0 };
    const d = Dev && Dev.day != null ? Dev.day : ((t - dayStart) % DAY_MS) / DAY_MS;   // every visit opens in the morning
    const f = Dev && Dev.fest ? 1 : festK(t), night = smooth(0.58, 0.70, d) * (1 - smooth(0.92, 1, d));
    return { night: Math.max(night, f), dusk: Math.exp(-Math.pow((d - 0.6) / 0.06, 2)) * (1 - f), fest: f };
  }
  const bucket = () => { const s = cam.z * DPR; return s <= 1 ? 1 : s <= 2 ? 2 : 3; };
  function spriteOf(b) {
    const d = size(b);
    return b.state === 'building' ? Art.site(d.w, d.h, bucket()) : Art.sprite(b.type, b.lvl, bucket(), b.id, b.flip);
  }
  function blit(sp, wx, wy) { ctx.drawImage(sp.canvas, wx - sp.ax, wy - sp.ay, sp.w, sp.h); }

  function bubbleOf(b, t) {
    const d = DATA.BUILDINGS[b.type];
    if (b.state === 'building' || b.state === 'upgrading') return null;
    if (d.cat === 'deco' || (d.cat === 'landmark' && b.state !== 'ready')) return null;
    if (b.state === 'ready') { const o = d.levels[b.lvl - 1].out || {}; return Object.keys(o)[0] || 'coins'; }
    const i = Sim.buildingInfo(g, b, t);
    if (d.needsRoad && !i.onRoad) return 'noroad';
    if (d.cat === 'home') return null;
    if (!i.staffed) return 'nowork';
    if (d.fishing) return b.state === 'busy' ? 'rod' : null;
    return b.state === 'idle' ? 'idle' : null;
  }
  // pixels of a sprite, for exact taps, and how far down its canvas the drawing really starts
  const masks = new WeakMap();
  function maskOf(sp) {
    let m = masks.get(sp.canvas);
    if (m) return m;
    const im = sp.canvas.getContext('2d').getImageData(0, 0, sp.canvas.width, sp.canvas.height);
    let i = 3; while (i < im.data.length && im.data[i] < 120) i += 4;
    m = { data: im.data, width: im.width, height: im.height, top: Math.min(1, Math.floor(i / 4 / im.width) / im.height) };
    masks.set(sp.canvas, m);
    return m;
  }
  function bubblePos(b) {
    const d = DATA.BUILDINGS[b.type], sp = spriteOf(b), [nx, ny] = iso(b.x, b.y), c = centre(b);
    return [c[0], Math.min(ny - sp.ay + maskOf(sp).top * sp.h, c[1] - 14) - (d.cat === 'home' || d.w === 1 ? 1 : -4)];
  }
  function diamond(x, y, w, h, fill, stroke) {
    const a = iso(x, y), b = iso(x + w - 1, y), c = iso(x + w - 1, y + h - 1), d = iso(x, y + h - 1);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1] - HH); ctx.lineTo(b[0] + HW, b[1]); ctx.lineTo(c[0], c[1] + HH); ctx.lineTo(d[0] - HW, d[1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke(); }
  }
  /* the reach of a decoration, or the decorations round a home, while it is being placed or is selected */
  let nearKey = '', nearIs = null;
  function reachNow() {
    const s = ghost || (selected && find(selected)); if (!s) { nearKey = ''; return null; }
    const key = [s.id || 0, s.type, s.x, s.y, s.lvl || 1, s.flip ? 1 : 0, orderKey, g.buildings.reduce((n, b) => n + b.lvl * 3 + (b.state === 'building' ? 1 : 0), 0)].join();
    if (key !== nearKey) { nearKey = key; const r = Sim.reach(g, s); nearIs = r && { s, r }; }
    return nearIs;
  }
  function reachGround(n) {
    const { s, r } = n, d = size(s);
    if (!r.home) {
      const a = Math.max(0, s.x - r.radius), b = Math.max(0, s.y - r.radius), e = Math.min(N, s.x + d.w + r.radius), f = Math.min(N, s.y + d.h + r.radius);
      ctx.setLineDash([9, 6]); diamond(a, b, e - a, f - b, 'rgba(205,163,73,.24)', '#8a6a1e'); ctx.setLineDash([]);
    }
    for (const q of r.list) { const k = size(q.b); diamond(q.b.x, q.b.y, k.w, k.h, q.gain ? 'rgba(205,163,73,.62)' : 'rgba(120,112,98,.40)', q.gain ? '#7a5a12' : '#6b6354'); }
  }
  function reachSigns(n) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 13px Georgia, serif'; ctx.lineJoin = 'round'; const put = [];
    for (const q of n.r.list) {
      const text = q.gain ? '+' + q.gain + '%' : 'Full', [x, y0] = bubblePos(q.b), y = y0 + 6, w = ctx.measureText(text).width + 14;
      if (put.some(p => Math.abs(p[0] - x) < (p[2] + w) / 2 + 3 && Math.abs(p[1] - y) < 23)) continue; put.push([x, y, w]);   // never two on top of each other; the gold ground still marks the home
      ctx.fillStyle = q.gain ? '#fbf3dc' : '#e6dfd0'; ctx.strokeStyle = q.gain ? '#7a5a12' : '#6b6354'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.rect(x - w / 2, y - 10, w, 20); ctx.fill(); ctx.stroke();
      ctx.fillStyle = q.gain ? '#6a4a08' : '#575044'; ctx.fillText(text, x, y + 1);
    }
  }
  function reachWords(s) {
    const r = Sim.reach(g, s), n = r && r.list.length; if (!r) return '';
    if (r.home) return n ? n + (n === 1 ? ' decoration reaches' : ' decorations reach') + ' here: +' + r.pct + '% coins.' : 'No decoration reaches here yet.';
    const up = r.list.filter(q => q.gain).length, full = n - up;
    return (up ? 'Helps ' + up + (up === 1 ? ' home' : ' homes') + ' here.' : full ? '' : 'No homes close enough here.') + (full ? (up ? ' ' : '') + full + (full === 1 ? ' home already has' : ' homes already have') + ' the most (+' + r.cap + '%).' : '');
  }
  function timerBar(b, t) {
    const [cx, cy] = centre(b), pct = clamp((t - b.t0) / Math.max(1, b.t1 - b.t0), 0, 1);
    ctx.fillStyle = 'rgba(26,23,18,.75)'; ctx.fillRect(cx - 19, cy + 3, 38, 6);
    ctx.fillStyle = '#f2ecdf'; ctx.fillRect(cx - 18, cy + 4, 36, 4);
    ctx.fillStyle = b.state === 'busy' ? '#5d7350' : '#b03a2e'; ctx.fillRect(cx - 18, cy + 4, 36 * pct, 4);
  }
  function worldTransform() {
    ctx.setTransform(DPR * cam.z, 0, 0, DPR * cam.z, DPR * (W / 2 - cam.x * cam.z), DPR * (H / 2 - cam.y * cam.z));
  }

  function draw(t) {
    const bare = titled || (Dev && Dev.clean);   // no signs or bubbles
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.drawImage(back, 0, 0, W, H);
    if (groundDirty) bakeGround();
    sortBuildings();
    worldTransform();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(ground, WORLD.x, WORLD.y, WORLD.w, WORLD.h);

    if (!wash && !bare) drawPlotSigns();
    const n = nightNow(t);

    const editing = mode.mode !== 'normal';
    if (editing) {
      for (const p of g.plots) diamond((p % PLOTS) * DATA.PLOT, Math.floor(p / PLOTS) * DATA.PLOT, DATA.PLOT, DATA.PLOT, null, 'rgba(93,115,80,.55)');
    }

    const near = titled || wash ? null : reachNow(), sky = skyNow(t), view = sky && airView([...toWorld(0, 0), ...toWorld(W, H)]); if (sky) SUMI.Weather.ground(ctx, sky.id, sky.k, sky.s, view);
    if (near) reachGround(near);
    // buildings with walkers threaded between them
    const [x0, y0] = toWorld(0, 0), [x1, y1] = toWorld(W, H);
    const slots = stack.map(() => []), first = [];
    const strings = n.fest > 0.01 ? garlands() : [], crowd = ferry(t).concat(people, guest && guest.path ? [guest] : [], trekkers(), Object.values(hands), strings), upon = {};
    for (const p of crowd) {
      const over = p.boat ? null : onSpan(p); if (over !== null) { (upon[over] = upon[over] || []).push(p); continue; }   // on a bridge: painted with it
      let at = -1, under = stack.length;
      const px = p.b !== undefined ? p.x : p.t < 0.5 ? p.x : p.tx, py = p.b !== undefined ? p.y : p.t < 0.5 ? p.y : p.ty;
      for (let i = 0; i < stack.length; i++) {
        const b = stack[i], d = size(b);
        if (b.arch && p.boat) { if (Math.abs(b.x - px) < 1.5) under = Math.min(under, i); else if (b.x < px) at = i; continue; }
        // only buildings that share the walker's strip of screen can hide them or be hidden
        const pw = (px - py) * HW;
        if (pw + 12 < (b.x - b.y - d.h) * HW || pw - 12 > (b.x + d.w - b.y) * HW) continue;
        if (b.x + d.w <= px || b.y + d.h <= py) at = i;
      }
      at = Math.min(at, under - 1);                              // under a bridge the boat has to be painted before it
      (at < 0 ? first : slots[at]).push(p);
    }
    const walk = p => {
      if (p.b !== undefined) return Art.garland(ctx, p.a, p.b, n.fest, p.x * 3 + p.y, reduced ? 0 : t / 1000);
      if (p.boat) { const [bx, by] = iso(p.x, p.y); return Art.drawBoat(ctx, bx, by, p.boat, reduced ? 0 : t / 1000 % 1e5); }
      const x = p.x + (p.tx - p.x) * p.t, y = p.y + (p.ty - p.y) * p.t, [wx, wy0] = iso(x, y), wy = wy0 - rise(x, y);
      if (p.fade !== undefined) ctx.globalAlpha = p.fade;
      Art.drawPerson(ctx, wx + p.side, wy, p.ph, p.kind, ((p.tx - p.x) - (p.ty - p.y) >= 0 ? 1 : -1) * (p.fade !== undefined && p.way < 0 ? -1 : 1), sky && sky.id === 'rain' && sky.k > 0.35);
      ctx.globalAlpha = 1;
    };
    first.forEach(walk);
    if (mode.mode === 'erase') for (const b of order) { const d = size(b); diamond(b.x, b.y, d.w, d.h, 'rgba(162,50,31,.10)', 'rgba(162,50,31,.55)'); }
    stack.forEach((b, i) => {
      if (b.arch) { const l = upon[b.x] || []; bridge(b, 0); l.filter(p => p.b === undefined).forEach(walk); bridge(b, 1); l.filter(p => p.b !== undefined).forEach(walk); slots[i].forEach(walk); return; }
      const [wx, wy] = iso(b.x, b.y), works = b.state === 'building' || b.state === 'upgrading', sp = b.state === 'upgrading' ? Art.sprite(b.type, Math.min(b.lvl + 1, DATA.BUILDINGS[b.type].levels.length), bucket(), b.id, b.flip) : Art.sprite(b.type, b.lvl, bucket(), b.id, b.flip);
      const left = wx - sp.ax, top = wy - sp.ay;
      if (left < x1 && left + sp.w > x0 && top < y1 && top + sp.h > y0) {
        const d = size(b);
        if (selected === b.id) diamond(b.x, b.y, d.w, d.h, 'rgba(176,58,46,.16)', '#b03a2e');
        ctx.globalAlpha = (mode.mode === 'move' && ghost && ghost.id === b.id) ? 0.25 : mode.mode === 'erase' ? 0.34 : editing ? 0.72 : 1;   // see-through while erasing, to reach what stands behind
        const f = fresh.get(b.id), u = f ? (t - f) / 900 : 1; if (f && u >= 1) fresh.delete(b.id);
        if (works) { const spot = Art.site(d.w, d.h, bucket()); if (cam.z > 0.7 && !wash && !titled) knocks = true; SUMI.Works.draw(ctx, { soft: DATA.BUILDINGS[b.type].cat === 'deco', shore: !!DATA.BUILDINGS[b.type].shore, x: wx, y: wy, w: d.w, h: d.h, was: b.state === 'upgrading' ? spriteOf(b) : null, will: sp, top: wy - sp.ay + maskOf(sp).top * sp.h, site: spot, siteTop: wy - spot.ay + maskOf(spot).top * spot.h, p: clamp((t - b.t0) / Math.max(1, b.t1 - b.t0), 0, 1), s: reduced ? null : t / 1000 % 1e5, id: b.id }); }
        else {
          const lean = sky && sky.id === 'wind' && sky.s !== null && SWAY[b.type] ? SWAY[b.type] * sky.k * (0.022 + 0.026 * Math.sin(sky.s * 2.1 + b.x * 0.7 + b.y * 0.4)) : 0, hop = u < 1 && !reduced ? Math.sin(u * Math.PI) * 0.05 * (1 - u) : 0, foot = wy + (d.w + d.h - 1) * HH / 2 + 4;
          if (lean || hop) { ctx.save(); ctx.translate(wx, foot); ctx.transform(1 - hop, 0, -lean, 1 + hop * 1.6, 0, 0); ctx.translate(-wx, -foot); }
          blit(b.type === 'watermill' && !reduced ? Art.wheel(b.lvl, bucket(), Math.floor(t / 130) + b.id) : sp, wx, wy); if (sky && sky.id === 'snow') SUMI.Weather.cap(ctx, sp, wx, wy, sky.k);
          if (!reduced) Art.fumes(ctx, b.type, b.lvl, b.flip === true ? 1 : +b.flip || 0, wx, wy, t / 1000 % 1e5, b.state === 'busy', b.id);
          if (lean || hop) ctx.restore();
          if (u < 1 && !reduced) SUMI.Works.finish(ctx, wx, wy, d.w, d.h, u);
        }
        ctx.globalAlpha = 1;
      }
      slots[i].forEach(walk);
    });

    if (sky) { SUMI.Weather.river(ctx, sky.id, sky.k, sky.s, view); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); SUMI.Weather.air(ctx, sky.id, sky.k, sky.s, W, H); }
    if (knocks) Snd.knock(); knocks = false;
    Snd.weather(sky && !document.hidden ? sky.id : '');
    drawLight(n);
    if (n.fest > 0.01) { worldTransform(); for (const p of strings) if (p.b) Art.garlandGlow(ctx, p.a, p.b, n.fest); Art.skyLanterns(ctx, x0, y0, x1, y1, reduced ? 9 : t / 1000 % 1e5, n.fest); }
    const ev = titled || wash ? null : Sim.feast(g); if (ev && !reduced) flecks(ev, t);
    Snd.setNight(n.night);

    if (wash) {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); const k = wash.t0 ? clamp((t - wash.t0) / WASH_MS, 0, 1) : 0, c = toScreen(...wash.at);
      Art.veil(ctx, W, H, c[0], c[1], k * k * (3 - 2 * k)); return;
    }
    worldTransform();
    if (!(Dev && Dev.clean)) for (const b of order) {
      if (b.state === 'building' || b.state === 'upgrading' || (b.state === 'busy' && selected === b.id)) timerBar(b, t);
    }
    if (!editing && !bare) for (const b of order) {
      const k = near && near.r.list.some(q => q.b === b) ? null : bubbleOf(b, t);   // the percentage takes the bubble's place
      if (k) { const [bx, by] = bubblePos(b); Art.drawBubble(ctx, bx, by, k, reduced ? 0 : t / 1000 + b.id * 0.7); }
    }
    if (!editing && !(Dev && Dev.clean) && guest && guest.path && guest.way > 0 && g.visit) {
      const [x, y] = guestSpot(), v = Sim.visitor(g), s = reduced ? 0 : t / 1000;
      if (v.yes && v.ok) Art.drawBubble(ctx, x, y - 24, v.good, s); else Art.drawMark(ctx, x, y - 26, v.yes ? '…' : '!', s);
    }
    if (!editing && !bare) for (const k of trekkers()) if (k.way > 0 && g.trips.some(q => q.id === k.id)) { const [x, y] = trekSpot(k); Art.drawMark(ctx, x, y - 26, '!', reduced ? 0 : t / 1000 + 1); }
    // a brand new player is shown the first thing worth tapping
    if (!editing && !bare && !g.stats.collected.coins) {
      const b = order.find(k => k.state === 'ready');
      if (b) {
        const [bx, by] = bubblePos(b), hop = reduced ? 0 : Math.abs(Math.sin(t / 260)) * 5, y = by - 44 - hop;
        ctx.fillStyle = '#8f2d23';
        ctx.beginPath(); ctx.rect(bx - 46, y - 12, 92, 22); ctx.fill();
        ctx.beginPath(); ctx.moveTo(bx - 6, y + 9); ctx.lineTo(bx + 6, y + 9); ctx.lineTo(bx, y + 17); ctx.fill();
        ctx.fillStyle = '#f7f2e6'; ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Tap to collect', bx, y - 1);
      }
    }
    if (ghost) {
      const d = size(ghost), [wx, wy] = iso(ghost.x, ghost.y);
      diamond(ghost.x, ghost.y, d.w, d.h, ghost.ok ? 'rgba(93,115,80,.38)' : 'rgba(176,58,46,.34)', ghost.ok ? '#5d7350' : '#b03a2e');
      ctx.globalAlpha = 0.85; const sp = Art.sprite(ghost.type, ghost.lvl || 1, bucket(), ghost.id || 0, ghost.flip); blit(sp, wx, wy); ctx.globalAlpha = 1;
      const low = iso(ghost.x + d.w - 1, ghost.y + d.h - 1)[1] + HH, foot = toScreen(centre(ghost)[0], low); UI.anchor(foot[0], foot[1], toScreen(0, wy - sp.ay + maskOf(sp).top * sp.h)[1], W, H);
    }
    if (plan) drawPlan();
    if (near) reachSigns(near);
    drawFloats(t);
    if (Dev) { worldTransform(); Dev.overlay(ctx, t); }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function drawLight(n) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (n.dusk > 0.02 || n.night > 0.02) {
      ctx.globalCompositeOperation = 'multiply';
      if (n.dusk > 0.02) { ctx.fillStyle = `rgba(255,196,140,${(0.32 * n.dusk).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
      if (n.night > 0.02) { ctx.fillStyle = `rgba(118,138,196,${(0.6 * n.night).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (n.night > 0.05) {
      worldTransform();
      ctx.globalCompositeOperation = 'lighter';
      for (const b of order) {
        if (b.state === 'building') continue;
        const [wx, wy] = iso(b.x, b.y);
        for (const l of Art.lamps(b.type, b.lvl, b.flip)) Art.glow(ctx, wx + l[0], wy + l[1], b.type === 'lantern' ? 46 : 26, n.night * (0.8 - 0.28 * n.fest));   // the strings of lanterns add their own light
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  /* small events have something in the air: chaff, leaves, threads. It drifts over the screen and thins out at both ends */
  function flecks(ev, t) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = ev.fleck; const s = t / 1000 % 1e5, a = smooth(g.fest.t0, g.fest.t0 + 3000, t) * (1 - smooth(g.fest.t1 - 3000, g.fest.t1, t));
    for (let i = 0, n = Math.min(46, Math.round(W * H / 16000)); i < n; i++) {
      const v = 16 + 20 * rnd(i, 1), y = (rnd(i, 2) * H + s * v) % (H + 40) - 20, x = ((rnd(i, 3) * W + s * v * 0.45 + Math.sin(s * 0.9 + i) * 16) % (W + 40)) - 20;
      ctx.globalAlpha = a * (0.45 + 0.4 * rnd(i, 4)); ctx.beginPath(); ctx.ellipse(x, y, 4.2, 1.7, s * (0.5 + rnd(i, 5)) + i, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  let strung = null, strungKey = '';
  const hung = (x, y) => { const p = iso(x, y); return [p[0], p[1] - rise(x, y)]; };
  function garlands() {                 // a pole on every road tile and a string to each next one
    const keys = Object.keys(g.roads), key = keys.join(' '); if (key === strungKey) return strung;
    strungKey = key; strung = [];
    for (const k of keys) {
      const [x, y] = k.split(',').map(Number), a = hung(x, y), next = [[x + 1, y], [x, y + 1]].filter(q => isRoad(q[0], q[1]));
      for (const q of next.length ? next : [null]) strung.push({ x, y, a, b: q && hung(q[0], q[1]) });
    }
    return strung;
  }

  function drawPlotSigns() {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let p = 0; p < PLOTS * PLOTS; p++) {
      const i = Sim.plotInfo(g, p);
      if (i.owned || !i.adjacent) continue;
      const half = (DATA.PLOT - 1) / 2;
      const py = Math.floor(p / PLOTS) * DATA.PLOT, wetSign = Sim.wet(0, py);
      const [wx, wy] = iso((p % PLOTS) * DATA.PLOT + half, py + (wetSign ? DATA.PLOT - 0.5 : half));   // the sign stands on the dry part
      const coins = typeof i.cost === 'number' ? i.cost : (i.cost && i.cost.coins) || 0;
      const label = g.level < i.level ? 'Level ' + i.level : coins.toLocaleString('en') + ' coins';
      ctx.fillStyle = 'rgba(242,236,223,.92)'; ctx.strokeStyle = 'rgba(26,23,18,.5)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.rect(wx - 44, wy - 19, 88, 38); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3a342b'; ctx.font = '600 12px Georgia, serif'; ctx.fillText('New land', wx + 7, wy - 7);
      ctx.fillRect(wx - 34, wy - 9, 9, 7); ctx.strokeStyle = '#3a342b'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(wx - 29.5, wy - 9.5, 2.9, Math.PI, 0); ctx.stroke();   // a small lock
      ctx.fillStyle = i.ok ? '#8f2d23' : '#5e574b'; ctx.font = '11px Georgia, serif'; ctx.fillText(label, wx, wy + 8);
    }
  }

  function addFloat(b, text) { const [x, y] = bubblePos(b); floats.push({ x, y, text, t0: now() }); }
  function drawFloats(t) {
    floats = floats.filter(f => t - f.t0 < 1300);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 15px Georgia, serif'; ctx.lineJoin = 'round';
    for (const f of floats) {
      const a = (t - f.t0) / 1300;
      ctx.globalAlpha = 1 - a * a;
      const y = f.y - (reduced ? 0 : a * 34);
      ctx.strokeStyle = '#f7f2e6'; ctx.lineWidth = 4; ctx.strokeText(f.text, f.x, y);
      ctx.fillStyle = '#8f2d23'; ctx.fillText(f.text, f.x, y);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- modes ---------- */
  function setMode(m) {
    mode = m;
    if (m.mode !== 'place' && m.mode !== 'move') ghost = null;
    plan = null;
    if (m.mode !== 'normal') select(null);
    UI.setMode(m);
  }
  function select(b) { selected = b ? b.id : null; UI.select(b); }
  function checkGhost() {
    if (DATA.BUILDINGS[ghost.type].shore) ghost.y = DATA.RIVER.y;      // it slides along the bank
    const r = Sim.canPlace(g, ghost.type, ghost.x, ghost.y, ghost.id, ghost.flip);
    ghost.ok = r.ok;
    UI.setMode({ mode: mode.mode, type: ghost.type, valid: r.ok, why: r.why, note: reachWords(ghost), turns: Art.turns(ghost.type) });
  }
  function moveGhost(sx, sy) {
    const d = size(ghost), [wx, wy] = toWorld(sx, sy);
    const [tx, ty] = tileOf(wx, wy);
    const x = clamp(tx - Math.floor((d.w - 1) / 2), 0, N - d.w), y = clamp(ty - Math.floor((d.h - 1) / 2), 0, N - d.h);
    if (x === ghost.x && y === ghost.y) return;
    ghost.x = x; ghost.y = y; checkGhost();
  }
  function nearRoad(type, x, y, flip) {
    const d = Sim.dim(type, flip);
    for (let i = 0; i < d.w; i++) if (isRoad(x + i, y - 1) || isRoad(x + i, y + d.h)) return true;
    for (let j = 0; j < d.h; j++) if (isRoad(x - 1, y + j) || isRoad(x + d.w, y + j)) return true;
    return false;
  }
  function bestSpot(type) {
    const [cx, cy] = tileOf(cam.x, cam.y), def = DATA.BUILDINGS[type];
    let best = null, score = 1e9;
    for (const flip of def.gate ? [0, 1] : [0]) {
      const d = Sim.dim(type, flip);
      for (let x = 0; x <= N - d.w; x++) for (let y = 0; y <= N - d.h; y++) {
        if (!Sim.canPlace(g, type, x, y, null, flip).ok) continue;
        const p = Sim.passOf(type, x, y, flip);                    // a gate looks for a road to stand over
        const s = Math.abs(x - cx) + Math.abs(y - cy) + (def.needsRoad && !nearRoad(type, x, y, flip) ? 30 : 0) + (p && !isRoad(p[0], p[1]) ? 30 : 0);
        if (s < score) { score = s; best = [x, y, flip]; }
      }
    }
    return best || [clamp(cx, 0, N - def.w), def.shore ? DATA.RIVER.y : clamp(cy, 0, N - def.h), 0];
  }

  /* ---------- what the UI can ask for ---------- */
  const fail = r => { UI.toast(r.why || 'That can’t be done yet.'); Snd.no(); };
  const words = o => Object.keys(o || {}).map(k => '+' + Math.round(o[k]) + (k === 'coins' ? '' : ' ' + (DATA.GOODS[k] ? DATA.GOODS[k].name : k))).join('  ');
  const find = id => g.buildings.find(b => b.id === id);
  const refresh = () => { pump(); UI.update(g, now()); save(); };
  const api = {
    now, game: () => g,
    act(id) {
      const b = find(id); if (!b) return;
      const r = Sim.act(g, id, now());
      if (!r.ok) fail(r); else if (r.kind === 'collect') { addFloat(b, words(r.gain)); Snd.collect(); } else Snd.brush();
      refresh(); return r;
    },
    upgrade(id) { const r = Sim.upgrade(g, id, now()); r.ok ? Snd.place() : fail(r); refresh(); return r; },
    skip(id) { const r = Sim.skip(g, id, now()); r.ok ? Snd.collect() : fail(r); refresh(); return r; },
    remove(id) { const r = Sim.remove(g, id); if (r.ok) { select(null); Snd.brush(); } else fail(r); refresh(); return r; },
    startMove(id) {
      const b = find(id); if (!b) return;
      if (Art.turns(b.type)) Art.wantBacks(b.type);
      setMode({ mode: 'move', type: b.type });
      ghost = { type: b.type, id: b.id, x: b.x, y: b.y, lvl: b.lvl, flip: b.flip }; checkGhost();
    },
    startPlace(type) {
      if (Art.turns(type)) Art.wantBacks(type);
      const [x, y, flip] = bestSpot(type);
      setMode({ mode: 'place', type }); ghost = { type, x, y, flip };
      const d = Sim.dim(type, flip), [wx, wy] = iso(x + (d.w - 1) / 2, y + (d.h - 1) / 2), [sx, sy] = toScreen(wx, wy);
      if (sx < 60 || sx > W - 60 || sy < 130 || sy > H - 170) lookAt(wx, wy);
      checkGhost();
    },
    startRoad(road) { setMode({ mode: 'road', road: road || 1 }); }, startErase() { setMode({ mode: 'erase' }); },
    rotateGhost() {                     // turn it before it is built
      if (!ghost || !Art.turns(ghost.type)) return;
      ghost.flip = DATA.BUILDINGS[ghost.type].gate ? (ghost.flip ? 0 : 1) : ((+ghost.flip || 0) + 1) % 4;
      if (DATA.BUILDINGS[ghost.type].gate) { const d = size(ghost); ghost.x = clamp(ghost.x + (ghost.flip ? 1 : -1), 0, N - d.w); ghost.y = clamp(ghost.y + (ghost.flip ? -1 : 1), 0, N - d.h); }
      Snd.brush(); checkGhost();
    },
    confirmPlace() {
      if (!ghost) return;
      const type = ghost.type, moving = mode.mode === 'move';
      const flip = +ghost.flip || 0, r = moving ? Sim.move(g, ghost.id, ghost.x, ghost.y, flip) : Sim.place(g, type, ghost.x, ghost.y, now(), flip);
      if (!r.ok) { fail(r); return r; }
      Snd.place();
      setMode({ mode: 'normal' });          // one building at a time; only roads and the eraser stay on
      refresh();
      if (!moving && DATA.BUILDINGS[type].needsRoad && !nearRoad(type, r.b.x, r.b.y, r.b.flip)) UI.toast('It needs a road beside it to open.');
      return r;
    },
    cancelMode() { setMode({ mode: 'normal' }); },
    deselect() { selected = null; },   // the UI has already closed the card
    claimQuest(id) { const r = Sim.claimQuest(g, id, now()); r.ok ? Snd.quest() : fail(r); refresh(); return r; },
    buyPlot(p) { const r = Sim.buyPlot(g, p); if (r.ok) { groundDirty = true; Snd.quest(); UI.toast('The ink spreads. New land is yours.'); } else fail(r); refresh(); return r; },
    answerVisit(yes) {
      const v = Sim.visitor(g), r = Sim.answer(g, yes, now());
      if (!r.ok) fail(r);
      else if (r.kind === 'give') { Snd.quest(); if (guest && guest.path) { const [x, y] = guestSpot(); floats.push({ x, y: y - 40, text: words(r.reward), t0: now() }); } UI.toast(v.person.name + ': “' + v.person.thanks + '”'); }
      else if (r.kind === 'promise') { Snd.brush(); UI.toast(v.person.name + ' will wait by the road.'); }
      else { Snd.brush(); UI.toast('Another time, then.'); }
      refresh(); return r;
    },
    findVisitor() { if (guest && guest.path) lookAt(...guestSpot()); },
    replayIntro() { opening(9); },
    /* the player's words to the maker, through the same form as the portfolio. The dialog says what goes along */
    sendNote(kind, text, contact) {
      const f = new FormData(); f.append('_subject', 'Sumi no Machi: ' + kind); f.append('game', 'Sumi no Machi'); f.append('kind', kind); f.append('message', text); if (contact) f.append('contact', contact);
      f.append('version', DATA.VERSION); f.append('level', g.level); f.append('screen', W + ' x ' + H); f.append('browser', navigator.userAgent);
      return fetch('https://formspree.io/f/xreepywr', { method: 'POST', body: f, headers: { Accept: 'application/json' } }).then(r => r.ok, () => false);
    },
    toggleMute: () => Snd.toggleMute(),
    rotate(id) { const r = Sim.turn(g, id); r.ok ? Snd.brush() : fail(r); refresh(); return r; },
    hire(id) { const r = Sim.hire(g, id); r.ok ? Snd.quest() : fail(r); refresh(); return r; },
    reachWords: id => reachWords(find(id)),
    /* fishing and trips */
    night: () => nightNow(now()).night > 0.5,
    goFishing() { if (!Sim.dockOf(g)) { UI.toast(g.buildings.some(b => DATA.BUILDINGS[b.type].fishing) ? 'The dock is still being painted.' : 'Build a Fishing Dock first. It is under Work.'); return; } select(null); UI.hold(true); Snd.init(); SUMI.Fishing.open(api); },
    fishingDone() { UI.hold(false); refresh(); },
    cast() { const r = Sim.cast(g, api.night()); r.ok ? Snd.brush() : fail(r); return r; }, letGo() { Sim.letGo(g); },
    land(keep) { const r = Sim.land(g, keep, now()); r.ok ? Snd.collect() : fail(r); refresh(); return r; },
    buyRod(i) { const r = Sim.buyRod(g, i); r.ok ? Snd.quest() : fail(r); refresh(); return r; },
    sellFish(n) { const r = Sim.sellFish(g, n); r.ok ? Snd.collect() : fail(r); refresh(); return r; },
    sendTrip(id) {
      const r = Sim.sendTrip(g, id, now()); if (!r.ok) { fail(r); return r; }
      treks.set(id, { id, kind: DATA.TRIPS.people[r.trip.who].kind, at: 1e9, way: -1, fade: 1, ph: 0, side: 5 }); Snd.brush(); UI.toast(DATA.TRIPS.people[r.trip.who].name + ' takes the road.'); refresh(); return r;
    },
    claimTrip(id) { const r = Sim.claimTrip(g, id, now()); r.ok ? Snd.quest() : fail(r); refresh(); return r; },
    dismiss(id) { const r = Sim.dismiss(g, id); r.ok ? Snd.brush() : fail(r); refresh(); return r; },
    townName: () => town, setTownName(n) { town = tidy(n); save(); return town; },
    volume: k => Snd.volume(k), setVolume: (k, v) => Snd.setVolume(k, v),
    /* the town as a text code, to keep somewhere safe or carry to another browser */
    exportSave() { save(); return btoa(unescape(encodeURIComponent(JSON.stringify({ at: now(), g: Sim.serialize(g), tour, town })))); },
    importSave(code) {
      let s = null;
      try { s = JSON.parse(decodeURIComponent(escape(atob(String(code).replace(/\s+/g, ''))))); } catch (e) { s = null; }
      if (!s || !s.g || !Array.isArray(s.g.buildings) || !Array.isArray(s.g.plots)) return { ok: false, why: 'That is not a town code. Check that you pasted all of it.' };
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { return { ok: false, why: 'This browser does not allow saving.' }; }
      resetting = true; location.reload(); return { ok: true };
    },
    resetGame() { resetting = true; try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } location.reload(); },
    focusQuest(id) {
      const q = DATA.QUESTS.find(k => k.id === id); if (!q) return;
      const n = q.need, d = DATA.BUILDINGS[n.target];
      if (n.kind === 'build' && d) return api.startPlace(n.target);
      if (n.kind === 'road') return api.startRoad();
      let b = null;
      if (n.kind === 'collect') b = g.buildings.find(k => { const l = DATA.BUILDINGS[k.type].levels[k.lvl - 1]; return l.out && l.out[n.target] && k.state !== 'building'; });
      if (n.kind === 'upgrade') b = g.buildings.find(k => (n.target ? k.type === n.target : DATA.BUILDINGS[k.type].cat === 'home') && k.lvl < DATA.BUILDINGS[k.type].levels.length);
      if (b) { lookAt(...centre(b)); select(b); return; }
      if (n.kind === 'catch' || n.kind === 'book') return api.goFishing();
      if (n.kind === 'trip') return UI.trips();
      if (n.kind === 'plots') {
        for (let p = 0; p < PLOTS * PLOTS; p++) { const i = Sim.plotInfo(g, p); if (!i.owned && i.adjacent) { lookAt(...iso((p % PLOTS) * 6 + 2.5, Math.floor(p / PLOTS) * 6 + 2.5)); UI.plot(p, i); return; } }
      }
      UI.toast(n.kind === 'pop' ? 'Build or upgrade homes to bring people back.' : n.kind === 'charm' ? 'Add trees, lanterns and gardens.' : 'Keep collecting to earn this.');
    }
  };

  function pump() {
    for (const e of Sim.drain(g)) {
      if (e.type === 'level') {
        const un = Object.keys(DATA.BUILDINGS).filter(k => DATA.BUILDINGS[k].unlock === e.level && !DATA.BUILDINGS[k].gift);
        UI.levelUp(e.level, e.reward, un); Snd.level();
      } else if (e.type === 'quest' && e.state === 'complete') Snd.quest();
      else if (e.type === 'visit') { if (e.state === 'come' && !wash) { UI.toast('Someone is coming up the road.'); Snd.ready(); } }
      else if (e.type === 'festival') { const ev = (DATA.EVENTS || []).find(k => k.id === e.kind); if (e.state === 'start') { UI.festival(ev || DATA.FESTIVAL); Snd.quest(); } else UI.toast(ev ? ev.end : 'The lanterns are out. Good night, and thank you.'); }
      else if (e.type === 'trip') { UI.toast(e.person.name + ' is back from the road.'); Snd.ready(); }
      else if (e.type === 'done') { Snd.done(); fresh.set(e.b.id, now()); }
      else if (e.type === 'sky') { if (e.state === 'end') SUMI.Weather.melt(); else if (!titled && !wash && !film) UI.toast(Sim.sky(g) ? Sim.sky(g).start : ''); }
      else if (e.type === 'ready') Snd.ready();
    }
  }

  /* ---------- input ---------- */
  const pts = new Map();
  let drag = null, pinch = null, lastRoad = null, rubbed = false;
  function hitSprite(b, wx, wy) {
    const sp = spriteOf(b), [nx, ny] = iso(b.x, b.y);
    const u = (wx - nx + sp.ax) / sp.w, v = (wy - ny + sp.ay) / sp.h;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
    const m = maskOf(sp);
    return m.data[(Math.floor(v * m.height) * m.width + Math.floor(u * m.width)) * 4 + 3] > 120;
  }
  function pick(wx, wy) {
    const t = now(), reach = Math.max(18, 22 / cam.z);   // the round of a bubble sits 28 above its tip
    for (let i = order.length - 1; i >= 0; i--) {
      const b = order[i], k = bubbleOf(b, t);
      if (k) { const [bx, by] = bubblePos(b); if (Math.hypot(wx - bx, wy - (by - 28)) < reach) return { b, bubble: k }; }
    }
    for (let i = order.length - 1; i >= 0; i--) if (hitSprite(order[i], wx, wy)) return { b: order[i] };
    const [x, y] = tileOf(wx, wy), b = inGrid(x, y) ? Sim.at(g, x, y) : null;
    return b ? { b } : null;
  }
  function tap(sx, sy) {
    const [wx, wy] = toWorld(sx, sy), [x, y] = tileOf(wx, wy);
    if (mode.mode === 'place' || mode.mode === 'move') return moveGhost(sx, sy);
    if (mode.mode === 'normal' && guestHit(wx, wy)) { select(null); return UI.visitor(); }
    const back1 = mode.mode === 'normal' && trekHit(wx, wy); if (back1) { select(null); return UI.tripHome(back1.id); }
    const hit = pick(wx, wy);
    if (mode.mode === 'erase') {
      if (inGrid(x, y) && isRoad(x, y)) return;   // already handled on press
      const b = inGrid(x, y) && Sim.at(g, x, y); if (b) UI.askRemove(b);   // by the ground it stands on, so nothing behind it is hit by mistake
      return;
    }
    if (hit) {
      if (hit.b.state === 'ready') {                       // one tap also gathers the same kind standing close by
        const near = g.buildings.filter(o => o !== hit.b && o.type === hit.b.type && o.state === 'ready' && Math.abs(o.x - hit.b.x) + Math.abs(o.y - hit.b.y) <= 4).map(o => o.id);
        api.act(hit.b.id);
        for (const id of near) api.act(id);
        return;
      }
      if (hit.bubble === 'idle') return api.act(hit.b.id);
      if (hit.bubble === 'rod') return api.goFishing();
      return select(hit.b);
    }
    select(null);
    if (inGrid(x, y)) { const p = plotOf(x, y), i = Sim.plotInfo(g, p); if (!i.owned) UI.plot(p, i); }
  }
  /* A road is planned while the finger slides and only built when it lifts: straight along one side of the tiles, then round one
     corner, so it is always joined up however fast or shaky the slide is. It stops at the first thing in its way, or when the coins do. */
  function planRoad(sx, sy) {
    const at = tileOf(...toWorld(sx, sy)).map(v => clamp(v, 0, N - 1)); if (!plan) plan = { from: at, side: 0 };
    const [ax, ay] = plan.from, [bx, by] = at; if (plan.to && plan.to[0] === bx && plan.to[1] === by) return; plan.to = at;
    if (ax === bx && ay === by) plan.side = 0; else if (ay === by) plan.side = 1; else if (ax === bx) plan.side = 2; else if (!plan.side) plan.side = Math.abs(bx - ax) >= Math.abs(by - ay) ? 1 : 2;
    const way = [], go = (x, y) => { const l = way[way.length - 1]; if (!l || l[0] !== x || l[1] !== y) way.push([x, y]); }, line = (x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) go(x0 + Math.sign(x1 - x0) * i, y0 + Math.sign(y1 - y0) * i); };
    const turn = plan.side === 2 ? [ax, by] : [bx, ay]; line(ax, ay, ...turn); line(...turn, bx, by);
    const cost = (DATA.ROADS.find(r => r.id === mode.road) || {}).cost || 0; let coins = g.coins, begun = false; plan.good = []; plan.fresh = []; plan.bad = []; plan.why = '';
    for (const [x, y] of way) {
      if (plan.why && begun) { plan.bad.push([x, y]); continue; }
      const same = g.roads[x + ',' + y] === mode.road, r = same ? { ok: true } : Sim.canRoad(g, x, y, mode.road), poor = !same && r.ok && coins < cost;
      if (r.ok && !poor) { begun = true; plan.why = ''; plan.good.push([x, y]); if (!same) { coins -= cost; plan.fresh.push([x, y]); } }
      else { plan.why = poor ? 'Not enough coins for more.' : r.why; plan.bad.push([x, y]); }      // a slide may begin on a house: the road starts beside it
    }
    const n = plan.fresh.length, sum = n + (n === 1 ? ' tile, ' : ' tiles, ') + n * cost + ' coins.';
    UI.setMode({ mode: 'road', road: mode.road, valid: !plan.why, why: plan.why ? (n ? sum + ' ' : '') + plan.why : n ? sum + ' Let go to build it.' : 'There is already a road here.' });
  }
  function dropPlan() { if (!plan) return; plan = null; UI.setMode(mode); }
  function buildPlan() {
    const p = plan; dropPlan(); if (!p) return false;
    let n = 0; for (const [x, y] of p.fresh) { if (!Sim.setRoad(g, x, y, mode.road).ok) break; n++; }
    if (n) { groundDirty = true; Snd.brush(); refresh(); } else if (p.why) fail(p);
    return n > 0;
  }
  function drawPlan() {
    for (const [x, y] of plan.good) diamond(x, y, 1, 1, 'rgba(93,115,80,.45)', '#5d7350');
    for (const [x, y] of plan.bad) diamond(x, y, 1, 1, 'rgba(176,58,46,.30)', '#b03a2e');
  }
  function rub(sx, sy) {
    let [x, y] = tileOf(...toWorld(sx, sy));
    for (const d of decks) {                                      // an arched bridge is rubbed out where it is seen, not where it stands
      const [wx, wy] = toWorld(sx, sy), p = iso(d.x, d.y); if (Math.abs(wx - p[0]) / HW + Math.abs(wy - p[1] + rise(d.x, d.y)) / HH <= 1) { x = d.x; y = d.y; }
    }
    const k = x + ',' + y;
    if (!inGrid(x, y) || k === lastRoad) return;
    lastRoad = k;
    if (isRoad(x, y) && Sim.clearRoad(g, x, y).ok) { groundDirty = rubbed = true; Snd.brush(); }
  }
  function rubTo(sx, sy) {                                         // every tile on the way, however far the finger jumped
    const x0 = drag.lx, y0 = drag.ly, n = Math.max(1, Math.ceil(Math.hypot(sx - x0, sy - y0) / (8 * cam.z))); for (let i = 1; i <= n; i++) rub(x0 + (sx - x0) * i / n, y0 + (sy - y0) * i / n); drag.lx = sx; drag.ly = sy;
  }
  function endRub() { if (rubbed) { rubbed = false; refresh(); } }
  const painting = () => mode.mode === 'road' || mode.mode === 'erase';

  cv.addEventListener('pointerdown', e => {
    if (e.button > 1) return;
    Snd.init();
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; drag = null; dropPlan(); endRub(); return;
    }
    if (pts.size > 2) return;
    const [wx, wy] = toWorld(e.clientX, e.clientY), [tx, ty] = tileOf(wx, wy);
    const d = ghost && size(ghost);
    const onGhost = d && tx >= ghost.x - 1 && ty >= ghost.y - 1 && tx <= ghost.x + d.w && ty <= ghost.y + d.h;
    drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, lx: e.clientX, ly: e.clientY, moved: false, paint: painting() && e.button === 0, ghost: onGhost };
    lastRoad = null;
    if (drag.paint && mode.mode === 'road') planRoad(e.clientX, e.clientY); else if (drag.paint && e.pointerType === 'mouse') rub(e.clientX, e.clientY);
  });
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      cam.x -= (x - pinch.x) / cam.z; cam.y -= (y - pinch.y) / cam.z;
      zoomAt(x, y, d / Math.max(1, pinch.d)); pinch = { d, x, y }; return;
    }
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
    if (!drag.moved && drag.paint && mode.mode === 'erase') rub(drag.x, drag.y);
    drag.moved = true;
    if (drag.paint) { if (mode.mode === 'road') planRoad(e.clientX, e.clientY); else if (mode.mode === 'erase') rubTo(e.clientX, e.clientY); }
    else if (drag.ghost) moveGhost(e.clientX, e.clientY);
    else { cam.x = drag.cx - (e.clientX - drag.x) / cam.z; cam.y = drag.cy - (e.clientY - drag.y) / cam.z; limitCam(); }
  });
  function lift(e, cancelled) {
    if (!pts.delete(e.pointerId)) return;
    if (pinch) { if (!pts.size) pinch = null; drag = null; return; }
    const built = cancelled ? dropPlan() : buildPlan();
    if (drag && !drag.moved && !cancelled && !built) {
      if (drag.paint && mode.mode === 'erase') rub(e.clientX, e.clientY);
      tap(e.clientX, e.clientY);
    }
    drag = null; endRub();
  }
  cv.addEventListener('pointerup', e => lift(e, false));
  cv.addEventListener('pointercancel', e => lift(e, true));
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-clamp(e.deltaY, -120, 120) * 0.0016)); }, { passive: false });
  window.addEventListener('blur', () => { pts.clear(); drag = null; pinch = null; dropPlan(); endRub(); });
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|BUTTON|TEXTAREA/.test(e.target.tagName)) return;
    const s = 40 / cam.z;
    if (e.key === 'ArrowLeft') cam.x -= s; else if (e.key === 'ArrowRight') cam.x += s;
    else if (e.key === 'ArrowUp') cam.y -= s; else if (e.key === 'ArrowDown') cam.y += s;
    else if (e.key === '+' || e.key === '=') cam.z *= 1.12; else if (e.key === '-') cam.z /= 1.12;
    else if (e.key === 'Enter' && ghost) api.confirmPlace(); else if ((e.key === 'r' || e.key === 'R') && ghost) api.rotateGhost(); else return;
    limitCam();
  });

  /* ---------- the opening ---------- */
  let film = null;                // the story being shown, or null
  let glide = null;               // the camera easing back to the middle of town
  function opening(then) {               // then: the errand to begin with afterwards (1 for a new town, 9 for none)
    setMode({ mode: 'normal' });
    const homes = g.buildings.map(centre), c = homes.reduce((a, q) => [a[0] + q[0], a[1] + q[1]], [0, 0]).map(v => v / homes.length), z = clamp(Math.min(W / 620, H / 560), 0.75, 1.5);
    cam.z = z; wash = { t0: 0, at: c };
    const tall = W < 720 && H > W; lookAt(c[0] - (tall ? 0 : W * 0.20 / z), c[1] + (tall ? H * 0.27 / z : -H * 0.02));
    UI.hold(true); Snd.setNight(0);
    const ui = document.getElementById('ui'), tell = seen => { film = null; SUMI.Intro.story(api, colour, seen); };
    if (reduced || !SUMI.Film || !SUMI.Film.can()) tell(false);
    else { ui.classList.add('sm-telling'); film = SUMI.Film.open(ui, { z, dx: cam.x - c[0], dy: cam.y - c[1] }, how => { draw(now()); ui.classList.remove('sm-telling'); tell(how !== 'fail'); }); }
    function colour(skipped) {
      wash.t0 = now(); if (!skipped) Snd.level(); else wash.t0 -= WASH_MS * 0.6; if (reduced) wash.t0 -= WASH_MS;
      glide = { t0: now(), x: cam.x, y: cam.y, to: c };
      setTimeout(() => { wash = null; glide = null; lookAt(...c); UI.hold(false); tour = then; if (then < 9) SUMI.Intro.guide(tour, api); save(); }, Math.max(60, wash.t0 + WASH_MS - now()));
    }
  }
  api.tourAt = n => { tour = n; save(); };

  /* ---------- the title screen ---------- */
  function middle() {
    const list = g.buildings.length ? g.buildings : [{ type: 'hut', x: 8, y: 11 }], sum = list.map(centre).reduce((a, c) => [a[0] + c[0], a[1] + c[1]], [0, 0]);
    return [sum[0] / list.length, sum[1] / list.length];
  }
  function home() { cam.z = clamp(Math.min(W / 620, H / 560), 0.75, 1.5); lookAt(...middle()); }
  function title(away) {
    setMode({ mode: 'normal' }); select(null); UI.hold(true); home();
    lookAt(cam.x, cam.y - (H > 520 ? H * 0.03 / cam.z : 0)); titled = { x: cam.x, y: cam.y };
    const leave = () => { titled = null; home(); Snd.init(); };
    SUMI.Title.show(document.getElementById('ui'), {
      town: tour ? { name: town, level: g.level } : null,
      play() {
        leave();
        if (!tour) return opening(1);
        UI.hold(false);
        if (away) UI.offline(away);
        if (tour < 9) SUMI.Intro.guide(tour, api);
      },
      fresh() { try { sessionStorage.setItem('sumi-begin', '1'); } catch (e) { /* storage blocked */ } api.resetGame(); },
      backup: () => UI.backup(), settings: () => UI.settings(), help: () => UI.help()
    });
  }
  api.weather = on => { if (on !== undefined) { calm = !on; try { localStorage.setItem('sumi-weather', on ? 'on' : 'off'); } catch (e) { /* storage blocked */ } } return !calm; };
  api.toTitle = () => { save(); SUMI.Intro.stop(); title(0); };

  /* back after a while: homes have kept earning (Sim.earnAway), and this is what waits on the roofs */
  function backFrom(seconds) {
    if (!(seconds > 60)) return null;
    const got = Sim.earnAway(g, seconds * 1000), t = now(), wait = {}; let ready = 0;
    for (const b of g.buildings) if (b.state === 'ready') { ready++; const o = Sim.buildingInfo(g, b, t).outNow || {}; for (const k in o) wait[k] = (wait[k] || 0) + o[k]; }
    return { seconds: Math.round(seconds), earned: got ? got.coins : 0, ready, wait };
  }

  /* Genbei speaks once, at the first rain a player sees with the lessons done */
  function firstRain() {
    const w = Sim.sky(g); if (g.told || !w || w.id !== 'rain' || tour < 9 || titled || wash || film || mode.mode !== 'normal' || selected || SUMI.Intro.open || UI.busy()) return;
    if (now() - g.sky.t0 > 5000 && SUMI.Intro.rain(() => save())) g.told = 1;
  }

  /* ---------- run ---------- */
  let last = 0, uiAt = 0, saveAt = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (ts - last) / 1000) * (Dev ? Dev.speed : 1), t = now(), work = Dev ? performance.now() : 0; last = ts;
    if (ts - uiAt > 200) { uiAt = ts; Sim.tick(g, t); pump(); if (ghost) checkGhost(); if (selected && !find(selected)) select(null); UI.update(g, t); SUMI.Intro.update(g); firstRain(); }
    if (ts - saveAt > 8000) { saveAt = ts; save(); }
    if (!reduced) stepPeople(dt);
    stepGuest(dt); stepTreks(dt);
    if (!wash && !titled) stepHelpers(dt);
    if (titled && !reduced) cam.x = titled.x + Math.sin(ts / 9000) * 50;
    if (glide) { const k = smooth(glide.t0, glide.t0 + WASH_MS * 0.8, t); cam.x = glide.x + (glide.to[0] - glide.x) * k; cam.y = glide.y + (glide.to[1] - glide.y) * k; }
    if (!film) draw(t);                   // the film covers everything
    if (Dev) Dev.frame(ts, performance.now() - work);
  }
  let hid = 0;                          // a phone keeps the page asleep in the background; that counts as being away too
  document.addEventListener('visibilitychange', () => {
    if (!g) return; if (document.hidden) { hid = now(); save(); return; }
    const gone = hid ? (now() - hid) / 1000 : 0; hid = 0; if (gone <= 60 || wash || film) return;
    Sim.tick(g, now()); const r = backFrom(gone); if (!titled) UI.offline(r); refresh();
  });
  window.addEventListener('pagehide', save);
  window.addEventListener('resize', () => { resize(); draw(now()); });   // resizing clears a canvas, so repaint at once

  function start() {
  const away = backFrom(load());
  resize();
  home();
  UI.init(document.getElementById('ui'), api);
  UI.setMode(mode);
  Sim.drain(g);
  UI.update(g, now());
  SUMI.Intro.init(document.getElementById('ui'));
  let begin = false;                    // "New town" reloads the page and goes straight to the story
  try { begin = sessionStorage.getItem('sumi-begin') === '1'; sessionStorage.removeItem('sumi-begin'); } catch (e) { /* storage blocked */ }
  if (begin && !tour) opening(1); else title(away);
  document.getElementById('load').remove();
  requestAnimationFrame(frame);

  /* for js/dev.js: put another town in place of this one, and start Genbei at any lesson */
  function swap(s) {
    setMode({ mode: 'normal' }); select(null); g = Sim.create(s.g, now()); if (s.tour !== undefined) tour = s.tour; if (s.town !== undefined) town = tidy(s.town);
    groundDirty = true; orderKey = ''; spansKey = null; people = []; floats = []; guest = null; treks.clear(); for (const k in hands) delete hands[k];
    Sim.drain(g); UI.update(g, now()); save();
  }
  function lesson(n) { SUMI.Intro.stop(); if (n === 0) return opening(1); tour = n; save(); if (n < 9) SUMI.Intro.guide(n, api); }
  SUMI.Main = { swap, lesson, toWorld, tileOf, pick, lookAt, refresh, repaint() { groundDirty = true; }, get titled() { return !!titled; }, stepGuest, stepTreks, trekkers, trekSpot, stepHelpers, hands, get guest() { return guest; }, get tour() { return tour; }, get wash() { return wash; }, get film() { return film; }, guestSpot, api, cam, save, draw, tap, dayStart, toScreen, iso, centre, get mode() { return mode; }, get ghost() { return ghost; }, get plan() { return plan; }, get people() { return people; } };
  }
  Art.ready.then(start).catch(e => { console.error(e); document.getElementById('load').style.display = 'none'; document.getElementById('fail').style.display = 'grid'; });
})();
