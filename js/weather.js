/* Sumi no Machi: weather. Only pictures; when it comes and what it gives is decided in js/sim.js (g.sky) and js/data.js (WEATHER).
   Never harmful: nothing here breaks, floods or blocks anything. js/main.js calls ground() before the buildings, cap() for each
   building and air() after them. k is how strong it is, 0 to 1. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';
  const TAU = Math.PI * 2, rnd = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const many = (W, H, per, most) => Math.min(most, Math.round(W * H / per));
  let caps = new WeakMap(), puff = null;

  /* a soft pale cloud, painted once */
  function cloud() {
    if (puff) return puff; puff = document.createElement('canvas'); puff.width = 256; puff.height = 128; const c = puff.getContext('2d'); c.scale(1, 0.5);
    for (const [x, y, r] of [[128, 128, 120], [80, 140, 76], [176, 118, 80]]) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(244,243,236,.62)'); g.addColorStop(0.6, 'rgba(244,243,236,.24)'); g.addColorStop(1, 'rgba(244,243,236,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }
    return puff;
  }
  /* snow lies on whatever has open sky above it: the shape, minus the same shape a little lower */
  function cap(c, sp, x, y, k) {
    let o = caps.get(sp.canvas);
    if (!o) {
      const s = Math.min(1, 1.5 * sp.w / sp.canvas.width); o = document.createElement('canvas'); o.width = Math.ceil(sp.canvas.width * s); o.height = Math.ceil(sp.canvas.height * s);
      const q = o.getContext('2d'), low = 4.5 * o.height / sp.h; q.drawImage(sp.canvas, 0, 0, o.width, o.height); q.globalCompositeOperation = 'destination-out'; q.drawImage(sp.canvas, 0, low, o.width, o.height);
      q.globalCompositeOperation = 'destination-over'; q.globalAlpha = 0.30; q.drawImage(sp.canvas, 0, 0, o.width, o.height);
      q.globalAlpha = 1; q.globalCompositeOperation = 'source-in'; q.fillStyle = '#fbfbf8'; q.fillRect(0, 0, o.width, o.height); caps.set(sp.canvas, o);
    }
    const was = c.globalAlpha; c.globalAlpha = was * k; c.drawImage(o, x - sp.ax, y - sp.ay, sp.w, sp.h); c.globalAlpha = was;
  }

  /* in the town's own space. v: { iso, river: { y, h }, grid, mine(x, y), box: [x0, y0, x1, y1] } */
  function ground(c, kind, k, s, v) {
    if (kind === 'snow') { c.fillStyle = `rgba(250,251,250,${0.44 * k})`; c.fillRect(v.box[0], v.box[1], v.box[2] - v.box[0], v.box[3] - v.box[1]); }
    if (kind === 'rain' && s !== null) {                              // rings where the drops meet the river
      c.lineWidth = 0.9;
      for (let i = 0; i < 90; i++) {
        const life = 1.5 + rnd(i, 1), n = Math.floor(s / life + rnd(i, 2)), u = (s / life + rnd(i, 2)) % 1, x = rnd(i + n * 13, 3) * v.grid - 0.5, y = v.river.y - 0.2 + rnd(i + n * 7, 4) * (v.river.h - 0.6);
        if (!v.mine(Math.round(x), Math.round(y))) continue; const p = v.iso(x, y); if (p[0] < v.box[0] || p[0] > v.box[2] || p[1] < v.box[1] || p[1] > v.box[3]) continue;
        c.strokeStyle = `rgba(250,250,244,${0.75 * k * (1 - u)})`; c.beginPath(); c.ellipse(p[0], p[1], 1.5 + 9 * u, 0.8 + 4.5 * u, 0, 0, TAU); c.stroke();
      }
    }
  }
  /* still in the town's space, over the buildings: the mist that rises from the river */
  function river(c, kind, k, s, v) {
    if (kind !== 'mist') return; const im = cloud(), t = s === null ? 0 : s;
    for (let i = 0; i < 34; i++) {
      const x = (rnd(i, 1) * (v.grid + 6) + t * (0.05 + 0.07 * rnd(i, 2))) % (v.grid + 6) - 3, y = v.river.y - 1.5 + rnd(i, 3) * (v.river.h + 2.5), p = v.iso(x, y), w = 210 + 150 * rnd(i, 4), edge = Math.min(1, (x + 3) / 2, (v.grid + 3 - x) / 2);
      if (p[0] + w / 2 < v.box[0] || p[0] - w / 2 > v.box[2]) continue;
      c.globalAlpha = Math.max(0, k * edge * (0.55 + 0.25 * Math.sin(t * 0.2 + i))); c.drawImage(im, p[0] - w / 2, p[1] - w / 4 - 6, w, w / 2);
    }
    c.globalAlpha = 1;
  }
  /* on the screen itself. s: seconds, or null to hold still */
  function air(c, kind, k, s, W, H) {
    const tint = { rain: `rgba(146,162,180,${0.40 * k})`, snow: `rgba(214,224,234,${0.34 * k})`, mist: `rgba(226,230,226,${0.34 * k})` }[kind];
    if (tint) { c.globalCompositeOperation = 'multiply'; c.fillStyle = tint; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; }
    if (kind === 'mist') { c.fillStyle = `rgba(243,242,235,${0.16 * k})`; c.fillRect(0, 0, W, H); }
    if (s === null) return;
    if (kind === 'rain') {
      c.lineCap = 'round';
      for (const [near, col, lw, len, v, per] of [[0, '52,60,74', 0.9, 15, 430, 5200], [1, '36,42,54', 1.3, 26, 620, 9500]]) {
        c.strokeStyle = `rgba(${col},${(near ? 0.52 : 0.40) * k})`; c.lineWidth = lw; c.beginPath();
        for (let i = 0, n = many(W, H, per, 220); i < n; i++) { const go = v * (0.85 + 0.3 * rnd(i, 7 + near)), y = (rnd(i, 1 + near) * H + s * go) % (H + 60) - 30, x = ((rnd(i, 3 + near) * (W + 120) - s * go * 0.16) % (W + 120) + W + 120) % (W + 120) - 60; c.moveTo(x, y); c.lineTo(x - len * 0.16, y + len); }
        c.stroke();
      }
    } else if (kind === 'snow') {
      c.fillStyle = '#fdfdfb'; c.strokeStyle = 'rgba(120,130,142,.35)'; c.lineWidth = 0.5;
      for (let i = 0, n = many(W, H, 9000, 130); i < n; i++) { const r = 1.1 + 1.9 * rnd(i, 5), v = 16 + 11 * r, y = (rnd(i, 1) * H + s * v) % (H + 20) - 10, x = (rnd(i, 2) * W + Math.sin(s * 0.6 + i) * 18 + s * 5) % (W + 20) - 10; c.globalAlpha = k * (0.6 + 0.35 * rnd(i, 6)); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke(); }
    } else if (kind === 'wind') {
      const cols = ['#d9a0a0', '#b8683a', '#8a9a55', '#c98f45'], span = W + 160;
      c.lineCap = 'round';
      for (let i = 0; i < 6; i++) {                                    // long thin strokes of a dry brush, for the wind itself
        const life = 4.2 + 2 * rnd(i, 1), n = Math.floor(s / life + rnd(i, 2)), u = (s / life + rnd(i, 2)) % 1, y = H * (0.12 + 0.76 * rnd(i + n * 5, 3)), x = -180 + (W + 300) * u, L = 110 + 90 * rnd(i, 4);
        c.strokeStyle = `rgba(70,66,60,${0.26 * k * Math.sin(Math.PI * u)})`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - L, y); c.bezierCurveTo(x - L * 0.6, y - 9, x - L * 0.3, y + 8, x, y); c.bezierCurveTo(x + 16, y - 5, x + 18, y - 16, x + 6, y - 15); c.stroke();
      }
      for (let i = 0, n = many(W, H, 17000, 60); i < n; i++) {
        const v = 95 + 90 * rnd(i, 1), x = (rnd(i, 2) * span + s * v) % span - 80, y = (rnd(i, 3) * H + s * v * 0.18 + Math.sin(s * 1.7 + i) * 26) % (H + 40) - 20;
        c.globalAlpha = k * (0.55 + 0.4 * rnd(i, 4)); c.fillStyle = cols[i % 4]; c.beginPath(); c.ellipse(x, y, 4, 1.4 + 1.3 * Math.abs(Math.sin(s * 3 + i)), s * (1 + 2 * rnd(i, 5)) + i, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
  }
  SUMI.Weather = { ground, river, air, cap, melt() { caps = new WeakMap(); } };
})();
