/* Sumi no Machi, ink edition: puts the painted pictures (js/ink-sprites.js) behind the same SUMI.Art functions.
   Pictures are stored at 3x. Everything is drawn through canvases so taps can read their pixels. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';
  const Art = SUMI.Art, DATA = SUMI.DATA, PICS = window.INK_SPRITES || {}, img = {}, old = { icon: Art.icon };
  const HERE = document.currentScript ? document.currentScript.src : location.href;
  const HW = 32, HH = 16, ZUP = 39.19;                   // world px per tile of height
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const hs = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hs(i, j) * (1 - u) + hs(i + 1, j) * u) * (1 - v) + (hs(i, j + 1) * (1 - u) + hs(i + 1, j + 1) * u) * v; };

  /* ---------- loading ---------- */
  Art.ready = Promise.all(Object.keys(PICS).map(n => new Promise((ok, no) => {
    const i = new Image(); i.onload = () => { img[n] = i; ok(); }; i.onerror = () => no(new Error('picture ' + n)); i.src = PICS[n].src;
  })));

  /* Three more picture files are only fetched when something in them is first shown: the views from behind, and the places of
     level 15 and up (front and back). Each picture in them is only opened when it is first drawn. have() says no until then,
     and something else stands in: the front view for a back view, the timber frame for a whole building. */
  const LATE = /^(kiln|plum|lampmaker|samurai|zen|watermill|drum|onsen|moon|villa|liondog|smith|cedar|bell|temple)$/, ONE_WAY = /^(plum|cedar)$/, late = n => LATE.test(n.split('.')[0]);
  const PACKS = { INK_BACKS: 'ink-backs.js', INK_MORE: 'ink-more.js', INK_MORE_BACKS: 'ink-more-backs.js' }, packs = {}, coming = {}; let waiting = [];
  function fetchPack(name) {
    const p = packs[name] || (packs[name] = { at: 0, el: null }); if (p.el || Date.now() - p.at < 20000) return; p.at = Date.now();
    const el = p.el = document.createElement('script'); el.src = new URL(PACKS[name], HERE).href;
    el.onload = () => { Object.assign(PICS, window[name] || {}); window[name] = null; };
    el.onerror = () => { el.remove(); p.el = null; };                 // tried again later
    document.head.append(el);
  }
  Art.wantBacks = type => fetchPack(type && late(type) ? 'INK_MORE_BACKS' : 'INK_BACKS');
  function have(n) {
    if (img[n]) return true; if (!PICS[n]) { fetchPack(/\.[st]$/.test(n) ? late(n) ? 'INK_MORE_BACKS' : 'INK_BACKS' : 'INK_MORE'); return false; }
    if (!coming[n]) { const i = coming[n] = new Image(); i.onload = () => { img[n] = i; }; i.src = PICS[n].src; }
    return false;
  }
  // icons in the menus are painted once, so they ask to be told when their picture has come
  function soon(n, fn) { waiting.push([n, fn]); if (waiting.length === 1) (function look() { waiting = waiting.filter(q => { if (!have(q[0])) return true; q[1](); return false; }); if (waiting.length) setTimeout(look, 120); })(); }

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
  Art.turns = type => !(DATA.BUILDINGS[type] || {}).shore && (LATE.test(type) ? !ONE_WAY.test(type) : !!PICS[type + '.1.r']) || !!(DATA.BUILDINGS[type] || {}).gate;
  /* a gate is painted once; it is shifted to sit on three tiles, and mirrored when turned */
  function span(sp, key, turned) {
    const id = key + (turned ? '|m' : '|s') + sp.canvas.width, hit = cache.get(id); if (hit) return hit;
    let cv = sp.canvas, ax = sp.ax - 16; const ay = sp.ay - 8;
    if (turned) { cv = canvas(sp.canvas.width, sp.canvas.height); const c = cv.getContext('2d', { willReadFrequently: true }); c.translate(cv.width, 0); c.scale(-1, 1); c.drawImage(sp.canvas, 0, 0); ax = sp.w - ax; }
    const o = { canvas: cv, ax, ay, w: sp.w, h: sp.h }; cache.set(id, o); return o;
  }
  /* turned: 0 faces front left, 1 front right, 2 and 3 are the same two seen from behind */
  Art.sprite = function (type, lvl, scale, variant, turned) {
    turned = +turned || 0;
    lvl = clamp(Math.round(lvl) || 1, 1, 3); let n = type + '.' + lvl;
    if ((DATA.BUILDINGS[type] || {}).gate) return span(picture(n, scale), n, turned);
    if (LATE.test(type)) {
      const w = turned && Art.turns(type) ? ['', '.r', '.s', '.t'][turned] : '';
      if (w && have(n + w)) n += w; else if (!have(n)) { const d = DATA.BUILDINGS[type]; return Art.site(d.w, d.h, scale); }
      return picture(n, scale);
    }
    if (turned > 1 && PICS[n + '.r'] && have(n + (turned > 2 ? '.t' : '.s'))) n += turned > 2 ? '.t' : '.s';
    else if (turned % 2 && PICS[n + '.r']) n += '.r'; else if (variant % 2 && PICS[n + '.b']) n += '.b';
    return picture(n, scale);
  };
  /* the watermill with its wheel a little further round; step: any whole number. The wheel alone is painted six times over. */
  Art.wheel = function (lvl, scale, step) {
    const n = 'watermill.' + lvl, k = step % 6, f = n + '.w' + k, id = n + '.turn' + k; let all = have(n); for (let i = 1; i < 6; i++) all = have(n + '.w' + i) && all;
    if (!all) return Art.sprite('watermill', lvl, scale); if (!k) return picture(n, scale);
    if (!img[id]) {
      const a = PICS[n], b = PICS[f], u = img[n].naturalWidth / a.w, x = Math.round((a.ax - b.ax) * u), y = Math.round((a.ay - b.ay) * u), cv = canvas(img[n].naturalWidth, img[n].naturalHeight), c = cv.getContext('2d');
      c.drawImage(img[n], 0, 0); c.clearRect(x, y, img[f].naturalWidth, img[f].naturalHeight); c.drawImage(img[f], x, y); cv.naturalWidth = cv.width; cv.naturalHeight = cv.height; img[id] = cv; PICS[id] = a;
    }
    return picture(id, scale);
  };
  const big = sp => ({ canvas: sp.canvas, ax: sp.ax * 4 / 3, ay: (sp.ay + 32) * 4 / 3 - 48, w: sp.w * 4 / 3, h: sp.h * 4 / 3 });   // the 3x3 scaffold, stretched to 4x4
  Art.site = (w, h, scale) => w * h === 3 ? span(picture('site.2', scale), 'site.2', h > w) : w * h === 16 ? big(picture('site.4', scale)) : picture('site.' + (w * h >= 9 ? 4 : w * h >= 4 ? 3 : w * h >= 2 ? 2 : 1), scale);

  /* ---------- icons ---------- */
  const icons = new Map();
  Art.icon = function (type, size) {
    if (LATE.test(type) && !have(type + '.1')) {
      const c = canvas(1, 1), s = Math.max(8, Math.round(size || 32)); c.style.width = c.style.height = s + 'px';
      soon(type + '.1', () => { const q = Art.icon(type, s); c.width = q.width; c.height = q.height; c.getContext('2d').drawImage(q, 0, 0); if (c.done) c.done(c); }); return c;
    }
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
    dock: l => [[0.86, -0.69, 0.42]].concat(l > 1 ? [[0.33, 0.57, 0.50]] : []), fishpond: l => l > 1 ? [[0.78, -0.80, 0.46]].concat(l > 2 ? [[-0.18, 0.78, 0.50]] : []) : [], sushi: l => [[-0.78, 0.66, 0.52], [0.76, -0.26, 0.42]].concat(l > 1 ? [[0.84, 0.66, 0.52]] : [], l > 2 ? [[-0.36, 0.27, 1.0], [0.36, 0.27, 1.0]] : []),
    bridge: () => [[0.74, -0.66, 0.44]], harbour: l => [[0.82, -0.62, 0.42]].concat(l > 1 ? [[-0.62, -0.62, 0.50], [-0.92, -0.70, 0.62]] : []),
    square: () => [].concat(...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(s => [0.0875, 0.3375, 0.5875, 0.8375].map(u => { const d = 0.56 + 0.68 * u; return [s[0] * d, s[1] * d, 1.60 - 0.40 * u - 0.16 * Math.sin(u * 3.14) - 0.07]; }))),
    bigcastle: l => [[-0.42, 1.94, 0.52], [0.42, 1.94, 0.52]].concat(...Array.from({ length: l + 2 }, (_, i) => { const z = (0.685 + 0.08 * l + 0.62 * i) * 1.16, w = (0.70 - 0.092 * i) * 1.16, d = (0.60 - 0.092 * i) * 1.16 - 0.10; return [[-0.24, d, z], [0.24, d, z], [w, -0.10, z]]; })),
    hut: l => [[-0.10, 0.31, 0.15], [0.35, 0.02, 0.22]], machiya: l => l > 2 ? [[0.22, 0.68, 0.35], [-0.36, 0.56, 1.18], [0.36, 0.56, 1.18], [0.82, -0.03, 1.22]] : [[0.22, 0.68, 0.35], [-0.39, 0.68, 0.35], [0.54, 0.80, 0.54]],
    rowhouse: l => [[-0.42, 0.36, 0.27], [0.13, 0.36, 0.27], [0.68, 0.36, 0.27], [0.85, -0.16, 0.34]], manor: l => [[-0.53, 0.36, 0.32], [0.33, 0.36, 0.32], [0.73, -0.26, 0.32]].concat(l > 2 ? [[-0.10, 0.13, 1.05], [0.47, -0.26, 1.05]] : []),
    weaver: l => [[-0.38, 0.12, 0.28], [0.52, 0.12, 0.28], [0.79, -0.32, 0.36]], noodle: l => l > 1 ? [[-0.38, 0.40, 0.36], [0.36, 0.40, 0.36], [-0.08, 0.30, 0.22]] : [[-0.38, 0.40, 0.42], [0, 0.26, 0.45]],
    teahouse: l => [[-0.32, 0.19, 0.36], [0.49, -0.22, 0.36]].concat(l > 1 ? [[-0.76, 0.76, 0.44]] : []), kimono: l => [[-0.62, 0.78, 0.52], [0, 0.58, 0.32]].concat(l > 1 ? [[0.52, 0.78, 0.52], [0.38, 0.55, 1.02]] : []),
    market: l => [[0.78, -0.80, 0.42], [-0.85, 0.22, 0.42], [0.90, 0.67, 0.42]].concat(l > 2 ? [[-0.55, -0.35, 0.40]] : []), lantern: l => [[0, 0, l === 1 ? 0.57 : l === 2 ? 0.81 : 1.04]],
    woodyard: l => l > 1 ? [[0.12, -0.10, 0.35]] : [], teafield: l => l > 1 ? [[0.56, -0.34, l > 2 ? 0.34 : 0.18]] : [], well: l => l > 2 ? [[-0.36, 0.30, 0.50]] : [], pond: l => l > 2 ? [[-0.72, 0.66, 0.44]] : [], garden: l => l > 1 ? [[0.60, -0.60, 0.50]] : [],
    torii: l => l > 1 ? [[-0.84, 0.34, 0.40], [0.84, 0.34, 0.40]] : [], shrine: l => [[-0.62, 1.12, 0.57], [0.62, 1.12, 0.57], [0, 0.18, 0.50]], pagoda: l => [[0.70, 0, 0.55], [0, 0.70, 0.55]].concat(l > 1 ? [[-0.66, 1.28, 0.54], [0.66, 1.28, 0.54]] : []),
    bathhouse: l => [[0.44, 0.80, 0.46], [-0.57, 0.48, 0.46], [0.62, 0, 0.52]].concat(l > 1 ? [[-0.44, 0.80, 0.46], [0.76, 0.76, 0.42]] : [], l > 2 ? [[-0.40, 0.46, 0.96], [0.40, 0.46, 0.96], [0.80, -0.18, 0.96]] : []),
    brewery: l => [[-0.10, 0.30, 0.58], [-0.44, 0.24, 0.45], [1.32, -0.34, 0.40], [1.32, 0.40, 0.40]].concat(l > 2 ? [[-0.80, 0.30, 0.58], [0.40, 1.20, 0.50], [-0.76, 0.12, 1.08], [0.08, 0.12, 1.08]] : []),
    theatre: l => (l > 1 ? [-1.0, -0.6, -0.2, 0.2, 0.6, 1.0] : [-0.9, -0.3, 0.3, 0.9]).map(x => [x, 0.86, 0.50]).concat([[1.14, -0.70, 0.72], [1.14, 0.02, 0.72], [0, 0.54, l > 2 ? 2.12 : l > 1 ? 1.78 : 1.62]]),
    castle: l => [[-0.50, 1.24, 0.53], [0.50, 1.24, 0.53]].concat(...Array.from({ length: l + 1 }, (_, i) => { const z = 0.44 + 0.08 * l + 0.245 + 0.62 * i, w = 0.70 - 0.115 * i, d = 0.60 - 0.115 * i; return [[-0.23, d, z], [0.23, d, z], [w, 0, z]]; }))
  };
  Object.assign(G, {
    kiln: l => [[-0.44, 0.70, 0.14], [0.63, -0.07, 0.32]].concat(l > 2 ? [[0.56, 0.06, 0.42]] : []), smith: l => [[0.36, -0.26, 0.22]].concat(l > 2 ? [[-0.34, 0.23, 0.98], [0.36, 0.23, 0.98]] : []),
    lampmaker: l => [[-0.51, 0.72, 0.49], [-0.04, 0.72, 0.49], [0.43, 0.72, 0.49]].concat(l > 2 ? [[0.80, 0.36, 0.42]] : []),
    samurai: l => [[-0.52, 1.40, 0.40], [0.52, 1.40, 0.40], [0.42, 0.66, 0.46]].concat(l > 2 ? [[-0.22, 0, 1.12]] : []), zen: l => l > 1 ? [[1.06, 0.96, 0.52], [-0.22, -1.06, 0.52]] : [],
    watermill: l => [[0.38, 0.25, 0.60]].concat(l > 2 ? [[0.80, 0.12, 0.62], [0.32, 0.25, 1.02]] : []), drum: l => [[-0.62, 0.80, 0.42], [0, 0.40, l > 1 ? 2.10 : 1.66]].concat(l > 1 ? [[0.62, 0.80, 0.42]] : []),
    onsen: l => [[-0.34, -0.08, 0.52], [0.30, -0.08, 0.52], [-0.34, 0.98, 0.55]].concat(l > 1 ? [[-0.70, -0.23, 1.0], [0, -0.23, 1.0], [0.60, -0.23, 1.0]] : []),
    moon: l => [[-1.10, -0.62, 0.55]].concat(l > 1 ? [[1.16, 0.32, 0.52]] : []), bell: l => [[-0.78, 0.80, 0.44]].concat(l > 1 ? [[0.78, 0.80, 0.44]] : []),
    villa: l => [[-0.46, -0.49, 0.44], [0.16, -0.49, 0.44], [0.78, -0.49, 0.44], [-0.62, 1.36, 0.55], [-0.52, 0.18, 0.50]].concat(l > 1 ? [[-1.07, 0.32, 0.42]] : [], l > 2 ? [[0.16, -0.57, 1.20]] : []),
    temple: l => [[-0.52, 0.80, 0.76], [0.52, 0.80, 0.76], [-0.72, 1.34, 0.66], [0.72, 1.34, 0.66], [1.10, -0.40, 0.62]].concat(l > 1 ? [[0, 0.31, 1.53]] : [], l > 2 ? [[-1.56, 1.64, 0.42], [1.56, 1.64, 0.42]] : [])
  });
  /* where smoke and steam rise: same units, then 1 for smoke (only while the place is at work), 0 for steam */
  const VENTS = {
    kiln: l => [[-0.44, l > 1 ? -0.78 : -0.45, [1.07, 1.32, 1.57][l - 1], 1]], smith: l => [[0.36, -0.62, [1.48, 1.73, 2.08][l - 1], 1]],
    onsen: () => [[0.20, 0.50, 0.10, 0], [0.62, 0.64, 0.10, 0], [0.42, 0.90, 0.10, 0]], temple: () => [[0, 1.40, 0.40, 0]]
  };
  const place = (d, q, turned) => { const f = turned > 1 ? -1 : 1, m = turned % 2 ? -1 : 1; return [m * (f * (q[0] - q[1]) * HW + (d.w - d.h) * 16), f * (q[0] + q[1]) * HH - q[2] * ZUP + (d.w + d.h - 2) * 8]; };
  let puff = null;
  Art.fumes = function (c, type, lvl, turned, wx, wy, s, busy, seed) {
    if (!VENTS[type]) return; const d = DATA.BUILDINGS[type];
    if (!puff) puff = [[250, 247, 238], [96, 89, 82]].map(q => { const cv = canvas(32, 32), x = cv.getContext('2d'), g = x.createRadialGradient(16, 16, 1, 16, 16, 16); g.addColorStop(0, `rgba(${q},.9)`); g.addColorStop(0.55, `rgba(${q},.42)`); g.addColorStop(1, `rgba(${q},0)`); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return cv; });
    const was = c.globalAlpha;
    VENTS[type](lvl).forEach((q, j) => {
      if (q[3] && !busy) return; const p = place(d, q, turned), n = q[3] ? 6 : 3, high = q[3] ? 46 : 20;
      for (let i = 0; i < n; i++) { const u = (s * (q[3] ? 0.17 : 0.24) + i / n + j * 0.37 + seed * 0.13) % 1, r = (q[3] ? 2.4 : 3) + u * (q[3] ? 8 : 7), x = wx + p[0] + Math.sin(u * 5 + i * 2 + j + seed) * (1 + u * 4) + u * u * (q[3] ? 13 : 3), y = wy + p[1] - u * high; c.globalAlpha = was * Math.min(1, u * 7) * (1 - u) * (q[3] ? 0.62 : 0.55); c.drawImage(puff[q[3]], x - r, y - r, r * 2, r * 2); }
    }); c.globalAlpha = was;
  };
  const lampMemo = {};
  Art.lamps = function (type, lvl, turned) {
    turned = Art.turns(type) ? +turned || 0 : 0; const key = type + lvl + '.' + turned; if (lampMemo[key]) return lampMemo[key];
    const d = DATA.BUILDINGS[type], f = turned > 1 ? -1 : 1;     // from behind, the lamps on the front are hidden
    return (lampMemo[key] = (G[type] ? G[type](lvl) : []).filter(q => f > 0 || q[0] + q[1] < 0.3).map(q => place(d, q, turned)));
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
    if (!work || work.width !== W || work.height !== H) { work = canvas(W, H); stamp = canvas(W, H); }   // the story paints a smaller piece of land than the game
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
    river(c, t, S, box, W, H, wipe, plain, g.plots);
    /* roads: a worn patch on each tile, joined to its neighbours. Timber lies on posts, so there is no earth under it */
    wipe(m); m.fillStyle = '#000'; m.beginPath(); let any = false;
    for (const k in g.roads) { if (!g.roads[k]) continue; const [x, y] = k.split(',').map(Number), e = 0.10; if (wetRow(y)) continue; any = true; const me = g.roads[k] === 3, r = g.roads[(x + 1) + ',' + y], d = wetRow(y + 1) ? 0 : g.roads[x + ',' + (y + 1)]; if (!me) patch(m, x + e, y + e, x + 1 - e, y + 1 - e, 0.17); if (r && !(me && r === 3)) patch(m, x + (me ? 0.96 : 0.6), y + e, x + (r === 3 ? 1.04 : 1.4), y + 1 - e, 0.17); if (d && !(me && d === 3)) patch(m, x + e, y + (me ? 0.96 : 0.6), x + 1 - e, y + (d === 3 ? 1.04 : 1.4), 0.17); }
    m.fill('nonzero'); if (any) lay('ground.road', 1.1, 'rgb(58,48,38)', 0.085);
    plain(c); world(c); paved(c, g.roads); bridges(c, g.roads);
    plain(c); c.globalAlpha = 1;
  };

  /* the river: a pale wash with a stained bank, stones, reeds and brush-drawn water. It fades out past both ends of the map */
  const wetRow = y => !!DATA.RIVER && y >= DATA.RIVER.y && y < DATA.RIVER.y + DATA.RIVER.h;
  function river(c, t, S, box, W, H, wipe, plain, plots) {
    const R = DATA.RIVER; if (!R) return; const A0 = -7, A1 = 43, y0 = R.y, y1 = R.y + R.h, top = a => y0 + 0.10 + wob(a, y0, 0.42), low = a => y1 - 0.10 + wob(a, y1, 0.42);
    const shape = (x, g) => { x.beginPath(); for (let a = A0; a <= A1; a += 0.125) x.lineTo(...at(a, top(a) - g)); for (let a = A1; a >= A0; a -= 0.125) x.lineTo(...at(a, low(a) + g)); x.closePath(); };
    wipe(t); t.lineCap = t.lineJoin = 'round';
    t.fillStyle = 'rgba(112,100,74,.20)'; shape(t, 0.20); t.fill(); t.fillStyle = 'rgba(84,76,60,.34)'; shape(t, 0.08); t.fill();
    t.fillStyle = '#a5b8b4'; shape(t, 0); t.fill(); t.save(); shape(t, 0); t.clip();
    for (let i = 0; i < 520; i++) {                      // pools of deeper and lighter wash
      const a = A0 + (A1 - A0) * hs(i, 11), b = y0 + R.h * hs(i, 12), o = at(a, b), r = 12 + 34 * hs(i, 13); t.save(); t.translate(o[0], o[1]); t.transform(1, 0.5, 0, 0.42, 0, 0);
      const q = t.createRadialGradient(0, 0, 0, 0, 0, r), col = hs(i, 14) < 0.55 ? '74,104,112' : '226,232,220'; q.addColorStop(0, `rgba(${col},.15)`); q.addColorStop(1, `rgba(${col},0)`); t.fillStyle = q; t.fillRect(-r, -r, r * 2, r * 2); t.restore();
    }
    for (const [f, s] of [[top, 1], [low, -1]]) for (const [w, al] of [[13, 0.10], [6, 0.16], [2, 0.34]]) { t.strokeStyle = `rgba(38,48,54,${al})`; t.lineWidth = w; t.beginPath(); for (let a = A0; a <= A1; a += 0.125) t.lineTo(...at(a, f(a) + s * 0.03)); t.stroke(); }
    for (let i = 0; i < 760; i++) {
      const a = A0 + (A1 - A0) * hs(i, 21), b = y0 + 0.35 + (R.h - 0.7) * hs(i, 22), l = 0.35 + 1.15 * hs(i, 23), v = 0.05 + 0.05 * hs(i, 24), light = hs(i, 25) < 0.36;
      t.strokeStyle = light ? 'rgba(250,248,238,.55)' : `rgba(34,44,52,${0.16 + 0.22 * hs(i, 26)})`; t.lineWidth = 0.6 + 0.8 * hs(i, 27); t.beginPath(); for (let k = 0; k <= 8; k++) t.lineTo(...at(a + l * k / 8, b + Math.sin(k * 0.95 + i) * v)); t.stroke();
    }
    t.restore();
    for (let i = 0; i < 240; i++) {                      // stones along both banks, and reeds here and there
      const near = i % 2, a = A0 + (A1 - A0) * hs(i, 31), o = at(a, near ? low(a) + 0.05 : top(a) - 0.03), r = 1.8 + 4.2 * Math.pow(hs(i, 32), 2);
      if (hs(i, 33) < 0.70) { const q = 150 + Math.floor(50 * hs(i, 34)); t.fillStyle = `rgb(${q},${q - 5},${q - 17})`; t.strokeStyle = 'rgba(36,31,27,.78)'; t.lineWidth = 0.8; t.beginPath(); t.ellipse(o[0], o[1] - r * 0.3, r, r * 0.62, 0.2, 0, 7); t.fill(); t.stroke(); t.fillStyle = 'rgba(30,28,28,.20)'; t.beginPath(); t.ellipse(o[0] + r * 0.2, o[1], r * 0.75, r * 0.26, 0.2, 0, 7); t.fill(); }
      else for (let k = 0; k < 6; k++) { const h = 7 + 9 * hs(i, 40 + k); t.strokeStyle = `rgba(${58 + 24 * hs(k, i)},70,44,.85)`; t.lineWidth = 0.9; t.beginPath(); t.moveTo(o[0] + (k - 2.5) * 1.7, o[1] + 1); t.quadraticCurveTo(o[0] + (k - 2.5) * 1.8, o[1] - h * 0.6, o[0] + (k - 2.5) * 3 + 2, o[1] - h); t.stroke(); }
    }
    t.globalCompositeOperation = 'source-atop'; closed(t, plots); t.globalCompositeOperation = 'destination-in'; const p = at(A0, y0 + 2), q = at(A1, y0 + 2), g = t.createLinearGradient(p[0], p[1], q[0], q[1]); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.16, '#000'); g.addColorStop(0.84, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); t.fillStyle = g; t.fillRect(box.x, box.y, box.w, box.h); t.globalCompositeOperation = 'source-over';
    plain(c); c.globalAlpha = 1; c.drawImage(work, 0, 0);
  }
  /* water on land that is not yours yet lies under mist, with a dashed edge where your part begins */
  function closed(c, plots) {
    const R = DATA.RIVER; if (!R) return; const size = DATA.PLOT, N = DATA.GRID / size, row = Math.floor(R.y / size), y0 = R.y - 0.6, y1 = R.y + R.h + 0.6, own = i => plots.includes(i + row * N);
    for (let i = 0; i < N; i++) {
      if (own(i)) continue; const x0 = i ? i * size : -8, x1 = i === N - 1 ? DATA.GRID + 8 : (i + 1) * size;
      c.fillStyle = 'rgba(238,231,216,.62)'; c.beginPath(); outline(c, [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)]); c.fill();
      c.strokeStyle = 'rgba(58,50,40,.75)'; c.lineWidth = 1.8; c.setLineDash([8, 6]); c.beginPath(); if (i && own(i - 1)) { c.moveTo(...at(x0, y0)); c.lineTo(...at(x0, y1)); } if (i < N - 1 && own(i + 1)) { c.moveTo(...at(x1, y0)); c.lineTo(...at(x1, y1)); } c.stroke(); c.setLineDash([]);
    }
  }
  /* a road over the river is a timber bridge with a low red rail */
  /* a road that crosses the whole river rises in an arch, high enough for the boat. These are the columns that do. */
  Art.arches = function (roads) {
    const R = DATA.RIVER, out = new Set(); if (!R) return out;
    for (let x = 0; x < DATA.GRID; x++) { let all = true; for (let y = R.y; y < R.y + R.h; y++) if (!roads[x + ',' + y]) all = false; if (all) out.add(x); }
    // a path on the water beside a bridge lies low, so that bridge stays low too: otherwise the two would never meet
    const low = x => { if (out.has(x)) return false; for (let y = R.y; y < R.y + R.h; y++) if (roads[x + ',' + y]) return true; return false; };
    for (let again = true; again;) { again = false; for (const x of [...out]) if (low(x - 1) || low(x + 1)) { out.delete(x); again = true; } }
    return out;
  };
  const LAND = 0.5;                                     // how far the ends rest on the banks
  /* height of the deck in world px; b is a tile-corner coordinate across the river */
  Art.archAt = b => { const R = DATA.RIVER, s = (b - R.y + LAND) / (R.h + 2 * LAND); return s <= 0 || s >= 1 ? 0 : 20 * Math.sin(Math.PI * s); };   // never steeper than the view, or the far end would fold behind itself and look cut off
  /* one tile of an arched bridge: part 0 = posts, deck and far rail, part 1 = the near rail, which goes in front of whoever is walking */
  const decked = new Map();
  Art.drawBridge = function (c, x, y, part, joined) {     // kept as pictures, since the planks are many small strokes
    const k = clamp(Math.ceil(c.getTransform().a * 2) / 2, 1, 4), key = [x, y, part, +joined[0], +joined[1], k].join(), o = at(x + 0.5, y + 0.5), X = 66, Y = 84; let cv = decked.get(key);
    if (!cv) { if (decked.size > 160) decked.clear(); cv = canvas(X * 2 * k, 132 * k); const q = cv.getContext('2d'); q.setTransform(k, 0, 0, k, (X - o[0]) * k, (Y - o[1]) * k); bridgePart(q, x, y, part, joined); decked.set(key, cv); }
    c.drawImage(cv, o[0] - X, o[1] - Y, X * 2, 132);
  };
  function bridgePart(c, x, y, part, joined) {
    const R = DATA.RIVER, b0 = y === R.y ? y - LAND : y, b1 = y === R.y + R.h - 1 ? y + 1 + LAND : y + 1, E0 = joined[0] ? 0 : 0.07, E1 = joined[1] ? 1 : 0.93;   // side by side they make one wide bridge
    const q = (u, b, z) => { const p = at(x + u, b); return [p[0], p[1] - Art.archAt(b) - (z || 0)]; };
    const rail = u => {
      const m = 6; for (const [col, lw] of [['rgba(30,20,16,.95)', 3.4], ['#a83f2b', 1.9]]) {
        c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
        for (const z of [11, 6]) for (let i = 0; i <= m; i++) c[i ? 'lineTo' : 'moveTo'](...q(u, b0 + (b1 - b0) * i / m, z));
        for (const b of [b0 + 0.04, y + 0.5, y + 1].concat(b1 > y + 1 ? [b1 - 0.04] : [])) { c.moveTo(...q(u, b, 0)); c.lineTo(...q(u, b, 14)); } c.stroke();
      }
      c.fillStyle = '#c9a23e'; for (const b of [y === R.y ? b0 + 0.04 : null, y === R.y + R.h - 1 ? b1 - 0.04 : null]) if (b !== null) { const p = q(u, b, 15); c.beginPath(); c.arc(p[0], p[1], 2.2, 0, 7); c.fill(); }
    };
    c.save(); c.lineJoin = c.lineCap = 'round';
    if (part) { if (!joined[1]) rail(E1); c.restore(); return; }
    // no posts in the middle: that is the channel for the boat
    const mid = y + 1 === R.y + R.h / 2;
    if (y < R.y + R.h - 1 && !mid) for (const u of [0.16, 0.84]) { if (joined[u < 0.5 ? 0 : 1]) continue; const f = at(x + u, y + 1), h = q(u, y + 1, -2); for (const [col, lw] of [['rgba(28,20,16,.95)', 5.4], ['#6a4a36', 3.2]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(...f); c.lineTo(...h); c.stroke(); } c.strokeStyle = 'rgba(250,248,238,.6)'; c.lineWidth = 1; c.beginPath(); c.ellipse(f[0], f[1], 5.5, 2.2, 0, 0, 7); c.stroke(); }
    if (y < R.y + R.h - 1 && !mid) { c.strokeStyle = 'rgba(40,28,22,.95)'; c.lineWidth = 3; c.beginPath(); c.moveTo(...q(joined[0] ? 0 : 0.16, y + 1, -9)); c.lineTo(...q(joined[1] ? 1 : 0.84, y + 1, -9)); c.stroke(); }
    if (!joined[0]) rail(E0);
    const n = Math.round((b1 - b0) * 7);
    c.strokeStyle = 'rgba(38,28,22,.72)'; c.lineWidth = 0.8;
    for (let i = 0; i < n; i++) { const a = b0 + (b1 - b0) * i / n, b = b0 + (b1 - b0) * (i + 1) / n, tone = Math.floor(hs(x * 7 + i, y * 5) * 34); c.fillStyle = `rgb(${142 + tone},${106 + tone},${72 + Math.floor(tone * 0.7)})`; c.beginPath(); outline(c, [q(E0, a), q(E1, a), q(E1, b), q(E0, b)]); c.fill(); c.stroke(); }
    if (joined[1]) { c.restore(); return; }
    c.fillStyle = '#7c3526'; c.strokeStyle = 'rgba(30,20,16,.92)'; c.lineWidth = 1; const side = []; for (let i = 0; i <= 6; i++) side.push(q(E1, b0 + (b1 - b0) * i / 6, 0)); for (let i = 6; i >= 0; i--) side.push(q(E1, b0 + (b1 - b0) * i / 6, -5)); c.beginPath(); outline(c, side); c.fill(); c.stroke();
    c.restore();
  }
  /* The shape of one road tile. l r t b: the edges of its middle; a0 a1 b0 b1: how far it reaches, up to a joined neighbour.
     open: the corners between two arms with ground showing. parts: what to paint, [a0, b0, a1, b1, along x, role] */
  function shape(has, x, y, E) {
    const w = has(x - 1, y), e = has(x + 1, y), n = has(x, y - 1), s = has(x, y + 1), l = x + E, r = x + 1 - E, t = y + E, b = y + 1 - E, a0 = w ? x : l, a1 = e ? x + 1 : r, b0 = n ? y : t, b1 = s ? y + 1 : b;
    const corners = [[w && n, -1, -1], [e && n, 1, -1], [w && s, -1, 1], [e && s, 1, 1]].filter(q => q[0]), open = corners.filter(q => !has(x + q[1], y + q[2])), parts = [];
    if (!open.length) parts.push([a0, b0, a1, b1, (w || e) && !(n && s), 'whole']);        // a straight piece, an end, or part of a wide road
    else {
      parts.push([l, t, r, b, w && e, 'middle']); if (w) parts.push([x, t, l, b, true, 'arm']); if (e) parts.push([r, t, x + 1, b, true, 'arm']); if (n) parts.push([l, y, r, t, false, 'arm']); if (s) parts.push([l, b, r, y + 1, false, 'arm']);
      for (const q of corners) if (!open.includes(q)) parts.push([q[1] < 0 ? x : r, q[2] < 0 ? y : b, q[1] < 0 ? l : x + 1, q[2] < 0 ? t : y + 1, true, 'corner']);
    }
    return { w, e, n, s, l, r, t, b, a0, a1, b0, b1, open, parts };
  }
  /* roads that only go part of the way are a low jetty, painted with the ground */
  function bridges(c, roads) {
    const high = Art.arches(roads), has = (x, y) => !!roads[x + ',' + y], R = DATA.RIVER, DROP = 11; c.lineJoin = c.lineCap = 'round';
    for (const pass of [0, 0.5, 1, 2]) for (const k in roads) {      // shadow, posts and edge, planks, rails
      const [x, y] = k.split(',').map(Number); if (!roads[k] || !wetRow(y)) continue;
      if (high.has(x)) { if (!pass) { c.fillStyle = 'rgba(24,34,42,.30)'; c.beginPath(); outline(c, [at(x + (high.has(x - 1) ? 0 : 0.10), y), at(x + (high.has(x + 1) ? 1 : 0.94), y), at(x + (high.has(x + 1) ? 1 : 0.94), y + 1), at(x + (high.has(x - 1) ? 0 : 0.10), y + 1)].map(p => [p[0] + 9, p[1] + 5])); c.fill(); } continue; }
      const q = shape(has, x, y, 0.08), up = q.n && y === R.y ? 0.30 : 0, down = q.s && y === R.y + R.h - 1 ? 0.30 : 0;   // where it meets a road, it rests on the bank
      const parts = q.parts.map(p => p.slice()); if (up) parts.push([q.l, y - up, q.r, y, false, 'bank']); if (down) parts.push([q.l, y + 1, q.r, y + 1 + down, false, 'bank']);
      if (pass === 0) { c.save(); c.beginPath(); outline(c, [at(-9, R.y), at(45, R.y), at(45, R.y + R.h - 0.12), at(-9, R.y + R.h - 0.12)]); c.clip();   // the shadow lies on the water only
        c.fillStyle = 'rgba(24,34,42,.34)'; for (const p of parts) { if (p[5] === 'bank') continue; c.beginPath(); outline(c, [at(p[0], p[1]), at(p[2], p[1]), at(p[2], p[3]), at(p[0], p[3])].map(o => [o[0] + 3, o[1] + DROP + 2])); c.fill(); } c.restore(); continue; }
      // a rail along every side with water beside it; the end of a jetty stays open. The last number says: this side faces us
      const lines = [], acrossOnly = (q.w || q.e) && !q.n && !q.s, downOnly = !q.w && !q.e;
      if (!q.n && !downOnly) lines.push([q.a0, q.t, q.a1, q.t, 0]); if (!q.s && !downOnly) lines.push([q.a0, q.b, q.a1, q.b, 1]);
      if (!q.w && !acrossOnly) lines.push([q.l, q.b0 - up, q.l, q.b1 + down, 0]); if (!q.e && !acrossOnly) lines.push([q.r, q.b0 - up, q.r, q.b1 + down, 1]);
      for (const o of q.open) { const a = o[1] < 0 ? q.l : q.r, b = o[2] < 0 ? q.t : q.b, a9 = o[1] < 0 ? x : x + 1, b9 = o[2] < 0 ? y - up : y + 1 + down; lines.push([a, b, a9, b, +(o[2] > 0)], [a, b, a, b9, +(o[1] > 0)]); }
      if (pass === 0.5) {
        const faces = lines.filter(p => p[4]); if (downOnly && !q.s) faces.push([q.l, q.b1, q.r, q.b1, 1]); if (acrossOnly && !q.e) faces.push([q.a1, q.t, q.a1, q.b, 1]);
        for (const p of faces) {
          const y0 = Math.max(y, Math.min(p[1], p[3])), y1 = Math.min(y + 1, Math.max(p[1], p[3])), A = at(p[0], p[1] === p[3] ? p[1] : y0), Z = at(p[2], p[1] === p[3] ? p[3] : y1);
          for (const u of Math.abs(Z[0] - A[0]) > 12 ? [0.12, 0.88] : []) {
            const f = [A[0] + (Z[0] - A[0]) * u, A[1] + (Z[1] - A[1]) * u]; for (const [col, lw] of [['rgba(28,20,16,.95)', 4.6], ['#6a4a36', 2.6]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(f[0], f[1]); c.lineTo(f[0], f[1] + DROP); c.stroke(); }
            c.strokeStyle = 'rgba(250,248,238,.7)'; c.lineWidth = 1; c.beginPath(); c.ellipse(f[0], f[1] + DROP, 4.8, 2, 0, 0, 7); c.stroke();
          }
          c.fillStyle = '#5e3f29'; c.strokeStyle = 'rgba(30,20,16,.92)'; c.lineWidth = 0.9; c.beginPath(); outline(c, [A, Z, [Z[0], Z[1] + 4], [A[0], A[1] + 4]]); c.fill(); c.stroke();
        }
        continue;
      }
      if (pass === 1) {
        c.strokeStyle = 'rgba(38,28,22,.70)'; c.lineWidth = 0.8;
        parts.forEach((p, z) => {
          const len = p[4] ? p[2] - p[0] : p[3] - p[1], m = Math.max(1, Math.round(len * 7));
          for (let i = 0; i < m; i++) { const u = i / m, v = (i + 1) / m, tone = Math.floor(hs(x * 7 + i + z * 11, y * 5) * 34); c.fillStyle = `rgb(${138 + tone},${103 + tone},${70 + Math.floor(tone * 0.7)})`; const o = p[4] ? [p[0] + len * u, p[1], p[0] + len * v, p[3]] : [p[0], p[1] + len * u, p[2], p[1] + len * v]; c.beginPath(); outline(c, [at(o[0], o[1]), at(o[2], o[1]), at(o[2], o[3]), at(o[0], o[3])]); c.fill(); c.stroke(); }
        });
        continue;
      }
      lines.sort((p, o) => p[0] + p[1] + p[2] + p[3] - o[0] - o[1] - o[2] - o[3]);
      for (const p of lines) for (const [col, lw] of [['rgba(30,20,16,.92)', 3.2], ['#a13f2c', 1.7]]) {
        const A = at(p[0], p[1]), Z = at(p[2], p[3]), long = Math.abs(p[2] - p[0]) + Math.abs(p[3] - p[1]); c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); for (const z of [9, 5]) { c.moveTo(A[0], A[1] - z); c.lineTo(Z[0], Z[1] - z); }
        for (const u of long > 0.4 ? [0, 0.5, 1] : [0]) { const o = [A[0] + (Z[0] - A[0]) * u, A[1] + (Z[1] - A[1]) * u]; c.moveTo(o[0], o[1]); c.lineTo(o[0], o[1] - 11); } c.stroke();
      }
    }
  }
  /* a small flat boat with a ferryman, moving along the river */
  Art.drawBoat = function (c, wx, wy, dir, t) {
    const P = (u, v, z) => [wx + (u - v) * 32, wy + (u + v) * 16 - z], L = 0.86, bob = Math.sin(t * 1.3) * 0.8; c.save(); c.translate(0, bob); c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = 'rgba(250,248,238,.55)'; c.lineWidth = 1; for (const v of [-0.26, 0.26]) { c.beginPath(); c.moveTo(...P(dir * 0.5, v, 0)); c.quadraticCurveTo(...P(-dir * 0.4, v * 1.5, 0), ...P(-dir * 1.35, v * 2.1, 0)); c.stroke(); }
    const hull = (z, w, l) => { const p = []; for (let i = 0; i <= 20; i++) { const u = -1 + i / 10; p.push(P(u * l, w * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6))), z + 3.5 * u * u)); } for (let i = 20; i >= 0; i--) { const u = -1 + i / 10; p.push(P(u * l, -w * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6))), z + 3.5 * u * u)); } c.beginPath(); outline(c, p); };
    c.fillStyle = 'rgba(24,34,42,.32)'; c.beginPath(); c.ellipse(wx + 4, wy + 3, 30, 11, 0.42, 0, 7); c.fill();
    c.strokeStyle = 'rgba(30,22,18,.92)'; c.lineWidth = 1.3; c.fillStyle = '#6d5138'; hull(0, 0.15, L * 0.94); c.fill(); c.stroke(); hull(3, 0.19, L); c.fill(); hull(7, 0.21, L); c.fillStyle = '#8b6a49'; c.fill(); c.stroke(); hull(7, 0.15, L * 0.86); c.fillStyle = '#4a3728'; c.fill(); c.lineWidth = 0.8; c.stroke();
    const b = P(dir * 0.30, 0, 7); c.fillStyle = '#b89a5e'; c.beginPath(); c.ellipse(b[0], b[1] - 3, 7, 5.4, 0, 0, 7); c.fill(); c.stroke();
    const m = P(-dir * 0.42, 0, 5); Art.drawPerson(c, m[0], m[1], 0, 1, dir); c.strokeStyle = 'rgba(40,30,22,.95)'; c.lineWidth = 1.3; const sw = Math.sin(t * 0.9) * 4; c.beginPath(); c.moveTo(m[0] + dir * 2 + sw * 0.3, m[1] - 25); c.lineTo(m[0] - dir * 11 + sw, m[1] + 9); c.stroke(); c.restore();
  };

  /* Stone and timber, tile by tile. Every arm is as wide as every other and reaches to the edge of its tile, so any two
     roads meet. A corner or a crossing is a middle piece with a short arm towards each neighbour. */
  function paved(c, roads) {
    const quad = (a, b, d, e) => { c.beginPath(); outline(c, [at(a, b), at(d, b), at(d, e), at(a, e)]); c.fill(); c.stroke(); };
    const flags = (a0, b0, a1, b1, nx, ny, seed) => {
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {                          // uneven courses of flags
        const off = nx > 1 ? (j % 2) * 0.12 : 0, u0 = a0 + (a1 - a0) * Math.max(0, i / nx - off), u1 = a0 + (a1 - a0) * (i === nx - 1 ? 1 : (i + 1) / nx - off), q = hs(seed * 3 + i, seed * 5 + j), tone = 158 + Math.floor(q * 42);
        c.fillStyle = `rgb(${tone},${tone - 4},${tone - 14})`; quad(u0 + 0.018, b0 + (b1 - b0) * j / ny + 0.018, u1 - 0.012 - q * 0.012, b0 + (b1 - b0) * (j + 1) / ny - 0.015);
      }
    };
    const planks = (a0, b0, a1, b1, alongX, n, seed) => {                                  // they lie across the way you walk
      for (let i = 0; i < n; i++) { const tone = Math.floor(hs(seed * 7 + i, seed) * 34); c.fillStyle = `rgb(${132 + tone},${96 + tone},${64 + Math.floor(tone * 0.7)})`; if (alongX) quad(a0 + (a1 - a0) * i / n + 0.004, b0, a0 + (a1 - a0) * (i + 1) / n - 0.004, b1); else quad(a0, b0 + (b1 - b0) * i / n + 0.004, a1, b0 + (b1 - b0) * (i + 1) / n - 0.004); }
    };
    c.lineJoin = 'round';
    for (const pass of [0, 1]) for (const k in roads) {
      const kind = roads[k]; if (kind !== 2 && kind !== 3) continue;
      const [x, y] = k.split(',').map(Number); if (wetRow(y)) continue; const q = shape((i, j) => !!roads[i + ',' + j], x, y, kind === 3 ? 0.10 : 0.13), seed = x * 37 + y;
      if (!pass) {                                                                          // timber is set into the ground: dark damp earth close round it, the same on every side
        if (kind !== 3) continue; for (const [lw, al] of [[9, 0.07], [5.5, 0.12], [2.6, 0.30]]) { c.strokeStyle = `rgba(52,42,28,${al})`; c.lineWidth = lw; c.beginPath(); for (const p of q.parts) outline(c, [at(p[0], p[1]), at(p[2], p[1]), at(p[2], p[3]), at(p[0], p[3])]); c.stroke(); } continue;
      }
      c.strokeStyle = 'rgba(40,34,30,.62)'; c.lineWidth = 0.8;
      q.parts.forEach((p, z) => {
        const arm = p[5] === 'arm', dot = p[5] === 'corner';
        if (kind === 2) flags(p[0], p[1], p[2], p[3], dot || (arm && p[4]) ? 1 : 3, dot || (arm && !p[4]) ? 1 : 3, seed + z);
        else planks(p[0], p[1], p[2], p[3], p[4], Math.max(1, Math.round((p[4] ? p[2] - p[0] : p[3] - p[1]) * 7)), seed + z);
      });
      if (kind === 3 && q.open.length) { c.strokeStyle = 'rgba(38,28,20,.8)'; c.lineWidth = 1.3; c.beginPath(); outline(c, [at(q.l, q.t), at(q.r, q.t), at(q.r, q.b), at(q.l, q.b)]); c.stroke(); }   // the frame the arms rest on
      if (kind === 3) for (let i = 0; i < 7; i++) {                                        // grass and a few pebbles lean over the edge
        const side = [!q.n && [0, q.t], !q.s && [0, q.b], !q.w && [1, q.l], !q.e && [1, q.r]].filter(Boolean); if (!side.length) break;
        const z = side[Math.floor(hs(seed + i, 61) * side.length)], u = 0.14 + 0.72 * hs(seed + i, 62), o = z[0] ? at(z[1], y + u) : at(x + u, z[1]);
        if (hs(seed + i, 63) < 0.25) { c.fillStyle = '#b3ab9b'; c.strokeStyle = 'rgba(40,34,30,.6)'; c.lineWidth = 0.6; c.beginPath(); c.ellipse(o[0], o[1], 2.6, 1.6, 0.2, 0, 7); c.fill(); c.stroke(); continue; }
        c.strokeStyle = `rgba(${66 + 30 * hs(i, seed)},84,48,.9)`; c.lineWidth = 0.8; c.beginPath(); for (let g = -1; g < 2; g++) { c.moveTo(o[0] + g * 1.2, o[1] + 1); c.lineTo(o[0] + g * 2.4, o[1] - 3.5 - 2 * hs(i, g + 5)); } c.stroke();
      }
    }
  }

  /* ---------- townspeople: a few strokes each, walking ---------- */
  const INK = 'rgba(24,20,18,.9)', ROBE = ['#59423f', '#6d655b', '#3c4654', '#7a4a3c', '#57544e'];
  /* wet: it rains, so most people open an umbrella */
  const BROLLY = ['#a9432f', '#4c6173', '', '#c08a3e', '#7f7460'];
  Art.drawPerson = function (c, wx, wy, phase, kind, dir, wet) {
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
    if (kind === 0 || (wet && BROLLY[kind])) {           // oiled-paper umbrella
      c.strokeStyle = INK; c.lineWidth = 0.4; c.beginPath(); c.moveTo(1.6, -10.5); c.lineTo(0.7, -21.6); c.stroke();
      c.fillStyle = BROLLY[kind]; c.beginPath(); c.moveTo(-6.6, -17.2); c.quadraticCurveTo(-3.6, -21.4, 0.6, -21.9); c.quadraticCurveTo(5.2, -21.2, 7.6, -17); c.quadraticCurveTo(0.6, -14.7, -6.6, -17.2); c.fill();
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

  /* ---------- the small red sign over a traveller's head: '!' asks, '…' waits ---------- */
  Art.drawMark = function (c, x, y, sign, t) {
    y += Math.sin((t || 0) * 3.2) * 1.8; c.save(); c.lineJoin = 'round';
    c.fillStyle = 'rgba(28,24,22,.22)'; c.beginPath(); c.ellipse(x + 1, y - 11, 10.6, 10.6, 0, 0, 7); c.fill();
    c.fillStyle = '#f7f1e3'; c.strokeStyle = '#1f1a16'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y - 13, 10, 0.5, 2.64); c.lineTo(x, y + 2); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.arc(x, y - 13, 10, 2.5, 0.64); c.fill(); c.stroke();
    c.fillStyle = '#a2321f';
    if (sign === '!') { c.beginPath(); c.moveTo(x - 1.9, y - 20.4); c.quadraticCurveTo(x, y - 21.6, x + 2.1, y - 20.2); c.lineTo(x + 0.8, y - 11.4); c.lineTo(x - 0.6, y - 11.4); c.closePath(); c.fill(); c.beginPath(); c.arc(x + 0.1, y - 7.8, 1.6, 0, 7); c.fill(); }
    else for (const k of [-4, 0, 4]) { c.beginPath(); c.arc(x + k, y - 13, 1.4, 0, 7); c.fill(); }
    c.restore();
  };

  /* ---------- the lantern festival ---------- */
  const SAG = 6, HIGH = 31, along = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] - 11 - HIGH + (b[1] - a[1]) * k + Math.sin(k * Math.PI) * SAG];
  /* a pole at the corner of road tile a, and a string of paper lanterns to the next tile b (or none) */
  Art.garland = function (c, a, b, k, seed, t) {
    c.save(); c.globalAlpha *= k; c.lineCap = 'round'; c.strokeStyle = 'rgba(52,40,32,.95)'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(a[0], a[1] - 10); c.lineTo(a[0], a[1] - 12 - HIGH); c.stroke();
    if (b) {
      c.lineWidth = 0.5; c.beginPath(); for (let i = 0; i <= 8; i++) c.lineTo(...along(a, b, i / 8)); c.stroke();
      for (let i = 0; i < 2; i++) { const p = along(a, b, 0.3 + i * 0.4), sw = Math.sin(t * 1.7 + seed + i * 2) * 0.5; c.fillStyle = (seed + i) % 2 ? '#c2452e' : '#f3dfae'; c.strokeStyle = 'rgba(40,26,20,.8)'; c.lineWidth = 0.4; c.beginPath(); c.ellipse(p[0] + sw, p[1] + 4.4, 2.7, 3.5, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#2a211c'; c.fillRect(p[0] + sw - 1.3, p[1] + 0.5, 2.6, 0.9); c.fillRect(p[0] + sw - 1.3, p[1] + 7.4, 2.6, 0.9); }
    }
    c.restore();
  };
  Art.garlandGlow = function (c, a, b, k) { for (let i = 0; i < 2; i++) { const p = along(a, b, 0.3 + i * 0.4); Art.glow(c, p[0], p[1] + 4, 12, 0.55 * k); } };
  /* paper lanterns let go into the sky; box is the part of the world on screen */
  Art.skyLanterns = function (c, x0, y0, x1, y1, t, k) {
    const n = 22; c.save();
    for (let i = 0; i < n; i++) {
      const life = 24 + hs(i, 3) * 14, q = (t / life + hs(i, 7)) % 1, s = (0.65 + hs(i, 11) * 0.7) * (x1 - x0 > 900 ? 1.25 : 1), x = x0 + (x1 - x0) * ((hs(i, Math.floor(t / life + hs(i, 7)) + 20) + q * 0.10) % 1) + Math.sin(t * 0.5 + i) * 6, y = y1 - (y1 - y0) * (0.12 + q * 0.95), a = k * clamp(q * 6, 0, 1) * clamp((1 - q) * 4, 0, 1);
      if (a <= 0.01) continue; Art.glow(c, x, y, 26 * s, 0.55 * a); c.globalAlpha = a; const g = c.createLinearGradient(0, y - 8 * s, 0, y + 8 * s); g.addColorStop(0, '#d98a3e'); g.addColorStop(1, '#ffe3a0'); c.fillStyle = g;
      c.beginPath(); c.moveTo(x - 4.6 * s, y - 7 * s); c.quadraticCurveTo(x, y - 9.6 * s, x + 4.6 * s, y - 7 * s); c.lineTo(x + 3.5 * s, y + 6 * s); c.quadraticCurveTo(x, y + 7.2 * s, x - 3.5 * s, y + 6 * s); c.closePath(); c.fill(); c.strokeStyle = 'rgba(90,40,20,.45)'; c.lineWidth = 0.6; c.stroke(); c.globalAlpha = 1;
    }
    c.restore();
  };

  /* ---------- the washed-out town of the opening: k = 0 all pale, 1 all painted ---------- */
  let veil = null;
  Art.veil = function (c, W, H, cx, cy, k) {
    const w = Math.max(1, Math.round(W / 3)), h = Math.max(1, Math.round(H / 3)); if (!veil) veil = canvas(w, h); if (veil.width !== w || veil.height !== h) { veil.width = w; veil.height = h; }
    const v = veil.getContext('2d'); v.globalCompositeOperation = 'source-over'; v.clearRect(0, 0, w, h); v.fillStyle = '#ebe6da'; v.fillRect(0, 0, w, h);
    if (k > 0) {
      const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) / 3 * 1.35, R = far * k; cx /= 3; cy /= 3;
      const spots = [[0, 0, 1]]; for (let i = 0; i < 11; i++) { const a = i * 0.571, q = 0.50 + hs(i, 91) * 0.32; spots.push([Math.cos(a) * R * q, Math.sin(a) * R * q * 0.8, 0.36 + hs(i, 57) * 0.26]); }
      const blobs = (r, soft, col) => { for (const s of spots) { const x = cx + s[0], y = cy + s[1], q = Math.max(1, s[2] * r), g = v.createRadialGradient(x, y, q * soft, x, y, q); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(1, `rgba(${col},0)`); v.fillStyle = g; v.beginPath(); v.arc(x, y, q, 0, 7); v.fill(); } };
      v.globalCompositeOperation = 'source-atop'; v.globalAlpha = 0.30; blobs(R * 1.06, 0.93, '58,50,42'); v.globalAlpha = 1; v.globalCompositeOperation = 'destination-out'; blobs(R, 0.86, '0,0,0');   // a stained rim, then clear paper inside it
    }
    c.save(); c.imageSmoothingEnabled = true; c.globalCompositeOperation = 'saturation'; c.drawImage(veil, 0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.56; c.drawImage(veil, 0, 0, W, H); c.restore();
  };
})();
