/* Seamless earth textures. One texture covers 768 x 384 world px and repeats without a seam.
   Adds the names "ground.land" and "ground.road" to BAKE (always painted at 2x). */
(function () {
  'use strict';
  const PW = 768, PH = 384, base = window.BAKE;
  const hs = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const mod = (a, n) => ((a % n) + n) % n, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /* value noise on a lattice of n x m cells that wraps round */
  function vn(u, v, n, m, k) {
    const x = u * n, y = v * m, i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    const i0 = mod(i, n) + k * 977, i1 = mod(i + 1, n) + k * 977, j0 = mod(j, m), j1 = mod(j + 1, m);
    return (hs(i0, j0) * (1 - a) + hs(i1, j0) * a) * (1 - b) + (hs(i0, j1) * (1 - a) + hs(i1, j1) * a) * b;
  }
  const fbm = (u, v, n, m, k) => vn(u, v, n, m, k) * 0.5 + vn(u, v, n * 2, m * 2, k + 1) * 0.27 + vn(u, v, n * 4, m * 4, k + 2) * 0.15 + vn(u, v, n * 8, m * 8, k + 3) * 0.08;

  function paint(road) {
    const S = 2, W = PW * S, H = PH * S, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), im = c.createImageData(W, H), d = im.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H, g = fbm(u, v, 13, 13, road ? 20 : 1), fine = fbm(u, v, 170, 150, road ? 30 : 10), tooth = vn(u, v, 700, 350, 5);
      const moss = ss(0.42, 0.78, g), i = (y * W + x) * 4;
      const den = Math.max(0, road ? 0.05 + 0.10 * ss(0.5, 0.8, g) + 0.17 * ss(0.60, 0.82, fine) + (tooth - 0.5) * 0.05 : 0.11 + 0.23 * moss + 0.15 * (fine - 0.4) + (tooth - 0.5) * 0.05);
      d[i] = 247 * Math.exp(-den * (road ? 0.96 : 1.02)); d[i + 1] = 239 * Math.exp(-den * (road ? 1.02 : 0.94)); d[i + 2] = 221 * Math.exp(-den * (road ? 1.16 : 1.24)); d[i + 3] = 255;
    }
    c.putImageData(im, 0, 0); c.scale(S, S); c.lineCap = 'round'; let n = 1; const r = () => hs(n++, road ? 91 : 77);
    const wrap = (x, y, m, f) => { for (const ox of [0, x < m ? PW : x > PW - m ? -PW : 0]) for (const oy of [0, y < m ? PH : y > PH - m ? -PH : 0]) { c.save(); c.translate(x + ox, y + oy); f(); c.restore(); if (!oy && y >= m && y <= PH - m) break; } };
    for (let k = 0; k < (road ? 900 : 1500); k++) {
      const x = r() * PW, y = r() * PH, q = [r(), r(), r(), r()], s0 = n;
      if (road || q[0] < 0.10) {
        const s = 0.4 + q[1] * q[1] * (road ? 2.0 : 1.5);
        wrap(x, y, 6, () => { c.fillStyle = `rgba(228,221,205,${0.45 + q[2] * 0.4})`; c.beginPath(); c.ellipse(0, 0, s, s * 0.55, q[3], 0, 7); c.fill(); c.strokeStyle = `rgba(48,42,35,${0.22 + q[2] * 0.35})`; c.lineWidth = 0.28; c.beginPath(); c.ellipse(0, 0, s, s * 0.55, q[3], 0.1, 2.9); c.stroke(); });
      } else if (fbm(x / PW, y / PH, 13, 13, 1) > 0.50) {
        const m = 4 + q[1] * 7, h = 1.8 + q[2] * 3.4;
        wrap(x, y, 9, () => { n = s0; for (let i = 0; i < m; i++) { const lx = (r() - 0.5) * 5; c.strokeStyle = `rgba(${56 + r() * 26 | 0},${68 + r() * 26 | 0},44,${0.22 + r() * 0.42})`; c.lineWidth = 0.2 + r() * 0.35; c.beginPath(); c.moveTo(lx * 0.4, 0); c.quadraticCurveTo(lx * 0.6, -h * 0.6, lx, -h * (0.6 + r() * 0.5)); c.stroke(); } });
      }
    }
    return cv;
  }
  window.BAKE = function (names, S) {
    const res = {}, rest = names.filter(n => !n.startsWith('ground.'));
    for (const n of names) if (n.startsWith('ground.')) res[n] = { src: paint(n === 'ground.road').toDataURL('image/webp', 0.82), ax: 0, ay: 0, w: PW, h: PH, ms: 0 };
    return rest.length ? Object.assign(res, base(rest, S)) : res;
  };
})();
