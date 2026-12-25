/* Sumi no Machi, ink edition: puts the painted pictures (js/ink-sprites.js) behind the same SUMI.Art functions.
   Pictures are stored at 3x. Everything is drawn through canvases so taps can read their pixels. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';
  const Art = SUMI.Art, DATA = SUMI.DATA, PICS = window.INK_SPRITES || {}, img = {}, old = { icon: Art.icon };
  const HW = 32, HH = 16, ZUP = 39.19;                   // world px per tile of height
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const hs = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hs(i, j) * (1 - u) + hs(i + 1, j) * u) * (1 - v) + (hs(i, j + 1) * (1 - u) + hs(i + 1, j + 1) * u) * v; };

  /* ---------- loading ---------- */
  Art.ready = Promise.all(Object.keys(PICS).map(n => new Promise((ok, no) => {
    const i = new Image(); i.onload = () => { img[n] = i; ok(); }; i.onerror = () => no(new Error('picture ' + n)); i.src = PICS[n].src;
  })));

  /* ---------- sprites ---------- */
  const cache = new Map();
  function picture(name, scale) {
    const s = clamp(Math.ceil((+scale || 1) * 4 - 0.02) / 4, 0.25, 3), key = name + '|' + s, hit = cache.get(key); if (hit) return hit;
    const p = PICS[name], im = img[name]; if (!im) throw new Error('no picture ' + name);
    let src = im, w = im.naturalWidth, h = im.naturalHeight; const W = p.w * s, H = p.h * s;
    while (w > W * 2.05) { const c = canvas(w / 2, h / 2), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); src = c; w = c.width; h = c.height; }   // halve step by step: stays crisp
    const cv = canvas(W, H), c = cv.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(src, 0, 0, cv.width, cv.height);
    const o = { canvas: cv, ax: p.ax, ay: p.ay, w: p.w, h: p.h }; cache.set(key, o); return o;
  }
  /* variant: any whole number, normally the building's id; odd ones use the second drawing where there is one */
  Art.sprite = function (type, lvl, scale, variant) {
    lvl = clamp(Math.round(lvl) || 1, 1, 3); let n = type + '.' + lvl; if (variant % 2 && PICS[n + '.b']) n += '.b';
    return picture(n, scale);
  };
  Art.site = (w, h, scale) => picture('site.' + (w * h >= 9 ? 4 : w * h >= 4 ? 3 : w * h >= 2 ? 2 : 1), scale);

  /* ---------- icons ---------- */
  const icons = new Map();
  Art.icon = function (type, size) {
    if (!PICS[type + '.1']) return old.icon(type, size);
    size = Math.max(8, Math.round(size || 32)); const px = Math.round(size * clamp(window.devicePixelRatio || 1, 1, 3)), key = type + '|' + px;
    if (!icons.has(key)) {
      const sp = picture(type + '.1', 1), W = sp.canvas.width, H = sp.canvas.height, d = sp.canvas.getContext('2d').getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 150) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }   // the solid part, without its soft shadow
      const k = px * 0.98 / Math.max(x1 - x0, y1 - y0), big = picture(type + '.1', k), cv = canvas(px, px), c = cv.getContext('2d'); c.imageSmoothingQuality = 'high';
      c.drawImage(big.canvas, px / 2 - (x0 + x1) / 2 * k, px / 2 - (y0 + y1) / 2 * k, W * k, H * k); icons.set(key, cv);
    }
    const src = icons.get(key), c = canvas(px, px); c.getContext('2d').drawImage(src, 0, 0); c.style.width = c.style.height = size + 'px'; return c;
  };

  /* ---------- lamps, in the same units as the 3D models: tiles from the middle of the footprint ---------- */
  const G = {
    hut: l => [[-0.10, 0.31, 0.15], [0.35, 0.02, 0.22]], machiya: l => l > 2 ? [[0.22, 0.68, 0.35], [-0.36, 0.56, 1.18], [0.36, 0.56, 1.18], [0.82, -0.03, 1.22]] : [[0.22, 0.68, 0.35], [-0.39, 0.68, 0.35], [0.54, 0.80, 0.54]],
    rowhouse: l => [[-0.42, 0.36, 0.27], [0.13, 0.36, 0.27], [0.68, 0.36, 0.27], [0.85, -0.16, 0.34]], manor: l => [[-0.53, 0.36, 0.32], [0.33, 0.36, 0.32], [0.73, -0.26, 0.32]].concat(l > 2 ? [[-0.10, 0.13, 1.05], [0.47, -0.26, 1.05]] : []),
    weaver: l => [[-0.38, 0.12, 0.28], [0.52, 0.12, 0.28], [0.79, -0.32, 0.36]], noodle: l => l > 1 ? [[-0.38, 0.40, 0.36], [0.36, 0.40, 0.36], [-0.08, 0.30, 0.22]] : [[-0.38, 0.40, 0.42], [0, 0.26, 0.45]],
    teahouse: l => [[-0.32, 0.19, 0.36], [0.49, -0.22, 0.36]].concat(l > 1 ? [[-0.76, 0.76, 0.44]] : []), kimono: l => [[-0.62, 0.78, 0.52], [0, 0.58, 0.32]].concat(l > 1 ? [[0.52, 0.78, 0.52], [0.38, 0.55, 1.02]] : []),
    market: l => [[0.78, -0.80, 0.42], [-0.85, 0.22, 0.42], [0.90, 0.67, 0.42]].concat(l > 2 ? [[-0.55, -0.35, 0.40]] : []), lantern: l => [[0, 0, l === 1 ? 0.57 : l === 2 ? 0.81 : 1.04]],
    woodyard: l => l > 1 ? [[0.12, -0.10, 0.35]] : [], teafield: l => l > 1 ? [[0.56, -0.34, l > 2 ? 0.34 : 0.18]] : [], well: l => l > 2 ? [[-0.36, 0.30, 0.50]] : [], pond: l => l > 2 ? [[-0.72, 0.66, 0.44]] : [], garden: l => l > 1 ? [[0.60, -0.60, 0.50]] : [],
    torii: l => l > 1 ? [[-0.84, 0.34, 0.40], [0.84, 0.34, 0.40]] : [], shrine: l => [[-0.62, 1.12, 0.57], [0.62, 1.12, 0.57], [0, 0.18, 0.50]], pagoda: l => [[0.70, 0, 0.55], [0, 0.70, 0.55]].concat(l > 1 ? [[-0.66, 1.28, 0.54], [0.66, 1.28, 0.54]] : [])
  };
  const lampMemo = {};
  Art.lamps = function (type, lvl) {
    const key = type + lvl; if (lampMemo[key]) return lampMemo[key]; const d = DATA.BUILDINGS[type];
    return (lampMemo[key] = (G[type] ? G[type](lvl) : []).map(q => [(q[0] - q[1]) * HW + (d.w - d.h) * 16, (q[0] + q[1]) * HH - q[2] * ZUP + (d.w + d.h - 2) * 8]));
  };

  /* ---------- the ground, as one continuous painting ---------- */
  const at = (a, b) => [(a - b) * HW, (a + b - 1) * HH];  // tile-corner coordinates to world px
  const wob = (a, b, k) => { const p = at(a, b); return (vn(p[0] * 0.055 + 50, p[1] * 0.11 + 9) - 0.5) * k * 1.2 + (vn(p[0] * 0.17, p[1] * 0.34 + 70) - 0.5) * k * 0.35; };
  function outline(c, pts) { c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }
  /* a rectangle in tile space whose edges wander; wandering depends only on place, so neighbours agree */
  function patch(c, a0, b0, a1, b1, k) {
    const p = [], n = 8 * Math.max(1, Math.round(a1 - a0)), m = 8 * Math.max(1, Math.round(b1 - b0)), P = (a, b, s, t) => { const w = wob(a, b, k); p.push(at(a + w * s, b + w * t)); };
    for (let i = 0; i <= n; i++) P(a0 + (a1 - a0) * i / n, b0, 0, -1); for (let i = 0; i <= m; i++) P(a1, b0 + (b1 - b0) * i / m, 1, 0);
    for (let i = n; i >= 0; i--) P(a0 + (a1 - a0) * i / n, b1, 0, 1); for (let i = m; i >= 0; i--) P(a0, b0 + (b1 - b0) * i / m, -1, 0); outline(c, p);
  }
  let work = null, stamp = null;
  Art.ground = function (cv, box, S, g) {                // box: world px covered by cv; S: canvas px per world px
    const W = cv.width = Math.round(box.w * S), H = cv.height = Math.round(box.h * S), c = cv.getContext('2d'), size = DATA.PLOT, N = DATA.GRID / size;
    if (!work) { work = canvas(W, H); stamp = canvas(W, H); }
    const t = work.getContext('2d'), m = stamp.getContext('2d'), world = x => x.setTransform(S, 0, 0, S, -box.x * S, -box.y * S), plain = x => x.setTransform(1, 0, 0, 1, 0, 0);
    const wipe = x => { plain(x); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, W, H); world(x); };
    const fill = (x, name) => { x.fillStyle = x.createPattern(img[name], 'repeat'); x.save(); x.scale(0.5, 0.5); x.fillRect(box.x * 2, box.y * 2, box.w * 2, box.h * 2); x.restore(); };
    const lay = (name, soft, ink, alpha) => {            // paint "name" through the shape in stamp: a stained rim first, then the earth itself
      wipe(t); plain(t); t.drawImage(stamp, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = ink; t.fillRect(0, 0, W, H);
      plain(c); c.globalAlpha = alpha; for (let i = 0; i < 10; i++) { const q = i * 0.6283, r = soft * S * (i % 2 ? 1 : 0.55); c.drawImage(work, Math.cos(q) * r, Math.sin(q) * r * 0.6); } c.globalAlpha = 1;
      t.globalCompositeOperation = 'source-over'; wipe(t); plain(t); t.drawImage(stamp, 0, 0); t.globalCompositeOperation = 'source-in'; world(t); fill(t, name); plain(c); c.drawImage(work, 0, 0);
    };
    wipe(c);
    /* land not yet owned: a pale wash that thins into the mist */
    wipe(m); m.fillStyle = '#000';
    for (let p = 0; p < N * N; p++) {
      if (g.plots.includes(p)) continue; const x = p % N, y = Math.floor(p / N); let far = 9; for (const q of g.plots) far = Math.min(far, Math.hypot(Math.max(0, Math.abs(q % N - x) - 0.45), Math.max(0, Math.abs(Math.floor(q / N) - y) - 0.45)));
      const o = at((x + 0.5) * size, (y + 0.5) * size), a = clamp(0.62 - far * 0.30, 0, 0.6); if (a <= 0) continue;
      m.save(); m.translate(o[0], o[1]); m.scale(1, 0.5); const q = m.createRadialGradient(0, 0, 20, 0, 0, size * 31); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(0.5, `rgba(0,0,0,${a * 0.8})`); q.addColorStop(1, 'rgba(0,0,0,0)'); m.fillStyle = q; m.fillRect(-size * 32, -size * 32, size * 64, size * 64); m.restore();
    }
    wipe(t); plain(t); t.drawImage(stamp, 0, 0); t.globalCompositeOperation = 'source-in'; world(t); fill(t, 'ground.land'); t.fillStyle = 'rgba(236,229,213,.45)'; t.globalCompositeOperation = 'source-atop'; t.fillRect(box.x, box.y, box.w, box.h); plain(c); c.drawImage(work, 0, 0);
    /* owned land */
    wipe(m); m.fillStyle = '#000'; m.beginPath(); for (const p of g.plots) { const x = p % N * size, y = Math.floor(p / N) * size; patch(m, x, y, x + size, y + size, 0.55); } m.fill('nonzero');
    lay('ground.land', 4.5, 'rgb(92,88,66)', 0.05);
    /* roads: a worn patch on each tile, joined to its neighbours */
    wipe(m); m.fillStyle = '#000'; m.beginPath(); let any = false;
    for (const k in g.roads) { if (!g.roads[k]) continue; any = true; const [x, y] = k.split(',').map(Number), e = 0.10; patch(m, x + e, y + e, x + 1 - e, y + 1 - e, 0.17); if (g.roads[(x + 1) + ',' + y]) patch(m, x + 0.6, y + e, x + 1.4, y + 1 - e, 0.17); if (g.roads[x + ',' + (y + 1)]) patch(m, x + e, y + 0.6, x + 1 - e, y + 1.4, 0.17); }
    m.fill('nonzero'); if (any) lay('ground.road', 1.1, 'rgb(58,48,38)', 0.085);
    plain(c); c.globalAlpha = 1;
  };

  /* ---------- townspeople: a few strokes each, walking ---------- */
  const INK = 'rgba(24,20,18,.9)', ROBE = ['#59423f', '#6d655b', '#3c4654', '#7a4a3c', '#57544e'];
  Art.drawPerson = function (c, wx, wy, phase, kind, dir) {
    kind = ((Math.round(kind) || 0) % 5 + 5) % 5; const step = (phase || 0) * 16, sw = Math.sin(step), bob = Math.abs(Math.cos(step)) * 0.5, k = kind === 3 ? 0.74 : 1.08;
    c.save(); c.translate(wx, wy); c.fillStyle = 'rgba(28,24,22,.26)'; c.beginPath(); c.ellipse(3.2, 0.3, 5, 1.7, 0, 0, 7); c.fill();
    c.scale(dir < 0 ? -k : k, k); c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = INK; c.lineWidth = 1; c.beginPath(); c.moveTo(-0.7, -2.4); c.lineTo(-0.7 + sw * 1.7, -Math.max(0, -sw) * 0.8); c.moveTo(0.7, -2.4); c.lineTo(0.7 - sw * 1.7, -Math.max(0, sw) * 0.8); c.stroke(); c.translate(0, -bob);
    c.fillStyle = ROBE[kind]; c.beginPath(); c.moveTo(-1.5, -13.4); c.quadraticCurveTo(-2.9, -10, -2.3, -7.4); c.quadraticCurveTo(-2.7, -4, -2.3 + sw * 0.3, -1.6); c.lineTo(2.3 + sw * 0.3, -1.4); c.quadraticCurveTo(2.7, -5, 2, -7.6); c.quadraticCurveTo(2.9, -10.4, 1.4, -13.5); c.closePath(); c.fill();
    c.fillStyle = 'rgba(245,238,224,.24)'; c.beginPath(); c.moveTo(-1.5, -13.2); c.quadraticCurveTo(-2.8, -10, -2.2, -7.4); c.lineTo(-2.2, -1.7); c.lineTo(-0.7, -1.6); c.lineTo(-0.5, -13); c.fill();
    c.strokeStyle = INK; c.lineWidth = 0.35; c.beginPath(); c.moveTo(1.4, -13.4); c.quadraticCurveTo(2.9, -10.4, 2, -7.6); c.quadraticCurveTo(2.7, -5, 2.3, -1.4); c.moveTo(-0.6, -13); c.lineTo(0.7, -9.2); c.lineTo(0.2, -1.6); c.stroke();
    c.fillStyle = kind === 0 || kind === 3 ? '#b0432f' : '#d9cfbb'; c.fillRect(-2.2, -9.2, 4.3, kind === 0 ? 1.9 : 1.2);
    c.fillStyle = '#e2cdb0'; c.beginPath(); c.ellipse(0.1, -15.3, 1.3, 1.6, 0, 0, 7); c.fill();
    c.fillStyle = kind === 4 ? 'rgba(150,143,132,.95)' : 'rgba(22,19,18,.95)'; c.beginPath(); c.ellipse(-0.2, -16, 1.5, 1.25, -0.2, 0, 7); c.fill();
    if (kind === 0) {                                    // oiled-paper umbrella
      c.strokeStyle = INK; c.lineWidth = 0.4; c.beginPath(); c.moveTo(1.6, -10.5); c.lineTo(0.7, -21.6); c.stroke();
      c.fillStyle = '#a9432f'; c.beginPath(); c.moveTo(-6.6, -17.2); c.quadraticCurveTo(-3.6, -21.4, 0.6, -21.9); c.quadraticCurveTo(5.2, -21.2, 7.6, -17); c.quadraticCurveTo(0.6, -14.7, -6.6, -17.2); c.fill();
      c.fillStyle = 'rgba(30,20,18,.30)'; c.beginPath(); c.moveTo(0.6, -21.9); c.quadraticCurveTo(5.2, -21.2, 7.6, -17); c.quadraticCurveTo(4.4, -15.7, 2, -15.7); c.fill();
      c.lineWidth = 0.18; c.beginPath(); for (let i = 0; i <= 8; i++) { const t = i / 8; c.moveTo(0.6, -21.9); c.quadraticCurveTo(-3 + 7.6 * t, -20.4, -6.6 + 14.2 * t, -17.1 + Math.sin(t * 3.14) * 1.3); } c.stroke();
    } else if (kind === 1) {                             // sedge hat
      c.fillStyle = '#c9b88f'; c.beginPath(); c.moveTo(-3.9, -15.7); c.quadraticCurveTo(-1, -18.4, 0.1, -18.8); c.quadraticCurveTo(1.4, -18.2, 4.1, -15.5); c.quadraticCurveTo(0, -14.4, -3.9, -15.7); c.fill(); c.strokeStyle = INK; c.lineWidth = 0.3; c.stroke();
    } else if (kind === 2) {                             // carrying pole with two baskets
      c.strokeStyle = 'rgba(70,54,40,.95)'; c.lineWidth = 0.55; c.beginPath(); c.moveTo(-8, -11.6); c.quadraticCurveTo(0, -14.6, 8, -12); c.stroke();
      for (const s of [-7.4, 7.4]) { c.strokeStyle = INK; c.lineWidth = 0.22; c.beginPath(); c.moveTo(s, -12); c.lineTo(s - 1.8, -5.6); c.moveTo(s, -12); c.lineTo(s + 1.8, -5.6); c.stroke(); c.fillStyle = '#8d7a5e'; c.beginPath(); c.moveTo(s - 2.3, -5.8); c.lineTo(s + 2.3, -5.8); c.lineTo(s + 1.7, -2.6); c.lineTo(s - 1.7, -2.6); c.fill(); c.stroke(); c.fillStyle = 'rgba(70,84,52,.95)'; c.beginPath(); c.ellipse(s, -6, 2.2, 1, 0, 0, 7); c.fill(); }
    } else if (kind === 3) { c.fillStyle = 'rgba(22,19,18,.95)'; c.beginPath(); c.ellipse(-0.2, -17.6, 0.8, 0.9, 0, 0, 7); c.fill(); }   // a child with a topknot
    else { c.strokeStyle = 'rgba(70,54,40,.95)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(3.6, -10.4); c.lineTo(4 + sw * 0.5, bob); c.stroke(); }   // an old man and his stick
    c.restore();
  };
})();
