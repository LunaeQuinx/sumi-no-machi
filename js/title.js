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

  function lettering() {                 // painted once, then reused
    if (!art) { n = 5; art = [kanji(190, 38, '#fbf3df'), latin('Sumi no Machi', 106, '#fbf3df')]; art[0].className = 'sm-tkanji'; art[1].className = 'sm-tlatin'; }
    return art;
  }

  function el(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }
  function button(cls, fn, ...kids) { const b = el('button', 'sm-b ' + cls, ...kids); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function close() { if (!E) return; const e = E; E = null; root.classList.remove('sm-titled'); e.classList.add('sm-gone'); e.inert = true; setTimeout(() => e.remove(), 500); }

  /* o: { town: null for a first visit, else { name, level }, play(), fresh(), backup(), settings(), help() } */
  function show(r, o) {
    root = r; if (E) E.remove();
    const main = el('div', 'sm-tmenu'), links = el('div', 'sm-tlinks');
    const go = () => { close(); o.play(); };
    function menu() {
      const first = o.town
        ? button('sm-red sm-tbig', go, el('b', '', 'Continue'), el('span', '', (o.town.name ? o.town.name + ' · ' : '') + 'Level ' + o.town.level))
        : button('sm-red sm-tbig', go, el('b', '', 'Begin'), el('span', '', 'Paint a lost town back'));
      main.replaceChildren(first, ...(o.town ? [button('sm-line', ask, 'New town')] : []), button('sm-line', o.backup, 'Load backup'));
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
    E = el('div', 'sm-title', h1, el('div', 'sm-tfoot', main, links));
    root.classList.add('sm-titled'); root.append(E); menu().focus({ preventScroll: true });
  }
  SUMI.Title = { show, close, get open() { return !!E; } };
})();
