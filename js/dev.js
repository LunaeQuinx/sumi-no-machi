/* Sumi no Machi: dev mode, a testing menu for the maker of the game. Loaded only when the address ends in ?dev.
   It never writes to the real town: js/main.js is given a save key of its own (saveKey), and the real one is only ever read.
   Loaded after the rules and the pictures and before js/main.js, so it can stand between them. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';
  const { DATA, Sim, Art } = SUMI, REAL = 'sumi-no-machi-ink-v1', PREFS = 'sumi-dev-prefs', N = DATA.GRID, HW = 32, HH = 16;
  const copy = o => JSON.parse(JSON.stringify(o)), clamp = (v, a, b) => v < a ? a : v > b ? b : v, fmt = n => Math.round(n).toLocaleString('en');
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const M = () => SUMI.Main, G = () => M().api.game(), iso = (x, y) => [(x - y) * HW, (x + y) * HH];

  /* ---------- errors, listened for before anything else ---------- */
  const errors = []; let errBox = null;
  function note(text) { text = String(text).slice(0, 600); const last = errors[errors.length - 1]; if (last && last.text === text) last.n++; else errors.push({ text, n: 1, at: new Date().toLocaleTimeString() }); if (errors.length > 40) errors.shift(); showErrors(); }
  addEventListener('error', e => note((e.message || 'A file did not load') + (e.filename ? ' (' + e.filename.split('/').pop() + ':' + e.lineno + ')' : '')));
  addEventListener('unhandledrejection', e => note('Promise: ' + ((e.reason && e.reason.message) || e.reason)));
  { const was = console.error; console.error = function (...a) { note(a.map(x => (x && x.message) || x).join(' ')); was.apply(console, a); }; }

  /* ---------- what dev mode remembers ---------- */
  const forced = (/[?&]slot=(\w+)/.exec(location.search) || [])[1], prefs = Object.assign({ slot: '1', offset: 0, edits: {}, coins: 1, wait: 1, notes: [], meter: true, free: false, unlock: false }, read(PREFS) || {});
  const slot = forced || prefs.slot, keyOf = s => 'sumi-no-machi-dev-' + s, saveKey = keyOf(slot); let leaving = false;

  /* ---------- the clock: everything in the game asks Date.now, so speed and skipped hours are set here ---------- */
  const real = Date.now.bind(Date); let base = real() + prefs.offset, since = real();
  const Dev = SUMI.Dev = { saveKey, speed: 1, day: null, fest: false, clean: false, crowd: 0, overlay, frame, errors };
  const clock = () => base + (real() - since) * Dev.speed;
  Date.now = () => Math.round(clock());
  function setSpeed(s) { base = clock(); since = real(); Dev.speed = s; }
  function keep() { if (leaving || forced) return; prefs.offset = clock() - real(); write(PREFS, prefs); }
  addEventListener('pagehide', keep); setInterval(keep, 4000);
  let anew = false; try { anew = sessionStorage.getItem('sumi-begin') === '1'; } catch (e) { /* storage blocked */ }   // "New town" was chosen: leave it to the opening
  if (!read(saveKey) && !anew) write(saveKey, { at: Date.now(), g: Sim.serialize(Sim.create(null, Date.now())), tour: 9, town: 'Test town' });
  function reload(change) { M().save(); keep(); if (change) change(); write(PREFS, prefs); leaving = true; location.reload(); }

  /* ---------- prices and timers: the game reads them from DATA, so they are rebuilt from a clean copy after each change ---------- */
  const clean = { B: copy(DATA.BUILDINGS), roads: copy(DATA.ROADS), helpers: DATA.HELPERS.map(h => h.unlock), rods: DATA.FISHING.rods.map(r => [r.unlock, r.cost]), places: DATA.TRIPS.places.map(p => p.unlock), road: DATA.ROAD_COST, plotCost: DATA.plotCost, plotLevel: DATA.plotLevel };
  const zero = o => { for (const k in o || {}) o[k] = 0; };
  function applyData(free, unlock) {
    for (const id in clean.B) {
      const d = copy(clean.B[id]);
      for (const l of d.levels || []) { if (l.out && l.out.coins) l.out.coins = Math.max(1, Math.round(l.out.coins * prefs.coins)); for (const k of ['cycleSec', 'upSec']) if (l[k]) l[k] = Math.max(1, Math.round(l[k] * prefs.wait)); }
      if (d.buildSec) d.buildSec = Math.max(1, Math.round(d.buildSec * prefs.wait));
      for (const p in prefs.edits[id] || {}) { const path = p.split('.'), last = path.pop(); let o = d; for (const k of path) o = o && o[k]; if (o) o[last] = prefs.edits[id][p]; }
      if (free) { zero(d.cost); for (const l of d.levels || []) zero(l.upCost); }
      if (unlock) { d.unlock = 1; d.max = null; }
      Object.assign(DATA.BUILDINGS[id], d);
    }
    DATA.ROADS.forEach((r, i) => { r.cost = free ? 0 : clean.roads[i].cost; r.unlock = unlock ? 1 : clean.roads[i].unlock; }); DATA.ROAD_COST = free ? 0 : clean.road;
    DATA.HELPERS.forEach((h, i) => { h.unlock = unlock ? 1 : clean.helpers[i]; }); DATA.TRIPS.places.forEach((p, i) => { p.unlock = unlock ? 1 : clean.places[i]; });
    DATA.FISHING.rods.forEach((r, i) => { r.unlock = unlock ? 1 : clean.rods[i][0]; r.cost = free ? 0 : clean.rods[i][1]; });
    DATA.plotCost = free ? () => ({ coins: 0 }) : clean.plotCost; DATA.plotLevel = unlock ? () => 1 : clean.plotLevel;
  }
  const settle = () => applyData(prefs.free, prefs.unlock); settle();

  /* ---------- undo: a copy of the town before each change. One press of the finger is one step ---------- */
  const past = [], future = []; let press = 0, busy = false;
  const snap = () => ({ g: Sim.serialize(G()), tour: M().tour, press });
  function remember(s) { if (past.length && past[past.length - 1].press === s.press && s.press) return; past.push(s); if (past.length > 40) past.shift(); future.length = 0; }
  addEventListener('pointerdown', () => { press++; }, true); addEventListener('keydown', () => { press++; }, true);
  for (const k of ['place', 'move', 'remove', 'turn', 'setRoad', 'clearRoad', 'upgrade', 'buyPlot']) {
    const f = Sim[k]; Sim[k] = function (g, ...a) { if (busy || !M() || g !== G()) return f.call(Sim, g, ...a); const s = snap(), r = f.call(Sim, g, ...a); if (r.ok) remember(s); return r; };
  }
  function step(from, to, word) { const s = from.pop(); if (!s) return say('Nothing to ' + word + '.'); to.push(Object.assign(snap(), { press: 0 })); const t = tool; M().swap(s); tool = t; toolbar(); say(word === 'undo' ? 'Undone.' : 'Done again.'); }
  const undo = () => step(past, future, 'undo'), redo = () => step(future, past, 'redo');
  addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === 'y' || k === 'z') { e.preventDefault(); redo(); } });

  /* change the saved form of the town and load it back: the rules then check it, so nothing impossible gets in */
  function edit(fn) { remember(Object.assign(snap(), { press: 0 })); const g = Sim.serialize(G()); fn(g); M().swap({ g }); }
  /* do something as if everything were free, unlocked and instant, leaving purse and level as they were */
  function force(fn) {
    const g = G(), was = { level: g.level, xp: g.xp, coins: g.coins, ink: g.ink, goods: Object.assign({}, g.goods), gifts: Object.assign({}, g.gifts) }; busy = true; applyData(true, true); g.level = DATA.LEVEL_XP.length; for (const id in DATA.BUILDINGS) if (DATA.BUILDINGS[id].gift) g.gifts[id] = 99;
    try { return fn(g); } finally { settle(); Object.assign(g, was); g.events = g.events.filter(e => !/level|unlock|done/.test(e.type)); busy = false; }
  }
  function ownTiles(g, x, y, w, h) { let got = false; for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { if (i < 0 || j < 0 || i >= N || j >= N) continue; const p = Math.floor(i / DATA.PLOT) + N / DATA.PLOT * Math.floor(j / DATA.PLOT); if (!g.plots.includes(p)) { g.plots.push(p); got = true; } } if (got) M().repaint(); }
  function put(type, x, y, lvl, flip) {
    return force(g => {
      if (type === 'road') { ownTiles(g, x, y, 1, 1); const r = Sim.setRoad(g, x, y, lvl || 1); if (r.ok) M().repaint(); return r; }
      const d = Sim.dim(type, flip); if (DATA.BUILDINGS[type].shore) { y = DATA.RIVER.y; ownTiles(g, x, y - 1, d.w, 1); } else ownTiles(g, x, y, d.w, d.h);
      const r = Sim.place(g, type, x, y, Date.now(), flip); if (!r.ok) return r;
      r.b.t0 = r.b.t1 = g.now; Sim.tick(g, g.now); r.b.lvl = clamp(lvl || 1, 1, DATA.BUILDINGS[type].levels.length); return r;
    });
  }

  /* ---------- small pieces of page ---------- */
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; };
  const btn = (text, fn, cls) => { const b = el('button', 'dv-b ' + (cls || ''), text); b.type = 'button'; b.addEventListener('click', () => { try { fn(b); } catch (e) { console.error(e); } }); return b; };
  const row = (...k) => el('div', 'dv-row', ...k), hint = t => el('p', 'dv-hint', t), head = t => el('h3', '', t);
  const pickOne = (list, value, fn, label) => { const s = el('select', 'dv-in'); s.setAttribute('aria-label', label); for (const [v, t] of list) { const o = el('option', '', t); o.value = v; s.append(o); } if (value != null) s.value = value; s.addEventListener('change', () => fn && fn(s.value)); return s; };
  const number = (value, label, fn) => { const i = el('input', 'dv-in dv-num'); i.type = 'number'; i.value = value; i.setAttribute('aria-label', label); if (fn) i.addEventListener('change', () => { const v = parseFloat(i.value); if (isFinite(v)) fn(v); }); return i; };
  const slide = (label, min, max, st, value, fn) => { const i = el('input', 'dv-slide'); i.type = 'range'; i.min = min; i.max = max; i.step = st; i.value = value; i.setAttribute('aria-label', label); i.addEventListener('input', () => fn(+i.value)); return i; };
  const tick = (text, on, fn) => { const i = el('input'), l = el('label', 'dv-tick', i, ' ' + text); i.type = 'checkbox'; i.checked = on; i.addEventListener('change', () => fn(i.checked)); return l; };
  let toastEl = null, toastT = 0;
  function say(t) { if (!toastEl) return; toastEl.textContent = t; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 3200); }
  function sheet(title, ...kids) { const w = el('div', 'dv-sheet', el('div', 'dv-sheethead', el('b', '', title), btn('Close', () => w.remove())), ...kids); w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', title); root.append(w); return w; }
  function give(title, text, about) {                     // text to take away: a box to copy from, since not every browser allows copying by itself
    const a = el('textarea', 'dv-in dv-area'); a.readOnly = true; a.value = text; a.setAttribute('aria-label', title);
    const w = sheet(title, about ? hint(about) : null, a, row(btn('Copy', b => { a.focus(); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* not allowed */ } const good = () => { b.textContent = 'Copied'; }; if (ok) good(); else if (navigator.clipboard) navigator.clipboard.writeText(text).then(good, () => { b.textContent = 'Press Ctrl+C'; }); }, 'dv-red'))); return w;
  }

  /* ---------- tools that use the town itself ---------- */
  const cv = document.getElementById('c'), held = new Map(); let tool = null, look = false, clip = null, bar = null, hiding = null;
  const tileAt = e => M().tileOf(...M().toWorld(e.clientX, e.clientY)), names = () => Object.keys(DATA.BUILDINGS).map(id => [id, DATA.BUILDINGS[id].name]);
  function use(t) { M().api.cancelMode(); M().api.deselect(); tool = t; look = false; toolbar(); if (t && innerWidth < 760) open(false); }
  function toolbar() {
    if (!bar) return; bar.replaceChildren(); bar.hidden = !tool; if (!tool) return;
    bar.append(el('b', '', look ? 'Looking around' : tool.name), btn('Undo', undo), btn(look ? 'Use tool' : 'Look around', () => { look = !look; toolbar(); }), btn('Done', () => use(null), 'dv-red'));
  }
  function on(type, fn) { cv.addEventListener(type, fn); }   // added before the game's own, so it can be kept from them
  on('pointerdown', e => {
    if (hiding) { hiding.at = [e.clientX, e.clientY]; return; }
    if (!tool || look || !M() || e.button > 1) return; e.stopImmediatePropagation(); held.set(e.pointerId, 1); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* made-up pointer */ }
    const [x, y] = tileAt(e); tool.from = tool.to = [x, y]; tool.down = true; tool.last = null; if (tool.start) tool.start(x, y, e); drag(x, y);
  });
  function drag(x, y) { const k = x + ',' + y; if (!tool || tool.last === k) return; tool.last = k; tool.to = [x, y]; if (tool.over) tool.over(x, y); }
  on('pointermove', e => { if (!tool || look || !M()) return; e.stopImmediatePropagation(); const [x, y] = tileAt(e); tool.hover = [x, y]; if (held.has(e.pointerId)) drag(x, y); });
  const up = e => {
    if (hiding && hiding.at) { const still = Math.hypot(e.clientX - hiding.at[0], e.clientY - hiding.at[1]) < 7; hiding.at = null; if (still && e.type === 'pointerup') { e.stopImmediatePropagation(); cv.dispatchEvent(new PointerEvent('pointercancel', { pointerId: e.pointerId })); bare(false); } return; }
    if (!held.delete(e.pointerId)) return; e.stopImmediatePropagation(); if (!tool) return; tool.down = false; if (tool.end) tool.end(...tool.to); tool && (tool.from = null); M().refresh();
  };
  on('pointerup', up); on('pointercancel', up);

  const paintTool = (type, lvl) => ({ name: 'Painting: ' + (type === 'road' ? 'road' : DATA.BUILDINGS[type].name), size: type === 'road' ? { w: 1, h: 1 } : Sim.dim(type), start() { remember(snap()); }, over(x, y) { const r = put(type, x, y, lvl); if (!r.ok && this.down && !this.told) { this.told = 1; say(r.why); } } });
  const moveTool = () => ({ name: 'Drag a building', start(x, y, e) { const h = M().pick(...M().toWorld(e.clientX, e.clientY)); this.b = h && h.b; if (this.b) { remember(snap()); this.off = [this.b.x - x, this.b.y - y]; } }, over(x, y) { if (this.b) force(g => { const nx = x + this.off[0], ny = DATA.BUILDINGS[this.b.type].shore ? DATA.RIVER.y : y + this.off[1], d = Sim.dim(this.b.type, this.b.flip); if (nx < 0 || ny < 0 || nx + d.w > N || ny + d.h > N) return; const n = g.plots.length, c = g.plots.slice(); if (!DATA.BUILDINGS[this.b.type].shore) ownTiles(g, nx, ny, d.w, d.h); if (!Sim.move(g, this.b.id, nx, ny).ok && g.plots.length !== n) g.plots = c; }); }, end() { this.b = null; } });
  const wipeTool = () => ({ name: 'Rubbing out', start() { remember(snap()); }, over(x, y) { const g = G(), b = Sim.at(g, x, y); if (b) { force(() => { const r = Sim.remove(g, b.id); if (!r.ok) say(r.why); }); } else if (g.roads[x + ',' + y]) { force(() => Sim.clearRoad(g, x, y)); M().repaint(); } } });
  const copyTool = () => ({ name: 'Drag over the part to copy', rect: true, end() {
    if (!this.from) return; const x0 = Math.min(this.from[0], this.to[0]), y0 = Math.min(this.from[1], this.to[1]), x1 = Math.max(this.from[0], this.to[0]), y1 = Math.max(this.from[1], this.to[1]), g = G(); clip = { w: x1 - x0 + 1, h: y1 - y0 + 1, b: [], r: [] };
    for (const b of g.buildings) { const d = Sim.dim(b.type, b.flip); if (b.x >= x0 && b.y >= y0 && b.x + d.w - 1 <= x1 && b.y + d.h - 1 <= y1) clip.b.push([b.type, b.x - x0, b.y - y0, b.lvl, b.flip]); }
    for (const k in g.roads) { const [x, y] = k.split(',').map(Number); if (x >= x0 && x <= x1 && y >= y0 && y <= y1) clip.r.push([x - x0, y - y0, g.roads[k]]); }
    if (!clip.b.length && !clip.r.length) { clip = null; return say('Nothing whole stands in there.'); } say('Copied ' + clip.b.length + ' buildings and ' + clip.r.length + ' roads. Now tap where to put them.'); use(pasteTool());
  } });
  const pasteTool = () => ({ name: 'Tap to paste', size: clip, start(x, y) { remember(snap()); let n = 0, miss = 0; for (const [a, b, k] of clip.r) put('road', x + a, y + b, k).ok ? n++ : miss++; for (const [t, a, b, l, f] of clip.b) put(t, x + a, y + b, l, f).ok ? n++ : miss++; say(miss ? n + ' placed, ' + miss + ' had no room.' : 'Pasted.'); } });
  const pinTool = () => ({ name: 'Tap what looks wrong', end(x, y) {
    const i = el('input', 'dv-in'); i.type = 'text'; i.maxLength = 200; i.placeholder = 'What is wrong here?'; i.setAttribute('aria-label', 'Note');
    const b = Sim.at(G(), x, y), add = () => { if (i.value.trim()) { prefs.notes.push({ x, y, text: i.value.trim(), slot, on: b ? DATA.BUILDINGS[b.type].name + ' level ' + b.lvl : G().roads[x + ',' + y] ? 'road' : 'ground', level: G().level }); keep(); fill(); } w.remove(); }, w = sheet('Note for tile ' + x + ', ' + y, i, row(btn('Save note', add, 'dv-red')));
    i.addEventListener('keydown', e => { if (e.key === 'Enter') add(); }); i.focus();
  } });
  const showTool = (name, fn) => ({ name, start: fn });

  /* ---------- drawn over the town ---------- */
  let grid = false;
  function tile(c, x, y, w, h, fillWith, line) { const a = iso(x, y), b = iso(x + w - 1, y), d = iso(x + w - 1, y + h - 1), e = iso(x, y + h - 1); c.beginPath(); c.moveTo(a[0], a[1] - HH); c.lineTo(b[0] + HW, b[1]); c.lineTo(d[0], d[1] + HH); c.lineTo(e[0] - HW, e[1]); c.closePath(); if (fillWith) { c.fillStyle = fillWith; c.fill(); } if (line) { c.strokeStyle = line; c.lineWidth = 1.2; c.stroke(); } }
  let gridKey = '', gridMap = [];
  function overlay(c) {
    if (Dev.clean || M() && M().titled) return; const g = M() ? G() : null; if (!g) return;
    if (grid) {
      const k = g.plots.length + '|' + Object.keys(g.roads).length + '|' + g.buildings.map(b => b.id + '.' + b.x + '.' + b.y).join();
      if (k !== gridKey) { gridKey = k; gridMap = []; const own = new Set(g.plots); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (own.has(Math.floor(x / DATA.PLOT) + N / DATA.PLOT * Math.floor(y / DATA.PLOT))) gridMap.push([x, y, Sim.at(g, x, y) ? 'rgba(190,50,40,.34)' : g.roads[x + ',' + y] ? 'rgba(200,150,40,.34)' : Sim.wet(x, y) ? 'rgba(50,90,160,.30)' : 'rgba(70,130,70,.22)']); }
      for (const [x, y, f] of gridMap) tile(c, x, y, 1, 1, f, 'rgba(30,26,22,.35)');
    }
    if (tool && !look) { const p = tool.hover || tool.to; if (tool.rect && tool.from && tool.down) { const a = tool.from, b = tool.to; tile(c, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]) + 1, Math.abs(a[1] - b[1]) + 1, 'rgba(70,90,170,.28)', '#2f3f86'); } else if (p && tool.size) tile(c, p[0], p[1], tool.size.w, tool.size.h, 'rgba(70,90,170,.28)', '#2f3f86'); }
    prefs.notes.forEach((q, i) => { if (q.slot !== slot) return; const p = iso(q.x, q.y); c.fillStyle = '#a2321f'; c.strokeStyle = '#fff8ea'; c.lineWidth = 2; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0] - 9, p[1] - 22); c.arc(p[0], p[1] - 28, 11, 2.6, 0.55); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#fff8ea'; c.font = '700 13px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i + 1, p[0], p[1] - 28); });
  }

  /* ---------- every frame: speed meter, slow phone, following, the slow camera ---------- */
  const gaps = [], works = []; let before = 0, meter = null, slow = false, follow = null, pan = null, shown = 0;
  function pace() { const s = gaps.slice().sort((a, b) => a - b), sum = gaps.reduce((a, b) => a + b, 0) || 1; return { fps: Math.round(1000 * gaps.length / sum), work: +(works.reduce((a, b) => a + b, 0) / Math.max(1, works.length)).toFixed(1), worst: Math.round(s[s.length - 1] || 0) }; }
  function frame(ts, ms) {
    if (slow) { const end = performance.now() + ms * 3 + 14; while (performance.now() < end); ms = ms * 4 + 14; }
    if (before && ts - before < 2000) { gaps.push(ts - before); works.push(ms); if (gaps.length > 240) { gaps.shift(); works.shift(); } } before = ts;
    const m = M(); if (!m) return;
    if (follow) { const p = m.people[follow.i]; if (p) { const w = iso(p.x + (p.tx - p.x) * p.t, p.y + (p.ty - p.y) * p.t); m.cam.x += (w[0] - m.cam.x) * 0.08; m.cam.y += (w[1] - 20 - m.cam.y) * 0.08; } }
    if (pan) { const k = (performance.now() - pan.t0) / pan.ms; if (k >= 1) { pan = null; bare(false); } else { const q = k * k * (3 - 2 * k); m.cam.x = pan.a[0] + (pan.b[0] - pan.a[0]) * q; m.cam.y = pan.a[1] + (pan.b[1] - pan.a[1]) * q; m.cam.z = pan.z; } }
    if (ts - shown > 400) { shown = ts; const p = pace(); if (meter) { meter.hidden = !prefs.meter || Dev.clean; meter.textContent = p.fps + ' fps · ' + p.work + ' ms · worst ' + p.worst + (Dev.speed !== 1 ? ' · ' + Dev.speed + 'x' : '') + (tool && tool.hover ? ' · tile ' + tool.hover.join(',') : ''); } live(ts); }
  }
  function bare(on) { Dev.clean = on; hiding = on ? {} : null; document.getElementById('ui').style.visibility = on ? 'hidden' : ''; root.style.visibility = on ? 'hidden' : ''; if (!on) { pan = null; } }

  /* ---------- income: what came in, and which kinds of building pay best ---------- */
  const till = [];
  function money() {
    const g = G(), t = g.now, c = g.stats.collected.coins || 0; if (till.length && c < till[till.length - 1][1]) till.length = 0; till.push([t, c]); while (till.length > 2 && t - till[0][0] > 300000) till.shift();
    const span = (t - till[0][0]) / 60000, by = {}; for (const b of g.buildings) { const i = Sim.buildingInfo(g, b, t); if (b.state === 'building' || !i.lv.cycleSec || !(i.outNow.coins > 0)) continue; const v = i.outNow.coins / i.lv.cycleSec * 60; by[b.type] = by[b.type] || [0, 0]; by[b.type][0] += v; by[b.type][1]++; }
    const list = Object.keys(by).sort((a, b) => by[b][0] - by[a][0]), all = list.reduce((n, k) => n + by[k][0], 0);
    return 'Collected: ' + (span > 0.2 ? fmt((c - till[0][1]) / span) + ' coins a minute' : 'measuring…') + '\nIf everything is collected at once: ' + fmt(all) + ' a minute' + list.slice(0, 6).map(k => '\n  ' + DATA.BUILDINGS[k].name + ' ×' + by[k][1] + ': ' + fmt(by[k][0])).join('');
  }

  /* ---------- a finished-looking town at random ---------- */
  function randomTown() {
    const types = Object.keys(clean.B), list = [], used = new Set(), roads = {}, R = DATA.RIVER, rnd = n => Math.floor(Math.random() * n), cols = [rnd(3) + 2], rows = [rnd(3) + 2]; while (cols[cols.length - 1] < N - 6) cols.push(cols[cols.length - 1] + 5 + rnd(3)); while (rows[rows.length - 1] < N - 5) rows.push(rows[rows.length - 1] + 5 + rnd(2));
    const main = cols[rnd(cols.length)], wet = y => y >= R.y && y < R.y + R.h; for (let i = 0; i < N; i++) { for (const c of cols) if (!wet(i) || c === main) { roads[c + ',' + i] = 2; used.add(c + ',' + i); } for (const r of rows) if (!wet(r)) { roads[i + ',' + r] = 2; used.add(i + ',' + r); } }
    const lay = (type, x, y) => { const d = clean.B[type]; for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) if (x + i >= N || y + j >= N || used.has((x + i) + ',' + (y + j)) || wet(y + j) !== !!d.shore) return false; for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) used.add((x + i) + ',' + (y + j)); list.push({ type, x, y, lvl: 1 + rnd(d.levels.length), state: 'idle' }); return true; };
    const one = types.filter(t => ['landmark'].includes(clean.B[t].cat) && !clean.B[t].gate), many = types.filter(t => !clean.B[t].shore && !clean.B[t].gate && clean.B[t].cat !== 'landmark' && !clean.B[t].gift), small = many.filter(t => clean.B[t].w === 1 && clean.B[t].cat !== 'shop');
    for (const t of one.concat(types.filter(k => clean.B[k].shore))) for (let k = 0; k < 400; k++) if (lay(t, rnd(N), clean.B[t].shore ? R.y : rnd(N))) break;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!used.has(x + ',' + y) && !wet(y)) { let ok = false; for (let k = 0; k < 4 && !ok; k++) ok = lay(many[rnd(many.length)], x, y); if (!ok && Math.random() < 0.7) lay(small[rnd(small.length)], x, y); }
    edit(g => { g.plots = Array.from({ length: N * N / DATA.PLOT / DATA.PLOT }, (_, i) => i); g.roads = roads; g.buildings = list; }); say(list.length + ' buildings painted.');
  }

  /* ---------- the robot player: plays a new town by the real rules, on paper only, to see how long each level takes ---------- */
  let robot = null;
  function* play(every, hours, visits) {         // visits: half an hour of play, then away, this many times a day
    const g = Sim.create(null, 0), look = every * 1000, END = hours * 3600000, B = DATA.BUILDINGS, col = x => x % 5 === 3, log = [{ level: 1, t: 0, d: 0 }], none = {}; let t = 0, rate = [[0, 0]], fishAt = 0, since0 = 0;
    const seats = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) seats.push([x, y]); seats.sort((a, b) => Math.abs(a[0] - 8) + Math.abs(a[1] - 11) - Math.abs(b[0] - 8) - Math.abs(b[1] - 11));
    const can = (type, lvl) => { const c = lvl ? B[type].levels[lvl - 1].upCost : B[type].cost; for (const k in c) if ((k === 'coins' || k === 'ink' ? g[k] : g.goods[k] || 0) < c[k]) return false; return true; };
    const spot = type => {                               // roads run down every fifth column; everything else keeps off them
      const key = g.plots.length + '.' + g.buildings.length + '.' + Object.keys(g.roads).length, d = B[type]; if (none[type] === key) return null;
      for (const [x, y] of seats) {
        let road = null; if (d.shore) { if (y !== DATA.RIVER.y) continue; for (let i = x; i < x + d.w; i++) if (col(i)) road = [i, y - 1]; if (!road) continue; } else if (d.gate) { if (!col(x + 1)) continue; }
        else { let hit = false; for (let i = x; i < x + d.w; i++) if (col(i)) hit = true; if (hit) continue; road = col(x - 1) ? [x - 1, y] : col(x + d.w) ? [x + d.w, y] : null; if (d.needsRoad && !road) continue; if (!d.needsRoad && d.w === 1 && d.cat === 'deco' && road) continue; }
        if (!Sim.canPlace(g, type, x, y, null, 0).ok) continue; return { x, y, road: d.needsRoad ? road : null };
      }
      none[type] = key; return null;
    };
    const count = type => g.buildings.filter(b => b.type === type).length;
    const land = purse => { for (let p = 0; p < N * N / DATA.PLOT / DATA.PLOT; p++) { const i = Sim.plotInfo(g, p); if (i.ok && (i.cost.coins || 0) <= purse) { return Sim.buyPlot(g, p).ok; } } return false; };
    const build = (type, purse) => {
      const d = B[type]; if (!d || d.gift || g.level < (d.unlock || 1) || (d.max != null && count(type) >= d.max) || (d.cost.coins || 0) > purse || !can(type)) return false;
      const i = Sim.info(g), jobs = d.levels[0].jobs || 0; if (jobs && i.jobs + jobs > i.pop) return false;
      const s = spot(type); if (!s) return land(purse); const r = Sim.place(g, type, s.x, s.y, t, 0); if (r.ok && s.road && !g.roads[s.road.join()]) Sim.setRoad(g, s.road[0], s.road[1], 1); return r.ok;
    };
    const raise = (b, purse) => b.state !== 'building' && b.state !== 'upgrading' && b.lvl < B[b.type].levels.length && (B[b.type].levels[b.lvl - 1].upCost.coins || 0) <= purse && can(b.type, b.lvl) && Sim.upgrade(g, b.id, t).ok;
    const worth = o => { let v = 0; for (const k in o || {}) v += o[k] * (k === 'coins' ? 1 : (DATA.VISITS.ask[k] || { value: 5 }).value * 0.7); return v; };
    const perSec = l => l && l.cycleSec ? (worth(l.out) - worth(l.in)) / l.cycleSec : 0, homey = d => d.cat === 'home';
    while (g.level < DATA.LEVEL_XP.length && t < END) {
      Sim.tick(g, t);
      for (const b of g.buildings.slice()) { if (b.state === 'ready') Sim.act(g, b.id, t); if (b.state === 'idle' && (B[b.type].cat === 'work' || B[b.type].cat === 'shop')) Sim.act(g, b.id, t); }
      for (const a of g.quests.active.slice()) if (Sim.questInfo(g, a.id).ok) Sim.claimQuest(g, a.id, t);
      if (g.visit) { const v = Sim.visitor(g); Sim.answer(g, v.ok, t); }
      for (const q of g.trips.slice()) if (t >= q.t1) Sim.claimTrip(g, q.id, t);
      if (g.level >= DATA.TRIPS.unlock) for (const p of DATA.TRIPS.places.slice().reverse()) if (!Sim.tripInfo(g, p.id).why) Sim.sendTrip(g, p.id, t);
      const needs = g.quests.active.map(a => DATA.QUESTS.find(q => q.id === a.id)).filter(q => !Sim.questInfo(g, q.id).ok).map(q => q.need);
      if (Sim.dockOf(g) && (needs.some(n => n.kind === 'catch' || n.kind === 'book') || g.goods.fry < 20) && t >= fishAt) { fishAt = t + 15000; if (Sim.cast(g, t % 240000 > 150000).ok) Sim.land(g, g.goods.fry < 20, t); g.fishing.rod < DATA.FISHING.rods.length - 1 && g.coins > DATA.FISHING.rods[g.fishing.rod + 1].cost * 2 && Sim.buyRod(g, g.fishing.rod + 1); }
      const c = g.stats.collected.coins || 0; rate.push([t, c]); while (rate.length > 2 && t - rate[0][0] > 1200000) rate.shift(); const income = Math.max(0.2, (c - rate[0][1]) / Math.max(30, (t - rate[0][0]) / 1000)); let save = 0;
      for (const n of needs) {
        let cost = 0; const kind = n.kind, target = n.target;
        if (kind === 'build' && target) { if (!g.buildings.some(b => b.type === target && b.state === 'building') && !build(target, g.coins)) cost = B[target].cost.coins || 0; }
        else if (kind === 'road') { let k = 0; for (const [x, y] of seats) if (col(x) && !Sim.wet(x, y) && !g.roads[x + ',' + y] && k < 4 && Sim.setRoad(g, x, y, 1).ok) k++; }
        else if (kind === 'plots') { if (!land(g.coins)) cost = DATA.plotCost(g.plots.length).coins || 0; }
        else if (kind === 'charm') { for (const id of Object.keys(B).filter(k => B[k].cat === 'deco').sort((a, b) => (B[b].levels[0].charm || 0) / (B[b].cost.coins || 1) - (B[a].levels[0].charm || 0) / (B[a].cost.coins || 1))) if (build(id, g.coins)) break; }
        else if (kind === 'upgrade') { const l = g.buildings.filter(b => (!target || b.type === target) && b.lvl < B[b.type].levels.length).sort((a, b) => (B[a.type].levels[a.lvl - 1].upCost.coins || 0) - (B[b.type].levels[b.lvl - 1].upCost.coins || 0)); if (l.length && !l.some(b => b.state === 'upgrading') && !raise(l[0], g.coins)) cost = B[l[0].type].levels[l[0].lvl - 1].upCost.coins || 0; }
        if (cost / income < 900) save = Math.max(save, cost);
      }
      for (let k = 0; k < 6; k++) {                      // then whatever pays itself back soonest
        const purse = g.coins - save, i = Sim.info(g), tight = i.pop - i.jobs < 4, opts = [];
        for (const id in B) { const d = B[id]; if (d.gift || g.level < (d.unlock || 1) || (d.max != null && count(id) >= d.max) || (d.cost.coins || 0) > purse || !can(id)) continue; let v = perSec(d.levels[0]) * (homey(d) && tight ? 4 : 1); if (d.cat === 'work') { const good = Object.keys(d.levels[0].out || {})[0]; v *= (g.goods[good] || 0) < 30 ? 1.5 : 0.3; } if (d.cat === 'deco') v = (d.cost.coins || 1) * 8 < purse ? 0.0004 * (d.cost.coins || 1) : 0; if (d.cat === 'landmark') v += (d.cost.coins || 1) / 9000; if (v > 0) opts.push([v / Math.max(20, d.cost.coins || 0), () => build(id, purse)]); }
        for (const b of g.buildings) { const l = B[b.type].levels, up = l[b.lvl]; if (!up || b.state === 'building' || b.state === 'upgrading' || (l[b.lvl - 1].upCost.coins || 0) > purse || !can(b.type, b.lvl)) continue; const v = (perSec(up) - perSec(l[b.lvl - 1])) * (homey(B[b.type]) && tight ? 4 : 1) || (l[b.lvl - 1].upCost.coins || 1) / 9000; opts.push([v / Math.max(20, l[b.lvl - 1].upCost.coins || 0), () => raise(b, purse)]); }
        opts.sort((a, b) => b[0] - a[0]); if (!opts.some(o => o[1]())) break;
      }
      Sim.drain(g); while (log[log.length - 1].level < g.level) { const p = log[log.length - 1]; log.push({ level: p.level + 1, t, d: t - p.t }); }
      let next = Infinity; for (const b of g.buildings) if (b.t1 > t) next = Math.min(next, b.t1); t = Math.max(t + look, Math.min(next, t + Math.max(look, 60000)));
      if (visits && t - since0 > 1800000) { const gone = 86400000 / visits - (t - since0); t += gone; Sim.tick(g, t); Sim.earnAway(g, gone); since0 = t; rate = [[t, g.stats.collected.coins || 0]]; }
      yield { g, t, log };
    }
    return { g, t, log };
  }
  const span = ms => { const m = Math.round(ms / 60000), h = Math.floor(m / 60); return h > 72 ? Math.round(h / 24) + ' days' : h ? h + 'h ' + (m % 60) + 'm' : m ? m + 'm' : Math.round(ms / 1000) + 's'; };
  function table(r, done) {
    const each = r.log.slice(1), mid = each.map(q => q.d).sort((a, b) => a - b)[Math.floor(each.length / 2)] || 1, out = ['Level   This level took   Since the start'];
    r.log.slice(1).forEach((q, i) => { const prev = i ? each[i - 1].d : q.d; out.push(String(q.level).padStart(4) + span(q.d).padStart(18) + span(q.t).padStart(18) + (q.d > prev * 2.5 && q.d > mid ? '   <- big jump' : '')); });
    out.push('', done ? (r.g.level >= DATA.LEVEL_XP.length ? 'Reached the last level.' : 'Stopped at level ' + r.g.level + '.') : 'Level ' + r.g.level + ', ' + span(r.t) + ' played so far…', r.g.buildings.length + ' buildings, ' + r.g.quests.done.length + ' of ' + DATA.QUESTS.length + ' quests, ' + fmt(r.g.coins) + ' coins.'); if (r.g.quests.active.length) out.push('Still open: ' + r.g.quests.active.map(a => (DATA.QUESTS.find(q => q.id === a.id) || {}).title).join(', ') + '.'); return out.join('\n');
  }
  function startRobot(every, hours, show, finished, visits) {
    if (robot) robot.stop = true; const me = robot = { stop: false }, it = play(every, hours, visits); let last = null;
    const go = () => { if (me.stop) { robot = null; return finished && finished(last, true); } const t0 = performance.now(); let q; try { do { q = it.next(); } while (!q.done && performance.now() - t0 < 24); } catch (e) { console.error(e); robot = null; return finished && finished(last, true); } last = q.value || last; if (last) show(table(last, q.done)); if (q.done) { robot = null; Dev.robotResult = last; return finished && finished(last, false); } setTimeout(go, 0); }; go(); return me;
  }

  /* ---------- press everything and see what breaks ---------- */
  async function testAll(print) {
    const wait = ms => new Promise(f => setTimeout(f, ms)), out = [], ui = document.getElementById('ui'), seen = e => e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden', s = snap(); let bad = 0, was = errors.length;
    const check = (name, ok, more) => { const broke = errors.length > was; was = errors.length; if (!ok || broke) bad++; out.push((ok && !broke ? 'OK    ' : 'WRONG ') + name + (more ? ': ' + more : '') + (broke ? ': ' + errors[errors.length - 1].text : '')); print(out.join('\n')); };
    const attempt = async (name, fn) => { let ok = false, why = ''; try { ok = await fn(); } catch (e) { why = e.message; } check(name, ok !== false, why); }, nav = t => [...ui.querySelectorAll('.sm-nav')].find(b => b.textContent.includes(t)), shut = async () => { const x = [...ui.querySelectorAll('.sm-dlg button')].filter(seen).find(b => /Done|Close|Got it|Back/.test(b.textContent) || b.getAttribute('aria-label') === 'Close'); if (x) x.click(); await wait(300); };
    M().api.cancelMode(); tool = null; toolbar(); open(false);
    await attempt('Every picture, every level, both ways round', () => { for (const id in DATA.BUILDINGS) DATA.BUILDINGS[id].levels.forEach((_, i) => { for (const v of [0, 1]) for (const f of [0, 1]) if (!(Art.sprite(id, i + 1, 1, v, f).w > 0)) throw new Error(id); Art.lamps(id, i + 1); Art.icon(id, 40); }); });
    for (const t of ['Build', 'Quests']) await attempt(t + ' opens', async () => { nav(t).click(); await wait(200); const p = ui.querySelector(t === 'Build' ? '.sm-drawer' : '.sm-panel:not(.sm-drawer)'), ok = seen(p); if (t === 'Build') for (const b of ui.querySelectorAll('.sm-tab')) { b.click(); await wait(60); } nav(t).click(); return ok; });
    for (const t of ['Helpers', 'Trips', 'Menu']) await attempt(t + ' opens', async () => { const b = nav(t); if (!seen(b)) return t === 'Trips'; b.click(); await wait(350); const ok = seen(ui.querySelector('.sm-dlg')); await shut(); return ok; });
    for (const t of ['settings', 'help', 'backup']) await attempt(t[0].toUpperCase() + t.slice(1) + ' opens', async () => { SUMI.UI[t](); await wait(350); const ok = seen(ui.querySelector('.sm-dlg')); await shut(); return ok; });
    const kinds = {}; for (const b of G().buildings) kinds[b.type] = kinds[b.type] || b; await attempt('Card of each kind here (' + Object.keys(kinds).length + ')', async () => { for (const k in kinds) { SUMI.UI.select(kinds[k]); await wait(20); } SUMI.UI.select(null); });
    await attempt('Placing and turning each kind', async () => { for (const id in DATA.BUILDINGS) { M().api.startPlace(id); M().api.rotateGhost(); M().draw(Date.now()); M().api.cancelMode(); } });
    await attempt('Morning, sunset, night and festival', () => { const d = Dev.day, f = Dev.fest; for (const v of [0.2, 0.6, 0.8]) { Dev.day = v; M().draw(Date.now()); } Dev.fest = true; M().draw(Date.now()); Dev.day = d; Dev.fest = f; });
    if (Sim.dockOf(G())) await attempt('Fishing opens', async () => { M().api.goFishing(); await wait(400); const x = [...document.querySelectorAll('button')].filter(seen).find(b => b.getAttribute('aria-label') === 'Close' || /^(Back|Leave|Close|Back to town)$/.test(b.textContent.trim())); if (x) x.click(); await wait(300); return !!x; });
    await attempt('Saving and loading gives the same town', () => { const q = JSON.parse(decodeURIComponent(escape(atob(M().api.exportSave())))), a = Sim.create(q.g, Date.now()), g = G(); return a.buildings.length === g.buildings.length && a.level === g.level && Object.keys(a.roads).length === Object.keys(g.roads).length && a.plots.length === g.plots.length; });
    await attempt('The real town was not touched', () => localStorage.getItem(REAL) === realAtStart);
    M().swap(s); out.push('', bad ? bad + ' thing' + (bad > 1 ? 's' : '') + ' went wrong.' : 'Everything works.'); print(out.join('\n')); Dev.testResult = { bad, out }; return bad;
  }
  let realAtStart = null; try { realAtStart = localStorage.getItem(REAL); } catch (e) { /* storage blocked */ }

  /* ---------- the report ---------- */
  function report() {
    let gpu = 'unknown'; try { const gl = document.createElement('canvas').getContext('webgl'), x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } catch (e) { gpu = 'no WebGL'; }
    const p = pace(), g = G(), n = prefs.notes.filter(q => q.slot === slot);
    return ['Sumi no Machi test report', 'Browser: ' + navigator.userAgent, 'Screen: ' + innerWidth + ' x ' + innerHeight + ', sharpness ' + devicePixelRatio + ', graphics: ' + gpu, 'Speed: ' + p.fps + ' fps, ' + p.work + ' ms of work, worst gap ' + p.worst + ' ms' + (slow ? ' (slow phone mode was on)' : ''),
      'Town: level ' + g.level + ', ' + g.buildings.length + ' buildings, ' + Object.keys(g.roads).length + ' roads, ' + M().people.length + ' villagers', 'Errors: ' + (errors.length ? '\n' + errors.map(e => '  ' + e.at + ' ' + e.text + (e.n > 1 ? ' (x' + e.n + ')' : '')).join('\n') : 'none'),
      'Notes: ' + (n.length ? '\n' + n.map((q, i) => '  ' + (i + 1) + '. tile ' + q.x + ',' + q.y + ' (' + q.on + '): ' + q.text).join('\n') : 'none'), 'Changed numbers: ' + changes(), 'Town code:', M().api.exportSave()].join('\n');
  }
  const changes = () => { const l = []; if (prefs.coins !== 1) l.push('all coins x' + prefs.coins); if (prefs.wait !== 1) l.push('all waits x' + prefs.wait); for (const id in prefs.edits) for (const p in prefs.edits[id]) { let o = clean.B[id]; for (const k of p.split('.')) o = o && o[k]; l.push(clean.B[id].name + ' ' + p.replace(/levels\.(\d)/, (_, n) => 'level ' + (+n + 1)) + ': ' + o + ' -> ' + prefs.edits[id][p]); } return l.length ? '\n  ' + l.join('\n  ') : 'none'; };

  /* a small town where every lesson before this one is done, and this one is not */
  let kept = null;
  function practise(n) {
    if (!kept) kept = { g: Sim.serialize(G()), tour: 9 }; const g = Sim.serialize(Sim.create(null, Date.now())); g.coins = 500;
    if (n > 1) g.stats.collected.coins = 6; if (n > 2) g.buildings.push({ type: 'hut', x: 9, y: 9, lvl: 1, state: 'idle' }); if (n > 3) { g.quests.done.push(DATA.QUESTS[0].id); g.quests.active = []; }
    if (n > 4) g.roads['8,14'] = 1; if (n > 5) g.buildings.push({ type: 'paddy', x: 9, y: 12, lvl: 1, state: 'idle' }); if (n > 6) g.stats.collected.rice = 3;
    M().lesson(9); M().swap({ g }); const c = iso(8.5, 11); M().lookAt(c[0], c[1]); M().lesson(n);
  }

  /* ---------- the menu ---------- */
  let root = null, panel = null, body = null, tab = 'Town', dot = null, liveBits = [];
  const refill = () => { M().refresh(); fill(); };
  const TABS = {
    Town() {
      const lv = number(G().level, 'Level'), g = G();
      return [head('Purse'), row(btn('+1,000 coins', () => { G().coins += 1000; refill(); }), btn('+100,000 coins', () => { G().coins += 100000; refill(); }), btn('+20 ink', () => { G().ink += 20; refill(); }), btn('+100 of every good', () => { const o = G().goods; for (const k in o) o[k] += 100; refill(); }), btn('Empty purse', () => { const q = G(); q.coins = q.ink = 0; for (const k in q.goods) q.goods[k] = 0; refill(); })),
        head('Level'), row(lv, btn('Go to level', () => { const n = clamp(Math.round(+lv.value) || 1, 1, DATA.LEVEL_XP.length); edit(q => { q.level = n; q.xp = DATA.LEVEL_XP[n - 1]; }); fill(); }, 'dv-red'), btn('−', () => { lv.value = clamp(+lv.value - 1, 1, DATA.LEVEL_XP.length); }), btn('+', () => { lv.value = clamp(+lv.value + 1, 1, DATA.LEVEL_XP.length); })),
        head('Rules'), tick('Everything is free', prefs.free, v => { prefs.free = v; settle(); keep(); M().refresh(); }), tick('Everything is unlocked, no limits', prefs.unlock, v => { prefs.unlock = v; settle(); if (v) for (const id in DATA.BUILDINGS) if (DATA.BUILDINGS[id].gift) G().gifts[id] = Math.max(20, G().gifts[id] || 0); keep(); M().refresh(); }), hint('Close and open the Build list to see the new prices.'),
        head('Whole town'), row(btn('Finish everything now', () => { const q = G(); for (const b of q.buildings) if (b.t1 > q.now) b.t1 = q.now; M().refresh(); }), btn('Open all land', () => { edit(q => { q.plots = Array.from({ length: N * N / DATA.PLOT / DATA.PLOT }, (_, i) => i); }); }), btn('All to best level', () => edit(q => q.buildings.forEach(b => { b.lvl = DATA.BUILDINGS[b.type].levels.length; b.state = 'idle'; delete b.held; }))), btn('Random town', randomTown), btn('Clear the town', () => { edit(q => { q.buildings = []; q.roads = {}; }); say('One hut has to stay. Undo brings the rest back.'); }), btn('Perfect town', () => { const p = JSON.parse(decodeURIComponent(escape(atob(window.SUMI_PERFECT)))); edit(q => { for (const k in q) delete q[k]; Object.assign(q, p.g, { now: Date.now(), visitAt: null, festAt: null }); }); fill(); })),
        head('Test towns'), row(...['1', '2', '3'].map(s => { const q = read(keyOf(s)); return btn('Town ' + s + (q && q.g ? ' (level ' + q.g.level + ')' : ' (new)') + (s === slot ? ' ✓' : ''), () => { if (s !== slot) reload(() => { prefs.slot = s; }); }, s === slot ? 'dv-on' : ''); })),
        row(btn('Bring a copy of my real town', () => { const q = read(REAL); if (!q || !q.g) return say('There is no real town in this browser.'); remember(Object.assign(snap(), { press: 0 })); M().swap({ g: q.g, town: q.town }); fill(); say('Copied. The real one stays as it is.'); }), btn('Load a town code', () => { const a = el('textarea', 'dv-in dv-area'); a.setAttribute('aria-label', 'Town code'); sheet('Load a town code', a, row(btn('Load', () => { const r = M().api.importSave(a.value); if (!r.ok) say(r.why); }, 'dv-red'))); }), btn('Copy this town as a code', () => give('Town code', M().api.exportSave())))];
    },
    Build() {
      let type = TABS.type || 'sakura', lvl = TABS.lvl || 1; const kinds = [['road', 'Road']].concat(names()), t = pickOne(kinds, kinds.some(k => k[0] === type) ? type : (type = 'hut'), v => { type = TABS.type = v; }, 'What to paint'), l = pickOne([[1, 'Level 1'], [2, 'Level 2'], [3, 'Level 3']], lvl, v => { lvl = TABS.lvl = +v; }, 'Level');
      return [head('Paint'), row(t, l, btn('Paint', () => use(paintTool(type, lvl)), 'dv-red')), hint('Hold and drag over the town. It is free, instant, and opens land as it goes.'),
        head('Change'), row(btn('Move by dragging', () => use(moveTool())), btn('Rub out', () => use(wipeTool()))), row(btn('Undo', undo), btn('Redo', redo)), hint('On a keyboard: Ctrl+Z and Ctrl+Y.'),
        head('Copy a part'), row(btn('Copy an area', () => use(copyTool())), clip ? btn('Paste (' + clip.b.length + ' buildings)', () => use(pasteTool())) : null), head('Look'), tick('Show the grid', grid, v => { grid = v; }), hint('Green is free, red is built on, yellow is road, blue is river.')];
    },
    Time() {
      const auto = el('span', 'dv-hint', Dev.day == null ? 'Moves by itself' : ''), s = slide('Time of day', 0, 0.99, 0.01, Dev.day == null ? 0.2 : Dev.day, v => { Dev.day = v; auto.textContent = v < 0.5 ? 'Day' : v < 0.66 ? 'Sunset' : v < 0.94 ? 'Night' : 'Dawn'; });
      return [head('Game speed'), row(...[1, 5, 20, 100].map(v => btn(v + 'x', () => { setSpeed(v); fill(); }, Dev.speed === v ? 'dv-on' : ''))), hint('Go back to 1x for fishing and the story.'),
        head('Time of day'), s, row(btn('Morning', () => { Dev.day = 0.2; fill(); }), btn('Sunset', () => { Dev.day = 0.6; fill(); }), btn('Night', () => { Dev.day = 0.8; fill(); }), btn('By itself', () => { Dev.day = null; fill(); })), auto,
        head('Skip ahead'), row(...[[10, '10 minutes'], [60, '1 hour'], [480, '8 hours']].map(q => btn(q[1], () => { base += q[0] * 60000; M().refresh(); say(q[1] + ' went by.'); }))),
        head('Pretend I was away'), row(...[[1, '1 hour'], [8, '8 hours'], [72, '3 days']].map(q => btn(q[1], () => reload(() => { prefs.offset += q[0] * 3600000; })))), hint('Loads the page again, as a returning player sees it.')];
    },
    People() {
      const V = DATA.VISITS, who = pickOne(V.people.map(p => [p.id, p.name + ', ' + p.role]), null, null, 'Visitor'), good = pickOne(Object.keys(V.ask).map(k => [k, DATA.GOODS[k].name]), null, null, 'Asks for'), F = DATA.FISHING.fish, fish = pickOne([['', 'Any fish']].concat(F.map(f => [f.id, f.name + ' (' + f.grade + ')'])), TABS.fish || '', v => { TABS.fish = v; }, 'Next fish');
      return [head('Villagers on the road'), row(...[[0, 'Normal'], [10, '10'], [50, '50'], [200, '200']].map(q => btn(q[1], () => { Dev.crowd = q[0]; fill(); }, Dev.crowd === q[0] ? 'dv-on' : ''))), row(btn(follow ? 'Stop following' : 'Follow a villager', () => { if (follow) follow = null; else if (M().people.length) follow = { i: Math.floor(Math.random() * M().people.length) }; else say('Nobody is out. They need roads and homes.'); fill(); }), follow ? btn('Another one', () => { follow = { i: Math.floor(Math.random() * Math.max(1, M().people.length)) }; }) : null),
        head('Visitor'), row(who, good, btn('Call', () => { const g = G(); if (!Object.keys(g.roads).length) return say('They need a road to walk on.'); const a = V.ask[good.value], n = Math.max(1, Math.round(a.base + a.perLevel * g.level)); g.visits++; g.visit = { id: g.visits, who: who.value, good: good.value, n, t1: g.now + V.staySec * 1000, reward: { coins: Math.round(n * a.value * V.pay / 5) * 5, xp: 6 + 3 * g.level } }; M().refresh(); }, 'dv-red')),
        head('Helpers: do every job now'), row(...DATA.HELPERS.map(h => btn(h.name, () => { const g = G(); let n = 0; for (const b of g.buildings.slice()) { const d = DATA.BUILDINGS[b.type]; if ((d.helper || d.cat) === h.id && (b.state === 'ready' || (b.state === 'idle' && h.id !== 'home')) && Sim.act(g, b.id, Date.now()).ok) n++; } M().refresh(); say(h.name + ': ' + n + ' jobs done.'); }))),
        head('Trips'), row(btn('Bring everyone home now', () => { const g = G(); if (!g.trips.length) return say('Nobody is away.'); g.trips.forEach(t => { t.t1 = Math.min(t.t1, g.now); }); M().refresh(); })),
        head('Fishing'), row(el('span', '', 'Next fish:'), fish, btn('Go fishing', () => { open(false); M().api.goFishing(); })), row(btn('Fill the fish book', () => { const b = G().fishing.book; for (const f of F) b[f.id] = b[f.id] || { n: 1, best: f.cm[1] }; M().refresh(); say('All ' + F.length + ' are in the book.'); }), btn('Empty it', () => { G().fishing.book = {}; G().fishing.pages = {}; M().refresh(); }), btn('Best rod', () => { G().fishing.rod = DATA.FISHING.rods.length - 1; M().refresh(); }))];
    },
    Quests() {
      const all = pickOne(DATA.QUESTS.map(q => [q.id, q.title + ' (level ' + (q.unlock || 1) + ')']), null, null, 'Quest');
      return [head('Quests now'), ...G().quests.active.map(a => { const q = DATA.QUESTS.find(k => k.id === a.id); return row(el('span', 'dv-grow', q.title), btn('Finish', () => { edit(g => { g.quests.active = g.quests.active.filter(k => k.id !== a.id); g.quests.done.push(a.id); const r = q.reward || {}; for (const k in r) if (k === 'xp') g.xp += r.xp; else if (k === 'coins' || k === 'ink') g[k] += r[k]; else if (k in g.goods) g.goods[k] += r[k]; }); fill(); })); }),
        head('Jump to a quest'), row(all, btn('Jump', () => { edit(g => { const done = new Set(); let q = DATA.QUESTS.find(k => k.id === all.value); g.level = Math.max(g.level, q.unlock || 1); g.xp = Math.max(g.xp, DATA.LEVEL_XP[g.level - 1]); const id = q.id; while (q.after) { done.add(q.after); q = DATA.QUESTS.find(k => k.id === q.after); if (!q) break; } g.quests = { done: g.quests.done.filter(k => k !== id).concat([...done].filter(k => !g.quests.done.includes(k))), active: [{ id, base: 1e12 }] }; }); fill(); }, 'dv-red')),
        head('Genbei’s lessons'), row(...['Story', 1, 2, 3, 4, 5, 6, 7, 8].map((n, i) => btn(String(n), () => { open(false); practise(i); })), btn('Stop', () => { M().lesson(9); if (kept) { M().swap(kept); kept = null; say('Your test town is back.'); } fill(); }, 'dv-red')), hint('A lesson opens in a small practice town, ready for just that step. Stop brings your test town back.')];
    },
    Show() {
      const f = M().film, at = el('span', 'dv-hint', ''), s = slide('Second of the story', 0, SUMI.Film ? SUMI.Film.END - 0.1 : 33, 0.1, f ? f.t : 0, v => { const k = M().film; if (k) { k.pause(true); clearTimeout(TABS.wait); TABS.wait = setTimeout(() => k.jump(v), 60); } });
      liveBits.push(() => { const k = M().film; at.textContent = k ? k.t.toFixed(1) + ' seconds' + (k.paused ? ', paused' : '') : 'Not playing'; if (k && !k.paused && document.activeElement !== s) s.value = k.t; });
      const S = SUMI.Audio, sounds = [['Brush', () => S.brush()], ['Place', () => S.place()], ['Collect', () => S.collect()], ['Ready', () => S.ready()], ['Done', () => S.done()], ['Quest', () => S.quest()], ['Level up', () => S.level()], ['No', () => S.no()], ['Rain', () => storm(1, 0)], ['Flood', () => storm(0.6, 1)]];
      const storm = (r, w) => { const q = S.storm(); if (!q) return; q.set(r, w); setTimeout(() => q.stop(), 4000); };
      return [head('Opening story'), row(btn('Play it', () => { setSpeed(1); M().api.replayIntro(); setTimeout(fill, 60); }, 'dv-red'), btn('Pause', () => { const k = M().film; if (k) k.pause(!k.paused); }), btn('Back 3 seconds', () => { const k = M().film; if (k) k.jump(Math.max(0, k.t - 3)); }), btn('Leave it', () => { const k = M().film; if (k) k.skip(); })), s, at,
        head('Festival'), row(btn('Start one now', () => { const g = G(); g.fest = { t0: g.now, t1: g.now + DATA.FESTIVAL.lastSec * 1000 }; SUMI.UI.festival(DATA.FESTIVAL); M().refresh(); }), ...DATA.EVENTS.map(ev => btn(ev.name, () => { const g = G(); g.fest = { t0: g.now, t1: g.now + DATA.FESTIVAL.lastSec * 1000, kind: ev.id }; SUMI.UI.festival(ev); M().refresh(); }))), tick('Always festival (only the look)', Dev.fest, v => { Dev.fest = v; }),
        head('Weather'), row(...DATA.WEATHER.kinds.map(w => btn(w.name, () => { const g = G(); g.fest = null; g.festAt = Math.max(g.festAt || 0, g.now + 6e5); g.sky = { kind: w.id, t0: g.now, t1: g.now + DATA.WEATHER.lastSec * 1000 }; M().refresh(); })), btn('Clear sky', () => { const g = G(); if (g.sky) g.sky.t1 = Math.min(g.sky.t1, g.now + 6000); M().refresh(); }), btn('Genbei’s rain words again', () => { const g = G(); g.told = 0; g.fest = null; g.sky = { kind: 'rain', t0: g.now, t1: g.now + DATA.WEATHER.lastSec * 1000 }; M().refresh(); say('Close this panel and wait five seconds.'); })),
        head('Pictures and video'), row(btn('Hide all buttons', () => { say('Tap the town to bring them back.'); setTimeout(() => bare(true), 1300); }), btn('Slow camera move', slowCamera), btn('Save a picture', picture)), hint('Record the slow camera with your phone or computer’s own screen recorder. Tap to stop.'),
        head('Sounds'), row(...sounds.map(q => btn(q[0], () => { S.init(); q[1](); })))];
    },
    Numbers() {
      const box = el('pre', 'dv-pre', 'measuring…'); liveBits.push(() => { box.textContent = money(); }); let id = TABS.num || 'hut'; const form = el('div', 'dv-form');
      const set = (p, v) => { let o = clean.B[id]; for (const k of p.split('.')) o = o && o[k]; prefs.edits[id] = prefs.edits[id] || {}; if (o === v) delete prefs.edits[id][p]; else prefs.edits[id][p] = v; if (!Object.keys(prefs.edits[id]).length) delete prefs.edits[id]; settle(); keep(); M().refresh(); };
      const words = { buildSec: 'Seconds to build', unlock: 'Opens at level', max: 'Most allowed', cycleSec: 'Seconds per round', upSec: 'Seconds to upgrade', pop: 'Residents', jobs: 'Workers', charm: 'Charm %', radius: 'Reach in tiles', xp: 'XP for building', cycleXp: 'XP per round' }, good = k => k === 'coins' ? 'coins' : k === 'ink' ? 'ink' : DATA.GOODS[k].name.toLowerCase();
      const field = (label, p) => { let o = clean.B[id], v; for (const k of p.split('.')) o = o && o[k]; v = prefs.edits[id] && p in prefs.edits[id] ? prefs.edits[id][p] : o; return el('label', 'dv-field' + (v !== o ? ' dv-changed' : ''), label, number(v, label, x => { set(p, Math.max(0, x)); draw(); })); };
      const draw = () => { const d = clean.B[id], k = [el('b', '', d.name)]; for (const c in d.cost) k.push(field('Costs ' + good(c), 'cost.' + c)); for (const f of ['buildSec', 'unlock', 'max', 'xp']) if (d[f] != null) k.push(field(words[f], f)); d.levels.forEach((l, i) => { k.push(el('b', '', 'Level ' + (i + 1))); for (const c in l.in) k.push(field('Uses ' + good(c), 'levels.' + i + '.in.' + c)); for (const c in l.out) k.push(field('Gives ' + good(c), 'levels.' + i + '.out.' + c)); for (const f of ['cycleSec', 'cycleXp', 'pop', 'jobs', 'charm', 'radius', 'upSec']) if (l[f] != null) k.push(field(words[f], 'levels.' + i + '.' + f)); for (const c in l.upCost) k.push(field('Upgrade ' + good(c), 'levels.' + i + '.upCost.' + c)); }); form.replaceChildren(...k); }; draw();
      const all = (k, name) => el('label', 'dv-field', name, number(prefs[k], name, v => { prefs[k] = clamp(v, 0.05, 50); settle(); keep(); M().refresh(); }));
      const out = el('pre', 'dv-pre', TABS.robot || 'Not started.'); TABS.out = out; const run = (every, hours, visits) => { if (prefs.free || prefs.unlock) return say('Turn off “free” and “unlocked” under Town first.'); startRobot(every, hours, t => { TABS.robot = t; if (TABS.out) TABS.out.textContent = t; }, (r, stopped) => { if (r) { TABS.robot = table(r, true) + (stopped ? '\n(stopped early)' : ''); if (TABS.out) TABS.out.textContent = TABS.robot; } }, visits); };
      return [head('Robot player'), row(btn('Always playing', () => run(10, 400), 'dv-red'), btn('Looks every 10 minutes', () => run(600, 1500)), btn('Three short visits a day', () => run(10, 2400, 3)), btn('Stop', () => { if (robot) robot.stop = true; }), btn('Copy result', () => give('Robot player', TABS.robot || 'Not started.'))), hint('A new town played by the real rules, on paper only. It never sleeps or daydreams, so real players take longer. Your changed numbers count.'), out,
        head('Money'), box, head('Change every building'), all('coins', 'Coins times'), all('wait', 'Waiting times'), head('Change one building'), row(pickOne(names(), id, v => { id = TABS.num = v; draw(); }, 'Building')), form, row(btn('Copy my changes', () => give('Changed numbers', 'Changed numbers: ' + changes(), 'Paste this to Claude to make it real for everyone.'), 'dv-red'), btn('Back to normal', () => { prefs.edits = {}; prefs.coins = prefs.wait = 1; settle(); keep(); M().refresh(); fill(); })), hint('These numbers only count in dev mode, until you ask for them in the real game.')];
    },
    Check() {
      const out = el('pre', 'dv-pre', TABS.test || 'Not started.'); TABS.testOut = out; const mine = prefs.notes.map((q, i) => [q, i]).filter(q => q[0].slot === slot);
      return [head('Report'), row(btn('Make a report', () => give('Report', report(), 'Paste this to Claude. It has your browser, speed, errors, notes and this test town.'), 'dv-red')), tick('Show the speed meter', prefs.meter, v => { prefs.meter = v; keep(); }), tick('Slow phone (makes the game work 4 times harder)', slow, v => { slow = v; gaps.length = works.length = 0; }),
        head('Notes'), row(btn('Pin a note', () => use(pinTool()), 'dv-red'), mine.length ? btn('Copy notes', () => give('Notes', mine.map((q, i) => (i + 1) + '. tile ' + q[0].x + ',' + q[0].y + ' (' + q[0].on + '): ' + q[0].text).join('\n'))) : null), ...mine.map((q, i) => row(el('span', 'dv-grow', (i + 1) + '. ' + q[0].text), btn('Go', () => { M().lookAt(...iso(q[0].x, q[0].y)); }), btn('Delete', () => { prefs.notes.splice(q[1], 1); keep(); fill(); }))),
        head('Test everything'), row(btn('Start the test', async () => { await testAll(t => { TABS.test = t; if (TABS.testOut) TABS.testOut.textContent = t; }); open(true); fill(); }, 'dv-red')), hint('Opens every menu and draws every picture, then puts the town back.'), out,
        head('Errors'), errors.length ? el('pre', 'dv-pre', errors.map(e => e.at + ' ' + e.text + (e.n > 1 ? ' (x' + e.n + ')' : '')).join('\n')) : hint('None so far.'),
        head('Phone preview'), row(...[[360, 640, 'Small phone'], [390, 844, 'Phone'], [844, 390, 'Phone, sideways'], [820, 1180, 'Tablet']].map(q => btn(q[2], () => preview(q))))];
    }
  };
  function slowCamera() { const g = G(), p = g.buildings.map(b => iso(b.x, b.y)), xs = p.map(q => q[0]), ys = p.map(q => q[1]), a = Math.min(...xs), b = Math.max(...xs), c = (Math.min(...ys) + Math.max(...ys)) / 2, z = clamp(Math.min(innerWidth / 760, innerHeight / 520), 0.7, 1.6); if (!p.length) return; const m = (b - a) * 0.12; bare(true); pan = { t0: performance.now(), ms: clamp((b - a) * 14, 9000, 30000), a: [a + m, c], b: [b - m, c], z }; }
  function picture() { const was = Dev.clean; Dev.clean = true; M().draw(Date.now()); cv.toBlob(b => { Dev.clean = was; if (!b) return say('The picture could not be made.'); const a = el('a'); a.href = URL.createObjectURL(b); a.download = 'sumi-no-machi.png'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); say('Saved to your downloads.'); }, 'image/png'); }
  function preview(q) {
    M().save(); keep(); const s = read(saveKey); if (s) write(keyOf('preview'), s); const f = el('iframe', 'dv-frame'), k = Math.min(1, (innerWidth - 32) / q[0], (innerHeight - 96) / q[1]); f.title = q[2]; f.style.width = q[0] + 'px'; f.style.height = q[1] + 'px'; f.style.transform = 'scale(' + k + ')'; f.src = location.href.split(/[?#]/)[0] + '?dev&slot=preview';
    const hold = el('div', 'dv-hold', f); hold.style.width = q[0] * k + 'px'; hold.style.height = q[1] * k + 'px'; const w = el('div', 'dv-cover', el('div', 'dv-sheethead', el('b', '', q[2] + ', ' + q[0] + ' × ' + q[1]), btn('Close', () => w.remove(), 'dv-red')), hold); root.append(w);
  }
  function fill() { if (!body) return; liveBits = []; TABS.out = TABS.testOut = null; const y = body.scrollTop, same = body.dataset.tab === tab; body.replaceChildren(...TABS[tab]().filter(Boolean)); body.dataset.tab = tab; body.scrollTop = same ? y : 0; for (const b of panel.querySelectorAll('.dv-tab')) { b.classList.toggle('dv-on', b.textContent === tab); b.setAttribute('aria-pressed', b.textContent === tab); } live(); }
  function live() { if (!panel || panel.hidden) return; for (const f of liveBits) try { f(); } catch (e) { console.error(e); } }
  function open(on) { panel.hidden = !on; dot.setAttribute('aria-expanded', on); if (on) fill(); }
  function showErrors() { if (!errBox) return; errBox.hidden = !errors.length; errBox.textContent = errors.length + (errors.length === 1 ? ' error' : ' errors'); }

  /* the chosen fish */
  { const f = Sim.cast; Sim.cast = function (g, night) { const r = f.call(Sim, g, night), it = r.ok && M() && g === G() && TABS.fish && Sim.fishDef(TABS.fish); if (it) { g.line.fish = it.id; g.line.cm = r.cm = Math.round((it.cm[0] + (it.cm[1] - it.cm[0]) * 0.6) * 10) / 10; r.fish = it; r.windowMs = DATA.FISHING.grades[it.grade].windowMs; } return r; }; }

  const CSS = `
.dv{position:fixed;inset:0;z-index:40;pointer-events:none;font:15px/1.4 ui-serif,Cambria,"Noto Serif","Times New Roman",serif;color:#1a1712}
.dv [hidden]{display:none!important}
.dv-dot,.dv-panel,.dv-bar,.dv-sheet,.dv-cover,.dv-err{pointer-events:auto}
.dv-dot{position:absolute;right:0;top:46%;min-width:48px;min-height:44px;border:0;border-radius:6px 0 0 6px;background:#a2321f;color:#fff8ea;font:700 14px/1 inherit;font-family:inherit;cursor:pointer}
.dv-meter{position:absolute;left:50%;top:0;transform:translateX(-50%);padding:2px 10px;background:rgba(20,18,15,.82);color:#f2ecdf;font-size:13px;border-radius:0 0 5px 5px;white-space:nowrap;font-variant-numeric:tabular-nums}
.dv-err{position:absolute;right:56px;top:46%;min-height:44px;padding:0 12px;border:2px solid #a2321f;border-radius:6px;background:#fff3ea;color:#8a2415;font:600 14px/1 inherit;font-family:inherit;cursor:pointer}
.dv-panel{position:absolute;right:0;top:0;bottom:0;width:min(390px,100%);display:flex;flex-direction:column;background:#f6f0e3;border-left:2px solid #1a1712}
.dv-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px 4px}
.dv-tabs{display:flex;flex-wrap:wrap;gap:4px;padding:4px 10px 8px;border-bottom:1.5px solid #8d8069}
.dv-body{flex:1;overflow:auto;overscroll-behavior:contain;padding:4px 14px 24px}
.dv h3{margin:18px 0 6px;font-size:16px}
.dv-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}
.dv-grow{flex:1;min-width:0;overflow-wrap:anywhere}
.dv-b,.dv-in{min-height:40px;border:1.5px solid #8d8069;border-radius:4px;background:#fbf7ed;color:#1a1712;font:inherit}
.dv-b{padding:0 12px;cursor:pointer}
.dv-b:hover{border-color:#1a1712}
.dv-b.dv-red{background:#a2321f;border-color:#a2321f;color:#fff8ea}
.dv-b.dv-on{background:#1a1712;border-color:#1a1712;color:#f6f0e3}
.dv-in{padding:0 8px;max-width:100%}
.dv input[type=text]{width:100%}
.dv-num{width:104px}
.dv-area{display:block;width:100%;height:min(38vh,260px);padding:8px;font:13px/1.4 ui-monospace,Consolas,monospace;resize:vertical}
.dv-slide{width:100%;height:36px;accent-color:#a2321f}
.dv-tick{display:flex;align-items:center;gap:6px;min-height:40px;cursor:pointer}
.dv-tick input{width:20px;height:20px;accent-color:#a2321f;flex:none}
.dv-hint{margin:4px 0;color:#5a5142;font-size:14px}
.dv-pre{margin:6px 0;padding:8px 10px;background:#ece3d0;font:12.5px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;max-height:360px;overflow:auto}
.dv-form b{display:block;margin:12px 0 2px}
.dv-field{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 0}
.dv-changed{color:#a2321f;font-weight:700}
.dv-bar{position:absolute;left:50%;bottom:86px;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px;max-width:96%;padding:8px 12px;background:#f6f0e3;border:2px solid #1a1712;border-radius:6px}
.dv-toast{position:absolute;left:50%;top:40px;transform:translateX(-50%);max-width:88%;padding:9px 16px;background:#1a1712;color:#f6f0e3;border-radius:5px}
.dv-sheet{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,94%);max-height:90%;overflow:auto;padding:12px 16px;background:#f6f0e3;border:2px solid #1a1712;border-radius:6px}
.dv-sheethead{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px}
.dv-cover{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:rgba(20,18,15,.88);color:#f6f0e3}
.dv-hold{overflow:hidden;background:#f2ecdf}
.dv-frame{border:0;transform-origin:0 0;display:block}
@media (max-width:640px){.dv-meter{left:0;top:96px;transform:none;border-radius:0 5px 5px 0}.dv-panel{top:auto;width:100%;height:54%;border-left:0;border-top:2px solid #1a1712}.dv-tabs{flex-wrap:nowrap;overflow-x:auto}.dv-tabs .dv-b{flex:none}.dv-top{padding-top:4px}.dv-bar{bottom:96px;width:94%}}
.dv button:focus-visible,.dv input:focus-visible,.dv select:focus-visible,.dv textarea:focus-visible{outline:3px solid #2f3f86;outline-offset:1px}`;
  function begin() {
    document.head.append(el('style', '', CSS)); root = el('div', 'dv');
    dot = btn('DEV', () => open(panel.hidden)); dot.className = 'dv-dot'; dot.setAttribute('aria-label', 'Dev menu'); meter = el('div', 'dv-meter'); errBox = btn('', () => { tab = 'Check'; open(true); }); errBox.className = 'dv-err'; toastEl = el('div', 'dv-toast'); toastEl.hidden = true; toastEl.setAttribute('role', 'status'); bar = el('div', 'dv-bar'); bar.hidden = true;
    body = el('div', 'dv-body'); panel = el('section', 'dv-panel', el('div', 'dv-top', el('b', '', 'Dev mode: ' + (forced ? 'preview' : 'test town ' + slot)), row(btn('Leave', () => { M().save(); keep(); location.href = location.href.split(/[?#]/)[0]; }), btn('Close', () => open(false), 'dv-red'))), el('div', 'dv-tabs', ...['Town', 'Build', 'Time', 'People', 'Quests', 'Show', 'Numbers', 'Check'].map(t => { const b = btn(t, () => { tab = t; fill(); }); b.classList.add('dv-tab'); return b; })), body); panel.setAttribute('aria-label', 'Dev menu'); panel.hidden = true;
    root.append(meter, dot, errBox, bar, toastEl, panel); if (forced) dot.hidden = true; root.addEventListener('keydown', e => e.stopPropagation()); document.body.append(root); showErrors();
    const go = document.querySelector('.sm-tbig'); if (go && M().tour) go.click();   // straight into the test town
  }
  const waitFor = setInterval(() => { if (SUMI.Main) { clearInterval(waitFor); begin(); } }, 50);
  Object.assign(Dev, { undo, redo, put, use, paintTool, moveTool, wipeTool, copyTool, pasteTool, testAll, startRobot, report, setSpeed, open: t => { if (t) tab = t; open(true); }, prefs, bare });
  Object.defineProperties(Dev, { tool: { get: () => tool }, clip: { get: () => clip } });
})();
