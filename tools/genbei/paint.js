/* Turns the lit 3D figure into an ink painting: washes, pooled edges, broken contour, then hair and face lines by brush. */
(function () {
  'use strict';
  const BX = [-0.46, 0.44, 0.66, 1.90];                       // left, bottom, right, top in metres
  const hs = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hs(i, j) * (1 - u) + hs(i + 1, j) * u) * (1 - v) + (hs(i, j + 1) * (1 - u) + hs(i + 1, j + 1) * u) * v; };
  const fbm = (x, y) => vn(x, y) * 0.5 + vn(x * 2.1 + 9, y * 2.1) * 0.27 + vn(x * 4.3, y * 4.3 + 5) * 0.15 + vn(x * 8.9, y * 8.9) * 0.08;
  const cl = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function blur(src, W, H, r) {
    let a = src; const b = new Float32Array(W * H);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x < W; x++) { if (x + r < W) s += a[y * W + x + r]; if (x - r - 1 >= 0) s -= a[y * W + x - r - 1]; if (x >= 0) b[y * W + x] = s / (2 * r + 1); } }
      const c = new Float32Array(W * H);
      for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y < H; y++) { if (y + r < H) s += b[(y + r) * W + x]; if (y - r - 1 >= 0) s -= b[(y - r - 1) * W + x]; if (y >= 0) c[y * W + x] = s / (2 * r + 1); } }
      a = c;
    }
    return a;
  }
  function march(S) {
    const cv = document.createElement('canvas'), T = 256; cv.width = cv.height = T; const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, premultipliedAlpha: false });
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, window.GENBEI.replace('precision highp float;', 'precision highp float;\n#define POSE ' + (window.POSE || 0)))); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const al = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0); gl.viewport(0, 0, T, T);
    const U = n => gl.getUniformLocation(pr, n), W = Math.round((BX[2] - BX[0]) * S), H = Math.round((BX[3] - BX[1]) * S), out = [new Uint8Array(W * H * 4), new Uint8Array(W * H * 4)], buf = new Uint8Array(T * T * 4); gl.uniform1f(U('uPx'), 1 / S);
    for (let m = 0; m < 2; m++) for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) {
      gl.uniform1i(U('uMode'), m); gl.uniform2f(U('uOrg'), BX[0] + x / S, BX[1] + y / S); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, T, T, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      for (let j = 0; j < T && y + j < H; j++) { const w = Math.min(T, W - x); out[m].set(buf.subarray(j * T * 4, j * T * 4 + w * 4), ((H - 1 - y - j) * W + x) * 4); }
    }
    return { W, H, a: out[0], b: out[1] };
  }
  //           skin hood coat collar kimono obi beard pole paper caps eye lining cord
  const ALB = [0, 0.95, 0.36, 0.56, 0.17, 0.80, 0.34, 0.97, 0.46, 1.0, 0.13, 0.82, 0.07, 0.62, 0.97];
  const TINT = [0, [1.0, 0.89, 0.77], [0.66, 0.74, 0.90], [0.66, 0.77, 0.93], [0.80, 0.85, 0.95], [0.97, 0.96, 0.93], [0.86, 0.70, 0.60], [1, 0.99, 0.96], [0.93, 0.80, 0.64], [1, 0.90, 0.66], [1, 1, 1], [0.98, 0.96, 0.90], [0.9, 0.9, 1], [0.90, 0.36, 0.28], [1, 1, 0.98]];
  const LINE = [0, 0.62, 1, 1, 0.8, 0.8, 0.8, 0.10, 1, 0.55, 1, 0.5, 0.2, 0.8, 0.8];

  window.PAINT = function (S) {
    const POSE = window.POSE || 0, TILT = POSE === 2 ? 0.105 : 0.045;
    const r = march(S), { W, H, a, b } = r, N = W * H, M = S / 1000, ID = new Uint8Array(N), Z = new Float32Array(N), Q = new Float32Array(N), E = new Float32Array(N), solid = new Float32Array(N), warm = new Float32Array(N), LIT = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const k = i * 4, id = ID[i] = Math.round(a[k + 2] / 255 * 16); solid[i] = id ? 1 : 0; Z[i] = id ? 2 * (b[k + 2] + b[k + 3] / 255) / 255 : 9; if (!id) continue;
      const cool = id === 1 ? 0.12 + 0.95 * a[k] / 255 : a[k] / 255, lw = a[k + 1] / 255; warm[i] = lw; LIT[i] = cl(cool * 0.86 + lw * 0.62, 0, 1);
      const v = cl(ALB[id] * (id === 2 || id === 3 ? 1.05 + 0.50 * ss(0.30, 0.75, fbm(((i % W) + ((i / W) | 0) * 0.35) / M / 4 * 0.060 + 20, ((i / W) | 0) / M / 4 * 0.012)) : 1) * (0.07 + 1.30 * Math.pow(LIT[i], 1.25)), 0, 1); Q[i] = cl(1 - Math.pow(v, 0.62), 0, 1);
    }
    const w = Math.max(1, Math.round(M * 1.15));
    for (let y = w; y < H - w; y++) for (let x = w; x < W - w; x++) {
      const i = y * W + x; let e = 0;
      for (const j of [i - w, i + w, i - w * W, i + w * W]) {
        const same = ID[i] === ID[j], dz = Math.abs(Z[i] - Z[j]), nd = Math.abs(b[i * 4] - b[j * 4]) + Math.abs(b[i * 4 + 1] - b[j * 4 + 1]);
        const s = (ID[i] > 0) !== (ID[j] > 0) ? 1 : dz > 0.030 ? 0.95 : dz > 0.010 ? 0.55 : !same ? 0.42 : nd > 78 ? 0.30 : 0; if (s > e) e = s;
      }
      E[i] = e * (ID[i] ? LINE[ID[i]] : 1);
    }
    const R1 = Math.max(1, Math.round(M * 7)), soft = blur(Q, W, H, R1), cover = blur(solid, W, H, R1), Es = blur(E, W, H, Math.max(1, Math.round(M * 0.8))), Ew = blur(E, W, H, Math.max(1, Math.round(M * 2.6)));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), img = c.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, u = x / M / 4, v = y / M / 4;                     // u, v: brush units of 4 mm
      const wx = cl(Math.round(x + (vn(u * 0.10, v * 0.10) - 0.5) * M * 6), 0, W - 1), wy = cl(Math.round(y + (vn(u * 0.10 + 50, v * 0.10) - 0.5) * M * 6), 0, H - 1);
      const face = ID[i] === 1 || ID[i] === 11 || ID[i] === 7, j = face ? i : wy * W + wx;
      const press = 1.9 * ss(0.26, 0.80, fbm(u * 0.050 + 3, v * 0.050)) + 0.12, fibre = 0.55 * vn(u * 1.9 + v * 0.35, v * 0.42) + 0.45 * vn(u * 0.5, v * 2.4 - u * 0.4), tooth = vn(u * 2.7, v * 2.7);
      let ln = cl(Es[j] * press * 1.5 + Ew[j] * ss(0.75, 1.15, press) * 1.2, 0, 1); ln *= ss(0.12, 0.42, tooth * 0.55 + fibre * 0.45 + ln * 0.42);
      const id = ID[i]; let den, al, t = [1, 1, 1], wm = 0;
      // the painting dissolves at the bottom, as if the brush ran dry
      const yy = y / H, frag = fbm(u * 0.09, v * 0.030), low = ss(0.80, 1.0, yy + (frag - 0.5) * 0.30 + Math.abs(x / W - 0.44) * 0.10);
      if (id) {
        t = TINT[id]; const pool = cl(Q[i] - soft[i] / Math.max(0.2, cover[i]), -0.3, 0.3), cloth = id === 2 || id === 3 || id === 5;
        let q = Q[i] * (1 + (fbm(u * 0.045, v * 0.045) - 0.5) * (cloth ? 0.55 : 0.22)) + pool * (face ? 0.18 : 0.42); const st = q * 6, qt = (Math.floor(st) + ss(0.22, 0.78, st - Math.floor(st))) / 6; q = q * 0.60 + qt * 0.40;
        q = cl(q + (fibre - 0.5) * (face ? 0.05 : 0.15) * (0.3 + q) + (tooth - 0.5) * 0.10 * q, 0, 1); den = Math.pow(q, 1.30) * 2.35 + ln * (face ? 1.1 : 1.7); wm = warm[i]; al = 1 - low;
      } else { den = 2.4; al = ln * 0.92 * (1 - low); }
      const k = i * 4, ab = [0.955, 1, 1.055], pap = [247, 241, 227], gl = wm * (0.35 + 0.65 * Math.exp(-den));
      const lamp = [1.03, 0.90, 0.66]; let gl2 = 0; if (id === 9) { const lx = (x - (0.455 - BX[0]) * S) / (92 * M), ly = (y - (BX[3] - 1.475) * S) / (118 * M), lr = Math.min(1, Math.hypot(lx, ly * 0.92)); den = 0.02 + Math.pow(lr, 3.2) * 0.62 + (fbm(u * 0.10, v * 0.10) - 0.5) * 0.10 + ln * 0.5; lamp[1] = 0.97 - lr * lr * 0.17; lamp[2] = 0.74 - lr * lr * 0.34; gl2 = 1; }
      for (let q = 0; q < 3; q++) { let p = pap[q] * Math.exp(-den * ab[q]) * t[q] + 17 * (1 - Math.exp(-den)) * (q === 2 ? 1.25 : 1); p *= 1 + (lamp[q] - 1) * cl(gl2 || gl * 1.15, 0, 1); d[k + q] = cl(p, 0, 255); }
      d[k + 3] = al * 255;
    }
    c.putImageData(img, 0, 0);

    /* ---------- brush work, placed by projecting points of the model ---------- */
    const rot = (p, q, an) => { const co = Math.cos(an), si = Math.sin(an); return [co * p + si * q, -si * p + co * q]; };      // inverse of the shader's rot
    const X = x => (x - BX[0]) * S, Y = y => (BX[3] - y) * S;
    const fromHead = (x, y, z) => { [x, y] = rot(x * 1.17, y * 1.17, -TILT); [y, z] = rot(y, z * 1.17, -0.10); [x, z] = rot(x, z, 0.06); y += 1.480; z += 0.125; [x, z] = rot(x, z, 0.20); return [X(x), Y(y)]; };
    let n = 1; const rnd = () => hs(n++, 77), jit = k => (rnd() - 0.5) * 2 * k, at = (x, y) => { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x; };
    c.lineCap = 'round'; c.lineJoin = 'round';
    /* one tapered stroke through points, width w at its thickest */
    function stroke(pts, wd, col, al, head = 0.25, tail = 0.05) {
      const L = 26, P = []; for (let i = 0; i <= L; i++) { const t = i / L * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(t)), f = t - k, p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)], g = m => 0.5 * (2 * p1[m] + (p2[m] - p0[m]) * f + (2 * p0[m] - 5 * p1[m] + 4 * p2[m] - p3[m]) * f * f + (3 * p1[m] - p0[m] - 3 * p2[m] + p3[m]) * f * f * f); P.push([g(0), g(1)]); }
      const A = [], B = []; for (let i = 0; i <= L; i++) { const t = i / L, q = P[Math.min(L, i + 1)], o = P[Math.max(0, i - 1)], dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1, ww = wd * M * 0.5 * (t < 0.3 ? head + (1 - head) * ss(0, 0.3, t) : tail + (1 - tail) * (1 - ss(0.3, 1, t))) * (0.85 + 0.3 * vn(i * 0.5, n)); A.push([P[i][0] - dy / l * ww, P[i][1] + dx / l * ww]); B.push([P[i][0] + dy / l * ww, P[i][1] - dx / l * ww]); }
      n++; c.fillStyle = `rgba(${col},${al})`; c.beginPath(); A.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1])); B.reverse().forEach(p => c.lineTo(p[0], p[1])); c.closePath(); c.fill();
    }
    const INK = '30,26,24', hp = pts => pts.map(p => fromHead(...p));
    if (!window.NOBRUSH) {
      // face: lids, crow's feet, brow and cheek lines
      for (const s of [-1, 1]) {
        const f = (x, y, z) => [s * x, y, z + 0.004];
        if (POSE === 2) { stroke(hp([f(0.0145, 0.0030, 0.089), f(0.0235, 0.0125, 0.0925), f(0.0345, 0.0130, 0.0915), f(0.0480, 0.0005, 0.078)]), 3.2, INK, 0.95, 0.4, 0.12); stroke(hp([f(0.019, -0.0060, 0.0915), f(0.031, -0.0025, 0.0925), f(0.045, -0.0070, 0.081)]), 1.0, INK, 0.40); } else {
        stroke(hp([f(0.0160, 0.0070, 0.087), f(0.024, 0.0162, 0.0895), f(0.035, 0.0170, 0.087), f(0.0475, 0.0045, 0.074)]), 2.5, INK, 0.92, 0.35, 0.10);
        stroke(hp([f(0.019, 0.0050, 0.087), f(0.031, 0.0068, 0.0875), f(0.044, 0.0030, 0.078)]), 0.9, INK, 0.50);
        stroke(hp([f(0.018, 0.0165, 0.088), f(0.030, 0.0225, 0.090), f(0.045, 0.0150, 0.076)]), 0.9, INK, 0.42);
        stroke(hp([f(0.018, -0.0050, 0.089), f(0.030, -0.0100, 0.089), f(0.043, -0.0060, 0.080)]), 1.0, INK, 0.34);
        }
        for (let k = 0; k < 4; k++) stroke(hp([f(0.048, 0.007 - k * 0.0025, 0.072), f(0.055, 0.0095 - k * 0.0065, 0.064), f(0.0605, 0.013 - k * 0.0100, 0.055)]), 0.95, INK, 0.44 - k * 0.05);
        stroke(hp([f(0.0165, -0.0265, 0.101), f(0.026, -0.0390, 0.096), f(0.036, -0.0560, 0.088)]), 1.6, INK, 0.50);
        stroke(hp([f(0.0180, -0.0225, 0.098), f(0.0205, -0.0285, 0.097), f(0.0165, -0.0335, 0.099)]), 1.4, INK, 0.62);
        stroke(hp([f(0.004, -0.0350, 0.113), f(0.0085, -0.0330, 0.112), f(0.0125, -0.0350, 0.107)]), 2.1, INK, 0.72);
        stroke(hp([f(0.047, -0.018, 0.076), f(0.051, -0.032, 0.070), f(0.048, -0.046, 0.068)]), 1.2, INK, 0.26);
      }
      stroke(hp([[0.006, 0.030, 0.096], [0.0075, 0.012, 0.100], [0.010, -0.010, 0.107]]), 1.1, INK, 0.36);
      stroke(hp([[-0.005, 0.0345, 0.096], [-0.0035, 0.044, 0.095], [-0.005, 0.052, 0.092]]), 1.3, INK, 0.45); stroke(hp([[0.005, 0.0345, 0.096], [0.0045, 0.043, 0.095], [0.006, 0.050, 0.092]]), 1.2, INK, 0.40);
      for (let k = 0; k < 3; k++) stroke(hp([[-0.040 + k * 0.004, 0.0545 + k * 0.0105, 0.076], [-0.016, 0.0590 + k * 0.0105, 0.088], [0.012, 0.0570 + k * 0.0108, 0.089], [0.041 - k * 0.005, 0.0550 + k * 0.0102, 0.075]]), 1.2, INK, 0.42 - k * 0.07);
      // pupils, looking at the player, with one spark from the lantern
      if (POSE !== 2) for (const s of [-1, 1]) { const p = fromHead(s * 0.0305 + 0.0014, 0.0115, 0.090); c.fillStyle = 'rgba(22,18,17,.95)'; c.beginPath(); c.ellipse(p[0], p[1], 3.3 * M, 2.9 * M, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,240,205,.95)'; c.beginPath(); c.arc(p[0] + 1.3 * M, p[1] - 0.8 * M, 0.75 * M, 0, 7); c.fill(); stroke(hp([[s * 0.0160, 0.0070, 0.091], [s * 0.030, 0.0182, 0.0935], [s * 0.0465, 0.0050, 0.079]]), 2.4, INK, 0.95, 0.4, 0.1); }

      // hair: every strand takes its tone from the light on the form beneath it
      const hair = (x, y, dir, len, wd, curl, over) => { const i = at(x, y); if (i < 0) return; const l = LIT[i], g = warm[i], dark = rnd() < 0.34 + (1 - l) * 0.42, v = dark ? 34 + l * 88 + jit(14) : 196 + l * 56 + jit(14), al = dark ? 0.16 + 0.40 * (1 - l) + rnd() * 0.16 : 0.35 + rnd() * 0.45; const pts = [[x, y]]; let q = dir; for (let k = 0; k < 4; k++) { q += curl + jit(0.07); x += Math.cos(q) * len / 4; y += Math.sin(q) * len / 4; pts.push([x, y]); }
        stroke(pts, wd, `${cl(v * (1 + g * 0.02), 0, 255) | 0},${cl(v * (0.985 - g * 0.06), 0, 252) | 0},${cl(v * (0.955 - g * 0.20), 0, 245) | 0}`, cl(al * (over || 1), 0, 1), 0.5, 0.04); };
      const chin = fromHead(0, -0.075, 0.10), seeds = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ID[y * W + x] === 7 && y > chin[1] - 60 * M) seeds.push([x, y]);
      const pick = []; for (let k = 0; k < 5200; k++) pick.push(seeds[Math.floor(rnd() * seeds.length)]); pick.sort((p, q) => q[1] - p[1]);
      for (const [x, y] of pick) { const o = (x - chin[0]) / M, dn = (y - chin[1]) / M; const side = Math.sign(o) * ss(10, 60, Math.abs(o)), dir = Math.PI / 2 - side * (dn < 40 ? 0.32 : -0.10) + jit(0.07) - (dn > 60 ? o / 60 * -0.22 : 0); hair(x, y, dir, (26 + rnd() * 52) * M, 0.55 + rnd() * 0.9, jit(0.05)); }
      // long fly-away hairs past the edge of the beard
      for (let k = 0; k < 150; k++) { const s = rnd() < 0.5 ? -1 : 1, t = rnd(), p = fromHead(s * (0.055 - t * 0.040), -0.06 - t * 0.20, 0.09); stroke([p, [p[0] + s * (5 + rnd() * 10) * M, p[1] + 26 * M], [p[0] + s * (2 + rnd() * 12) * M, p[1] + (52 + rnd() * 40) * M]], 0.5 + rnd() * 0.6, rnd() < 0.5 ? '238,232,218' : INK, 0.25 + rnd() * 0.3); }
      for (const s of [-1, 1]) {
        for (let k = 0; k < 300; k++) { const t = Math.pow(rnd(), 1.1), p = fromHead(s * (0.003 + t * 0.040), -0.0410 - t * 0.024 + jit(0.0055), 0.106 - t * 0.014), l = (18 + rnd() * 34) * M, e = fromHead(s * (0.050 + t * 0.034 + rnd() * 0.004), -0.068 - t * 0.012, 0.080), dir = Math.atan2(e[1] - p[1], e[0] - p[0]); hair(p[0], p[1], dir, l, 0.6 + rnd() * 0.8, (s > 0 ? -1 : 1) * 0.07, 1.15); }
        for (let k = 0; k < 230; k++) { const t = rnd(), p = fromHead(s * (0.010 + t * 0.044), 0.0410 + Math.sin(t * 2.2) * 0.0070 - t * t * 0.0250 + jit(0.0042), 0.095 - t * 0.026), out = s > 0 ? 0.15 + t * 0.95 : Math.PI - 0.15 - t * 0.95; hair(p[0], p[1], out + (s > 0 ? -1 : 1) * (0.75 - t * 0.75) + jit(0.2), (9 + rnd() * 15 + t * 12) * M, 0.6 + rnd() * 0.7, (s > 0 ? 1 : -1) * 0.09, 1.15); }
      }
      if (POSE === 2) { stroke(hp([[-0.0245, -0.0540, 0.107], [-0.010, -0.0640, 0.115], [0.010, -0.0640, 0.115], [0.0245, -0.0535, 0.107]]), 5.0, '58,30,26', 0.90, 0.2, 0.1); stroke(hp([[-0.012, -0.0690, 0.113], [0, -0.0725, 0.115], [0.012, -0.0690, 0.113]]), 2.8, '176,112,92', 0.75, 0.3, 0.2); }
      else { stroke(hp([[-0.0165, -0.0575, 0.108], [-0.007, -0.0625, 0.114], [0.007, -0.0625, 0.114], [0.0165, -0.0570, 0.108]]), 3.0, '58,30,26', 0.88, 0.2, 0.1); stroke(hp([[-0.010, -0.0660, 0.112], [0, -0.0685, 0.114], [0.010, -0.0660, 0.112]]), 2.6, '176,112,92', 0.75, 0.3, 0.2); }
      // lantern: lit from inside, ribs, and the character for lamp
      const lp = [X(0.455), Y(1.475)]; for (let k = -7; k <= 7; k++) { const y0 = k * 14.4 * M, ww = 92 * M * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(k * 14.4 / 120), 3.2) * 0.62), 0.55); stroke([[lp[0] - ww, lp[1] + y0], [lp[0] - ww * 0.4, lp[1] + y0 + 4.5 * M], [lp[0] + ww * 0.4, lp[1] + y0 + 4.5 * M], [lp[0] + ww, lp[1] + y0]], 1.1, '92,52,28', 0.34 + rnd() * 0.2, 0.8, 0.6); }
      // the character for lamp, written with six real brush strokes
      const K = pts => pts.map(q => [lp[0] + q[0] * 1.22 * M, lp[1] + 2 * M + q[1] * 1.36 * M]), BK = '26,18,16';
      stroke(K([[-45, -17], [-41, -8], [-37, 1]]), 11, BK, 0.93, 0.35, 0.75); stroke(K([[-9, -21], [-14, -10], [-20, -3]]), 9, BK, 0.93, 0.95, 0.10);
      stroke(K([[-27, -42], [-26, -12], [-31, 16], [-50, 41]]), 11.5, BK, 0.94, 0.8, 0.08); stroke(K([[-27, 8], [-19, 20], [-9, 32]]), 11, BK, 0.93, 0.30, 0.85);
      stroke(K([[-3, -26], [20, -30], [48, -33]]), 11, BK, 0.94, 0.85, 0.80); stroke(K([[23, -29], [24, 0], [23, 34], [17, 41], [6, 32]]), 12, BK, 0.94, 0.75, 0.06);
    }
    return { cv, W, H, lamp: [X(0.455), Y(1.475)], M };
  };
  window.half = cv => { const o = document.createElement('canvas'); o.width = cv.width >> 1; o.height = cv.height >> 1; const c = o.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(cv, 0, 0, o.width, o.height); return o; };
  /* paper, a soft wash of night behind, the lantern's halo, then the figure */
  window.SHEET = function (S) {
    const r = PAINT(S), o = document.createElement('canvas'), W = o.width = r.W, H = o.height = r.H, c = o.getContext('2d'), im = c.createImageData(W, H), d = im.data, M = r.M;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / M / 4, v = y / M / 4, k = (y * W + x) * 4, dx = (x - W * 0.46) / W, dy = (y - H * 0.40) / H, rr = Math.hypot(dx * 1.15, dy * 0.95) + (fbm(u * 0.020, v * 0.020) - 0.5) * 0.42;
      let q = (1 - ss(0.20, 0.52, rr)) * (0.07 + 0.09 * fbm(u * 0.012 + 9, v * 0.03)); const st = q * 7; q = q * 0.7 + (Math.floor(st) + ss(0.2, 0.8, st - Math.floor(st))) / 7 * 0.3; q += (vn(u * 1.9 + v * 0.35, v * 0.42) - 0.5) * 0.025 + (vn(u * 2.7, v * 2.7) - 0.5) * 0.02;
      const g = Math.exp(-Math.pow(Math.hypot(x - r.lamp[0], y - r.lamp[1]) / (215 * M), 1.5)); q *= 1 - g * 0.92; const e = Math.exp(-Math.max(0, q) * 1.25);
      d[k] = 246 * e + 20 * (1 - e) + g * 6; d[k + 1] = (240 - g * 22) * e + 24 * (1 - e); d[k + 2] = (226 - g * 78) * e + 34 * (1 - e); d[k + 3] = 255;
    }
    c.putImageData(im, 0, 0); c.drawImage(r.cv, 0, 0);
    const g = c.createRadialGradient(r.lamp[0], r.lamp[1], 60 * M, r.lamp[0], r.lamp[1], 330 * M); g.addColorStop(0, 'rgba(255,196,96,.30)'); g.addColorStop(0.4, 'rgba(255,180,84,.11)'); g.addColorStop(1, 'rgba(255,170,80,0)'); c.globalCompositeOperation = 'soft-light'; c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
    return { sheet: o, figure: r.cv, M };
  };
})();
