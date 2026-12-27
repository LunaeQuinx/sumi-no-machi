/* Sumi no Machi: fishing. The screen you fish on, the fish book and the rods.
   Which fish bites and what it is worth is decided in js/sim.js; this file does the waiting, the hooking and the drawing. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';
  const INK = '#1f1a16', GRADES = ['common', 'uncommon', 'rare', 'legendary'];
  const D = () => SUMI.DATA.FISHING, now = () => Date.now();
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; };
  const button = (cls, fn, ...kids) => { const b = el('button', 'sm-b ' + cls, ...kids); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const fmt = n => Math.round(n).toLocaleString('en');
  const rnd = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- one fish, in ink and a little colour, facing left. L = length in px ---------- */
  function drawFish(c, it, x, y, L, shadow, t) {
    const [deep, back, belly, pattern, pc, shape] = it.look, has = w => shape.split(' ').includes(w), eel = has('eel');
    const H = L * deep, sway = t ? Math.sin(t * 3) * 0.02 : 0, bend = u => (eel ? Math.sin(u * 7 + (t || 0) * 3) * L * 0.045 : sway * L * u * u * 4);
    const nose = has('bighead') ? 0.42 : has('round') ? 0.5 : 0.62;                     // how sharp the head is
    const half = u => { const k = eel ? Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.07)), 0.45) : Math.pow(Math.sin(Math.PI * Math.pow(u, nose) * 0.93), 0.85); return H / 2 * Math.max(0.12, k) * (has('bighead') && u < 0.3 ? 1.12 : 1); };
    const X = u => x - L / 2 + u * L * 0.84, top = [], low = [], n = 30;
    for (let i = 0; i <= n; i++) { const u = i / n; top.push([X(u), y + bend(u) - (i ? half(u) : 0)]); low.push([X(u), y + bend(u) + (i ? half(u) * 0.95 : 0)]); }
    const body = () => { c.beginPath(); c.moveTo(...top[0]); for (const p of top) c.lineTo(...p); for (const p of low.slice().reverse()) c.lineTo(...p); c.closePath(); };
    const line = (w, a, f) => { c.strokeStyle = shadow ? 'transparent' : `rgba(31,26,22,${a})`; c.lineWidth = Math.max(0.6, w * L / 200); c.lineCap = 'round'; c.beginPath(); f(); c.stroke(); };
    const e = [X(1), y + bend(1)], fin = (pts, a) => { c.beginPath(); c.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 2) c.quadraticCurveTo(...pts[i], ...pts[i + 1]); c.closePath(); c.globalAlpha = a; c.fill(); c.globalAlpha = 1; if (!shadow) { c.strokeStyle = 'rgba(31,26,22,.75)'; c.lineWidth = Math.max(0.6, L / 130); c.stroke(); } };
    c.save(); c.lineJoin = 'round';
    if (pattern === 'glow' && !shadow) { const g = c.createRadialGradient(x, y, 4, x, y, L * 0.62); g.addColorStop(0, pc); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.globalAlpha = 0.75; c.fillRect(x - L, y - L, L * 2, L * 2); c.globalAlpha = 1; }
    c.fillStyle = shadow || back;
    // tail and fins first, so the body lies over them
    const tl = L * (has('long') ? 0.27 : eel ? 0.10 : 0.17), th = Math.max(H * (eel ? 0.55 : 0.52), L * 0.055) * (has('long') ? 1.35 : 1), w = sway * L * 4;
    fin([[e[0] - L * 0.02, e[1]], [e[0] + tl * 0.4, e[1] - th * 0.4], [e[0] + tl, e[1] - th + w], [e[0] + tl * (has('round') || eel ? 1.05 : 0.45), e[1] + w * 0.6], [e[0] + tl, e[1] + th + w], [e[0] + tl * 0.4, e[1] + th * 0.4], [e[0] - L * 0.02, e[1]]], 0.9);
    const at = (u, s) => [X(u), y + bend(u) + s * half(u) * 0.86], fh = Math.max(H * 0.42, L * 0.05);
    if (eel) { c.beginPath(); for (let i = 9; i <= n; i++) c[i === 9 ? 'moveTo' : 'lineTo'](top[i][0], top[i][1] - L * 0.022); for (let i = n; i >= 9; i--) c.lineTo(...top[i]); c.closePath(); c.fill(); }
    else {
      const a = at(0.34, -1), b = at(0.66, -1), g = at(0.62, 1), k = at(0.80, 1), p = at(0.40, 1), q = at(0.52, 1), lf = has('longfin') ? 1.9 : 1;
      fin([a, [a[0] + L * 0.05, a[1] - fh * 1.25], [a[0] + L * 0.13, a[1] - fh * 0.95], [b[0], b[1] - fh * 0.5], b], 0.85);
      fin([g, [g[0] + L * 0.03, g[1] + fh * lf], [g[0] + L * 0.11, g[1] + fh * 0.8 * lf], [k[0], k[1] + fh * 0.2], k], 0.85);
      fin([p, [p[0] + L * 0.02, p[1] + fh * 0.7], [p[0] + L * 0.09, p[1] + fh * 0.75], [q[0], q[1] + fh * 0.1], q], 0.85);
    }
    body(); if (shadow) { c.fillStyle = shadow; c.fill(); c.restore(); return; }
    const g = c.createLinearGradient(0, y - H / 2, 0, y + H / 2); g.addColorStop(0, back); g.addColorStop(0.42, back); g.addColorStop(0.72, belly); g.addColorStop(1, belly);
    c.fillStyle = g; c.fill(); c.save(); body(); c.clip(); c.fillStyle = pc || back; c.strokeStyle = pc || back;
    const dots = (count, size, y0, y1) => { for (let i = 0; i < count; i++) { const u = 0.26 + 0.70 * rnd(i, 3), v = y0 + (y1 - y0) * rnd(i, 9); c.beginPath(); c.arc(X(u), y + bend(u) + v * half(u), L * size * (0.7 + 0.6 * rnd(i, 5)), 0, 7); c.fill(); } };
    const bars = () => { c.globalAlpha = 0.55; for (let i = 0; i < 8; i++) { const u = 0.27 + i * 0.09; c.beginPath(); c.ellipse(X(u), y + bend(u) - H * 0.02, L * 0.017, half(u) * 0.62, 0.08, 0, 7); c.fill(); } c.globalAlpha = 1; };
    if (pattern === 'spots') { c.globalAlpha = 0.7; dots(26, 0.014, -0.9, 0.3); c.globalAlpha = 1; }
    if (pattern === 'dots') dots(44, 0.0075, -0.9, 0.35);
    if (pattern === 'bars') bars();
    if (pattern === 'amago') { c.fillStyle = '#5a6a7a'; bars(); c.fillStyle = pc; dots(26, 0.009, -0.6, 0.4); }
    if (pattern === 'stripe' || pattern === 'rainbow') { c.globalAlpha = 0.75; c.lineWidth = H * (pattern === 'rainbow' ? 0.22 : 0.12); c.beginPath(); for (let u = 0.2; u <= 1; u += 0.05) c.lineTo(X(u), y + bend(u) - H * 0.02); c.stroke(); c.globalAlpha = 1; if (pattern === 'rainbow') { c.fillStyle = '#2f3a2c'; dots(50, 0.006, -0.95, 0.5); } }
    if (pattern === 'patch') { c.globalAlpha = 0.6; for (let i = 0; i < 9; i++) { const u = 0.15 + 0.8 * rnd(i, 2); c.beginPath(); c.ellipse(X(u), y + bend(u) - H * 0.2 * rnd(i, 8), L * 0.045, H * 0.16, rnd(i, 4) * 3, 0, 7); c.fill(); } c.globalAlpha = 1; }
    if (pattern === 'cheek') { c.globalAlpha = 0.9; c.beginPath(); c.ellipse(X(0.27), y + H * 0.04, L * 0.028, H * 0.17, 0.2, 0, 7); c.fill(); c.globalAlpha = 1; }
    if (pattern === 'brush') { c.globalAlpha = 0.8; for (let i = 0; i < 16; i++) { c.lineWidth = L * 0.003 * (1 + 2 * rnd(i, 1)); const v = -0.7 + 1.3 * rnd(i, 6), u0 = 0.25 + 0.4 * rnd(i, 2); c.beginPath(); for (let u = u0; u < u0 + 0.35; u += 0.05) c.lineTo(X(u), y + bend(u) + v * half(u)); c.stroke(); } c.globalAlpha = 1; }
    if (pattern === 'scales') { c.globalAlpha = 0.55; c.lineWidth = Math.max(0.5, L / 260); const s = L * 0.036, r1 = eel ? 1 : 5; for (let j = -r1; j <= r1; j++) for (let i = 0; i < 21; i++) { const u = 0.25 + (i + (j & 1) / 2) * 0.036, v = j * s * 0.62; if (u > 0.98 || Math.abs(v) > half(u)) continue; c.beginPath(); c.arc(X(u), y + bend(u) + v, s * 0.55, -1.25, 1.25); c.stroke(); } c.globalAlpha = 1; }
    c.fillStyle = 'rgba(255,252,240,.20)'; c.beginPath(); c.ellipse(X(0.42), y - H * 0.26, L * 0.22, H * 0.07, -0.05, 0, 7); c.fill();
    c.restore();
    line(2.4, 0.92, () => { c.moveTo(...top[0]); for (const p of top) c.lineTo(...p); }); line(1.7, 0.8, () => { c.moveTo(...low[0]); for (const p of low) c.lineTo(...p); });
    const gu = eel ? 0.13 : 0.24; line(1.5, 0.7, () => { c.moveTo(X(gu), y + bend(gu) - half(gu) * 0.6); c.quadraticCurveTo(X(gu + 0.05), y + bend(gu), X(gu), y + bend(gu) + half(gu) * 0.6); });
    fin([[X(gu + 0.03), y + bend(gu) + H * 0.10], [X(gu + 0.12), y + bend(gu) + H * 0.16], [X(gu + 0.14), y + bend(gu) + H * 0.34], [X(gu + 0.05), y + bend(gu) + H * 0.30], [X(gu + 0.03), y + bend(gu) + H * 0.10]], 0.9);
    const eu = eel ? 0.055 : 0.115, er = Math.max(1.2, Math.min(L * 0.017, H * 0.12)), ex = X(eu), ey = y + bend(eu) - half(eu) * 0.28;
    c.fillStyle = has('redeye') ? '#c0321e' : '#f3e7c4'; c.beginPath(); c.arc(ex, ey, er * 1.35, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(0.6, L / 220); c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(ex, ey, er * 0.7, 0, 7); c.fill();
    if (has('whisker')) line(1.3, 0.85, () => { for (const k of has('long') ? [0.10, 0.17] : [0.05, 0.08]) { c.moveTo(X(0.025), y + H * 0.10); c.quadraticCurveTo(X(0) - L * k * 0.4, y + H * 0.18, X(0) - L * k * 0.3, y + H * 0.18 + L * k); } });
    if (has('mane')) { c.fillStyle = '#c9a23e'; for (let i = 0; i < 9; i++) { const u = 0.08 + i * 0.055, p = [X(u), y + bend(u) - half(u)]; c.beginPath(); c.moveTo(p[0], p[1] + 1); c.lineTo(p[0] + L * 0.045, p[1] - L * 0.045); c.lineTo(p[0] + L * 0.03, p[1] + 1); c.fill(); } line(2, 0.9, () => { c.moveTo(X(0.06), y - half(0.06)); c.quadraticCurveTo(X(0.09), y - L * 0.11, X(0.15), y - L * 0.10); }); }
    c.restore();
  }
  // an unknown fish always throws the same shadow, so its shape gives nothing away
  const ANY = { look: [0.30, '#0f1a24', '#0f1a24', 'none', null, ''] };
  function portrait(it, w, h, known) {
    if (!known) it = ANY;
    const c = el('canvas', 'sm-fishpic'), k = Math.min(3, window.devicePixelRatio || 1); c.width = w * k; c.height = h * k; c.style.width = w + 'px'; c.style.height = h + 'px'; c.setAttribute('aria-hidden', 'true');
    const x = c.getContext('2d'); x.scale(k, k); const L = Math.min(w * 0.78, h * 0.80 / Math.max(it.look[0] * 1.5, 0.3)); drawFish(x, it, w * 0.47, h * 0.52, L, known ? '' : '#3a342c'); return c;
  }

  /* ---------- the screen ---------- */
  let root = null, api = null, E = null, S = null, tab = 'fish', raf = 0;
  const G = () => api.game();
  function go(state, o) { S = Object.assign({ state, t0: now() }, o); sync(true); }

  function cast() {
    const r = api.cast(); if (!r.ok) return;
    const nib = []; for (let k = 0, n = Math.floor(Math.random() * 3); k < n; k++) nib.push(r.waitMs * (0.25 + 0.5 * Math.random()));
    go('wait', { fish: r.fish, cm: r.cm, bite: now() + r.waitMs, end: now() + r.waitMs + r.windowMs, nib });
  }
  function pull() {
    sync();
    if (S.state === 'bite') { SUMI.Audio.quest(); go('caught', { fish: S.fish, cm: S.cm }); }
    else if (S.state === 'wait') { api.letGo(); SUMI.Audio.no(); go('lost', { why: 'Too early. It swam off. Wait for the float to go right under.' }); }
  }
  function keep(on) {
    const r = api.land(on); if (!r.ok) { go('idle'); return; }
    go('idle', { note: (r.gain.coins ? 'Sold for ' + fmt(r.gain.coins) + ' coins.' : 'Kept. +' + r.gain.fry + ' small fish for the pond.') });
    if (r.page) S.note = 'You found every ' + D().grades[r.page].name.toLowerCase() + ' fish! +' + fmt(r.reward.coins) + ' coins, +' + r.reward.ink + ' ink, and Carp Streamers to put up in town.';
    sync(true);
  }
  /* moves the wait along by the clock, so it stays right however slowly the pictures come */
  function sync(force) {
    if (!E || !S) return;
    const t = now(); let was = S.state;
    if (S.state === 'wait' && t >= S.bite) { S.state = 'bite'; SUMI.Audio.ready(); try { navigator.vibrate && navigator.vibrate(60); } catch (e) { /* not allowed */ } }
    if (S.state === 'bite' && t >= S.end) { api.letGo(); go('lost', { why: 'Too late. It took the bait and left.' }); return; }
    if (tab === 'fish' && (force || was !== S.state)) panel();
  }
  function panel() {
    const s = S.state, rod = D().rods[G().fishing.rod], kids = [];
    if (s === 'caught') {
      const it = S.fish, gr = D().grades[it.grade], known = G().fishing.book[it.id];
      kids.push(el('div', 'sm-catch sm-g-' + it.grade, portrait(it, 190, 104, true), el('div', '', el('b', 'sm-fname', it.name), el('span', 'sm-grade', gr.name), el('span', 'sm-dim', S.cm + ' cm' + (!known ? '. New in your book!' : S.cm > known.best ? '. Your biggest yet!' : '')))),
        el('div', 'sm-row', button('sm-red', () => keep(false), 'Sell: ' + fmt(gr.coins) + ' coins'), button('sm-line', () => keep(true), 'Keep: +' + gr.fry + ' small fish')));
    } else {
      const say = s === 'idle' ? S.note || 'Cast your line, then wait.' : s === 'wait' ? 'Wait for the shadow to reach your float…' : s === 'bite' ? 'Now, before the ring closes!' : S.why;
      const b = s === 'wait' || s === 'bite' ? button('sm-red sm-hook' + (s === 'bite' ? ' sm-now' : ''), pull, s === 'bite' ? 'Hook it!' : 'Hook') : button('sm-red sm-hook', cast, s === 'lost' ? 'Cast again' : 'Cast');
      kids.push(el('p', 'sm-say', say), b, el('p', 'sm-dim', rod.name + '. Small fish kept: ' + fmt(G().goods.fry || 0) + '.'));
    }
    const f = E.foot.contains(document.activeElement); E.foot.replaceChildren(...kids); if (f) { const b = E.foot.querySelector('button'); if (b) b.focus({ preventScroll: true }); }
  }

  function book() {
    const b = G().fishing.book, all = D().fish, kids = [el('p', 'sm-dim', Object.keys(b).length + ' of ' + all.length + ' found. Only fish you catch yourself go in the book.')];
    for (const gr of GRADES) {
      const list = all.filter(f => f.grade === gr), got = list.filter(f => b[f.id]).length, pg = D().grades[gr];
      kids.push(el('h3', 'sm-g-' + gr, pg.name + ' ', el('span', 'sm-dim', got + ' / ' + list.length + (G().fishing.pages[gr] ? ', page full' : '. Full page: ' + fmt(pg.page.coins) + ' coins, ' + pg.page.ink + ' ink and Carp Streamers'))));
      kids.push(el('div', 'sm-fishes', ...list.map(f => { const k = b[f.id]; return el('div', 'sm-fcard' + (k ? '' : ' sm-unknown'), portrait(f, 128, 70, !!k), el('b', '', k ? f.name : '???'), el('span', 'sm-dim', k ? k.n + ' caught, best ' + k.best + ' cm' : f.hint || 'Not found yet')); })));
    }
    E.page.replaceChildren(...kids);
  }
  function rods() {
    const g = G(), kids = [el('p', 'sm-dim', 'A better rod finds better fish. Your best one is always used.')];
    D().rods.forEach((r, i) => {
      const have = i <= g.fishing.rod, locked = g.level < r.unlock;
      const act = have ? el('b', 'sm-have', i === g.fishing.rod ? 'In hand' : 'Yours') : button(locked || g.coins < r.cost ? 'sm-line' : 'sm-red', () => { if (api.buyRod(i).ok) rods(); }, locked ? 'Level ' + r.unlock : fmt(r.cost) + ' coins');
      kids.push(el('div', 'sm-rod', el('span', 'sm-kanji sm-stampy', r.kanji), el('div', '', el('b', '', r.name), el('span', 'sm-dim', r.desc), el('span', 'sm-odds', ...GRADES.map((k, j) => el('i', 'sm-g-' + k, D().grades[k].name + ' ' + r.odds[j] + '%')))), act));
    });
    const n = g.goods.fish || 0; kids.push(el('div', 'sm-rod', el('span', 'sm-kanji sm-stampy', '魚'), el('div', '', el('b', '', 'Grown fish: ' + fmt(n)), el('span', 'sm-dim', 'From the fish pond. ' + D().price + ' coins each, or worth more at the Sushi Stall.')), button(n ? 'sm-line' : 'sm-line', () => { if (api.sellFish(n).ok) rods(); }, n ? 'Sell all: ' + fmt(n * D().price) : 'None yet')));
    E.page.replaceChildren(...kids);
  }
  function show(t) {
    if (t !== 'fish' && S.state === 'caught') return;                     // decide about the fish first
    if (t !== 'fish' && /wait|bite/.test(S.state)) { api.letGo(); S = { state: 'idle', t0: now() }; }
    tab = t; for (const k in E.tabs) E.tabs[k].setAttribute('aria-pressed', k === t);
    E.water.hidden = E.foot.hidden = t !== 'fish'; E.page.hidden = t === 'fish'; E.page.scrollTop = 0;
    if (t === 'fish') { panel(); paint(); } else if (t === 'book') book(); else rods();
  }

  /* ---------- the water ---------- */
  let back = null;                                                       // the still part of the picture, painted once per size
  function scenery(pw, ph, k, W, H, hz, night) {
    const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; const c = cv.getContext('2d'); c.scale(k, k); c.lineCap = c.lineJoin = 'round';
    const ink = night ? '12,15,30' : '31,26,22', paper = night ? '150,160,196' : '239,230,210';
    let g = c.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, night ? '#262c4a' : '#d9cfae'); g.addColorStop(0.35, night ? '#3f4870' : '#ece2c8'); g.addColorStop(1, night ? '#7f88ad' : '#f1e8d3'); c.fillStyle = g; c.fillRect(0, 0, W, hz + 2);
    const R0 = Math.min(W, H) * 0.08, mx = W * 0.74, my = hz * 0.36; c.fillStyle = night ? '#f1ecd6' : '#b23a26'; c.beginPath(); for (let i = 0; i <= 160; i++) { const u = i / 160 * 6.2832, r = R0 * (1 + 0.007 * Math.sin(u * 5) + 0.004 * Math.sin(u * 13)); c.lineTo(mx + Math.cos(u) * r, my + Math.sin(u) * r); } c.fill();
    for (let i = 0; i < 26; i++) { const y = my - R0 + 2 * R0 * rnd(i, 71), x = mx - R0 + 2 * R0 * rnd(i, 72); c.strokeStyle = `rgba(${paper},.30)`; c.lineWidth = 0.7; c.beginPath(); c.moveTo(x, y); c.lineTo(x + R0 * 0.4 * rnd(i, 73), y); c.stroke(); }
    // three ridges, each with a wet brush edge on top, dry strokes down the slopes, and mist at its foot
    for (let j = 0; j < 3; j++) {
      const top = u => { let y = 0; for (const [cx, wd, ht] of [[[0.22, 0.24, 0.80], [0.52, 0.18, 0.52], [0.93, 0.22, 0.66]], [[0.02, 0.22, 0.52], [0.40, 0.17, 0.44], [0.80, 0.20, 0.54]], [[0.16, 0.15, 0.26], [0.62, 0.20, 0.30], [1.0, 0.13, 0.34]]][j]) { const q = Math.abs(u - cx) / wd; y = Math.max(y, ht * Math.max(0, 1 - Math.pow(q, 1.12))); } return hz - hz * (y * 0.86 + 0.018 * Math.sin(u * 41 + j) + 0.011 * Math.sin(u * 97 + j * 2) + 0.03); };
      g = c.createLinearGradient(0, hz * 0.2, 0, hz); const d = 0.30 + j * 0.20; g.addColorStop(0, `rgba(${night ? '22,27,54' : '58,72,92'},${d})`); g.addColorStop(0.72, `rgba(${night ? '40,47,82' : '86,102,112'},${d * 0.75})`); g.addColorStop(1, `rgba(${paper},.55)`);
      c.fillStyle = g; c.beginPath(); c.moveTo(0, hz + 1); for (let x = 0; x <= W; x += 2) c.lineTo(x, top(x / W)); c.lineTo(W, hz + 1); c.fill();
      for (let i = 0; i < 90; i++) { const u = rnd(i, 21 + j), y0 = top(u), len = (hz - y0) * (0.25 + 0.45 * rnd(i, 31 + j)), sl = top(u + 0.02) > y0 ? 1 : -1; if (hz - y0 < hz * 0.09) continue; c.strokeStyle = `rgba(${ink},${0.10 + 0.14 * rnd(i, 41)})`; c.lineWidth = 0.6 + 1.6 * rnd(i, 51); c.beginPath(); c.moveTo(u * W, y0 + 2); c.quadraticCurveTo(u * W + sl * len * 0.25, y0 + len * 0.45, u * W + sl * len * (0.35 + 0.3 * rnd(i, 61)), y0 + len); c.stroke(); }
      for (let x = 0; x < W; x += 3) { const u = x / W, w = 0.7 + (1.0 + j * 0.5) * (0.5 + 0.5 * Math.sin(u * 23 + j * 4)) ; c.strokeStyle = `rgba(${ink},${0.42 + 0.14 * j})`; c.lineWidth = w; c.beginPath(); c.moveTo(x, top(u)); c.lineTo(x + 3.4, top((x + 3.4) / W)); c.stroke(); }
      if (j === 2) for (let i = 0; i < 54; i++) { const u = rnd(i, 81), x = u * W, y = top(u) + 3, h = hz * (0.045 + 0.05 * rnd(i, 82)); c.fillStyle = `rgba(${ink},.62)`; c.beginPath(); c.moveTo(x, y - h); c.lineTo(x + h * 0.24, y); c.lineTo(x - h * 0.24, y); c.fill(); }
    }
    g = c.createLinearGradient(0, hz, 0, H); g.addColorStop(0, night ? '#7983a8' : '#d8dccb'); g.addColorStop(0.35, night ? '#4c587f' : '#a3b9b4'); g.addColorStop(1, night ? '#1c2440' : '#54757d'); c.fillStyle = g; c.fillRect(0, hz, W, H - hz);
    c.fillStyle = night ? 'rgba(241,236,214,.20)' : 'rgba(178,58,38,.17)'; for (let i = 0; i < 16; i++) { const v = i / 16, w = R0 * (0.5 + 1.1 * rnd(i, 91)); c.beginPath(); c.ellipse(mx + (rnd(i, 92) - 0.5) * 16, hz + 6 + v * (H - hz) * 0.42, w, 1.4 + v * 2.4, 0, 0, 7); c.fill(); }
    for (let r = 0, y = hz + 7; y < H; r++, y += 5 + (y - hz) * 0.085) { const v = (y - hz) / (H - hz), n = Math.round(9 - v * 4); for (let i = 0; i < n; i++) { if (rnd(i, r + 5) < 0.35) continue; const x = ((i + rnd(i, r)) / n) * W * 1.1 - W * 0.05, w = W * (0.05 + 0.13 * rnd(r, i + 3)) * (0.5 + v * 0.8), a = 1 + v * 5; c.strokeStyle = `rgba(${ink},${0.16 + 0.20 * rnd(i, r + 9)})`; c.lineWidth = 0.7 + v * 1.5 * rnd(i, r + 2); c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + w * 0.2, y - a, x + w * 0.35, y - a, x + w * 0.5, y); c.bezierCurveTo(x + w * 0.65, y + a * 0.7, x + w * 0.8, y + a * 0.6, x + w, y - a * 0.2); c.stroke(); } }
    c.strokeStyle = `rgba(${ink},.45)`; c.lineWidth = 1; c.beginPath(); for (let x = 0; x <= W; x += 6) c.lineTo(x, hz + 0.8 * Math.sin(x * 0.11)); c.stroke();
    g = c.createLinearGradient(0, hz * 0.80, 0, hz * 1.14); g.addColorStop(0, `rgba(${paper},0)`); g.addColorStop(0.55, `rgba(${paper},.62)`); g.addColorStop(1, `rgba(${paper},0)`); c.fillStyle = g; c.fillRect(0, hz * 0.8, W, hz * 0.34);
    const n = 120, gr = document.createElement('canvas'); gr.width = gr.height = n; const q = gr.getContext('2d'), im = q.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = rnd(i, 7) > 0.5 ? 255 : 0; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 16 * rnd(i, 13); } q.putImageData(im, 0, 0); c.fillStyle = c.createPattern(gr, 'repeat'); c.fillRect(0, 0, W, H);
    g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.hypot(W, H) * 0.56); g.addColorStop(0, `rgba(${ink},0)`); g.addColorStop(1, `rgba(${ink},.24)`); c.fillStyle = g; c.fillRect(0, 0, W, H);
    return { cv, key: [pw, ph, night].join() };
  }
  function paint() {
    if (!E || tab !== 'fish') return;
    const cv = E.water, r = cv.getBoundingClientRect(), k = Math.min(2, window.devicePixelRatio || 1), W = Math.max(1, r.width), H = Math.max(1, r.height), t = now() / 1000 % 1e5, m = calm ? 0 : t;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    const c = cv.getContext('2d'), night = api.night(), hz = H * 0.34; c.setTransform(k, 0, 0, k, 0, 0);
    if (!back || back.key !== [cv.width, cv.height, night].join()) back = scenery(cv.width, cv.height, k, W, H, hz, night);
    c.drawImage(back.cv, 0, 0, W, H);
    c.lineCap = 'round'; for (let i = 0; i < 20; i++) { const v = rnd(i, 1), y = hz + 8 + (H - hz) * v * v, x = ((rnd(i, 2) * 1.2 + m * 0.006 * (1 + v)) % 1.2 - 0.1) * W, w = (12 + 44 * rnd(i, 3)) * (0.35 + v); c.strokeStyle = `rgba(255,253,244,${0.22 + 0.30 * v})`; c.lineWidth = 0.8 + v * 1.5; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w * 0.3, y - 3.5 * v, x + w * 0.5, y); c.quadraticCurveTo(x + w * 0.75, y + 2.5 * v, x + w, y - 1); c.stroke(); }
    // reeds on the bank
    for (let i = 0; i < 16; i++) { const x = W * (0.01 + 0.13 * rnd(i, 7)), h = H * (0.20 + 0.22 * rnd(i, 8)), s = Math.sin(m * 0.9 + i) * 4; c.strokeStyle = night ? 'rgba(16,20,34,.85)' : 'rgba(48,56,40,.85)'; c.lineWidth = 1.5 + 1.8 * rnd(i, 9); c.beginPath(); c.moveTo(x, H); c.quadraticCurveTo(x + 2, H - h * 0.6, x + 10 * rnd(i, 4) + s, H - h); c.stroke(); }
    if (!S) return;
    const hand = [W * 0.93, H * 1.02], tip = [W * 0.70, H * 0.20], s = S.state, a = (now() - S.t0) / 1000, fx = W * 0.44, fy = hz + (H - hz) * 0.46;
    const out = s === 'wait' || s === 'bite', fly = out ? Math.min(1, a / 0.55) : 0; let bx = fx, by = fy, dip = 0;
    if (out) {
      bx = tip[0] + (fx - tip[0]) * fly; by = tip[1] + (fy - tip[1]) * fly - Math.sin(fly * Math.PI) * H * 0.16;
      if (fly >= 1) { dip = Math.sin(m * 2.2) * 1.8; for (const n of S.nib || []) { const q = now() - S.t0 - n; if (s === 'wait' && q > 0 && q < 420) dip += Math.sin(q / 420 * Math.PI) * 7; } if (s === 'bite') dip = 17 + Math.sin(t * 34) * 2.5; }
      const rings = s === 'bite' ? 3 : 1; for (let i = 0; i < rings && fly >= 1; i++) { const q = ((t * (s === 'bite' ? 1.8 : 0.45)) + i / rings) % 1; c.strokeStyle = `rgba(255,253,244,${0.75 * (1 - q)})`; c.lineWidth = 1.6; c.beginPath(); c.ellipse(fx, fy + 4, 6 + q * (s === 'bite' ? 52 : 26), (6 + q * (s === 'bite' ? 52 : 26)) * 0.34, 0, 0, 7); c.stroke(); }
      if (s === 'bite') { c.save(); c.globalAlpha = 0.32; drawFish(c, ANY, fx + 14, fy + 40, Math.min(150, W * 0.3), '#0f1a24', t); c.restore(); }
    }
    // a shadow comes in from the deep and is under the float just as it bites
    if (s === 'wait' && fly >= 1) {
      const left = S.bite - now(), q = Math.max(0, Math.min(1, 1 - left / 3000)), e = q * q * (3 - 2 * q), far = Math.min(W * 0.44, 260);
      if (q > 0) { c.save(); c.globalAlpha = 0.06 + 0.24 * e; drawFish(c, ANY, fx + 14 + far * (1 - e), fy + 40 + (1 - e) * (H - fy) * 0.34 + Math.sin(t * 2.4) * 5 * (1 - e), Math.min(150, W * 0.3), '#0f1a24', t); c.restore(); }
    }
    // the ring closes on the float: that is how long is left to hook it
    if (s === 'bite') {
      const q = Math.max(0, Math.min(1, (S.end - now()) / (S.end - S.bite))), r = 20 + 58 * q;
      for (const [w, col] of [[8, 'rgba(31,26,22,.85)'], [4.5, '#fbf5e6']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(fx, fy, r, 0, 7); c.stroke(); }
      c.strokeStyle = 'rgba(31,26,22,.55)'; c.lineWidth = 2; c.beginPath(); c.arc(fx, fy, 20, 0, 7); c.stroke();
    }
    const bow = s === 'bite' ? 0.10 : 0.03, tp = [tip[0] - (s === 'bite' ? W * 0.03 : 0), tip[1] + (s === 'bite' ? H * 0.07 : 0)];
    for (const [w, col] of [[6, INK], [3.6, ['#c9b06a', '#b06a3e', '#8c2a20', '#2d2a3a'][G().fishing.rod]]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(...hand); c.quadraticCurveTo(W * (0.86 + bow * 0.2), H * (0.55 - bow), ...tp); c.stroke(); }
    c.strokeStyle = night ? 'rgba(240,236,220,.7)' : 'rgba(31,26,22,.65)'; c.lineWidth = 1; c.beginPath(); c.moveTo(...tp);
    if (out) c.quadraticCurveTo((tp[0] + bx) / 2, (tp[1] + by) / 2 + (s === 'bite' ? 0 : 34), bx, by + dip - 12); else c.quadraticCurveTo(tp[0] - 4, tp[1] + 30, tp[0] - 8 + Math.sin(m) * 4, tp[1] + 64); c.stroke();
    const fl = out ? [bx, by + dip] : [tp[0] - 8 + Math.sin(m) * 4, tp[1] + 72];
    c.save(); if (out && fly >= 1) { c.beginPath(); c.rect(0, 0, W, fy + 6); c.clip(); }                // the water hides what is under it
    c.fillStyle = '#f7f0df'; c.strokeStyle = INK; c.lineWidth = 1.4; c.beginPath(); c.ellipse(fl[0], fl[1], 6, 10, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#b5321f'; c.beginPath(); c.ellipse(fl[0], fl[1], 6, 10, 0, Math.PI, 0); c.fill(); c.stroke(); c.restore();
    if (s === 'bite') { c.fillStyle = '#b5321f'; c.strokeStyle = '#fbf5e6'; c.lineWidth = 7; c.font = '700 60px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; const y = fy - 112 + (calm ? 0 : Math.abs(Math.sin(t * 9)) * -8); c.strokeText('!', fx, y); c.fillText('!', fx, y); }
  }
  function loop() { if (!E) return; raf = requestAnimationFrame(loop); sync(); paint(); }

  function open(a) {
    if (E) return; api = a; root = document.getElementById('ui'); S = { state: 'idle', t0: now() };
    const t = (k, label) => button('sm-tab', () => show(k), label);
    E = { tabs: { fish: t('fish', 'Fish'), book: t('book', 'Fish book'), rods: t('rods', 'Rods and sales') }, water: el('canvas', 'sm-water'), foot: el('div', 'sm-ffoot'), page: el('div', 'sm-fpage') };
    E.water.setAttribute('aria-hidden', 'true'); E.foot.setAttribute('aria-live', 'polite'); E.page.hidden = true; E.water.addEventListener('pointerdown', () => { if (/wait|bite/.test(S.state)) pull(); });
    E.box = el('section', 'sm-fishing', el('div', 'sm-tabs', ...Object.values(E.tabs), button('sm-x', close, '✕')), E.water, E.foot, E.page); E.box.setAttribute('aria-label', 'Fishing'); E.box.querySelector('.sm-x').setAttribute('aria-label', 'Close');
    root.classList.add('sm-at-water'); root.append(E.box); tab = 'fish'; show('fish'); raf = requestAnimationFrame(loop);
  }
  function close() {
    if (!E) return; if (S.state === 'caught') { const r = api.land(false); void r; } else api.letGo();   // a fish left on the bank is sold
    cancelAnimationFrame(raf); E.box.remove(); E = null; S = null; root.classList.remove('sm-at-water'); api.fishingDone();
  }
  window.addEventListener('keydown', e => { if (!E) return; if (e.key === 'Escape') close(); });
  SUMI.Fishing = { open, close, drawFish, sync, paint, show, get open_() { return !!E; }, get state() { return S; } };
})();