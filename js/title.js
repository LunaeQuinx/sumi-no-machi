/* Sumi no Machi: the title screen. The town behind it is drawn by js/main.js; this file only owns the words and buttons. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';
  let root = null, E = null, art = null;

  /* ---------- the name, brushed stroke by stroke (the same brush as the link picture) ---------- */
const hs = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hs(i, j) * (1 - u) + hs(i + 1, j) * u) * (1 - v) + (hs(i, j + 1) * (1 - u) + hs(i + 1, j + 1) * u) * v; };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cr = (p0, p1, p2, p3, f, m) => .5 * (2 * p1[m] + (p2[m] - p0[m]) * f + (2 * p0[m] - 5 * p1[m] + 4 * p2[m] - p3[m]) * f * f + (3 * p1[m] - p0[m] - 3 * p2[m] + p3[m]) * f * f * f);

/* strokes: [points, width, weight at the start, weight at the end, how dry (0 wet .. 1 dry)] */
const KANJI = {
  sumi: [[[[22, 5], [24, 22], [28, 42]], 8, 1.1, .6, .1], [[[22, 9], [48, 6], [79, 3], [76, 22], [71, 41]], 8, .8, .8, .2], [[[30, 24], [70, 21]], 5, .8, .6, .2], [[[29, 39], [71, 36]], 5.5, .8, .7, .2], [[[51, 6], [50, 34], [49, 57]], 7.5, .9, .8, .1], [[[22, 49], [50, 47], [80, 43]], 5.5, 1, .8, .3], [[[3, 61], [48, 57], [97, 52]], 8.5, 1.2, 1, .7], [[[21, 65], [15, 71], [6, 77]], 8.5, .5, .6, .1], [[[36, 65], [40, 73]], 7, .3, 1.1, 0], [[[56, 64], [62, 72]], 7, .3, 1.1, 0], [[[76, 61], [84, 67], [94, 75]], 9.5, .3, 1.15, .1], [[[29, 83], [73, 79]], 6, 1, .7, .3], [[[52, 73], [51, 96]], 8, 1, .9, .1], [[[0, 98], [48, 95], [103, 90]], 11.5, 1.25, 1.1, .9]],
  no: [[[[56, 22], [50, 46], [36, 70], [21, 72], [14, 54], [27, 31], [54, 20], [80, 30], [88, 54], [75, 78], [47, 95]], 11.5, .55, .04, .55]],
  machi: [[[[7, 24], [10, 48], [13, 77]], 8, 1.15, .7, .1], [[[8, 27], [30, 24], [51, 21], [51, 48], [47, 77]], 8.5, .8, .9, .2], [[[30, 26], [30, 50], [30, 71]], 6, .8, .7, .1], [[[14, 50], [46, 47]], 5.5, .9, .7, .2], [[[13, 74], [47, 70]], 6.5, .9, .8, .2], [[[54, 25], [76, 21], [105, 14]], 10, 1.25, 1, .7], [[[80, 21], [81, 52], [81, 86], [74, 99], [55, 84]], 11.5, 1, .04, .35]]
};
const LATIN = {
  S: [54, [[[47, 17], [32, 7], [13, 18], [24, 36], [43, 49], [36, 67], [18, 72], [2, 58]], .8, .3]], u: [47, [[[5, 38], [6, 58], [16, 70], [29, 61], [34, 42]], 1, .6], [[[34, 37], [34, 60], [44, 69]], 1, .1]],
  m: [58, [[[5, 38], [8, 71]], 1.1, .8], [[[8, 52], [18, 38], [26, 46], [26, 71]], .5, .8], [[[26, 52], [37, 37], [46, 46], [46, 63], [56, 69]], .5, .1]], i: [20, [[[6, 38], [7, 61], [16, 69]], 1.1, .1], [[[7, 20], [11, 26]], .6, 1.1]],
  n: [43, [[[5, 38], [8, 71]], 1.1, .8], [[[8, 52], [20, 37], [30, 46], [30, 63], [40, 69]], .5, .1]], o: [42, [[[23, 38], [6, 48], [9, 68], [26, 70], [35, 52], [25, 37], [13, 42]], .9, .2]],
  M: [76, [[[3, 72], [10, 40], [15, 9]], .5, 1], [[[15, 9], [26, 36], [36, 58]], 1, .6], [[[36, 58], [47, 32], [59, 6]], .4, .9], [[[59, 6], [62, 40], [70, 71]], 1, .5]], a: [47, [[[33, 43], [19, 36], [5, 52], [9, 69], [23, 67], [33, 47]], .8, .5], [[[33, 38], [33, 60], [44, 69]], 1, .1]],
  c: [40, [[[33, 45], [20, 36], [5, 51], [10, 69], [24, 72], [38, 60]], 1, .1]], h: [43, [[[9, 3], [8, 38], [8, 71]], 1.1, .8], [[[8, 53], [20, 37], [30, 46], [30, 63], [40, 69]], .5, .1]], ' ': [24]
};
let n = 5;
function stroke(g, pts, wd, a0, a1, dry, col) {
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const L = Math.max(30, Math.round(len * 1.3)), P = []; for (let i = 0; i <= L; i++) { const t = i / L * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(t)), f = t - k, q = [pts[Math.max(0, k - 1)], pts[k], pts[k + 1], pts[Math.min(pts.length - 1, k + 2)]]; P.push([cr(...q, f, 0), cr(...q, f, 1)]); }
  n += 7; g.strokeStyle = col; g.lineCap = 'round'; const B = 46;
  for (let b = 0; b < B; b++) {
    const o = (b / (B - 1) - .5) * 2, rough = (hs(b, n + 1) - .5) * .10, runs = 1.02 - dry * (.25 + .55 * hs(b, n + 2)), lag = .035 * hs(b, n + 3) * (Math.abs(o) > .5 ? 1 : .3); let px = null;
    for (let i = 0; i <= L; i++) {
      const t = i / L, q = P[Math.min(L, i + 1)], r = P[Math.max(0, i - 1)], dx = q[0] - r[0], dy = q[1] - r[1], l = Math.hypot(dx, dy) || 1;
      // the brush lands with weight, lightens as it travels, then presses or lifts at the end
      const mid = .74 + .10 * vn(i * .05, n), w = wd * .5 * (t < .5 ? mid + (a0 - mid) * (1 - ss(0, .22, t)) : mid + (a1 - mid) * ss(.62, .97, t)), x = P[i][0] - dy / l * w * (o + rough), y = P[i][1] + dx / l * w * (o + rough);
      const inked = t >= lag && t <= 1 - lag && (t < runs || vn(i * .10, b * .55 + n) > .50 + .22 * ss(runs, 1.1, t)) && !(dry > .25 && vn(i * .045 + 9, b * .62 + n * 3) < .16 + .12 * dry);
      if (inked && px) { g.lineWidth = Math.max(.28, w * 2 / B * 1.9); g.beginPath(); g.moveTo(px[0], px[1]); g.lineTo(x, y); g.stroke(); } px = inked ? [x, y] : null;
    }
  }
}
const sheet = (w, h, p) => { const o = document.createElement('canvas'); o.width = w + p * 2; o.height = h + p * 2; const g = o.getContext('2d'); g.translate(p, p); return [o, g]; };
function kanji(s, gap, col) { const p = s * .15, [o, g] = sheet(s * 2.86 + gap * 2, s * 1.03, p); let x = 0; for (const [k, z, dy] of [['sumi', 1.03, 0], ['no', .80, .15], ['machi', 1.0, .01]]) { g.save(); g.translate(x, dy * s); g.scale(s * z / 100, s * z / 100); for (const q of KANJI[k]) stroke(g, q[0], q[1] * (k === "sumi" ? 1.14 : k === "no" ? 1.42 : 1.26), q[2], q[3], q[4], col); g.restore(); x += s * z + gap; } o.pad = p; return o; }
function latin(text, s, col) { const adv = [...text].reduce((a, k) => a + LATIN[k][0], 0), p = s * .2, [o, g] = sheet(adv * s / 100, s * .8, p); let x = 0; for (const k of text) { const L = LATIN[k]; g.save(); g.scale(s / 100, s / 100); g.translate(x, (hs(x, 3) - .5) * 3); for (const q of L.slice(1)) stroke(g, q[0], 11.5, q[1], q[2], .12, col); g.restore(); x += L[0]; } o.pad = p; return o; }

  function el(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }
  function button(cls, fn, ...kids) { const b = el('button', 'sm-b ' + cls, ...kids); b.type = 'button'; b.addEventListener('click', fn); return b; }

  /* the name written downward, as on a hanging scroll */
  function lettering() {
    if (art) return art;
    n = 5; const S = 190, gap = S * 0.1, pad = S * 0.16;
    const [v, g] = sheet(S * 1.12, S * 2.83 + gap * 2, pad); let y = 0;
    for (const [k, z, dx] of [['sumi', 1.03, 0.03], ['no', 0.80, 0.14], ['machi', 1.0, 0.03]]) {
      g.save(); g.translate(dx * S, y); g.scale(S * z / 100, S * z / 100);
      for (const q of KANJI[k]) stroke(g, q[0], q[1] * (k === 'sumi' ? 1.14 : k === 'no' ? 1.42 : 1.26), q[2], q[3], q[4], '#17120e');
      g.restore(); y += S * z + gap;
    }
    v.className = 'sm-tkanji';
    const l = latin('Sumi no Machi', 80, '#17120e'); l.className = 'sm-tlatin';
    return (art = [v, l]);
  }

  /* ---------- the painting behind the menu ---------- */
  const PAPER = '#efe6d2';
  function mulberry(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function ridge(g, W, H, base, high, colour, seed) {          // one range of hills, dense at the crest and lost in mist below
    const fill = g.createLinearGradient(0, base - high, 0, base + high * 0.9);
    fill.addColorStop(0, colour); fill.addColorStop(1, 'rgba(239,230,210,0)');
    g.fillStyle = fill; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, base - high * (0.15 + 0.85 * Math.pow(vn(x / (W * 0.19) + seed, seed * 3), 1.5)) - 6 * vn(x / 22, seed));
    g.lineTo(W, H); g.fill();
  }
  function peak(g, x, y, w, h) {                                // the far mountain, snow left as bare paper
    const side = (dir, f) => [x + dir * w / 2 * Math.pow(f, 1.25) + dir * w * 0.04, y + h * f];
    g.beginPath(); g.moveTo(x - w * 0.04, y);
    g.lineTo(x + w * 0.04, y); for (let i = 1; i <= 20; i++) g.lineTo(...side(1, i / 20)); for (let i = 20; i >= 1; i--) g.lineTo(...side(-1, i / 20)); g.closePath();
    const c = g.createLinearGradient(0, y, 0, y + h); c.addColorStop(0, 'rgba(54,70,96,.78)'); c.addColorStop(1, 'rgba(54,70,96,0)'); g.fillStyle = c; g.fill();
    g.save(); g.clip(); g.fillStyle = '#fbf7ec'; g.beginPath(); g.moveTo(x - w, y - 4); g.lineTo(x + w, y - 4);
    for (let i = 12; i >= 0; i--) g.lineTo(x - w * 0.2 + w * 0.4 * i / 12, y + h * (i % 2 ? 0.23 : 0.18) + 8 * vn(i, 4));
    g.closePath(); g.fill(); g.restore();
  }
  function mist(g, W, y, h) { const m = g.createLinearGradient(0, y - h, 0, y + h); m.addColorStop(0, 'rgba(239,230,210,0)'); m.addColorStop(0.5, 'rgba(239,230,210,.92)'); m.addColorStop(1, 'rgba(239,230,210,0)'); g.fillStyle = m; g.fillRect(0, y - h, W, h * 2); }
  function waves(g, W, H, top, r) {                             // seigaiha: the river that took the town
    for (let row = 0, y = top + r; y < H + r; row++, y += r * 0.5) {
      for (let x = (row % 2) * r; x < W + r; x += r * 2) {
        g.globalAlpha = Math.min(1, 0.25 + row * 0.22);
        for (let k = 4; k >= 1; k--) { g.beginPath(); g.arc(x, y, r * k / 4, Math.PI, 0); g.fillStyle = k % 2 ? PAPER : '#3d5a78'; g.fill(); }
      }
    }
    g.globalAlpha = 1;
  }
  function village(g, cx, base, k) {                            // the game's own painted buildings, standing on a hill
    g.save(); g.translate(cx, base); g.scale(1, 0.3);
    const hill = g.createRadialGradient(0, 0, 10, 0, 0, 280 * k); hill.addColorStop(0, 'rgba(92,96,68,.55)'); hill.addColorStop(0.65, 'rgba(92,96,68,.28)'); hill.addColorStop(1, 'rgba(92,96,68,0)');
    g.fillStyle = hill; g.beginPath(); g.arc(0, 0, 280 * k, 0, 7); g.fill(); g.restore();
    const set = [['pagoda', 3, 62, -92], ['pine', 3, -172, -52], ['machiya', 2, -96, -46], ['sakura', 3, 178, -44], ['teahouse', 2, 150, -18], ['hut', 2, -186, -2], ['torii', 2, -40, 4], ['machiya', 1, 62, 8], ['hut', 1, -112, 30], ['lantern', 2, 8, 34], ['pine', 2, 196, 30], ['sakura', 2, -214, 40]];
    for (const [type, lvl, x, y] of set) {
      const sp = SUMI.Art.sprite(type, lvl, 3), d = SUMI.DATA.BUILDINGS[type], mx = sp.ax + (d.w - d.h) * 16, my = sp.ay + (d.w + d.h - 2) * 8;
      g.drawImage(sp.canvas, cx + (x - mx) * k, base + (y - my) * k, sp.w * k, sp.h * k);
    }
  }
  function paint(cv) {
    const W = window.innerWidth, H = window.innerHeight, d = Math.min(2, window.devicePixelRatio || 1), tall = H > W, short = H <= 520;
    cv.width = Math.round(W * d); cv.height = Math.round(H * d);
    const g = cv.getContext('2d'), r = mulberry(7); g.scale(d, d); g.imageSmoothingQuality = 'high';
    g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
    const sx = W * (tall ? 0.22 : 0.60), sy = H * (tall ? 0.11 : 0.24), sr = Math.min(W, H) * (tall ? 0.17 : 0.15);
    g.fillStyle = '#b9402c'; g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.fill();
    const base = H * (tall ? 0.615 : short ? 0.72 : 0.68);
    peak(g, W * (tall ? 0.36 : 0.42), base - H * (tall ? 0.30 : 0.40), Math.max(W * 0.55, H * 0.8), H * (tall ? 0.32 : 0.42));
    ridge(g, W, H, base - H * 0.07, H * 0.13, 'rgba(70,84,104,.55)', 2);
    mist(g, W, base - H * 0.07, H * 0.06);
    ridge(g, W, H, base + H * 0.02, H * 0.11, 'rgba(48,52,56,.62)', 9);
    mist(g, W, base + H * 0.03, H * 0.07);
    village(g, W * (tall ? 0.5 : 0.56), base + H * 0.03, tall ? W / 620 : Math.min(W / 1150, H / 620) * 1.1);
    waves(g, W, H, H * (tall ? 0.68 : 0.82), Math.max(22, Math.min(W, H) * 0.055));
    for (let i = 0; i < W * H / 260; i++) {                     // washi: fibres and flecks
      const x = r() * W, y = r() * H, a = r() * 6.3, len = 2 + r() * 7;
      g.strokeStyle = r() < 0.5 ? 'rgba(120,96,60,.13)' : 'rgba(255,252,240,.35)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    const edge = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6); edge.addColorStop(0, 'rgba(90,66,36,0)'); edge.addColorStop(1, 'rgba(90,66,36,.28)'); g.fillStyle = edge; g.fillRect(0, 0, W, H);
  }
  /* cherry petals drifting across; stopped for anyone who asked for less motion */
  function petals(cv) {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = mulberry(3), list = Array.from({ length: 22 }, () => ({ x: r(), y: r(), s: 4 + r() * 5, v: 0.02 + r() * 0.035, a: r() * 6.3 }));
    let last = 0;
    const step = ts => {
      if (!cv.isConnected) return;
      requestAnimationFrame(step);
      const dt = Math.min(0.05, (ts - last) / 1000), W = window.innerWidth, H = window.innerHeight; last = ts;
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
      for (const p of list) {
        p.y += p.v * dt * 1.6; p.x += (p.v * 0.7 + Math.sin(ts / 900 + p.a) * 0.02) * dt; p.a += dt;
        if (p.y > 1.03) { p.y = -0.03; p.x = r(); }
        g.save(); g.translate((p.x % 1) * W, p.y * H); g.rotate(p.a); g.fillStyle = 'rgba(206,116,128,.8)'; g.beginPath(); g.ellipse(0, 0, p.s, p.s * 0.55 * (0.4 + Math.abs(Math.sin(p.a * 1.7))), 0, 0, 7); g.fill(); g.restore();
      }
    };
    requestAnimationFrame(step);
  }

  let repaint = null;
  function close() { if (!E) return; window.removeEventListener('resize', repaint); const e = E; E = null; root.classList.remove('sm-titled'); e.classList.add('sm-gone'); e.inert = true; setTimeout(() => e.remove(), 500); }

  /* o: { town: null for a first visit, else { name, level }, play(), fresh(), backup(), settings(), help() } */
  function show(r, o) {
    root = r; if (E) E.remove();
    const main = el('div', 'sm-tmenu'), links = el('div', 'sm-tlinks');
    const go = () => { close(); o.play(); };
    const slip = (k, fn, label) => { const b = button('sm-line sm-slip', fn, label); b.dataset.k = k; return b; };
    function menu() {
      const first = o.town
        ? button('sm-red sm-tbig', go, el('b', '', 'Continue'), el('span', '', (o.town.name ? o.town.name + ' · ' : '') + 'Level ' + o.town.level))
        : button('sm-red sm-tbig', go, el('b', '', 'Begin'), el('span', '', 'Paint a lost town back'));
      first.dataset.k = o.town ? '続' : '始';
      main.replaceChildren(first, ...(o.town ? [slip('新', ask, 'New town')] : []), slip('控', o.backup, 'Load backup'));
      return first;
    }
    function ask() {
      const keep = button('sm-line', () => menu().focus(), 'Keep my town');
      main.replaceChildren(el('p', 'sm-tsure', 'Start a new town? ' + (o.town.name || 'Your town') + ' will be erased. This cannot be undone.'),
        button('sm-red', () => { close(); o.fresh(); }, 'Yes, start again'), keep);
      keep.focus();
    }
    const support = el('a', 'sm-b sm-line', 'Support me'); support.href = 'https://buymeacoffee.com/lunaequinx'; support.target = '_blank'; support.rel = 'noopener noreferrer';
    links.append(button('sm-line', o.settings, 'Settings'), button('sm-line', o.help, 'How to play'), support);
    const h1 = el('h1', 'sm-tname', ...lettering()); h1.setAttribute('aria-label', 'Sumi no Machi');
    h1.append(el('span', 'sm-hanko', '灯'));
    const scene = el('canvas', 'sm-tscene'), fall = el('canvas', 'sm-tfall'); scene.setAttribute('aria-hidden', 'true'); fall.setAttribute('aria-hidden', 'true');
    window.removeEventListener('resize', repaint); repaint = () => paint(scene); window.addEventListener('resize', repaint); paint(scene);
    E = el('div', 'sm-title', scene, fall, h1, el('div', 'sm-tfoot', main, links));
    E.append(el('span', 'sm-ver', 'Version ' + SUMI.DATA.VERSION)); root.classList.add('sm-titled'); root.append(E); petals(fall); menu().focus({ preventScroll: true });
  }
  SUMI.Title = { show, close, get open() { return !!E; } };
})();
