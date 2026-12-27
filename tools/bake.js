/* Offline painter for the realistic ink sample.
   1. A shader ray-marches a real 3D model of each building (tiles, rafters, lattice, brackets) with sun, shadow and occlusion.
   2. inkPass() turns those buffers into sumi ink: absorbed washes, pooled edges, broken brush lines, paper fibre.
   Output: transparent sprites whose geometry matches the game's 64x32 tile projection. */
(function () {
  "use strict";
  const UNIT = 32 * Math.SQRT2;                       // px per tile side
  const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;
  const FRAG = window.INK_MODELS;

  let gl, prog, loc, ready = -1;
  function init(kind, lvl, v) {       // v: '' front left, r front right, s back of the first, t back of the second
    const want = kind + '.' + lvl + v; const flip = v === 'r' || v === 't', back = v === 's' || v === 't'; if (ready === want) return; ready = want;
    const cv = document.createElement('canvas'); gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, premultipliedAlpha: false });
    if (!gl) throw new Error('no webgl2');
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG.replace('precision highp float;', 'precision highp float;\n#define WHEEL ' + (0.05 + (v[0] === 'w' ? +v[1] : 0) * Math.PI / 18).toFixed(5) + '\n#define KIND ' + kind + '\n#define LVL ' + lvl + (flip ? '\n#define FLIP' : '') + (back ? '\n#define BACK' : '')))); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
    loc = n => gl.getUniformLocation(prog, n); cv.width = cv.height = 256; gl.viewport(0, 0, 256, 256);
  }
  /* box in world px around the model centre: left, top, right, bottom */
  function march(kind, seed, bx, S) {
    const W = Math.round((bx[2] - bx[0]) * S), H = Math.round((bx[3] - bx[1]) * S), out = [new Uint8Array(W * H * 4), new Uint8Array(W * H * 4)], T = 256, buf = new Uint8Array(T * T * 4);
    gl.uniform1f(loc('uPx'), 1 / (S * UNIT)); gl.uniform1f(loc('uSeed'), seed);
    for (let m = 0; m < 2; m++) for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) {
      gl.uniform1i(loc('uMode'), m); gl.uniform2f(loc('uOrg'), (bx[0] + x / S) / UNIT, (-bx[3] + y / S) / UNIT); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, T, T, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      for (let j = 0; j < T && y + j < H; j++) { const w = Math.min(T, W - x); out[m].set(buf.subarray(j * T * 4, j * T * 4 + w * 4), ((H - 1 - y - j) * W + x) * 4); }
    }
    return { W, H, a: out[0], b: out[1] };
  }

  /* ---------- noise shared by the ink ---------- */
  const hs = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hs(i, j) * (1 - u) + hs(i + 1, j) * u) * (1 - v) + (hs(i, j + 1) * (1 - u) + hs(i + 1, j + 1) * u) * v; };
  const fbm = (x, y) => vn(x, y) * 0.5 + vn(x * 2.1 + 9, y * 2.1) * 0.27 + vn(x * 4.3, y * 4.3 + 5) * 0.15 + vn(x * 8.9, y * 8.9) * 0.08;
  const cl = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function blur(src, W, H, r) {
    let a = src, b = new Float32Array(W * H);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x < W; x++) { if (x + r < W) s += a[y * W + x + r]; if (x - r - 1 >= 0) s -= a[y * W + x - r - 1]; if (x >= 0) b[y * W + x] = s / (2 * r + 1); } }
      const c = new Float32Array(W * H);
      for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y < H; y++) { if (y + r < H) s += b[(y + r) * W + x]; if (y - r - 1 >= 0) s -= b[(y - r - 1) * W + x]; if (y >= 0) c[y * W + x] = s / (2 * r + 1); } }
      a = c;
    }
    return a;
  }
  const TINT = { 1: [0.95, 0.97, 1.0], 2: [1, 0.985, 0.95], 3: [0.96, 0.88, 0.78], 4: [0.97, 0.89, 0.77], 5: [0.98, 0.975, 0.95], 6: [0.86, 0.46, 0.36], 7: [0.62, 0.71, 0.84], 8: [1, 0.93, 0.76], 10: [0.88, 0.94, 0.88], 11: [0.86, 0.91, 0.74], 12: [0.95, 0.9, 0.84], 9: [0.93, 0.93, 0.82], 13: [0.92, 0.46, 0.35], 14: [0.96, 0.86, 0.66], 15: [0.78, 0.60, 0.70], 16: [0.84, 0.90, 0.72], 17: [0.99, 0.91, 0.74], 18: [0.86, 0.93, 0.95], 20: [0.98, 0.62, 0.38], 21: [0.985, 0.945, 0.87], 22: [0.85, 0.93, 0.68], 23: [1, 0.985, 0.95], 24: [0.99, 0.88, 0.60], 25: [0.93, 0.95, 0.84] };

  const PLATE = id => id === 21 || id === 23 || id === 25;
  function inkPass(r, S, seed) {
    const { W, H, a, b } = r, N = W * H, ID = new Uint8Array(N), Z = new Float32Array(N), Q = new Float32Array(N), E = new Float32Array(N), sh = new Float32Array(N), solid = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const k = i * 4; ID[i] = Math.round(a[k + 1] / 255 * 32); solid[i] = ID[i] ? 1 : 0; Z[i] = ID[i] ? 4 + 10 * (b[k + 2] + b[k + 3] / 255) / 255 : 30;
      Q[i] = ID[i] ? cl((1 - Math.pow(a[k] / 255, 0.60) - 0.09) / 0.91, 0, 1) : 0; sh[i] = ID[i] ? 0 : a[k] / 255;
    }
    const w = Math.max(1, Math.round(S * 0.30));
    for (let y = w; y < H - w; y++) for (let x = w; x < W - w; x++) {
      const i = y * W + x; let e = 0;
      for (const j of [i - w, i + w, i - w * W, i + w * W]) {
        const dz = Math.abs(Z[i] - Z[j]), nd = Math.abs(b[i * 4] - b[j * 4]) + Math.abs(b[i * 4 + 1] - b[j * 4 + 1]);
        const s = (ID[i] > 0) !== (ID[j] > 0) ? 1 : dz > 0.11 ? 0.88 : dz > 0.035 ? 0.42 : ID[i] !== ID[j] && ID[i] ? 0.34 : nd > 95 && ID[i] !== 1 ? 0.26 : 0; if (s > e) e = s; if (e && (PLATE(ID[i]) && !ID[j] || PLATE(ID[j]) && !ID[i])) e = 0;
      }
      E[i] = ID[i] === 22 || ID[i] === 24 ? e * 0.4 : ID[i] === 16 ? e * 0.7 : e;
    }
    const soft = blur(Q, W, H, Math.round(S * 1.3)), cover = blur(solid, W, H, Math.round(S * 1.3)), Es = blur(E, W, H, 1), halo = blur(solid, W, H, Math.round(S * 0.9)), wide = blur(solid, W, H, Math.round(S * 2.6));
    const img = new ImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, u = x / S + seed * 91, v = y / S + seed * 37;
      // the hand wobbles: contour is read from a slightly displaced place, its weight swells and dries
      const wx = cl(Math.round(x + (vn(u * 0.16, v * 0.16) - 0.5) * S * 0.9), 0, W - 1), wy = cl(Math.round(y + (vn(u * 0.16 + 50, v * 0.16) - 0.5) * S * 0.9), 0, H - 1), j = wy * W + wx;
      const press = 0.45 + 0.95 * fbm(u * 0.085 + 3, v * 0.085), fibre = 0.55 * vn(u * 1.9 + v * 0.35, v * 0.42) + 0.45 * vn(u * 0.5, v * 2.4 - u * 0.4), tooth = vn(u * 2.7, v * 2.7);
      let ln = cl(Es[j] * press * 1.5, 0, 1); ln *= ss(0.12, 0.40, tooth * 0.55 + fibre * 0.45 + ln * 0.42);
      const id = ID[i]; let den, al, t = TINT[id] || [1, 1, 1];
      if (id) {
        const pool = cl(Q[i] - soft[i] / Math.max(0.2, cover[i]), -0.3, 0.3), wash = (fbm(u * 0.055, v * 0.055) - 0.5) * 0.55;
        let q = Q[i] * (1 + wash) + pool * 0.30; const st = q * 5, qt = (Math.floor(st) + ss(0.25, 0.75, st - Math.floor(st))) / 5; q = q * 0.62 + qt * 0.38;
        q = cl(q + (fibre - 0.5) * 0.12 * (0.35 + q) + (tooth - 0.5) * 0.10 * q, 0, 1); den = Math.pow(q, 1.42) * 2.15 + ln * 1.6; al = PLATE(id) ? ss(0.50, 0.86, wide[i] + (fbm(u * 0.22, v * 0.4) - 0.5) * 0.35) : 1;
      } else {
        const fall = sh[i] * (0.82 + 0.4 * (fbm(u * 0.09, v * 0.09) - 0.5)) + halo[i] * 0.16; const lo = ln * 0.95; den = 3; al = cl(Math.max(fall * (0.62 + 0.25 * fibre) * 0.72, lo), 0, 1); t = [1, 1, 1];
        const edge = Math.min(x, y, W - 1 - x, H - 1 - y) / S; al *= ss(0, 5, edge);
      }
      const k = i * 4, ab = [0.955, 1.0, 1.055], pap = [246, 240, 226], tw = id === 6 || id === 7 || id > 12 ? 1 : 0.85;
      for (let c = 0; c < 3; c++) d[k + c] = cl(pap[c] * Math.exp(-den * ab[c]) * (1 + (t[c] - 1) * tw) + 16 * (1 - Math.exp(-den)), 0, 255);
      d[k + 3] = al * 255;
    }
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.getContext('2d').putImageData(img, 0, 0); return cv;
  }

  /* ---------- pine: thousands of single needle strokes over a gnarled trunk ---------- */
  function pine(seed, S) {
    const W = 84, H = 116, cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S; const c = cv.getContext('2d'); c.scale(S, S); let n = seed * 1000; const r = () => hs(n++, seed * 7 + 3), j = k => (r() - 0.5) * 2 * k;
    c.lineCap = 'round'; const X = W / 2, Y = H - 17;
    { c.save(); c.translate(X + 7, Y); c.scale(1, 0.4); const g = c.createRadialGradient(0, 0, 1, 0, 0, 27); g.addColorStop(0, 'rgba(28,25,23,.38)'); g.addColorStop(0.5, 'rgba(28,25,23,.13)'); g.addColorStop(1, 'rgba(28,25,23,0)'); c.fillStyle = g; c.fillRect(-30, -30, 60, 60); c.restore(); }
    const flip = seed % 2 ? 1 : -1, tr = []; for (let i = 0; i <= 60; i++) { const t = i / 60; tr.push([X + flip * (Math.sin(t * 6.4 + 0.2) * 9.5 * (0.55 + 0.6 * t) * (1 - t * 0.35) - t * 5), Y - t * 66 + Math.sin(t * 9) * 1.5, 6.4 * Math.pow(1 - t, 0.8) + 0.8 + (t < 0.1 ? (0.1 - t) * 32 : 0)]); }
    const limb = (p, w0, w1) => { // bark: dark side, lit side, cracked plates
      for (let i = 0; i < p.length - 1; i++) { const t = i / p.length, w = w0 + (w1 - w0) * t; for (let k = 0; k < 7; k++) { const o = (k / 6 - 0.5) * w; c.strokeStyle = `rgba(${38 + r() * 22 | 0},${33 + r() * 18 | 0},${28 + r() * 14 | 0},${0.35 + 0.5 * (k / 6) + j(0.12)})`; c.lineWidth = w / 5 + r() * 0.3; c.beginPath(); c.moveTo(p[i][0] + o + j(0.2), p[i][1]); c.lineTo(p[i + 1][0] + o + j(0.2), p[i + 1][1]); c.stroke(); } }
    };
    c.fillStyle = '#d8cfbd'; c.beginPath(); tr.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0] - p[2] / 2, p[1])); tr.slice().reverse().forEach(p => c.lineTo(p[0] + p[2] / 2, p[1])); c.fill();
    for (let i = 0; i < tr.length - 1; i++) { const p = tr[i], q = tr[Math.min(tr.length - 1, i + 3)]; for (let k = 0; k < 10; k++) { if (r() < 0.45) continue; const f = k / 9 - 0.5, a = 0.10 + 0.72 * Math.pow(k / 9, 1.4) + j(0.16); c.strokeStyle = `rgba(34,29,25,${cl(a, 0.03, 0.95)})`; c.lineWidth = p[2] / 8 + r() * 0.25; c.beginPath(); c.moveTo(p[0] + f * p[2] + j(0.3), p[1] + j(0.3)); c.lineTo(q[0] + f * q[2] + j(0.3), q[1]); c.stroke(); } }
    for (let k = 0; k < 85; k++) { const p = tr[Math.floor(r() * 50)], f = j(0.42), l = 0.8 + r() * 1.7; c.strokeStyle = `rgba(20,17,15,${0.35 + r() * 0.5})`; c.lineWidth = 0.18 + r() * 0.35; c.beginPath(); c.moveTo(p[0] + f * p[2], p[1]); c.quadraticCurveTo(p[0] + f * p[2] + j(0.8), p[1] - l * 0.5, p[0] + f * p[2] + j(0.5), p[1] - l); c.stroke(); }
    const pads = []; for (const q of [[0.42, 1, 25, 14], [0.52, -1, 23, 13], [0.66, 1, 20, 12], [0.74, -1, 21, 12], [0.88, 1, 13, 11], [1, 0, 5, 14]]) { const p = tr[Math.round(q[0] * 60)], s = q[1] * flip, e = [p[0] + s * q[2] * 0.72, p[1] - 5 - j(2)]; const b = []; for (let i = 0; i <= 14; i++) { const t = i / 14; b.push([p[0] + (e[0] - p[0]) * t, p[1] + (e[1] - p[1]) * t + Math.sin(t * 6) * 1.3]); } limb(b, 2.5, 0.8); pads.push([e[0], e[1], q[3]]); }
    pads.sort((p, q) => q[1] - p[1]);
    for (const [px, py, R] of pads.reverse()) {
      const tufts = [], lobes = []; for (let k = 0; k < 6; k++) { const an = k * 1.05 + r(), q = k ? 0.35 + r() * 0.35 : 0; lobes.push([px + Math.cos(an) * q * R, py + Math.sin(an) * q * R * 0.34, R * (0.40 + r() * 0.22)]); } for (let k = 0; k < R * 11; k++) { const b = lobes[Math.floor(r() * 6)], an = r() * 6.283, q = Math.sqrt(r()); tufts.push([b[0] + Math.cos(an) * q * b[2], b[1] + Math.sin(an) * q * b[2] * 0.42 - 2.4 * (1 - q * q), q]); } tufts.sort((p, q) => p[1] - q[1]);
      for (const f of tufts) { // underside first in dense ink, the crown in pale strokes
        const low = ss(-0.34, 0.34, (f[1] - py) / R), len = 2.6 + r() * 1.9, m = 7 + r() * 5 | 0;
        for (let k = 0; k < m; k++) { const an = -1.5708 + (k / (m - 1) - 0.5) * 2.5 + j(0.16), dk = cl(0.30 + low * 0.5 + j(0.2), 0.12, 0.95), green = r() < 0.5; c.strokeStyle = green ? `rgba(38,44,34,${dk})` : `rgba(22,21,20,${dk})`; c.lineWidth = 0.16 + r() * 0.26; c.beginPath(); c.moveTo(f[0], f[1]); c.quadraticCurveTo(f[0] + Math.cos(an) * len * 0.5, f[1] + Math.sin(an) * len * 0.5, f[0] + Math.cos(an) * len, f[1] + Math.sin(an) * len * 0.8); c.stroke(); }
      }
      for (let k = 0; k < R * 5; k++) { const an = r() * 6.283, q = Math.sqrt(r()) * 0.9, x = px + Math.cos(an) * q * R, y = py - R * 0.13 + Math.sin(an) * q * R * 0.2; c.strokeStyle = `rgba(236,232,214,${0.10 + r() * 0.24})`; c.lineWidth = 0.22; c.beginPath(); c.moveTo(x, y); c.lineTo(x + j(2), y - 2 - r() * 1.4); c.stroke(); }
    }
    return { cv, ax: X, ay: Y, w: W, h: H };
  }

  /* cherry (hue 0) or maple (hue 1): a forked trunk under thousands of small dabs, dark ones first, sunlit ones last */
  function broad(seed, S, hue) {
    const W = 92, H = 112, cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S; const c = cv.getContext('2d'); c.scale(S, S); let n = seed * 1000 + 7; const r = () => hs(n++, seed * 11 + 5 + hue * 31), j = k => (r() - 0.5) * 2 * k;
    c.lineCap = 'round'; const X = W / 2, Y = H - 17, fl = seed % 2 ? 1 : -1;
    c.save(); c.translate(X + 6, Y); c.scale(1, 0.4); const g = c.createRadialGradient(0, 0, 1, 0, 0, 30); g.addColorStop(0, 'rgba(28,25,23,.34)'); g.addColorStop(0.55, 'rgba(28,25,23,.13)'); g.addColorStop(1, 'rgba(28,25,23,0)'); c.fillStyle = g; c.fillRect(-32, -32, 64, 64); c.restore();
    const lobes = [];
    const limb = (x, y, an, len, w, d) => { const p = [[x, y]]; let a = an; for (let i = 0; i < 9; i++) { a += j(0.16); x += Math.cos(a) * len / 9; y += Math.sin(a) * len / 9; p.push([x, y]); }
      for (let k = 0; k < 8; k++) { const o = k / 7 - 0.5; c.strokeStyle = `rgba(${44 + r() * 16 | 0},${37 + r() * 12 | 0},${33 + r() * 10 | 0},${cl(0.38 + 0.6 * (k / 7) + j(0.15), 0.2, 1)})`; for (let i = 0; i < 9; i++) { const ww = w * (1 - i / 9 * 0.5); c.lineWidth = ww / 4.5; c.beginPath(); c.moveTo(p[i][0] + o * ww + j(0.15), p[i][1]); c.lineTo(p[i + 1][0] + o * ww * 0.94 + j(0.15), p[i + 1][1]); c.stroke(); } }
      if (d) for (let k = 0; k < (d > 1 ? 3 : 2); k++) limb(p[7 + k % 3][0], p[7 + k % 3][1], an + (k - (d > 1 ? 1 : 0.5)) * 0.85 + j(0.22), len * 0.74, w * 0.54, d - 1); else lobes.push([x, y]); };
    limb(X, Y, -1.5708 - fl * 0.14, 24, 6.2, 2);
    for (let k = 0; k < 40; k++) { c.strokeStyle = 'rgba(22,18,16,.5)'; c.lineWidth = 0.3; const yy = Y - r() * 20, xx = X + j(2.4); c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + j(0.9), yy - 1.6); c.stroke(); }
    const cx = lobes.reduce((s, p) => s + p[0], 0) / lobes.length, cy = lobes.reduce((s, p) => s + p[1], 0) / lobes.length; for (let k = 0; k < 5; k++) lobes.push([cx + j(16), cy + j(8) + 3]);
    lobes.sort((a, b) => b[1] - a[1]); const D = [];
    for (const l of lobes) { const R = 9 + r() * 4; for (let k = 0; k < 250; k++) { const an = r() * 6.283, q = Math.sqrt(r()), x = l[0] + Math.cos(an) * q * R, y = l[1] + Math.sin(an) * q * R * 0.72; D.push([x, y, cl(0.5 - (y - l[1]) / R * 0.55 - (x - l[0]) / R * 0.22 + j(0.22), 0, 1)]); } }
    D.sort((a, b) => a[2] + b[1] * 0.004 - b[2] - a[1] * 0.004);
    for (const p of D) { if (r() < (PLUM ? 0.62 : 0.12)) continue; const v = p[2], q = hue ? [98 + v * 92, 38 + v * 46, 32 + v * 28] : PLUM ? [146 + v * 104, 44 + v * 128, 78 + v * 116] : [150 + v * 100, 112 + v * 118, 114 + v * 112]; c.fillStyle = `rgba(${q[0] | 0},${q[1] | 0},${q[2] | 0},${0.5 + r() * 0.4})`; const s = 0.5 + r() * 0.75; c.beginPath(); if (hue) { const a = r() * 6.283; for (let i = 0; i < 5; i++) { const b = a + i * 1.257; c.lineTo(p[0] + Math.cos(b) * s * 1.5, p[1] + Math.sin(b) * s * 1.3); c.lineTo(p[0] + Math.cos(b + 0.63) * s * 0.5, p[1] + Math.sin(b + 0.63) * s * 0.5); } c.closePath(); } else c.ellipse(p[0], p[1], s, s * 0.8, r() * 3, 0, 7); c.fill(); if (r() < 0.09) { c.fillStyle = hue ? 'rgba(60,22,18,.6)' : 'rgba(96,52,58,.55)'; c.fillRect(p[0], p[1], 0.4, 0.4); } }
    for (let k = 0; k < 90; k++) { const an = r() * 6.283, q = Math.sqrt(r()) * 27; c.fillStyle = hue ? `rgba(176,70,44,${0.3 + r() * 0.5})` : `rgba(224,178,178,${0.35 + r() * 0.5})`; c.beginPath(); c.ellipse(X + Math.cos(an) * q, Y + Math.sin(an) * q * 0.4, 0.6, 0.35, r() * 3, 0, 7); c.fill(); }
    return { cv, ax: X, ay: Y, w: W, h: H };
  }

  // type: [kind, footprint w, h, height in tiles at each level]
  const TYPES = { hut: [0, 1, 1, [1.05, 1.15, 1.36]], machiya: [1, 2, 2, [1.75, 1.95, 2.3]], rowhouse: [2, 2, 2, [1.2, 1.4, 1.7]], manor: [3, 3, 3, [1.6, 1.6, 2.1]], paddy: [4, 2, 2, [0.4, 0.8, 0.6]], woodyard: [5, 2, 2, [0.8, 1.35, 1.35]], teafield: [6, 2, 2, [0.4, 0.9, 1.1]], weaver: [7, 2, 2, [1.3, 1.4, 1.75]], noodle: [8, 1, 1, [1.05, 1.1, 1.5]], teahouse: [9, 2, 2, [1.45, 1.6, 2.0]], kimono: [10, 2, 2, [1.65, 2.2, 2.5]], market: [11, 3, 3, [1.1, 1.1, 1.9]], lantern: [12, 1, 1, [0.9, 1.3, 1.6]], well: [13, 1, 1, [0.95, 1.2, 1.2]], pond: [14, 2, 2, [0.4, 0.7, 0.8]], garden: [15, 2, 2, [0.65, 0.9, 0.9]], torii: [16, 2, 1, [1.65, 1.8, 1.8]], shrine: [17, 3, 3, [2.3, 2.3, 2.8]], pagoda: [18, 3, 3, [4.4, 4.8, 6.1]], bathhouse: [20, 2, 2, [1.95, 2.15, 2.55]], brewery: [21, 3, 3, [2.1, 2.3, 2.75]], theatre: [22, 3, 3, [2.45, 2.65, 3.0]], castle: [23, 3, 3, [2.75, 3.45, 4.15]], dock: [24, 3, 3, [1.2, 1.25]], fishpond: [25, 2, 2, [0.75, 0.8, 1.2]], sushi: [26, 2, 2, [1.5, 1.75, 2.1]], bamboo: [27, 1, 1, [1.9]], wisteria: [28, 2, 1, [1.4]], bridge: [29, 2, 2, [0.9]], fox: [30, 1, 1, [1.1]], koinobori: [31, 1, 1, [2.6]], harbour: [32, 3, 3, [1.35, 1.45]], square: [33, 3, 3, [2.4]], bigcastle: [34, 4, 4, [4.3, 5.0, 5.7]], kiln: [35, 2, 2, [1.35, 1.6, 1.85]], watermill: [36, 2, 2, [1.7, 1.8, 2.15]], onsen: [37, 3, 3, [1.95, 2.4, 2.95]], lampmaker: [38, 2, 2, [1.45, 1.6, 1.95]], samurai: [39, 3, 3, [1.65, 1.65, 2.15]], zen: [40, 3, 3, [0.8, 1.3]], drum: [41, 2, 2, [2.7, 3.15]], moon: [42, 3, 3, [1.15, 1.3]], villa: [43, 4, 4, [1.95, 1.95, 2.35]], liondog: [44, 1, 1, [1.25]], smith: [45, 2, 2, [1.65, 1.9, 2.25]], cedar: [46, 2, 2, [4.0]], bell: [47, 2, 2, [2.0, 2.15]], temple: [48, 4, 4, [2.75, 3.3, 3.3]], site: [19, 0, 0, [1.0, 1.25, 1.35, 1.75]] };
  // trees painted onto a finished sprite: [painter, seed, x, y, scale, hide what lies behind the front wall]
  const TREES = { 'samurai.1': [['pine', 3, 0.98, 0.72, 0.5]], 'samurai.2': [['pine', 3, 0.42, 0.30, 0.46]], 'samurai.3': [['pine', 3, 0.42, 0.30, 0.5]], 'zen.2': [['maple', 2, 0.95, -1.12, 0.62]], 'moon.1': [['maple', 1, -1.10, -1.02, 0.6]], 'moon.2': [['maple', 1, -1.10, -1.02, 0.72]], 'villa.1': [['pine', 3, -1.36, 0.62, 0.62]], 'villa.2': [['sakura', 3, -0.70, 1.62, 0.55]], 'villa.3': [['sakura', 3, -0.70, 1.62, 0.66], ['pine', 3, 1.70, -0.62, 0.55]], 'temple.1': [['pine', 3, -1.62, 1.10, 0.6]], 'temple.2': [['pine', 3, -1.62, 0.62, 0.6], ['sakura', 4, 1.66, 0.62, 0.52]], 'temple.3': [['pine', 3, -1.70, 0.56, 0.62], ['sakura', 4, 1.72, 0.50, 0.56]], 'onsen.2': [['maple', 2, 1.16, -0.30, 0.55]], 'onsen.3': [['maple', 2, 1.16, -0.30, 0.68]], 'garden.1': [['maple', 1, -0.52, -0.52, 0.5]], 'garden.2': [['maple', 1, -0.52, -0.52, 0.66]], 'garden.3': [['maple', 1, -0.52, -0.52, 0.82]], 'manor.2': [['pine', 3, -0.98, 0.82, 0.50, 1]], 'manor.3': [['sakura', 3, -0.98, 0.82, 0.56, 1]], 'shrine.2': [['sakura', 2, -1.18, 0.72, 0.5]], 'shrine.3': [['sakura', 2, -1.18, 0.62, 0.62]], 'pagoda.2': [['pine', 3, -1.24, 0.78, 0.44]], 'pagoda.3': [['pine', 3, -1.24, 0.78, 0.5], ['sakura', 4, 1.22, 1.0, 0.40]], 'teahouse.2': [['maple', 2, 0.80, 0.24, 0.42]], 'teahouse.3': [['maple', 2, 0.80, 0.24, 0.5]], 'castle.1': [['pine', 3, -1.18, 0.86, 0.46]], 'castle.2': [['pine', 3, -1.26, 0.34, 0.5]], 'castle.3': [['pine', 3, -1.26, 0.34, 0.54], ['sakura', 4, 1.22, 0.42, 0.46]] };
  let PLUM = false;                     // plum: fewer, deeper blossoms on dark crooked wood
  const paintTree = (k, seed, S) => { PLUM = k === 'plum'; return k === 'pine' ? pine(seed, S) : broad(seed, S, k === 'maple' ? 1 : 0); };
  function half(cv) { const o = document.createElement('canvas'); o.width = cv.width >> 1; o.height = cv.height >> 1; const c = o.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(cv, 0, 0, o.width, o.height); return o; }

  /* names look like "machiya.2" or "machiya.2.b"; (ax, ay) is measured to the centre of the NORTH tile, as the game expects */
  window.BAKE = function (names, S) {
    const res = {};
    for (const n of names) {
      const t0 = performance.now(), [type, l, v] = n.split('.'), lvl = +l; let o;
      if (type === 'pine' || type === 'sakura' || type === 'maple' || type === 'plum') { const k = (type === 'plum' ? [0.72, 0.92] : [0.6, 0.8, 1])[lvl - 1]; o = paintTree(type, v ? 2 : 1, S); o.w *= k; o.h *= k; o.ax *= k; o.ay *= k; }
      else {
        const q = TYPES[type], w = type === 'site' ? [1, 2, 2, 3][lvl - 1] : q[1], h = type === 'site' ? [1, 1, 2, 3][lvl - 1] : q[2], top = q[3][lvl - 1] * 39.2 + (w + h) * 4 + 8;
        const extra = TREES[type + '.' + lvl] ? 34 : 0, bx = [-(w + h) * 16 - 8, -Math.round(Math.max(top, extra ? 60 + (w + h) * 4 : 0)), (w + h) * 16 + 20, (w + h) * 8 + 8];
        const flip = v === 'r' || v === 't', back = v === 's' || v === 't'; init(q[0], lvl, flip || back ? v : ''); const m = march(q[0], v === 'b' ? 2 : 1, bx, S); const cv = inkPass(m, S, q[0] * 5 + lvl), c = cv.getContext('2d');
        for (const f of TREES[type + '.' + lvl] || []) { const e = flip ? [f[0], f[1], f[3], f[2], f[4], f[5]] : f.slice(); if (back) { e[2] = -e[2]; e[3] = -e[3]; e[5] = 0; } const tr = paintTree(e[0], e[1], S), X = (-bx[0] + (e[2] - e[3]) * 32) * S, Y = (-bx[1] + (e[2] + e[3]) * 16) * S, k = e[4]; c.save(); if (back && e[2] + e[3] < 0) c.globalCompositeOperation = 'destination-over'; if (e[5]) { const line = x => (-bx[1] + (1.45 * 32 + (x / S + bx[0])) * 0.5 + 1.45 * 16 - 0.52 * 39.2 - 1) * S; c.beginPath(); c.moveTo(0, 0); c.lineTo(cv.width, 0); c.lineTo(cv.width, line(cv.width)); c.lineTo(0, line(0)); c.clip(); } c.imageSmoothingQuality = 'high'; c.drawImage(tr.cv, X - tr.ax * k * S, Y - tr.ay * k * S, tr.w * k * S, tr.h * k * S); c.restore(); }
        if (v && v[0] === 'w') {                                   // only the wheel, cut out of the whole picture; it is laid over the still one
          const X = -54, Y = -56, w9 = 60, h9 = 84, k = document.createElement('canvas'); k.width = w9 * S; k.height = h9 * S; k.getContext('2d').drawImage(cv, -(X - bx[0]) * S, -(Y - bx[1]) * S); o = { cv: k, ax: -X - (w - h) * 16, ay: -Y - (w + h - 2) * 8, w: w9, h: h9 };
        } else o = { cv, ax: -bx[0] - (w - h) * 16, ay: -bx[1] - (w + h - 2) * 8, w: m.W / S, h: m.H / S };
      }
      const c = S >= 4 ? half(o.cv) : o.cv; res[n] = { src: c.toDataURL('image/webp', S >= 6 ? 0.9 : 0.85), ax: o.ax, ay: o.ay, w: o.w, h: o.h, ms: Math.round(performance.now() - t0) };
    }
    return res;
  };
})();