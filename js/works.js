/* Sumi no Machi: a building going up, or being made better. The finished picture is brushed in from the ground upward,
   behind bamboo poles, with a carpenter at the front. How far it has come follows the real timer, so nothing here is saved. */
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
  /* o: { x, y (of the first tile, in px), w, h (tiles), was: the picture standing there or null, will: the finished one,
     top: height of its roof above y, p: 0 to 1, s: seconds or null, id } */
  function draw(c, o) {
    const e = [[o.x - o.h * HW, o.y + (o.h - 1) * HH], [o.x + (o.w - o.h) * HW, o.y + (o.w + o.h - 1) * HH], [o.x + o.w * HW, o.y + (o.w - 1) * HH]], base = e[1][1], alpha = c.globalAlpha;
    const tall = base - o.top, k = clamp((o.p - 0.04) / 0.9, 0, 1), cut = base - tall * k, house = tall > (o.w + o.h) * HH + 14;
    if (o.was) put(c, o.was, o.x, o.y);                                                            // the new one is painted over the old
    else { c.globalAlpha = alpha * 0.20; put(c, o.will, o.x, o.y); c.globalAlpha = alpha; }        // a pale sketch of what it will be
    brushed(c, o.will, o.x, o.y, cut, o.id);
    if (house && o.p < 0.97) poles(c, e, clamp(Math.min((tall - (o.w + o.h) * HH) * 1.05, tall * k - (o.w + o.h) * HH * 0.55 + 30), 26, 96), o.id);
    /* the carpenter walks along the front, stops, and hammers */
    const s = o.s === null ? 1 : o.s + o.id * 1.7, turn = s / 5.2, leg = Math.floor(turn), u = turn - leg, spot = n => 0.15 + 0.7 * rnd(n, o.id), go = clamp(u / 0.28, 0, 1), f = spot(leg) + (spot(leg + 1) - spot(leg)) * go, busy = go >= 1 && o.s !== null;
    const px = e[0][0] + (e[2][0] - e[0][0]) * f, mid = (e[1][0] - e[0][0]) / (e[2][0] - e[0][0]), py = (f < mid ? e[0][1] + (e[1][1] - e[0][1]) * f / mid : e[1][1] + (e[2][1] - e[1][1]) * (f - mid) / (1 - mid)) + 5, dir = busy ? (f < mid ? 1 : -1) : spot(leg + 1) >= spot(leg) ? 1 : -1;
    SUMI.Art.drawPerson(c, px, py, busy || o.s === null ? 0 : s * 0.55, 1, dir);
    const hit = busy ? Math.pow(Math.abs(Math.sin(s * 5)), 0.6) : 0.4, a = -0.2 - 1.5 * hit, hx = px + dir * 2, hy = py - 11, tx = hx + dir * 8 * Math.cos(a), ty = hy + 8 * Math.sin(a);
    c.strokeStyle = 'rgba(60,44,32,.95)'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(hx, hy); c.lineTo(tx, ty); c.stroke(); c.lineWidth = 3; c.beginPath(); c.moveTo(tx - 1.6 * Math.sin(a) * dir, ty - 1.6 * Math.cos(a)); c.lineTo(tx + 1.6 * Math.sin(a) * dir, ty + 1.6 * Math.cos(a)); c.stroke();
    if (busy) { const b = (s * 5 / Math.PI) % 1; c.fillStyle = `rgba(150,118,76,${0.9 * (1 - b)})`; for (let i = 0; i < 4; i++) c.fillRect(px + dir * (9 + 9 * b * rnd(i, 3)) - 1, py - 9 - 12 * b * rnd(i, 4) + 16 * b * b, 2, 1.3); }
  }
  /* the moment it is finished: dust at the foot and a few drops of ink. u: 0 to 1 */
  function finish(c, x, y, w, h, u) {
    const wide = (w + h) * HW / 2, cy = y + (w + h - 2) * HH / 2, cx = x + (w - h) * HW / 2;
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, r = wide * (0.75 + 0.55 * u), z = 5 + 9 * rnd(i, 2) * (0.4 + u); c.fillStyle = `rgba(206,194,170,${0.7 * (1 - u)})`; c.beginPath(); c.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.5 - 6 * u, z, z * 0.6, 0, 0, TAU); c.fill(); }
    c.fillStyle = `rgba(34,28,26,${0.85 * (1 - u)})`; for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.1 + 0.8 * rnd(i, 5)), r = wide * (0.3 + 0.9 * u) * (0.7 + 0.5 * rnd(i, 6)); c.beginPath(); c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9 + 40 * u * u, 2.6 * (1 - 0.6 * u) * (0.6 + rnd(i, 7)), 0, TAU); c.fill(); }
  }
  SUMI.Works = { draw, finish };
})();
