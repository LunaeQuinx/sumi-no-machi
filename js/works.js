/* Sumi no Machi: a building going up, or being made better. First the ground, then the timber frame, then walls and roof
   behind bamboo poles, with a small crew at the front. How far it has come follows the real timer, so nothing here is saved. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';
  const HW = 32, HH = 16, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const put = (c, sp, x, y) => c.drawImage(sp.canvas, x - sp.ax, y - sp.ay, sp.w, sp.h);

  /* only the part below the line at height `cut`, with a wet, uneven edge */
  function brushed(c, sp, x, y, cut, seed) {
    const l = x - sp.ax, r = l + sp.w, low = y - sp.ay + sp.h + 2; c.save(); c.beginPath(); c.moveTo(l, low); c.lineTo(l, cut);
    for (let i = 0; i <= 14; i++) c.lineTo(l + sp.w * i / 14, cut + (rnd(i, seed) - 0.5) * 9); c.lineTo(r, low); c.closePath(); c.clip(); put(c, sp, x, y); c.restore();
  }
  /* poles on the two sides that face us. e: the three front corners, left, near, right */
  function poles(c, e, tall, seed) {
    const line = (a, b, w) => { for (const [col, lw] of [['rgba(38,28,20,.9)', w + 1.3], ['#b89a62', w]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); } };
    c.lineCap = 'round';
    for (const [A, B] of [[e[0], e[1]], [e[1], e[2]]]) {
      const n = Math.max(1, Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) / 34)), at = (u, z) => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u - z];
      for (let z = 20; z <= tall - 4; z += 24) line(at(-0.03, z), at(1.03, z + 1), 1.2);
      for (let i = 0; i <= n; i++) line(at(i / n, 0), at(i / n, tall + 7 * rnd(i, seed)), 1.6);
      c.strokeStyle = 'rgba(84,52,30,.9)'; c.lineWidth = 1.5; c.beginPath();                    // rope where they cross
      for (let z = 20; z <= tall - 4; z += 24) for (let i = 0; i <= n; i++) { const p = at(i / n, z); c.moveTo(p[0] - 2, p[1] - 2); c.lineTo(p[0] + 2, p[1] + 2); } c.stroke();
    }
  }
  /* ---------- the crew. Each works by the same clock, but in their own time ---------- */
  const stick = (c, x0, y0, x1, y1, w, col) => { c.strokeStyle = col || 'rgba(60,44,32,.95)'; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  function board(c, x0, y0, x1, y1, w) { stick(c, x0, y0, x1, y1, w + 1.2, 'rgba(38,28,20,.92)'); stick(c, x0, y0, x1, y1, w, '#c49a63'); }
  function hammering(c, x, y, dir, s) {
    const hit = Math.pow(Math.abs(Math.sin(s * 5)), 0.6), a = -0.2 - 1.5 * hit, hx = x + dir * 2, hy = y - 11, tx = hx + dir * 8 * Math.cos(a), ty = hy + 8 * Math.sin(a), b = (s * 5 / Math.PI) % 1;
    SUMI.Art.drawPerson(c, x, y, 0, 1, dir); stick(c, hx, hy, tx, ty, 1.1); stick(c, tx - 1.6 * Math.sin(a) * dir, ty - 1.6 * Math.cos(a), tx + 1.6 * Math.sin(a) * dir, ty + 1.6 * Math.cos(a), 3);
    c.fillStyle = `rgba(150,118,76,${0.9 * (1 - b)})`; for (let i = 0; i < 4; i++) c.fillRect(x + dir * (9 + 9 * b * rnd(i, 3)) - 1, y - 9 - 12 * b * rnd(i, 4) + 16 * b * b, 2, 1.3);
  }
  function sawing(c, x, y, s) {
    const go = Math.sin(s * 6) * 3.2; SUMI.Art.drawPerson(c, x - 6, y - 4, 0, 4, 1);
    for (const q of [-7, 9]) { stick(c, x + q - 2.5, y + 2, x + q + 1, y - 6, 1.2); stick(c, x + q + 2.5, y + 2, x + q - 1, y - 6, 1.2); }
    board(c, x - 12, y - 7, x + 15, y - 6, 2.4); stick(c, x - 4 + go, y - 14, x + 4 + go, y - 4, 1.7, '#8f9698'); stick(c, x - 5 + go, y - 15.4, x - 3 + go, y - 12.6, 2.4);
    c.fillStyle = 'rgba(214,182,126,.9)'; for (let i = 0; i < 5; i++) { const b = (s * 1.6 + i / 5) % 1; c.fillRect(x + 3 + 3 * rnd(i, 2) + go * 0.3, y - 4 + 7 * b, 1.3, 1.3); } c.beginPath(); c.ellipse(x + 4, y + 3, 5, 1.7, 0, 0, TAU); c.fill();
  }
  function carrying(c, x, y, dir, s, loaded) { SUMI.Art.drawPerson(c, x, y, s * 0.6, 1, dir); if (loaded) board(c, x - 13, y - 13.6 + Math.sin(s * 9) * 0.4, x + 13, y - 14.6 - Math.sin(s * 9) * 0.4, 2); }

  /* The work goes in three parts: the ground is marked out and footed with stones, the timber frame is raised, and then walls and
     roof close it from below while the poles climb along. A field or a garden has no frame, only the first part and the last.
     o: { x, y (of the first tile, in px), w, h (tiles), was: the picture standing there or null, will: the finished one, top: height
     of its roof, soft: a decoration, so no frame, site: the timber frame, siteTop, p: 0 to 1, s: seconds or null, id } */
  function draw(c, o) {
    const at = (a, b) => [o.x + (a - b) * HW, o.y + (a + b - 1) * HH], e = [at(0, o.h), at(o.w, o.h), at(o.w, 0)], base = e[1][1], p = o.p, tall = base - o.top, house = !o.soft && tall > (o.w + o.h) * HH + 14, part = (a, b) => clamp((p - a) / (b - a), 0, 1);
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    if (!o.was) {
      const lay = part(0, 0.18), I = 0.10, q = [at(I, I), at(o.w - I, I), at(o.w - I, o.h - I), at(I, o.h - I)], outline = () => { c.beginPath(); q.forEach((k, i) => c[i ? 'lineTo' : 'moveTo'](k[0], k[1])); c.closePath(); };
      if (!o.shore) { outline(); c.fillStyle = 'rgba(128,102,70,.42)'; c.fill(); }                 // turned earth, unless it stands in the river
      if (!o.shore) c.fillStyle = 'rgba(82,62,42,.35)'; for (let i = 0; i < (o.shore ? 0 : 9 * o.w * o.h); i++) { const k = at(0.16 + (o.w - 0.32) * rnd(i, o.id), 0.16 + (o.h - 0.32) * rnd(i, o.id + 5)); c.beginPath(); c.ellipse(k[0], k[1], 2.6 * rnd(i, 7) + 0.8, 1, 0, 0, TAU); c.fill(); }
      if (house) { const n = o.w * 2, m = o.h * 2, all = (n + 1) * (m + 1); let k = 0; for (let b = 0; b <= m; b++) for (let a = 0; a <= n; a++) if (k++ < all * lay) { const z = at(0.2 + (o.w - 0.4) * a / n, 0.2 + (o.h - 0.4) * b / m); c.fillStyle = '#b5afa3'; c.strokeStyle = 'rgba(40,34,30,.8)'; c.lineWidth = 0.8; c.beginPath(); c.ellipse(z[0], z[1] - 1, 4.2, 2.6, 0, 0, TAU); c.fill(); c.stroke(); } }
      if (p < 0.34) { q.forEach(k => stick(c, k[0], k[1] + 1, k[0], k[1] - 9, 2)); c.strokeStyle = 'rgba(244,238,222,.95)'; c.lineWidth = 0.9; c.save(); c.translate(0, -7); outline(); c.stroke(); c.restore(); }   // stakes and a white cord
      if (house) { const up = part(0.16, 0.52); if (up) brushed(c, o.site, o.x, o.y, base - (base - o.siteTop) * up - 1, o.id); }
    } else put(c, o.was, o.x, o.y);                                                               // the new one closes over the old
    const k = o.was ? part(0.22, 0.95) : house ? part(0.50, 0.95) : part(0.22, 0.95);
    if (k) brushed(c, o.will, o.x, o.y, base - tall * k, o.id);
    if (house && p < 0.97 && (o.was || k)) poles(c, e, clamp(Math.min((tall - (o.w + o.h) * HH) * 1.05, o.was ? 10 + 90 * part(0, 0.22) : 1e3, tall * Math.max(k, o.was ? 0.3 : 0) - (o.w + o.h) * HH * 0.55 + 34), 22, 96), o.id);
    /* timber waiting at the left end; the stack goes down as the work goes up */
    const left = f => [e[0][0] + (e[1][0] - e[0][0]) * f, e[0][1] + (e[1][1] - e[0][1]) * f], n = Math.ceil((o.w * o.h > 1 ? 6 : 3) * (1 - p));
    for (let i = 0, row = 0, inRow = 0; i < n; i++) { const a = left(0.10), b = left(o.w * o.h > 1 ? 0.42 : 0.55), dx = -inRow * 3.6 - row * 1.8 + 1, dy = -row * 3.4 + 4 + inRow * 0.6; board(c, a[0] + dx, a[1] + dy, b[0] + dx, b[1] + dy, 3); if (++inRow >= 3 - row) { row++; inRow = 0; } }
    /* the crew keeps to the front: along the two near edges */
    const walk = f => { const mid = (e[1][0] - e[0][0]) / (e[2][0] - e[0][0]), y = f < mid ? e[0][1] + (e[1][1] - e[0][1]) * f / mid : e[1][1] + (e[2][1] - e[1][1]) * (f - mid) / (1 - mid); return [e[0][0] + (e[2][0] - e[0][0]) * f, y + (k || o.was ? 6 : -7), f < mid ? 1 : -1]; };
    const s = o.s === null ? 1 : o.s + o.id * 1.7, still = o.s === null, crew = o.w * o.h >= 9 ? 3 : o.w * o.h >= 3 ? 2 : 1;
    if (crew > 2) { const z = walk(0.80); sawing(c, z[0], z[1] + 4, still ? 0 : s); }
    if (crew > 1) { const u = s / 9 % 1, out = u < 0.5, v = out ? u * 2 : 2 - u * 2, z = walk(0.30 + 0.36 * v); carrying(c, z[0], z[1] + 3, out ? 1 : -1, still ? 0 : s, out); }
    { const leg = Math.floor(s / 5.2), u = s / 5.2 - leg, spot = m => 0.12 + (crew > 2 ? 0.5 : 0.76) * rnd(m, o.id), go = clamp(u / 0.28, 0, 1), z = walk(spot(leg) + (spot(leg + 1) - spot(leg)) * go); if (go < 1 && !still) SUMI.Art.drawPerson(c, z[0], z[1], s * 0.55, 1, spot(leg + 1) >= spot(leg) ? 1 : -1); else hammering(c, z[0], z[1], z[2], still ? 1 : s); }
    c.restore();
  }
  /* the moment it is finished: dust at the foot and a few drops of ink. u: 0 to 1 */
  function finish(c, x, y, w, h, u) {
    const wide = (w + h) * HW / 2, cy = y + (w + h - 2) * HH / 2, cx = x + (w - h) * HW / 2;
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, r = wide * (0.75 + 0.55 * u), z = 5 + 9 * rnd(i, 2) * (0.4 + u); c.fillStyle = `rgba(206,194,170,${0.7 * (1 - u)})`; c.beginPath(); c.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.5 - 6 * u, z, z * 0.6, 0, 0, TAU); c.fill(); }
    c.fillStyle = `rgba(34,28,26,${0.85 * (1 - u)})`; for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.1 + 0.8 * rnd(i, 5)), r = wide * (0.3 + 0.9 * u) * (0.7 + 0.5 * rnd(i, 6)); c.beginPath(); c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9 + 40 * u * u, 2.6 * (1 - 0.6 * u) * (0.6 + rnd(i, 7)), 0, TAU); c.fill(); }
  }
  SUMI.Works = { draw, finish };
})();
