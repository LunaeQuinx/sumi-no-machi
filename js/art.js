/* Sumi no Machi: SUMI.Art
   Every picture in the game is painted here by code, in ink and thin colour.

   Local space for buildings: (a,b) run 0..w and 0..h across the footprint, z is height in
   world px. (0,0) is the footprint's north corner; the NORTH TILE'S CENTRE is world (0,0).
   Two faces look at the viewer: "L" (b = far end, lower left, lit) and "R" (a = far end,
   lower right, in shade). Bodies are painted opaque, back to front, then inked. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;

  const PAL = {
    ink: '#241e1a', inkSoft: '#6a6057', paper: '#f2ecdf', paperL: '#faf5ea', paperD: '#ddd1ba',
    wallL: '#f3ead8', wallR: '#d6c9b0', earth: '#e0d3b6', land: '#d2d5b3', road: '#efe2c4',
    stone: '#c9c3b5', stoneD: '#989184', wood: '#b08d63', woodD: '#7d6146', dark: '#4b4038',
    vermilion: '#b9503a', indigo: '#435b7e', moss: '#74824c', ochre: '#c79c4c', plum: '#87506c',
    water: '#a8bdc1', waterD: '#7f999f', blossom: '#e3aeb0', gold: '#d8b25a', skin: '#eccfae',
    rice: '#c9b25c', tea: '#74824c', cloth: '#435b7e', coins: '#cda349'
  };

  /* roof tones: [ridge, eave] on the lit side, then on the shaded side */
  const ROOF = {
    tile: ['#59585b', '#aaa69e', '#403f43', '#7b7772'],
    thatch: ['#957a45', '#d9c086', '#6d5833', '#a98e58'],
    moss: ['#56653c', '#a9b27b', '#3e4a2c', '#78835a'],
    board: ['#80664c', '#c9b190', '#5d4938', '#987f62'],
    indigo: ['#3d4e6b', '#98a5b3', '#2b3850', '#667389'],
    plum: ['#6b4358', '#b796a2', '#4d2f3f', '#85677a']
  };

  /* ---------------- randomness and colour ---------------- */
  let R = 1;                                             // seeded stream, reset per picture
  function seedFrom(s) {
    s = String(s); let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rnd() {
    R = (R + 0x6D2B79F5) | 0;
    let t = Math.imul(R ^ (R >>> 15), 1 | R);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const jit = n => (rnd() - 0.5) * 2 * n;

  const rgbMemo = {};
  function rgb(h) {
    return rgbMemo[h] || (rgbMemo[h] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  }
  function rgba(h, a) { const q = rgb(h); return 'rgba(' + q[0] + ',' + q[1] + ',' + q[2] + ',' + (+a).toFixed(3) + ')'; }
  function mix(h1, h2, t) {
    const p = rgb(h1), q = rgb(h2);
    return '#' + [0, 1, 2].map(i => Math.round(lerp(p[i], q[i], t)).toString(16).padStart(2, '0')).join('');
  }
  const dk = (h, t) => mix(h, PAL.ink, t);
  const lt = (h, t) => mix(h, PAL.paperL, t);

  /* ---------------- brush ---------------- */
  let C = null;                                          // the context being painted
  let loaded = false;                                    // a loaded brush: heavier, rougher ink, used for buildings

  function smooth(pts) {                                 // Catmull-Rom, about 3px per step
    if (pts.length < 3) {
      const n = Math.max(2, Math.ceil(Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) / 4)), o = [];
      for (let k = 0; k <= n; k++) o.push([lerp(pts[0][0], pts[1][0], k / n), lerp(pts[0][1], pts[1][1], k / n)]);
      return o;
    }
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3));
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t, q = [0, 0];
        for (let d = 0; d < 2; d++)
          q[d] = 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t3);
        out.push(q);
      }
    }
    out.push(pts[pts.length - 1].slice());
    return out;
  }

  /* One loaded stroke: presses in, swells, lifts away, and runs dry near its tail. */
  function brush(pts, w, o) {
    o = o || {};
    const p = o.raw ? pts : smooth(pts), n = p.length;
    if (n < 2) return;
    const head = o.head === undefined ? 0.7 : o.head, tail = o.tail === undefined ? 0.35 : o.tail;
    const peak = o.peak === undefined ? 0.28 : o.peak, col = o.col || PAL.ink, heavy = loaded && col === PAL.ink;
    const a = (o.a === undefined ? 0.9 : o.a) * (heavy ? 1.08 : 1), rough = heavy ? 0.24 : 0.13;
    if (heavy) w = w * 1.38 + 0.25;
    const L = [], Rr = [], N = [];
    for (let i = 0; i < n; i++) {
      const q = p[Math.max(0, i - 1)], r = p[Math.min(n - 1, i + 1)];
      let dx = r[0] - q[0], dy = r[1] - q[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const t = i / (n - 1);
      const f = t < peak ? lerp(head, 1, Math.sin(t / peak * 1.5708)) : lerp(1, tail, Math.pow((t - peak) / (1 - peak), 1.5));
      const hw = w * f * 0.5, j1 = 1 + jit(rough), j2 = 1 + jit(rough);
      L.push([p[i][0] - dy * hw * j1, p[i][1] + dx * hw * j1]);
      Rr.push([p[i][0] + dy * hw * j2, p[i][1] - dx * hw * j2]);
      N.push([-dy * hw, dx * hw]);
    }
    C.fillStyle = rgba(col, Math.min(1, a));
    C.beginPath(); C.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i < n; i++) C.lineTo(L[i][0], L[i][1]);
    for (let i = n - 1; i >= 0; i--) C.lineTo(Rr[i][0], Rr[i][1]);
    C.closePath(); C.fill();
    if (w >= 2.2 && n > 5 && !o.wet) {                   // dry bristles: paper showing through the tail
      const m = w > 3.4 ? 3 : 2;
      for (let b = 0; b < m; b++) {
        const off = ((b + 0.5) / m - 0.5) * 1.5 + jit(0.12);
        const i0 = Math.floor(n * (0.3 + rnd() * 0.3)), i1 = Math.min(n - 1, Math.floor(n * (0.72 + rnd() * 0.28)));
        if (i1 - i0 < 2) continue;
        C.beginPath(); C.moveTo(p[i0][0] + N[i0][0] * off, p[i0][1] + N[i0][1] * off);
        for (let i = i0 + 1; i <= i1; i++) C.lineTo(p[i][0] + N[i][0] * off, p[i][1] + N[i][1] * off);
        C.strokeStyle = rgba(PAL.paper, 0.34 * a); C.lineWidth = Math.min(0.7, w * 0.16); C.lineCap = 'round'; C.stroke();
      }
    }
  }
  const line = (p, q, w, o) => brush([p, q], w, o);
  function hair(p, q, w, col, a) {
    C.beginPath(); C.moveTo(p[0], p[1]); C.lineTo(q[0], q[1]);
    C.lineWidth = w; C.lineCap = 'round'; C.strokeStyle = rgba(col || PAL.ink, a === undefined ? 0.5 : a); C.stroke();
  }

  function trace(pts) {
    C.beginPath(); C.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) C.lineTo(pts[i][0], pts[i][1]);
    C.closePath();
  }
  function poly(pts, col, a) { trace(pts); C.fillStyle = a === undefined ? col : rgba(col, a); C.fill(); }
  function grad(p, q, c0, c1, a0, a1) {
    const g = C.createLinearGradient(p[0], p[1], q[0], q[1]);
    g.addColorStop(0, rgba(c0, a0 === undefined ? 1 : a0)); g.addColorStop(1, rgba(c1, a1 === undefined ? 1 : a1));
    return g;
  }
  function ell(x, y, rx, ry, col, a) {
    C.beginPath(); C.ellipse(x, y, rx, ry, 0, 0, TAU); C.fillStyle = a === undefined ? col : rgba(col, a); C.fill();
  }
  function ring(x, y, rx, ry, w, a, col) {               // an inked circle that does not quite close
    const s = rnd() * TAU, pts = [];
    for (let i = 0; i <= 22; i++) { const t = s + i / 22 * (TAU * 0.97); pts.push([x + Math.cos(t) * rx, y + Math.sin(t) * ry]); }
    brush(pts, w, { a: a, raw: true, tail: 0.5, col: col, wet: true });
  }
  function blob(x, y, rx, ry, j, n) {
    n = n || 14; const o = [];
    for (let i = 0; i < n; i++) { const t = i / n * TAU, k = 1 + jit(j === undefined ? 0.14 : j); o.push([x + Math.cos(t) * rx * k, y + Math.sin(t) * ry * k]); }
    return o;
  }
  function curvy(pts) {                                  // closed path rounded through midpoints
    const n = pts.length; C.beginPath();
    C.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
    for (let i = 0; i < n; i++) { const q = pts[(i + 1) % n]; C.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + q[0]) / 2, (pts[i][1] + q[1]) / 2); }
    C.closePath();
  }
  function puddle(pts, col, a) { curvy(pts); C.fillStyle = a === undefined ? col : rgba(col, a); C.fill(); }

  /* ---------------- iso space ---------------- */
  const P = (a, b, z) => [(a - b) * 32, (a + b - 1) * 16 - (z || 0)];
  const F = (side, fix, s, z) => side === 'L' ? P(s, fix, z) : P(fix, s, z);

  function ground(w, h, col, a) {                        // trodden yard, holds a building together
    const i = 0.05, q = [P(i, i), P(w - i, i), P(w - i, h - i), P(i, h - i)];
    poly(q, col || PAL.earth, a === undefined ? 0.92 : a);
    for (let k = 0; k < 5 * w * h; k++) {
      const p = P(0.12 + rnd() * (w - 0.24), 0.12 + rnd() * (h - 0.24));
      hair(p, [p[0] + 2 + rnd() * 3, p[1] + jit(0.6)], 0.6, PAL.woodD, 0.22);
    }
    brush([q[3], q[2]], 1.3, { a: 0.42, tail: 0.2 }); brush([q[1], q[2]], 1.2, { a: 0.36, tail: 0.3 });
  }
  function shadow(a0, b0, a1, b1, s) {
    for (let k = 4; k >= 1; k--) {
      const g = k * 0.035;
      poly([P(a0 - g, b0 - g), P(a1 + g + 0.08, b0 - g), P(a1 + g + 0.08, b1 + g), P(a0 - g, b1 + g)], PAL.ink, (s === undefined ? 1 : s) * 0.075);
    }
  }
  function softSpot(x, y, rx, ry) { for (let k = 4; k >= 1; k--) ell(x, y, rx * (0.7 + k * 0.1), ry * (0.7 + k * 0.1), PAL.ink, 0.07); }

  function quad(side, fix, s0, s1, z0, z1, col, a) {
    poly([F(side, fix, s0, z0), F(side, fix, s1, z0), F(side, fix, s1, z1), F(side, fix, s0, z1)], col, a);
  }
  function box(a0, b0, a1, b1, z0, z1, o) {
    o = o || {}; const L = o.L || PAL.wallL, Rc = o.R || PAL.wallR, w = o.w || 1.5;
    if (o.top) poly([P(a0, b0, z1), P(a1, b0, z1), P(a1, b1, z1), P(a0, b1, z1)], o.top);
    quad('L', b1, a0, a1, z0, z1, L); quad('R', a1, b0, b1, z0, z1, Rc);
    if (o.shade) {                                       // the dark that gathers beneath an eave
      const d = Math.min(o.shade, z1 - z0), t = P(a1, b1, z1), u = P(a0, b1, z1);
      trace([u, t, P(a1, b1, z1 - d), P(a0, b1, z1 - d)]);
      C.fillStyle = grad(u, [u[0] - d * 0.4, u[1] + d * 0.8], PAL.ink, PAL.ink, 0.42, 0); C.fill();
      trace([P(a1, b0, z1), t, P(a1, b1, z1 - d), P(a1, b0, z1 - d)]);
      C.fillStyle = grad(t, [t[0] + d * 0.4, t[1] + d * 0.8], PAL.ink, PAL.ink, 0.46, 0); C.fill();
    }
    const k = o.ink || 0.8;
    line(P(a1, b1, z1), P(a1, b1, z0), w, { a: k, tail: 0.7 });
    line(P(a0, b1, z1), P(a0, b1, z0), w * 0.85, { a: k * 0.8, tail: 0.7 });
    line(P(a1, b0, z1), P(a1, b0, z0), w * 0.8, { a: k * 0.7, tail: 0.7 });
    brush([P(a0, b1, z0), P(a1, b1, z0)], w, { a: k * 0.85, tail: 0.6 });
    brush([P(a1, b0, z0), P(a1, b1, z0)], w * 0.9, { a: k * 0.75, tail: 0.7 });
    if (o.top) {
      brush([P(a0, b1, z1), P(a1, b1, z1)], w * 0.8, { a: k * 0.7 }); brush([P(a1, b0, z1), P(a1, b1, z1)], w * 0.8, { a: k * 0.7 });
      brush([P(a0, b1, z1), P(a0, b0, z1), P(a1, b0, z1)], w * 0.6, { a: k * 0.4, raw: true });
    }
  }
  function lattice(side, fix, s0, s1, z0, z1, nx, ny, fill, ink) {
    quad(side, fix, s0, s1, z0, z1, fill || PAL.paperL);
    const k = ink || PAL.woodD;
    for (let i = 0; i <= nx; i++) { const s = lerp(s0, s1, i / nx); hair(F(side, fix, s, z0), F(side, fix, s, z1), i % nx ? 0.7 : 1.1, k, 0.85); }
    for (let j = 0; j <= ny; j++) { const z = lerp(z0, z1, j / ny); hair(F(side, fix, s0, z), F(side, fix, s1, z), j % ny ? 0.6 : 1.1, k, 0.8); }
  }
  function door(side, fix, s0, s1, z1, col) {
    quad(side, fix, s0, s1, 0, z1, col || PAL.dark);
    line(F(side, fix, s0, 0), F(side, fix, s0, z1), 1.1, { a: 0.75, tail: 0.8 });
    line(F(side, fix, s1, 0), F(side, fix, s1, z1), 1.1, { a: 0.75, tail: 0.8 });
    line(F(side, fix, s0, z1), F(side, fix, s1, z1), 1.3, { a: 0.8, tail: 0.8 });
  }
  function noren(side, fix, s0, s1, z1, z0, n, col, mark) {   // split shop curtain
    line(F(side, fix, s0 - 0.03, z1 + 0.6), F(side, fix, s1 + 0.03, z1 + 0.6), 1.5, { a: 0.85, tail: 0.8 });
    for (let i = 0; i < n; i++) {
      const e = 0.012, p = lerp(s0, s1, i / n) + e, q = lerp(s0, s1, (i + 1) / n) - e, d = jit(0.7), m = (p + q) / 2;
      const A = F(side, fix, p, z1), B = F(side, fix, q, z1), D = F(side, fix, q, z0 + d), M = F(side, fix, m, z0 - 0.8), E = F(side, fix, p, z0 - d);
      C.beginPath(); C.moveTo(A[0], A[1]); C.lineTo(B[0], B[1]); C.lineTo(D[0], D[1]); C.quadraticCurveTo(M[0], M[1], E[0], E[1]); C.closePath();
      C.fillStyle = grad(A, E, lt(col, 0.08), dk(col, side === 'R' ? 0.32 : 0.12)); C.fill();
      hair(B, D, 0.6, PAL.ink, 0.45);
      if (mark) { const c = F(side, fix, m, (z1 + z0) / 2); ell(c[0], c[1], mark, mark, PAL.paperL, 0.92); }
    }
  }

  /* ---------------- roofs ---------------- */
  /* One roof plane from a ridge edge (Rs..Re) to an eave edge (Cs..Ce). The slope sags like
     hung cloth and the eave corners turn up. */
  function plane(Rs, Re, Cs, Ce, zR, zE, c0, c1, o) {
    const lift = o.lift === undefined ? 3 : o.lift, pw = o.sag || 0.74, th = o.thick === undefined ? 2 : o.thick;
    const pt = (s, t) => P(
      lerp(lerp(Rs[0], Re[0], s), lerp(Cs[0], Ce[0], s), t), lerp(lerp(Rs[1], Re[1], s), lerp(Cs[1], Ce[1], s), t),
      zR - (zR - zE) * Math.pow(t, pw) + lift * Math.pow(Math.abs(2 * s - 1), 3) * t * t);
    const eave = [], out = [];
    for (let i = 0; i <= 12; i++) eave.push(pt(i / 12, 1));
    poly(eave.concat(eave.slice().reverse().map(q => [q[0], q[1] + th])), dk(c1, 0.55));
    out.push(pt(0, 0), pt(1, 0));
    for (let i = 1; i < 7; i++) out.push(pt(1, i / 7));
    for (let i = 12; i >= 0; i--) out.push(eave[i]);
    for (let i = 6; i > 0; i--) out.push(pt(0, i / 7));
    trace(out);
    const m0 = pt(0.5, 0), m1 = pt(0.5, 1), g = C.createLinearGradient(m0[0], m0[1], m1[0], m1[1]);
    g.addColorStop(0, c0); g.addColorStop(0.5, mix(c0, c1, 0.6)); g.addColorStop(1, c1);
    C.fillStyle = g; C.fill();
    if (o.far) return pt;
    const n = o.lines === undefined ? 6 : o.lines;
    if (o.straw) {                                       // thatch: many short straws, a combed lip
      for (let i = 0; i < n * 5; i++) {
        const s = rnd(), t = rnd() * 0.8, l = 0.1 + rnd() * 0.16;
        hair(pt(s, t), pt(s, Math.min(1, t + l)), 0.6, rnd() < 0.7 ? PAL.woodD : PAL.paperL, 0.42);
      }
      for (let i = 0; i <= n * 3; i++) { const q = pt(i / (n * 3), 1); hair([q[0], q[1] - 1.5], [q[0] + jit(0.6), q[1] + th + 0.6], 0.7, PAL.woodD, 0.6); }
    } else {
      for (let i = 1; i < n; i++) {
        const s = i / n + jit(0.012), l = [];
        for (let k = 0; k <= 4; k++) l.push(pt(s, 0.03 + k / 4 * (0.95 - rnd() * 0.05)));
        brush(l, 1, { a: 0.42, head: 0.9, tail: 0.6, wet: true });
        hair(pt(s + 0.03, 0.35 + rnd() * 0.2), pt(s + 0.03, 0.85), 0.7, PAL.paperL, 0.24);
      }
      if (o.rows) for (let j = 1; j < o.rows; j++) {
        const l = []; for (let i = 0; i <= 8; i++) l.push(pt(0.02 + i / 8 * 0.96, j / o.rows));
        brush(l, 0.7, { a: 0.3, raw: true, wet: true });
      }
    }
    brush(eave.map(q => [q[0], q[1] + th * 0.4]), o.ew || 2.3, { a: 0.92, raw: true, head: 0.55, tail: 0.45, peak: 0.45 });
    return pt;
  }
  function edge(pt, s, w, a) { const l = []; for (let i = 0; i <= 7; i++) l.push(pt(s, i / 7)); brush(l, w, { a: a, raw: true, head: 0.8, tail: 0.75 }); }

  /* hipped roof; inset = how far the ridge ends sit in from the eaves (default: half the depth) */
  function hip(a0, b0, a1, b1, zE, zR, tone, o) {
    o = o || {}; const T = ROOF[tone], ax = o.axis || 'a';
    const am = (a0 + a1) / 2, bm = (b0 + b1) / 2, half = Math.min(a1 - a0, b1 - b0) / 2, ins = o.inset === undefined ? half : o.inset;
    let r0, r1;
    if (ax === 'a') { r0 = [a0 + ins, bm]; r1 = [a1 - ins, bm]; } else { r0 = [am, b0 + ins]; r1 = [am, b1 - ins]; }
    const N = [a0, b0], E = [a1, b0], Q = [a1, b1], W = [a0, b1], f = Object.assign({}, o, { far: true });
    let pl, pr;
    if (ax === 'a') {
      plane(r0, r1, N, E, zR, zE, T[2], T[3], f); plane(r0, r0, W, N, zR, zE, T[0], T[1], f);
      pl = plane(r0, r1, W, Q, zR, zE, T[0], T[1], o); pr = plane(r1, r1, Q, E, zR, zE, T[2], T[3], o);
    } else {
      plane(r0, r0, N, E, zR, zE, T[2], T[3], f); plane(r0, r1, N, W, zR, zE, T[0], T[1], f);
      pl = plane(r1, r1, W, Q, zR, zE, T[0], T[1], o); pr = plane(r1, r0, Q, E, zR, zE, T[2], T[3], o);
    }
    const w = o.rw || 2.2;
    edge(pl, 0, w * 0.75, 0.75); edge(pr, 1, w * 0.7, 0.7); edge(pl, 1, w, 0.92);
    if (Math.hypot(r1[0] - r0[0], r1[1] - r0[1]) > 0.05) ridgeLine(r0, r1, zR, w * 1.45);
  }
  function ridgeLine(r0, r1, zR, w) {
    const p = P(r0[0], r0[1], zR), q = P(r1[0], r1[1], zR);
    brush([[p[0], p[1] - 1.4], [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.2], [q[0], q[1] - 1.4]], w, { a: 0.95, head: 0.8, tail: 0.75 });
    ell(p[0], p[1] - 1.6, w * 0.55, w * 0.62, PAL.ink); ell(q[0], q[1] - 1.6, w * 0.6, w * 0.7, PAL.ink);
  }
  /* gabled roof; the triangular end faces the viewer. ov = overhang past the gable wall */
  function gable(a0, b0, a1, b1, zE, zR, tone, o) {
    o = o || {}; const T = ROOF[tone], ax = o.axis || 'a', ov = o.ov === undefined ? 0.08 : o.ov, w = o.rw || 2.2;
    const am = (a0 + a1) / 2, bm = (b0 + b1) / 2, f = Object.assign({}, o, { far: true });
    const N = [a0, b0], E = [a1, b0], Q = [a1, b1], W = [a0, b1];
    let pn, pf, r0, r1;
    const board = (pt, c) => { const l = []; for (let i = 0; i <= 7; i++) l.push(pt(1, i / 7)); poly(l.concat(l.slice().reverse().map((q, i) => [q[0], q[1] + 3.4 * w / 2.2 * (0.6 + 0.4 * i / 7)])), dk(c, 0.35)); };
    const tri = (side, fix, s0, s1, sm, col) => {
      const l = [], z = t => zR - 1 - (zR - zE) * Math.pow(t, o.sag || 0.74);
      for (let i = 0; i <= 6; i++) l.push(F(side, fix, lerp(sm, s1, i / 6 * 0.86), z(i / 6 * 0.86)));
      l.push(F(side, fix, lerp(sm, s1, 0.86), zE), F(side, fix, lerp(sm, s0, 0.86), zE));
      for (let i = 6; i >= 0; i--) l.push(F(side, fix, lerp(sm, s0, i / 6 * 0.86), z(i / 6 * 0.86)));
      poly(l, col); poly(l, PAL.ink, 0.12);
      const zb = zE + (zR - zE) * 0.3, d = (s1 - s0) * 0.2;
      line(F(side, fix, sm - d, zb), F(side, fix, sm + d, zb), 1, { a: 0.55, tail: 0.8 }); line(F(side, fix, sm, zb), F(side, fix, sm, zR - 3), 1, { a: 0.55 });
    };
    if (ax === 'a') {
      r0 = [a0, bm]; r1 = [a1, bm];
      pf = plane(r0, r1, N, E, zR, zE, T[2], T[3], f); tri('R', a1 - ov, b0 + 0.04, b1 - 0.04, bm, o.wall || PAL.wallR); board(pf, T[3]);
      pn = plane(r0, r1, W, Q, zR, zE, T[0], T[1], o);
    } else {
      r0 = [am, b0]; r1 = [am, b1];
      pf = plane(r0, r1, N, W, zR, zE, T[0], T[1], f); tri('L', b1 - ov, a0 + 0.04, a1 - 0.04, am, o.wall || PAL.wallL); board(pf, T[1]);
      pn = plane(r0, r1, E, Q, zR, zE, T[2], T[3], o);
    }
    edge(pn, 0, w * 0.65, 0.65); edge(pf, 1, w * 0.95, 0.85); edge(pn, 1, w * 1.1, 0.92);
    ridgeLine(r0, r1, zR, w * 1.45);
  }
  /* hip-and-gable, the formal roof: a skirt all round with a gable riding on it */
  function formal(a0, b0, a1, b1, zE, zR, tone, o) {
    o = Object.assign({}, o || {}); const T = ROOF[tone], zM = zE + (zR - zE) * 0.42;
    const k = o.k || 0.24, A0 = lerp(a0, a1, k), A1 = lerp(a1, a0, k), B0 = lerp(b0, b1, k), B1 = lerp(b1, b0, k), f = Object.assign({}, o, { far: true });
    const N = [a0, b0], E = [a1, b0], Q = [a1, b1], W = [a0, b1], n = [A0, B0], e = [A1, B0], q = [A1, B1], w = [A0, B1];
    plane(n, e, N, E, zM, zE, T[2], T[3], f); plane(w, n, W, N, zM, zE, T[0], T[1], f);
    const mL = mix(T[0], T[1], 0.45), mR = mix(T[2], T[3], 0.45);
    const pl = plane(w, q, W, Q, zM, zE, mL, T[1], o), pr = plane(q, e, Q, E, zM, zE, mR, T[3], o);
    edge(pl, 0, 1.6, 0.7); edge(pr, 1, 1.5, 0.65); edge(pl, 1, 2.2, 0.9);
    const g = 0.05; gable(A0 - g, B0 - g, A1 + g, B1 + g, zM - 1, zR, tone, Object.assign({}, o, { lift: (o.lift === undefined ? 3 : o.lift) * 0.5, ew: 1.5, ov: 0.12, thick: 1.4 }));
  }

  /* ---------------- props ---------------- */
  function tuft(x, y, s, col, a) {
    for (let i = 0; i < 4; i++) { const d = (i - 1.5) * 1.3 * s; brush([[x + d * 0.4, y], [x + d * 0.8, y - 2.4 * s], [x + d * 1.7 + jit(0.6), y - (4 + rnd() * 2) * s]], 0.9 * s, { col: col || dk(PAL.moss, 0.2), a: a || 0.75, tail: 0.1 }); }
  }
  function rock(x, y, rx, ry, col) {
    const p = [[x - rx, y + ry * 0.2], [x - rx * 0.75, y - ry * 0.7], [x - rx * 0.1, y - ry * 1.15], [x + rx * 0.65, y - ry * 0.75], [x + rx, y + ry * 0.15], [x + rx * 0.6, y + ry * 0.7], [x - rx * 0.6, y + ry * 0.75]].map(q => [q[0] + jit(rx * 0.08), q[1] + jit(ry * 0.08)]);
    puddle(p, col || PAL.stone);
    C.save(); curvy(p); C.clip(); poly([[x + rx * 0.05, y - ry * 1.4], [x + rx * 1.3, y - ry], [x + rx * 1.3, y + ry * 1.2], [x + rx * 0.25, y + ry]], PAL.ink, 0.24); C.restore();
    brush([p[0], p[1], p[2], p[3], p[4]], Math.max(1, rx * 0.17), { a: 0.85, tail: 0.3 }); brush([p[0], p[6], p[5], p[4]], Math.max(0.9, rx * 0.13), { a: 0.65 });
    if (rx > 4) hair([x + rx * 0.05, y - ry * 0.8], [x + rx * 0.2, y + ry * 0.1], 0.8, PAL.ink, 0.45);
  }
  function redLamp(x, y, s, col) {                       // hanging paper lantern
    col = col || PAL.vermilion; hair([x, y - 6 * s], [x, y - 3.5 * s], 0.7, PAL.ink, 0.8);
    ell(x, y, 2.9 * s, 3.7 * s, col); ell(x - 0.7 * s, y - 0.3 * s, 1.4 * s, 2.6 * s, lt(col, 0.45), 0.6);
    for (let i = -1; i <= 1; i++) hair([x - 2.5 * s, y + i * 1.7 * s], [x + 2.5 * s, y + i * 1.7 * s], 0.45, PAL.ink, 0.5);
    line([x - 1.7 * s, y - 3.6 * s], [x + 1.7 * s, y - 3.6 * s], 1.2 * s, { tail: 0.8 }); line([x - 1.7 * s, y + 3.6 * s], [x + 1.7 * s, y + 3.6 * s], 1.2 * s, { tail: 0.8 });
  }
  function pad(x, y, rx, ry, col) {                      // a pressed pad of pine needles
    puddle(blob(x, y + ry * 0.25, rx, ry * 0.95, 0.12, 12), dk(col, 0.45));
    puddle(blob(x - rx * 0.05, y - ry * 0.15, rx * 0.92, ry * 0.75, 0.14, 12), col);
    puddle(blob(x - rx * 0.2, y - ry * 0.4, rx * 0.5, ry * 0.32, 0.15, 10), lt(col, 0.28), 0.8);
    const n = Math.round(rx * 1.1);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * 2 - 1, u = x + t * rx * 0.95, v = y + ry * (0.35 - 0.5 * (1 - t * t)); hair([u, v + jit(1)], [u + t * 2 + jit(0.6), v - 2.6 - rnd() * 1.5], 0.7, PAL.ink, 0.6); }
    brush([[x - rx, y + ry * 0.25], [x - rx * 0.4, y + ry * 0.9], [x + rx * 0.4, y + ry * 0.95], [x + rx, y + ry * 0.3]], Math.max(1.2, ry * 0.3), { a: 0.8, tail: 0.25 });
  }
  function pineTree(x, y, s, rich) {
    const g = dk(mix(PAL.moss, '#4d6650', 0.6), 0.08);
    brush([[x + 1 * s, y], [x - 4 * s, y - 11 * s], [x + 2.5 * s, y - 22 * s], [x - 1 * s, y - 35 * s]], 4.6 * s, { col: dk(PAL.woodD, 0.35), a: 1, tail: 0.35, head: 1 });
    brush([[x - 1 * s, y - 14 * s], [x + 7 * s, y - 18 * s], [x + 12 * s, y - 19 * s]], 2 * s, { a: 0.9 });
    brush([[x + 1 * s, y - 22 * s], [x - 8 * s, y - 26 * s]], 1.7 * s, { a: 0.9 });
    pad(x + 11 * s, y - 20 * s, 9.5 * s, 4.6 * s, g); pad(x - 10 * s, y - 27 * s, 10 * s, 4.8 * s, g);
    if (rich) pad(x + 9 * s, y - 33 * s, 8.5 * s, 4.2 * s, g);
    pad(x - 0.5 * s, y - 38 * s, 10 * s, 5.4 * s, g);
    if (rich) pad(x - 1 * s, y - 46 * s, 6.5 * s, 3.8 * s, lt(g, 0.08));
  }
  function bloomTree(x, y, s, col, rich) {               // blossom or maple, clouds of colour
    brush([[x + 1.5 * s, y], [x - 1 * s, y - 9 * s], [x + 2 * s, y - 18 * s], [x, y - 27 * s]], 4.6 * s, { a: 0.95, tail: 0.3, head: 1, col: dk(PAL.woodD, 0.55) });
    brush([[x, y - 12 * s], [x - 7 * s, y - 20 * s], [x - 11 * s, y - 23 * s]], 2.2 * s, { a: 0.9 }); brush([[x + 1 * s, y - 14 * s], [x + 8 * s, y - 21 * s], [x + 12 * s, y - 25 * s]], 2 * s, { a: 0.9 });
    const cl = [[-10, -24, 9, 7], [11, -25, 9, 7], [0, -31, 12, 8.5], [-3, -23, 7, 5]];
    if (rich) cl.push([-7, -37, 8, 6], [7, -38, 9, 6.5]);
    if (rich > 1) cl.push([15, -18, 6, 4.5], [-15, -17, 6, 4.5], [0, -43, 8, 5.5]);
    for (const q of cl) puddle(blob(x + q[0] * s, y + (q[1] + 1.8) * s, q[2] * s * 1.03, q[3] * s, 0.16, 11), dk(col, 0.3));
    for (const q of cl) puddle(blob(x + q[0] * s, y + q[1] * s, q[2] * s * 0.98, q[3] * s * 0.9, 0.18, 11), col);
    for (const q of cl) puddle(blob(x + (q[0] - q[2] * 0.25) * s, y + (q[1] - q[3] * 0.3) * s, q[2] * s * 0.6, q[3] * s * 0.5, 0.2, 9), lt(col, 0.5), 0.85);
    for (const q of cl) for (let i = 0; i < 9; i++) { const t = rnd() * TAU, r = Math.sqrt(rnd()); ell(x + (q[0] + Math.cos(t) * q[2] * r) * s, y + (q[1] + Math.sin(t) * q[3] * r) * s, 0.8 * s, 0.7 * s, rnd() < 0.55 ? lt(col, 0.8) : dk(col, 0.4), 0.9); }
    brush([[x - 2 * s, y - 20 * s], [x - 5 * s, y - 27 * s], [x - 4 * s, y - 32 * s]], 1.2 * s, { a: 0.6 }); brush([[x + 3 * s, y - 20 * s], [x + 7 * s, y - 28 * s]], 1.1 * s, { a: 0.55 });
  }
  function bush(x, y, rx, ry, col) {
    puddle(blob(x, y - ry * 0.6, rx, ry, 0.12, 12), dk(col, 0.32)); puddle(blob(x - rx * 0.08, y - ry * 0.85, rx * 0.86, ry * 0.72, 0.14, 11), col);
    puddle(blob(x - rx * 0.25, y - ry * 1.05, rx * 0.45, ry * 0.35, 0.15, 8), lt(col, 0.35), 0.8);
    for (let i = 0; i < rx; i++) { const t = rnd() * TAU, r = Math.sqrt(rnd()) * 0.8, u = x + Math.cos(t) * rx * r, v = y - ry * 0.7 + Math.sin(t) * ry * r; hair([u, v], [u + 1.2, v - 1], 0.7, PAL.ink, 0.4); }
    brush([[x - rx, y - ry * 0.4], [x - rx * 0.4, y + ry * 0.35], [x + rx * 0.5, y + ry * 0.35], [x + rx, y - ry * 0.5]], 1.2, { a: 0.65 });
  }
  function barrel(x, y, s, col) {
    col = col || PAL.wood;
    poly([[x - 3.6 * s, y - 7 * s], [x + 3.6 * s, y - 7 * s], [x + 3 * s, y], [x - 3 * s, y]], col); ell(x, y, 3 * s, 1.4 * s, col);
    poly([[x + 0.8 * s, y - 7 * s], [x + 3.6 * s, y - 7 * s], [x + 3 * s, y + 0.6 * s], [x + 0.8 * s, y + 1.2 * s]], PAL.ink, 0.22);
    ell(x, y - 7 * s, 3.6 * s, 1.7 * s, lt(col, 0.45)); ring(x, y - 7 * s, 3.6 * s, 1.7 * s, 0.9 * s, 0.8);
    line([x - 3.6 * s, y - 7 * s], [x - 3 * s, y], 0.9 * s, { tail: 0.8, a: 0.8 }); line([x + 3.6 * s, y - 7 * s], [x + 3 * s, y], 0.9 * s, { tail: 0.8, a: 0.8 });
    brush([[x - 3.3 * s, y - 2.6 * s], [x, y - 1.2 * s], [x + 3.3 * s, y - 2.6 * s]], 0.9 * s, { a: 0.6 }); brush([[x - 3 * s, y], [x, y + 1.4 * s], [x + 3 * s, y]], 1 * s, { a: 0.75 });
  }
  function log(a0, a1, b, z, r) {                        // a trunk lying along a, sawn end to the viewer
    const p = P(a0, b, z + r), q = P(a1, b, z + r);
    hair(p, q, r * 2 + 1.1, PAL.ink, 1); hair(p, q, r * 2 - 0.6, mix(PAL.wood, PAL.woodD, 0.5), 1);
    hair([p[0] - r * 0.3, p[1] - r * 0.5], [q[0] - r * 0.4, q[1] - r * 0.5], r * 0.45, lt(PAL.wood, 0.3), 0.75);
    hair([p[0] + 2, p[1] + r * 0.4], [q[0] - 4, q[1] + r * 0.45], 0.6, PAL.ink, 0.5);
    const x = q[0] + 0.4, y = q[1]; ell(x, y, r * 0.86, r * 1.02, '#e8cfa0'); ring(x, y, r * 0.86, r * 1.02, 0.9, 0.9); ell(x, y, r * 0.4, r * 0.48, PAL.wood, 0.7); ell(x, y, r * 0.14, r * 0.18, PAL.ink, 0.8);
  }
  function stack(a0, a1, b, r, rows) {
    const d = r * 2 / 30;
    for (let j = 0; j < rows; j++) for (let i = 0; i < rows - j; i++) log(a0 + jit(0.015), a1 + jit(0.02), b + (i + j / 2 - (rows - 1) / 2) * d * 0.78, j * r * 1.62, r);
  }
  function post(a, b, z0, z1, w, col) {
    const p = P(a, b, z0), q = P(a, b, z1);
    line(q, p, w + 1, { a: 0.95, head: 1, tail: 1, wet: true }); line(q, p, Math.max(0.6, w - 0.5), { col: col || PAL.wood, a: 1, head: 1, tail: 1, wet: true });
    hair([p[0] + w * 0.28, p[1]], [q[0] + w * 0.28, q[1]], w * 0.3, PAL.ink, 0.28);
  }
  function beam(p, q, w, col) { line(p, q, w + 1, { a: 0.95, head: 1, tail: 0.95, wet: true }); line(p, q, Math.max(0.6, w - 0.5), { col: col, a: 1, head: 1, tail: 0.95, wet: true }); }
  function steam(x, y, s) {
    for (let i = 0; i < 3; i++) { const d = (i - 1) * 3.6 * s, k = 1 - Math.abs(i - 1) * 0.3; for (const e of [[2.6, PAL.inkSoft, 0.3], [1.6, PAL.paperL, 0.95]]) { const sv = R; brush([[x + d, y], [x + d + 2.2 * s, y - 4 * s * k], [x + d - 1.6 * s, y - 8 * s * k], [x + d + 1.6 * s, y - 13 * s * k]], e[0] * s, { col: e[1], a: e[2], tail: 0.15, wet: true }); R = sv; } }
  }
  function parasol(x, y, h, r, col) {
    line([x, y], [x, y - h], 1.8, { a: 0.9, tail: 0.9 });
    const n = 10, o = []; for (let i = 0; i <= n; i++) { const t = Math.PI - i / n * Math.PI; o.push([x + Math.cos(t) * r, y - h + r * 0.42 + Math.sin(t) * r * 0.36]); }
    const top = [x, y - h - r * 0.32];
    for (let i = 0; i < n; i++) poly([top, o[i], o[i + 1]], i < n / 2 ? lt(col, i % 2 ? 0.16 : 0.03) : dk(col, i % 2 ? 0.14 : 0.26));
    for (let i = 0; i <= n; i += 2) hair(top, o[i], 0.6, PAL.ink, 0.45);
    brush(o, 1.6, { a: 0.85, head: 0.5, tail: 0.4 }); line(o[0], top, 1.2, { a: 0.8 }); line(o[n], top, 1.2, { a: 0.8 });
    line([x, top[1] - 3], [x, top[1] + 1], 1.8, { tail: 0.9 });
  }
  function bench(a0, b0, a1, b1, z, col) {
    for (const q of [[a0, b1], [a1, b1], [a1, b0]]) line(P(q[0], q[1], z), P(q[0], q[1], 0), 1.3, { a: 0.85, tail: 0.8 });
    box(a0, b0, a1, b1, z - 1.6, z, { L: col, R: dk(col, 0.25), top: lt(col, 0.18), w: 0.9 });
  }
  function banner(a, b, h, col, s) {                     // upright shop flag
    s = s || 1; const p = P(a, b, 0), q = P(a, b, h); line(q, p, 1.5, { a: 0.95, tail: 0.9 });
    const x = q[0], y = q[1] + 1, w = 7 * s, l = h * 0.68; line([x - 1, y], [x + w + 1, y + 1], 1.1, { a: 0.9 });
    C.beginPath(); C.moveTo(x + 0.6, y + 0.5); C.lineTo(x + w, y + 1.2); C.quadraticCurveTo(x + w + 1.6, y + l * 0.5, x + w - 0.5, y + l); C.lineTo(x + 0.6, y + l - 1); C.closePath(); C.fillStyle = col; C.fill();
    poly([[x + w * 0.65, y + 1], [x + w, y + 1.2], [x + w - 0.5, y + l], [x + w * 0.6, y + l]], PAL.ink, 0.16);
    for (let i = 0; i < 3; i++) { const v = y + l * (0.24 + i * 0.24); line([x + w * 0.26, v], [x + w * 0.76, v + 0.4], 1.2, { col: PAL.paperL, a: 0.95, wet: true }); line([x + w * 0.52, v - 1.8], [x + w * 0.46, v + 1.9], 1, { col: PAL.paperL, a: 0.95, wet: true }); }
    hair([x + w, y + 1.2], [x + w - 0.5, y + l], 0.7, PAL.ink, 0.6);
  }
  function stoneLamp(x, y, s, moss) {
    const st = PAL.stone, sd = PAL.stoneD, f = (p, c) => poly(p.map(q => [x + q[0] * s, y + q[1] * s]), c);
    f([[-7, -1], [0, -4], [7, -1], [7, 1], [0, 4.5], [-7, 1]], st); f([[0, 0.8], [7, -1], [7, 1], [0, 4.5]], sd);
    f([[-2.4, -17], [2.4, -17], [3, 0], [-3, 0]], st); f([[0.4, -17], [2.4, -17], [3, 0], [0.6, 0.6]], sd);
    f([[-6, -19], [0, -21.5], [6, -19], [5, -16.5], [0, -14], [-5, -16.5]], st); f([[0, -16.5], [6, -19], [5, -16.5], [0, -14]], sd);
    f([[-4.4, -28], [4.4, -28], [4.4, -18.6], [0, -16.6], [-4.4, -18.6]], lt(st, 0.2)); f([[0, -28], [4.4, -28], [4.4, -18.6], [0, -16.6]], sd);
    f([[-3.3, -26], [-0.9, -25], [-0.9, -19.4], [-3.3, -20.4]], PAL.gold); f([[1, -25], [3.4, -26], [3.4, -20.4], [1, -19.4]], dk(PAL.gold, 0.15));
    f([[-10, -27], [-3, -35], [0, -36.5], [3, -35], [10, -27], [5, -26], [0, -23.4], [-5, -26]], moss ? mix(st, PAL.moss, 0.55) : mix(st, sd, 0.35)); f([[0, -36.5], [3, -35], [10, -27], [5, -26], [0, -23.4]], dk(moss ? mix(sd, PAL.moss, 0.45) : sd, 0.1));
    const T = (a, w, o) => brush(a.map(q => [x + q[0] * s, y + q[1] * s]), w * s, o);
    T([[-10.5, -28], [-5, -26], [0, -23.4]], 2.2, { a: 0.95, head: 0.4, tail: 0.9 }); T([[10.5, -28], [5, -26], [0, -23.4]], 2, { a: 0.9, head: 0.4, tail: 0.9 });
    T([[-10, -28], [-3.5, -34], [0, -36.5]], 1.3, { a: 0.8 }); T([[10, -28], [3.5, -34], [0, -36.5]], 1.3, { a: 0.8 }); T([[0, -36], [0.2, -40]], 3, { a: 0.95, tail: 0.3 });
    T([[-4.4, -26], [-4.4, -18.6]], 1.1, { a: 0.8 }); T([[4.4, -26], [4.4, -18.6]], 1.1, { a: 0.8 }); T([[0, -23], [0, -16.6]], 1, { a: 0.7 });
    T([[-6, -19], [-5, -16.5], [0, -14], [5, -16.5], [6, -19]], 1.5, { a: 0.85 }); T([[-2.5, -15], [-3, 0]], 1.3, { a: 0.8 }); T([[2.5, -15], [3, 0]], 1.4, { a: 0.85 });
    T([[-7, 1], [0, 4.5], [7, 1]], 1.6, { a: 0.85 });
  }
  /* low plastered wall with a tiled coping. 'L' runs along a at b=fix, 'R' along b at a=fix */
  function gardenWall(side, fix, s0, s1, z) {
    const t = 0.1, o = { lift: 0, lines: Math.round((s1 - s0) * 7), thick: 1.2, ew: 1.3, rw: 1, ov: 0 };
    if (side === 'L') {
      box(s0, fix - t, s1, fix, 0, z, { w: 1.1 }); quad('L', fix, s0, s1, 0, z * 0.3, PAL.stone);
      gable(s0, fix - t - 0.06, s1, fix + 0.05, z, z + 4.5, 'tile', o);
    } else {
      box(fix - t, s0, fix, s1, 0, z, { w: 1.1 }); quad('R', fix, s0, s1, 0, z * 0.3, PAL.stoneD);
      gable(fix - t - 0.06, s0, fix + 0.05, s1, z, z + 4.5, 'tile', Object.assign({ axis: 'b' }, o));
    }
  }
  function clothLine(a0, a1, b, z, len, cols, pattern) { // cloth hung over a pole along a
    post(a0, b, 0, z + 3, 1.8, PAL.woodD); post(a1, b, 0, z + 3, 1.8, PAL.woodD);
    const n = cols.length, g = 0.025;
    for (let i = 0; i < n; i++) {
      const p = lerp(a0 + 0.06, a1 - 0.06, i / n) + g, q = lerp(a0 + 0.06, a1 - 0.06, (i + 1) / n) - g, l = len * (1 - rnd() * 0.14), sw = jit(1.4);
      const A = P(p, b, z), B = P(q, b, z), D = P(q, b, z - l), E = P(p, b, z - l), col = cols[i];
      C.beginPath(); C.moveTo(A[0], A[1]); C.lineTo(B[0], B[1]); C.quadraticCurveTo(B[0] + 1.6, (B[1] + D[1]) / 2, D[0] + sw, D[1]);
      C.quadraticCurveTo((D[0] + E[0]) / 2 + sw, (D[1] + E[1]) / 2 + 1.8, E[0] + sw, E[1]); C.quadraticCurveTo(A[0] + 1.4, (A[1] + E[1]) / 2, A[0], A[1]); C.closePath();
      C.fillStyle = grad(A, E, col, lt(col, 0.2)); C.fill(); C.lineWidth = 0.8; C.strokeStyle = rgba(PAL.ink, 0.65); C.stroke();
      const m = (p + q) / 2, f = m + (q - p) * 0.22, u = P(f, b, z - 1), v = P(f, b, z - l + 1); hair(u, [v[0] + sw * 0.7, v[1]], 1.6, PAL.ink, 0.13);
      if (pattern && i % 2 === 0) for (let k = 1; k < l / 5.5; k++) { const c = P(m, b, z - k * 5.5 + 1); ell(c[0] + sw * k * 5.5 / l, c[1], 1.35, 1.35, PAL.paperL, 0.9); }
      if (pattern && i % 2) for (let k = 1; k < l / 6; k++) { const c = P(p, b, z - k * 6), d = P(q, b, z - k * 6); hair([c[0] + 1.5, c[1]], [d[0] - 0.5, d[1]], 1, PAL.paperL, 0.75); }
    }
    beam(P(a0 - 0.05, b, z), P(a1 + 0.05, b, z), 1.5, PAL.wood);
  }
  function hedge(a0, a1, b, z, r, col) {                 // clipped tea row running along a, dome after dome
    const n = Math.max(3, Math.round((a1 - a0) * 5)), p = P(a0, b, z), q = P(a1, b, z);
    hair([p[0] + 2, p[1] + r * 0.5], [q[0] + 2, q[1] + r * 0.5], r * 1.1, PAL.ink, 0.22);
    for (let i = 0; i < n; i++) {
      const c = P(lerp(a0, a1, (i + 0.5) / n), b, z), x = c[0], y = c[1], k = r * (0.95 + rnd() * 0.12);
      puddle(blob(x, y - k * 0.42, k * 1.18, k * 0.98, 0.05, 10), dk(col, 0.45)); puddle(blob(x - k * 0.1, y - k * 0.62, k * 1.02, k * 0.74, 0.07, 10), col); puddle(blob(x - k * 0.3, y - k * 0.86, k * 0.55, k * 0.36, 0.1, 8), lt(col, 0.36), 0.85);
      for (let j = 0; j < 4; j++) { const u = x + jit(k * 0.75), v = y - k * 0.5 + jit(k * 0.45); hair([u, v], [u + 1.1, v - 1.3], 0.8, lt(col, j % 2 ? 0.35 : 0.65), 0.7); }
    }
    brush([[p[0] - r * 0.3, p[1] + r * 0.35], [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + r * 0.55], [q[0], q[1] + r * 0.45]], 1.5, { a: 0.7, tail: 0.4 });
  }
  function bowl(x, y, s, col) {                          // the noodle shop's sign
    C.beginPath(); C.moveTo(x - 10 * s, y - 6 * s); C.quadraticCurveTo(x - 9 * s, y + 3 * s, x - 3.5 * s, y + 4 * s); C.lineTo(x + 3.5 * s, y + 4 * s); C.quadraticCurveTo(x + 9 * s, y + 3 * s, x + 10 * s, y - 6 * s); C.closePath();
    C.fillStyle = grad([x - 10 * s, y], [x + 10 * s, y], lt(col, 0.12), dk(col, 0.3)); C.fill();
    ell(x, y - 6 * s, 10 * s, 3.2 * s, PAL.paperL); ell(x, y - 5.6 * s, 8.2 * s, 2.2 * s, PAL.ochre);
    for (let i = -2; i <= 2; i++) brush([[x + (i * 2.8 - 2) * s, y - 5.2 * s], [x + i * 2.8 * s, y - 7.2 * s], [x + (i * 2.8 + 2) * s, y - 5 * s]], 1 * s, { col: PAL.paperL, a: 0.95, wet: true });
    brush([[x - 10 * s, y - 6 * s], [x - 8.4 * s, y + 1.4 * s], [x - 3.5 * s, y + 4 * s], [x + 3.5 * s, y + 4 * s], [x + 8.4 * s, y + 1.4 * s], [x + 10 * s, y - 6 * s]], 1.5 * s, { a: 0.9, tail: 0.6 }); ring(x, y - 6 * s, 10 * s, 3.2 * s, 1 * s, 0.85);
    line([x + 1 * s, y - 6 * s], [x + 11.5 * s, y - 14.5 * s], 1.5 * s, { a: 0.95, tail: 0.9 }); line([x + 3.5 * s, y - 5.6 * s], [x + 13.5 * s, y - 12.5 * s], 1.4 * s, { a: 0.95, tail: 0.9 });
  }
  function robe(fix, m, z, s, col) {                     // a kimono spread on its stand, on a lit face
    const f = (u, v) => P(m + u * s / 32, fix, z + v * s);
    line(f(0, -4), f(0, 21), 1.6, { a: 0.9, tail: 1 }); line(f(-5, -4), f(5, -4), 1.8, { a: 0.9, tail: 0.9 });
    const o = [f(-12, 20), f(12, 20), f(12.5, 8.5), f(6.6, 9.5), f(7.2, -1.5), f(-7.2, -1.5), f(-6.6, 9.5), f(-12.5, 8.5)];
    poly(o, col); poly([f(-12, 11.6), f(-6.6, 12.3), f(-6.6, 9.5), f(-12.5, 8.5)], PAL.paperL, 0.8); poly([f(12, 11.6), f(6.6, 12.3), f(6.6, 9.5), f(12.5, 8.5)], PAL.paperL, 0.8);
    poly([f(-6.9, 11.5), f(6.9, 11.5), f(6.9, 7), f(-6.9, 7)], PAL.ochre); poly([f(-3, 20.2), f(3, 20.2), f(0.6, 12)], PAL.paperL);
    for (const q of [[-9, 16], [9, 16], [-4, 3], [3.6, 1.6], [0.5, 4.4], [-5, 15]]) { const c = f(q[0], q[1]); ell(c[0], c[1], 1.3 * s, 1.2 * s, PAL.blossom); }
    trace(o); C.lineWidth = 1; C.strokeStyle = rgba(PAL.ink, 0.85); C.stroke(); beam(f(-13.5, 20.6), f(13.5, 20.6), 1.4, PAL.wood);
  }
  function rope(p, q, sag, w) {                          // straw rope with paper folds
    const pt = t => [lerp(p[0], q[0], t), lerp(p[1], q[1], t) + sag * Math.sin(t * Math.PI)], l = []; for (let i = 0; i <= 12; i++) l.push(pt(i / 12));
    brush(l, w + 1, { a: 0.9, raw: true, head: 0.6, tail: 0.6, wet: true }); brush(l, w, { col: '#dcc489', a: 1, raw: true, head: 0.6, tail: 0.6, wet: true });
    for (let i = 1; i < 12; i++) hair([l[i][0] - 0.7, l[i][1] + w * 0.4], [l[i][0] + 0.8, l[i][1] - w * 0.4], 0.6, PAL.woodD, 0.7);
    for (const t of [0.2, 0.5, 0.8]) { const c = pt(t), y = c[1] + w * 0.4; const z = [[c[0] - 1, y], [c[0] + 1.6, y], [c[0] + 1, y + 3], [c[0] + 2.4, y + 3], [c[0] + 1, y + 7], [c[0] - 1, y + 7], [c[0] - 0.2, y + 4], [c[0] - 1.7, y + 4]]; poly(z, PAL.paperL); trace(z); C.lineWidth = 0.5; C.strokeStyle = rgba(PAL.ink, 0.5); C.stroke(); }
  }
  function steps(b0, a0, a1, z, n, d) {                  // stone stair descending toward +b
    for (let i = n - 1; i >= 0; i--) box(a0, b0, a1, b0 + d * (i + 1), 0, z * (n - i) / (n + 1), { L: lt(PAL.stone, 0.25), R: PAL.stoneD, top: lt(PAL.stone, 0.5), w: 0.9, ink: 0.7 });
  }
  function bounds(p) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return [a, b, c, d]; }
  function water(pts, n) {
    puddle(pts, PAL.waterD); C.save(); curvy(pts); C.clip();
    const b = bounds(pts); C.fillStyle = grad([b[0], b[1]], [b[2], b[3]], lt(PAL.water, 0.35), PAL.waterD); C.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
    for (let i = 0; i < n; i++) { const x = lerp(b[0], b[2], 0.12 + rnd() * 0.66), y = lerp(b[1], b[3], 0.15 + rnd() * 0.75), l = 5 + rnd() * 10; brush([[x, y], [x + l / 2, y - 0.8], [x + l, y]], 1, { col: PAL.paperL, a: 0.75, tail: 0.1, head: 0.1, wet: true }); }
    C.restore();
  }
  function koi(x, y, s, f, col) {
    col = col || PAL.vermilion; brush([[x - 5 * s * f, y + 0.8 * s], [x, y - 0.8 * s], [x + 5 * s * f, y + 0.4 * s]], 3.4 * s, { col: col, a: 0.95, head: 0.15, tail: 0.6, peak: 0.7, wet: true });
    brush([[x - 4.5 * s * f, y + 0.6 * s], [x - 7.5 * s * f, y - 1.6 * s]], 1.6 * s, { col: col, a: 0.9, wet: true }); ell(x + 0.5 * s * f, y - 0.5 * s, 1.5 * s, 0.8 * s, PAL.paperL, 0.9);
  }
  function smoke(x, y, s) { for (const e of [[4, PAL.inkSoft, 0.16], [2, PAL.paperL, 0.5]]) { const v = R; brush([[x, y], [x + 3 * s, y - 6 * s], [x - 1 * s, y - 12 * s], [x + 5 * s, y - 19 * s]], e[0] * s, { col: e[1], a: e[2], head: 0.4, peak: 0.6, tail: 0.3, wet: true }); R = v; } }

  /* ---------------- the places ---------------- */
  const LIT = '#f0d58e', LITR = '#ecd08a';               // paper windows with a lamp behind them
  const B = {};

  B.hut = function (l) {
    ground(1, 1); shadow(0.17, 0.17, 0.83, 0.83);
    if (l > 1) bush(...P(0.16, 0.42), 5, 4.5, PAL.moss);
    const w = 13 + l, i = 0.18, wl = { L: '#eddcb8', R: '#cbb68f' };
    box(i, i, 1 - i, 1 - i, 0, w, Object.assign({ shade: 7 }, wl));
    door('L', 1 - i, 0.3, 0.54, 11); lattice('R', 1 - i, 0.34, 0.62, 4.5, 10, 3, 2, l > 1 ? LIT : PAL.paperL);
    if (l > 1) noren('L', 1 - i, 0.29, 0.55, 11, 5.5, 2, PAL.ochre);
    const o = { straw: 1, lines: 6, lift: 0.6, thick: 3.4, ew: 1.8, rw: 1.7, sag: 0.9 };
    let zr, r = 0.35;
    if (l === 1) hip(0.07, 0.07, 0.93, 0.93, w - 1, zr = w + 17, 'thatch', Object.assign({ inset: 0.28 }, o));
    else if (l === 2) {                                  // full loft with a smoke vent on the ridge
      hip(0.03, 0.03, 0.97, 0.97, w - 1, w + 22, 'thatch', Object.assign({ inset: 0.3 }, o));
      box(0.38, 0.4, 0.62, 0.6, w + 17, w + 25, Object.assign({ w: 1 }, wl)); quad('L', 0.6, 0.43, 0.57, w + 19, w + 23, PAL.dark);
      gable(0.28, 0.3, 0.72, 0.7, zr = w + 24, w + 32, 'thatch', { straw: 1, lines: 3, lift: 0.4, thick: 2, ew: 1.4, rw: 1.3, ov: 0.08 }); smoke(...P(0.5, 0.5, w + 33), 0.7);
    } else {
      hip(0.03, 0.03, 0.97, 0.97, w - 1, w + 13, 'thatch', o);
      box(0.28, 0.28, 0.72, 0.72, w + 4, w + 16, Object.assign({ shade: 4, w: 1.2 }, wl)); lattice('L', 0.72, 0.37, 0.63, w + 8, w + 14, 3, 1, LIT); lattice('R', 0.72, 0.37, 0.63, w + 8, w + 14, 3, 1, LITR);
      hip(0.13, 0.13, 0.87, 0.87, w + 15, zr = w + 33, 'thatch', Object.assign({}, o, { inset: 0.26 })); r = 0.39;
    }
    if (l !== 2) for (const t of [0, 0.5, 1]) {          // bamboo ridge cross-ties
      const q = P(lerp(r, 1 - r, t), 0.5, zr); line([q[0] - 3, q[1] + 3], [q[0] + 1.5, q[1] - 3.5], 1.5, { a: 0.95 }); line([q[0] + 3, q[1] + 2], [q[0] - 1, q[1] - 3.5], 1.3, { a: 0.9 });
    }
    if (l > 1) barrel(...P(0.9, 0.74), 0.8);
    if (l > 2) redLamp(...P(0.66, 0.86, 10), 0.8, PAL.vermilion);
    tuft(...P(0.12, 0.88), 0.8); tuft(...P(0.92, 0.28), 0.7);
  };

  B.machiya = function (l) {
    ground(2, 2); shadow(0.14, 0.14, 1.86, 1.76);
    const a0 = 0.16, a1 = 1.84, b0 = 0.2, b1 = 1.7, w = 23;
    box(a0, b0, a1, b1, 0, w, { shade: 10 });
    quad('L', b1, a0, a1, 0, 3, PAL.stoneD); quad('R', a1, b0, b1, 0, 7, PAL.woodD, 0.75);
    lattice('L', b1, 0.26, 0.82, 3.5, 16, 9, 2, '#ecd6a4'); door('L', b1, 0.9, 1.36, 17); noren('L', b1, 0.89, 1.37, 17, 8, 4, PAL.indigo, 1.1);
    lattice('L', b1, 1.44, 1.78, 3.5, 16, 5, 2, '#ecd6a4'); lattice('R', a1, 0.6, 1.2, 10, 17, 5, 2, PAL.paperL);
    if (l > 2) noren('L', b1 + 0.01, 0.24, 0.84, 17, 8, 5, PAL.indigo, 1.1);
    if (l === 1) gable(0.04, 0.04, 1.96, 1.86, w - 1, w + 29, 'tile', { lines: 13, lift: 3.5, ov: 0.14 });
    else {
      const u = w + 6, z = u + 13;                       // pent roof, then the upper floor set back
      hip(0.05, 0.05, 1.95, 1.86, w - 1, w + 23, 'tile', { lines: 13, lift: 3, inset: 0.6 });
      box(0.3, 0.3, 1.7, 1.52, u - 1, z, { shade: 7 });
      for (let k = 0; k < 3; k++) lattice('L', 1.52, 0.4 + k * 0.42, 0.74 + k * 0.42, u + 4, z - 3, 5, 1, k === 1 ? LIT : PAL.paperL, PAL.dark);
      lattice('R', 1.7, 0.62, 1.2, u + 4, z - 3, 5, 1, LIT, PAL.dark);
      gable(0.17, 0.14, 1.83, 1.7, z - 1, z + 25, 'tile', { lines: 11, lift: 3.5, ov: 0.12 });
      if (l > 2) {                                       // a lamp-lit lookout astride the ridge
        const k = z + 17; box(0.72, 0.68, 1.3, 1.16, k, k + 15, { shade: 5, w: 1.2 }); lattice('L', 1.16, 0.79, 1.23, k + 5, k + 12, 5, 1, LIT, PAL.dark); lattice('R', 1.3, 0.75, 1.09, k + 5, k + 12, 4, 1, LITR, PAL.dark);
        gable(0.6, 0.56, 1.42, 1.3, k + 14, k + 28, 'tile', { lines: 6, lift: 2.5, ov: 0.1, ew: 1.9, rw: 1.8 });
      }
    }
    if (l > 1) redLamp(...P(0.84, 1.84, 11), 1, PAL.vermilion);
    if (l > 2) redLamp(...P(1.42, 1.84, 11), 1, PAL.vermilion);
    barrel(...P(1.9, 1.62), 0.9); bush(...P(0.2, 1.88), 5, 4, PAL.moss);
  };

  B.rowhouse = function (l) {
    ground(2, 2); shadow(0.1, 0.1, 1.9, 1.16);
    const w = l === 3 ? 31 : 17, b1 = 1.1, doors = [PAL.plum, PAL.ochre, PAL.moss];
    box(0.12, 0.16, 1.88, b1, 0, w, { shade: 8, L: '#ead9ba', R: '#c6b290' });
    for (let k = 0; k < 3; k++) {
      const s = 0.2 + k * 0.57;
      door('L', b1, s, s + 0.22, 13); noren('L', b1, s - 0.01, s + 0.23, 13, 6, 2, doors[k]); lattice('L', b1, s + 0.27, s + 0.47, 5, 12, 3, 2, '#f0dcaa');
      if (k) line(P(s - 0.05, b1, w), P(s - 0.05, b1, 0), 1.3, { a: 0.7, tail: 0.9 });
      if (l === 3) lattice('L', b1, s + 0.05, s + 0.4, 20, 27, 4, 1, k === 1 ? LIT : PAL.paperL);
    }
    lattice('R', 1.88, 0.42, 0.78, 6, 12, 3, 2, PAL.paperL);
    if (l === 3) { box(0.12, 1.08, 1.88, 1.24, 15.5, 17, { L: PAL.wood, R: PAL.woodD, top: lt(PAL.wood, 0.3), w: 1 }); for (let k = 0; k <= 8; k++) line(P(0.14 + k * 0.215, 1.24, 22), P(0.14 + k * 0.215, 1.24, 17), 0.9, { a: 0.85 }); line(P(0.12, 1.24, 22), P(1.88, 1.24, 22), 1.3, { tail: 0.8 }); }
    gable(0.03, 0.03, 1.97, 1.28, w - 1, w + 19, 'board', { lines: 15, rows: 4, lift: 1, ov: 0.1, sag: 0.9 });
    for (let k = 0; k < 10; k++) { const t = 0.35 + (k % 2) * 0.32, a = 0.18 + k * 0.18, q = P(a, 0.655 + 0.62 * t, w + 19 - 20 * Math.pow(t, 0.9)); ell(q[0], q[1], 2.1, 1.5, PAL.stone); ring(q[0], q[1], 2.1, 1.5, 0.7, 0.8); }
    if (l > 1) for (const a of [0.55, 1.4]) { const z = w + 17; box(a - 0.14, 0.52, a + 0.14, 0.78, z - 3, z + 5, { w: 0.9, L: PAL.wood, R: PAL.woodD }); gable(a - 0.2, 0.44, a + 0.2, 0.86, z + 4, z + 11, 'board', { lines: 4, lift: 0.4, rw: 1.2, ew: 1.3, thick: 1.2 }); const q = P(a, 0.6, z + 12); smoke(q[0], q[1], 0.7); }
    /* the shared yard: washing, tub, pots */
    const pp = PAL.paperL, pl = lt(PAL.plum, 0.35);
    clothLine(0.2, l > 1 ? 1.45 : 1.15, 1.62, 17, 9, l > 1 ? [pp, pl, pp, lt(PAL.ochre, 0.3), pp] : [pp, pl, pp]);
    barrel(...P(1.72, 1.58), 1.05); if (l > 1) barrel(...P(1.85, 1.34), 0.8); if (l > 2) bush(...P(1.4, 1.88), 6, 4.5, PAL.moss);
    tuft(...P(0.12, 1.4), 0.9);
  };

  B.manor = function (l) {
    ground(3, 3, '#e4d9bf');
    gardenWall('L', 0.2, 0.12, 2.88, 11); gardenWall('R', 0.2, 0.12, 2.86, 11);
    pineTree(...P(0.5, 2.05), l > 1 ? 1.05 : 0.8, l > 1);
    shadow(0.62, 0.34, 2.6, 2.0);
    const w = 20, a0 = 0.72, a1 = 2.5, b0 = 0.5, b1 = 1.86;
    box(a0 - 0.1, b0 - 0.05, a1 + 0.08, b1 + 0.14, 0, 4, { L: PAL.stone, R: PAL.stoneD, top: lt(PAL.wood, 0.45), w: 1.2 });
    box(a0, b0, a1, b1, 4, w + 3, { shade: 9 });
    for (let k = 0; k < 4; k++) lattice('L', b1, a0 + 0.08 + k * 0.42, a0 + 0.44 + k * 0.42, 5, 17, 4, 3, k === 2 ? LIT : PAL.paperL, PAL.dark);
    for (let k = 0; k < 3; k++) lattice('R', a1, 0.62 + k * 0.4, 0.94 + k * 0.4, 5, 17, 3, 3, k === 1 ? LITR : PAL.paperD, PAL.dark);
    if (l < 3) formal(0.46, 0.22, 2.78, 2.12, w, w + 40, 'indigo', { lines: 14, lift: 5 });
    else {
      hip(0.46, 0.22, 2.78, 2.12, w, w + 27, 'indigo', { lines: 14, lift: 5, inset: 0.75 });
      const u = w + 10; box(1.02, 0.66, 2.2, 1.64, u, u + 17, { shade: 8 });
      for (let k = 0; k < 3; k++) lattice('L', 1.64, 1.1 + k * 0.36, 1.4 + k * 0.36, u + 6, u + 13, 4, 1, LIT, PAL.dark);
      lattice('R', 2.2, 0.8, 1.4, u + 6, u + 13, 5, 1, LITR, PAL.dark);
      formal(0.82, 0.42, 2.42, 1.88, u + 16, u + 47, 'indigo', { lines: 11, lift: 5 });
    }
    if (l > 1) { shadow(2.06, 2.12, 2.58, 2.6); box(2.06, 2.12, 2.6, 2.6, 0, 17, { shade: 6, w: 1.3 }); quad('L', 2.6, 2.16, 2.36, 0, 14, PAL.dark); lattice('R', 2.6, 2.22, 2.5, 7, 14, 3, 1, LIT, PAL.dark); hip(1.94, 2, 2.74, 2.76, 16, 34, 'indigo', { lines: 6, lift: 2.6, inset: 0.34, ew: 2, rw: 1.7 }); }
    else bush(...P(2.45, 2.42), 9, 7, PAL.moss);
    if (l > 2) bloomTree(...P(0.62, 2.62), 0.72, PAL.blossom, 0);
    for (let k = 0; k < 4; k++) { const q = P(1.42, 2.08 + k * 0.19); ell(q[0], q[1], 5.5, 2.6, lt(PAL.stone, 0.3)); ring(q[0], q[1], 5.5, 2.6, 0.8, 0.6); }
    /* front walls with the roofed gate between them */
    gardenWall('R', 2.88, 0.12, 2.86, 11); gardenWall('L', 2.88, 0.12, 1.08, 11); gardenWall('L', 2.88, 1.78, 2.9, 11);
    post(1.16, 2.84, 0, 20, 3, PAL.woodD); post(1.7, 2.84, 0, 20, 3, PAL.woodD);
    if (l > 1) for (const a of [1.16, 1.7]) redLamp(...P(a, 2.96, 10), 0.8, PAL.vermilion);
    if (l > 1) noren('L', 2.84, 1.2, 1.66, 17, 9, 3, PAL.indigo, 1.1);
    gable(0.98, 2.58, 1.88, 2.97, 18, 29, 'indigo', { lines: 8, lift: 2, ov: 0.06, rw: 1.7, ew: 1.9 });
  };

  B.paddy = function (l) {
    shadow(0.08, 0.08, 1.9, 1.92, 0.4);
    box(0.04, 0.04, 1.96, 1.96, 0, 4, { L: '#c2ab7c', R: '#a08a60', top: '#cdb98a', w: 1.5 });
    const cells = l === 1 ? [[0.14, 0.14, 1.86, 1.86]] : [[0.14, 0.14, 0.96, 0.96], [1.06, 0.14, 1.86, 0.96], [0.14, 1.06, 0.96, 1.86], [1.06, 1.06, 1.86, 1.86]];
    const gc = l === 3 ? '#cfae4b' : l === 2 ? '#8b9a4c' : '#97a75c';
    cells.forEach((q, ci) => {
      const p = [P(q[0], q[1], 3), P(q[2], q[1], 3), P(q[2], q[3], 3), P(q[0], q[3], 3)]; trace(p); C.fillStyle = grad(p[0], p[2], lt('#8fb0bb', 0.45), '#6f949f'); C.fill();
      poly([p[0], p[1], [p[1][0] - 2.4, p[1][1] + 1.6], [p[0][0], p[0][1] + 2.6], [p[3][0] + 2.4, p[3][1] + 1.6], p[3]], PAL.ink, 0.28);
      line(p[3], p[0], 1.3, { a: 0.7, tail: 0.6 }); line(p[0], p[1], 1.3, { a: 0.7, tail: 0.6 }); line(p[1], p[2], 1, { a: 0.5 }); line(p[3], p[2], 1, { a: 0.5 });
      for (let i = 0; i < 3; i++) { const c = P(lerp(q[0], q[2], 0.25 + rnd() * 0.4), lerp(q[1], q[3], 0.3 + rnd() * 0.5), 3); brush([c, [c[0] + 6, c[1] - 0.6], [c[0] + 13, c[1]]], 1.2, { col: PAL.paperL, a: 0.85, head: 0.1, tail: 0.1, wet: true }); }
      if (l === 3 && ci === 1) return;
      const st = l === 1 ? 0.3 : 0.2, h = l === 1 ? 6.5 : l === 2 ? 9 : 11;
      for (let b = q[1] + 0.13; b < q[3] - 0.04; b += st) for (let a = q[0] + 0.12; a < q[2] - 0.05; a += st * (l === 1 ? 0.62 : 0.78)) {
        const c = P(a, b, 3); ell(c[0] + 1, c[1] + 0.6, 2.6, 1, PAL.ink, 0.18);
        for (let k = -1; k <= 1; k++) brush([[c[0] + k * 0.6, c[1]], [c[0] + k * 1.6, c[1] - h * 0.6], [c[0] + k * (l === 3 ? 3.8 : 2.8) + jit(0.4), c[1] - h * (l === 3 && k ? 0.68 : 1)]], 1.5, { col: k > 0 ? dk(gc, 0.35) : k ? gc : dk(gc, 0.12), a: 1, tail: l === 3 ? 0.8 : 0.15, wet: true });
      }
    });
    if (l > 1) {                                         // scarecrow at the crossing of the banks
      const q = P(1.01, 1.01, 4), x = q[0], y = q[1]; line([x, y - 27], [x, y], 1.7, { tail: 1 }); line([x - 10, y - 17], [x + 10, y - 18], 1.5, { tail: 0.9 });
      poly([[x - 9, y - 19], [x + 9, y - 20], [x + 9.5, y - 15], [x + 4, y - 15], [x + 4.6, y - 6], [x - 4.6, y - 6], [x - 4, y - 14], [x - 9.5, y - 14]], PAL.indigo);
      brush([[x - 9.5, y - 14], [x - 4, y - 14], [x - 4.6, y - 6], [x + 4.6, y - 6], [x + 4, y - 15], [x + 9.5, y - 15]], 1, { a: 0.8 }); ell(x, y - 23, 3, 3.2, PAL.paperL); ring(x, y - 23, 3, 3.2, 0.8, 0.8);
      poly([[x - 7.5, y - 23.5], [x, y - 30], [x + 7.5, y - 23.5], [x, y - 22]], '#d9b769'); brush([[x - 8, y - 23.2], [x, y - 22], [x + 8, y - 23.2]], 1.5); line([x - 7.5, y - 23.5], [x, y - 30], 1); line([x + 7.5, y - 23.5], [x, y - 30], 1);
    }
    if (l > 2) {                                         // sheaves drying on a rail over the cut field
      post(1.16, 0.55, 3, 19, 1.8, PAL.woodD); post(1.8, 0.55, 3, 19, 1.8, PAL.woodD); beam(P(1.1, 0.55, 18), P(1.86, 0.55, 18), 1.8, PAL.wood);
      for (let k = 0; k < 6; k++) { const q = P(1.2 + k * 0.11, 0.56, 18); poly([[q[0] - 1.4, q[1] - 2], [q[0] + 1.4, q[1] - 2], [q[0] + 3, q[1] + 9], [q[0] - 3, q[1] + 9]], k % 2 ? '#d8b95e' : '#c9a548'); for (let j = -1; j <= 1; j++) hair([q[0] + j * 0.7, q[1]], [q[0] + j * 2.4, q[1] + 9], 0.7, PAL.woodD, 0.8); hair([q[0] - 1.8, q[1] + 1], [q[0] + 1.8, q[1] + 1], 1, PAL.ink, 0.8); }
    }
    tuft(...P(0.08, 1.92, 3), 0.9); tuft(...P(1.92, 1.9, 3), 0.9); tuft(...P(1.92, 0.12, 3), 0.8);
  };

  B.woodyard = function (l) {
    ground(2, 2, '#dcc8a2');
    for (let i = 0; i < 26; i++) { const p = P(0.2 + rnd() * 1.6, 0.9 + rnd() * 0.95); hair(p, [p[0] + 2.4, p[1] + jit(1)], 1.2, i % 2 ? '#edd6a6' : PAL.wood, 0.9); }
    if (l > 1) {                                         // open-fronted saw shed at the back
      const w = l > 2 ? 28 : 22, b1 = 0.86, a1 = l > 2 ? 1.88 : 1.6; shadow(0.12, 0.1, a1, b1);
      quad('L', 0.2, 0.16, a1 - 0.06, 0, w, PAL.dark); quad('R', a1 - 0.06, 0.2, b1 - 0.08, 0, w, mix(PAL.woodD, PAL.dark, 0.3));
      for (let k = 0; k < 7; k++) { const a = 0.28 + k * 0.18; line(P(a, 0.3, w - 2 - (k % 3) * 3), P(a + 0.04, 0.42, 0), 3, { col: k % 2 ? '#d8b582' : '#c29a66', a: 1, head: 1, tail: 1, wet: true }); hair(P(a + 0.055, 0.3, w - 3 - (k % 3) * 3), P(a + 0.095, 0.42, 0), 0.7, PAL.ink, 0.7); }
      for (const a of [0.18, (a1 + 0.1) / 2, a1 - 0.08]) post(a, b1 - 0.08, 0, w, 2.6, PAL.wood);
      for (let k = 0; k < 4; k++) hair(P(a1 - 0.06, 0.28 + k * 0.14, 0), P(a1 - 0.06, 0.28 + k * 0.14, w), 0.8, PAL.ink, 0.6);
      gable(0.04, 0.04, a1 + 0.06, b1 + 0.12, w - 1, w + 17, 'board', { lines: 12, rows: 4, lift: 1, sag: 0.9, ov: 0.1 });
    } else { shadow(0.2, 0.2, 1.2, 0.7, 0.6); stack(0.2, 1.4, 0.5, 5, 3); }
    shadow(0.2, 1.05, 1.3, 1.8, 0.7);
    if (l > 1) stack(0.2, 1.24, 1.38, 4.4, l > 2 ? 5 : 4); else stack(0.2, 1.24, 1.42, 5, 3);
    for (const a of [0.42, 1.02]) { const q = P(a, l > 2 ? 1.92 : 1.84, 0); line([q[0], q[1] - 9], [q[0], q[1] + 1], 1.9, { tail: 0.9 }); }
    /* trestle with a half-sawn beam */
    for (const b of [1.18, 1.6]) { line(P(1.5, b, 11), P(1.42, b, 0), 1.7); line(P(1.5, b, 11), P(1.62, b, 0), 1.7); }
    { const p = P(1.52, 1.02, 13), q = P(1.52, 1.78, 13); line(p, q, 6, { head: 1, tail: 1, wet: true }); line(p, q, 4.6, { col: '#d9b884', a: 1, head: 1, tail: 1, wet: true }); hair([p[0] + 1, p[1] + 1.4], [q[0] + 1, q[1] + 1.4], 1.3, PAL.woodD, 0.6);
      const s = P(1.52, 1.4, 13); poly([[s[0] - 3, s[1] - 9], [s[0] + 13, s[1] - 7], [s[0] + 13, s[1] - 4], [s[0] - 1, s[1] + 2]], lt(PAL.stone, 0.4)); brush([[s[0] - 3, s[1] - 9], [s[0] + 13, s[1] - 7]], 1.2); brush([[s[0] - 1, s[1] + 2], [s[0] + 13, s[1] - 4]], 1, { a: 0.8 }); line([s[0] + 12, s[1] - 10], [s[0] + 15, s[1] - 1], 2.4, { col: PAL.vermilion, a: 1, tail: 0.9 }); }
    if (l < 3) {                                         // chopping block and axe
      const q = P(1.76, 0.98); ell(q[0], q[1], 6, 3, PAL.woodD); poly([[q[0] - 6, q[1] - 5], [q[0] + 6, q[1] - 5], [q[0] + 6, q[1]], [q[0] - 6, q[1]]], PAL.woodD); ell(q[0], q[1] - 5, 6, 3, '#e8cfa0'); ring(q[0], q[1] - 5, 6, 3, 1, 0.9); ring(q[0], q[1] - 5, 3, 1.4, 0.6, 0.6); line([q[0] - 8, q[1] - 17], [q[0] + 1, q[1] - 6], 1.8, { col: PAL.woodD, a: 1, tail: 1 }); poly([[q[0] - 1, q[1] - 10], [q[0] + 4, q[1] - 7], [q[0] + 1, q[1] - 4], [q[0] - 2, q[1] - 6]], PAL.stoneD);
    } else {                                             // stacked planks and a trade flag
      for (let k = 0; k < 5; k++) box(1.32, 1.82, 1.92, 1.94, k * 2.6, k * 2.6 + 2.2, { L: '#dcbc8a', R: '#b08d63', top: '#ecd3a6', w: 0.7 }); banner(1.82, 0.98, 34, PAL.vermilion, 1);
    }
    tuft(...P(0.12, 1.88), 0.9);
  };

  B.teafield = function (l) {
    const col = l === 3 ? '#74893f' : PAL.moss; shadow(0.08, 0.08, 1.9, 1.92, 0.4);
    if (l < 3) ground(2, 2, '#d2c594');
    const terr = l === 3 ? [[0.04, 0.72, 15], [0.72, 1.36, 8], [1.36, 1.96, 2]] : [[0.04, 1.96, 0]];
    for (const t of terr) {
      if (l === 3) { box(0.04, t[0], 1.96, t[1], 0, t[2], { L: PAL.stone, R: PAL.stoneD, top: '#cfc28f', w: 1.2 }); if (t[2] > 4) for (let k = 0; k < 9; k++) { const q = P(0.12 + k * 0.2, t[1], t[2] * 0.45 * (1 + (k % 2) * 0.5)); hair(q, [q[0] + 5, q[1] + 2.6], 0.8, PAL.ink, 0.45); } }
      const n = l === 3 ? 2 : l === 1 ? 5 : 6;
      for (let i = 0; i < n; i++) {
        const b = lerp(t[0], t[1], (i + 0.5) / n - (l < 3 ? 0.02 : 0));
        hedge(0.16, l > 1 && b < 0.72 ? 1.2 : 1.8, b, t[2], l === 3 ? 6.2 : l === 2 ? 5.8 : 5.4, i % 2 ? col : lt(col, 0.07));
      }
      if (l > 1 && t[0] < 0.1) {                         // pickers' thatched shelter
        const z = l === 3 ? 15 : 0, a = 1.33, e = 1.84; if (!z) shadow(a, 0.14, e, 0.62, 0.8);
        box(a, 0.16, e, 0.62, z, z + 13, { shade: 7, L: '#e9d7b2', R: '#c6b18a', w: 1.2 }); quad('L', 0.62, a + 0.11, a + 0.33, z, z + 9.5, PAL.dark);
        hip(a - 0.11, 0.04, 1.96, 0.78, z + 12, z + 27, 'thatch', { inset: 0.26, straw: 1, lines: 5, lift: 0.5, thick: 2.8, ew: 1.5, rw: 1.5, sag: 0.9 });
      }
    }
    const basket = (a, b, s) => { const q = P(a, b); barrel(q[0], q[1], s, '#c8a766'); puddle(blob(q[0], q[1] - 8 * s, 3.6 * s, 2.4 * s, 0.15, 9), lt(PAL.moss, 0.12)); };
    basket(1.8, 1.84, 1.05); if (l > 1) basket(1.58, 1.9, 0.9);
    if (l > 2) { const q = P(1.74, 1.02, 8); parasol(q[0], q[1], 22, 12, lt(PAL.vermilion, 0.1)); } else tuft(...P(0.1, 1.88), 0.9);
  };

  B.weaver = function (l) {
    ground(2, 2); shadow(0.12, 0.1, 1.88, 0.98);
    const w = l === 3 ? 25 : 18, b1 = 0.92, I = PAL.indigo, i2 = lt(I, 0.45), i3 = lt(I, 0.22);
    box(0.14, 0.16, 1.86, b1, 0, w, { shade: 8, L: '#ecdfc6', R: '#cbbd9f' });
    door('L', b1, 0.3, 0.92, 14, PAL.dark);              // the loom, seen through the open front
    for (const a of [0.4, 0.62, 0.84]) hair(P(a, b1, 1), P(a, b1, 12), 1.5, '#d9b884', 1);
    quad('L', b1, 0.41, 0.83, 4, 9.5, i2); for (let k = 0; k < 5; k++) hair(P(0.42, b1, 4.6 + k), P(0.82, b1, 4.6 + k), 0.6, k % 2 ? PAL.paperL : I, 0.9);
    lattice('L', b1, 1.06, 1.7, 5, 13, 7, 2, LIT); lattice('R', 1.86, 0.34, 0.72, 5, 12, 3, 2, PAL.paperL);
    if (l < 3) gable(0.04, 0.04, 1.96, 1.1, w - 1, w + 19 + l, 'thatch', { lines: 13, straw: 1, lift: 0.6, thick: 3, sag: 0.9, ov: 0.12 });
    else gable(0.04, 0.04, 1.96, 1.1, w - 1, w + 22, 'indigo', { lines: 13, lift: 2.5, ov: 0.12 });
    if (l === 1) clothLine(0.3, 1.7, 1.52, 25, 19, [I, i2, I, i3], 1);
    if (l === 2) { clothLine(0.2, 1.8, 1.34, 30, 22, [i3, I, i2, I, i3], 1); clothLine(0.35, 1.5, 1.78, 20, 14, [I, i2, I], 1); }
    if (l === 3) { clothLine(0.16, 1.84, 1.3, 43, 36, [I, i2, I, i3, I, i2], 1); clothLine(0.24, 1.6, 1.76, 25, 18, [i3, I, i2, I], 1); }
    const v = P(1.82, 1.62); barrel(v[0], v[1], 1.2); ell(v[0], v[1] - 8.4, 3.6, 1.6, I);
    if (l > 1) { const u = P(1.7, 1.86); barrel(u[0], u[1], 0.95); ell(u[0], u[1] - 6.65, 2.8, 1.2, i3); }
  };

  B.noodle = function (l) {
    ground(1, 1); shadow(0.14, 0.14, 0.86, 0.86);
    const V = PAL.vermilion, w = l === 3 ? 31 : 17 + l, i = 0.15, wl = { L: '#ecdcbd', R: '#cbb692' };
    if (l === 1) {                                       // a street stall: open front, counter, posts
      quad('L', 0.3, i, 1 - i, 0, w, PAL.dark); quad('R', 1 - i, 0.2, 0.62, 0, w, PAL.woodD);
      box(i, 0.52, 1 - i, 1 - i, 0, 8, { L: PAL.wood, R: PAL.woodD, top: lt(PAL.wood, 0.4), w: 1.2 }); post(i, 1 - i, 0, w, 1.7, PAL.wood); post(1 - i, 1 - i, 0, w, 1.7, PAL.wood); post(1 - i, 0.2, 0, w, 1.6, PAL.wood);
      gable(0.04, 0.04, 0.96, 0.96, w - 1, w + 11, 'board', { lines: 7, rows: 3, lift: 1.4, ew: 1.9, rw: 1.6, ov: 0.08 });
    } else {
      box(i, i, 1 - i, 1 - i, 0, w, Object.assign({ shade: 7 }, wl)); door('L', 1 - i, 0.24, 0.62, 13); lattice('R', 1 - i, 0.3, 0.7, 5, 12, 4, 2, LIT);
      if (l === 3) { hip(0.05, 0.05, 0.95, 0.95, 16, 30, 'tile', { lines: 6, lift: 2, ew: 1.8, rw: 1.5 }); box(0.22, 0.22, 0.78, 0.78, 21, w, Object.assign({ shade: 5, w: 1.2 }, wl)); lattice('L', 0.78, 0.3, 0.7, 24, 29, 5, 1, LIT); lattice('R', 0.78, 0.3, 0.7, 24, 29, 4, 1, LIT); }
      const e = l === 3 ? 0.12 : 0.04; hip(e, e, 1 - e, 1 - e, w - 1, w + 13, 'tile', { lines: 7, lift: 2.4, inset: 0.3, ew: 2, rw: 1.7 });
    }
    noren('L', 0.88, 0.17, l === 1 ? 0.83 : 0.68, 15, 7.5, l === 1 ? 5 : 4, V, 1); if (l === 1) noren('R', 0.88, 0.3, 0.8, 15, 9, 3, V);
    redLamp(...P(0.9, 0.93, 10), 1.05, V); if (l > 1) redLamp(...P(0.94, 0.55, 10), 0.9, V);
    const t = P(0.5, 0.5, w + (l === 1 ? 14 : 17)), s = 0.95 + l * 0.08; steam(t[0] - 2, t[1] - 9 * s, 0.8);
  };

  B.teahouse = function (l) {
    ground(2, 2, '#dcd7b4'); shadow(0.2, 0.16, 1.7, 1.56);
    const a0 = 0.32, a1 = 1.56, b0 = 0.3, b1 = 1.4, w = 25, wl = { L: '#efe2c2', R: '#cfc09c' };
    box(0.18, 0.16, 1.72, 1.58, 0, 4.5, { L: PAL.woodD, R: dk(PAL.woodD, 0.3), top: '#d8bb8a', w: 1.2 });
    for (let k = 1; k < 7; k++) hair(P(0.18 + k * 0.22, 1.4, 4.5), P(0.18 + k * 0.22, 1.58, 4.5), 0.6, PAL.ink, 0.5);
    box(a0, b0, a1, b1, 4.5, w, Object.assign({ shade: 8 }, wl));
    { const c = P(0.68, b1, 14); ell(c[0], c[1], 7, 7, LIT); ring(c[0], c[1], 7, 7, 1.8, 0.92); hair([c[0], c[1] - 6], [c[0], c[1] + 6], 0.8); hair([c[0] - 6, c[1] - 2.5], [c[0] + 6, c[1] + 2.5], 0.8); brush([[c[0] - 5, c[1] + 3], [c[0] - 1, c[1] + 1], [c[0] + 2, c[1] - 4]], 1, { a: 0.7 }); }
    quad('L', b1, 1.04, 1.42, 4.5, 20, PAL.dark); noren('L', b1, 1.03, 1.43, 20, 11, 3, PAL.moss, 1.1);
    lattice('R', a1, 0.44, 0.86, 5, 17, 3, 4, PAL.paperL); lattice('R', a1, 0.88, 1.3, 5, 17, 3, 4, LIT);
    for (const q of [[1.69, 0.2], [0.2, 1.55], [0.95, 1.55], [1.69, 1.55]]) post(q[0], q[1], 4.5, w, 1.6, PAL.wood);
    if (l < 3) hip(0.05, 0.04, 1.79, 1.65, w - 1, w + 26 + l * 2, 'moss', { lines: 10, lift: 4.5, inset: l > 1 ? 0.56 : 0.85 });
    else {
      hip(0.05, 0.04, 1.79, 1.65, w - 1, w + 20, 'moss', { lines: 10, lift: 4.5, inset: 0.85 });
      const u = w + 9; box(0.52, 0.46, 1.38, 1.3, u, u + 13, Object.assign({ shade: 6, w: 1.3 }, wl)); lattice('L', 1.3, 0.6, 1.3, u + 4, u + 10, 7, 1, LIT); lattice('R', 1.38, 0.56, 1.2, u + 4, u + 10, 6, 1, LITR);
      hip(0.32, 0.26, 1.58, 1.5, u + 12, u + 36, 'moss', { lines: 8, lift: 4.5, inset: 0.62 });
    }
    if (l !== 2) { const q = P(l < 3 ? 0.92 : 0.95, l < 3 ? 0.845 : 0.88, l < 3 ? w + 28 : w + 45); line([q[0], q[1] - 8], [q[0], q[1] + 2], 3.4, { head: 0.3, tail: 1 }); ell(q[0], q[1] - 4, 2.8, 2.4, PAL.ink); }
    bench(1.0, 1.74, 1.52, 1.92, 6, PAL.vermilion); { const c = P(1.2, 1.83, 6); ell(c[0], c[1] - 1.6, 1.7, 1.7, PAL.moss); ell(c[0], c[1] - 2.8, 1.7, 0.8, PAL.paperL); }
    parasol(...P(1.72, 1.7), 27, 13, PAL.vermilion);
    if (l > 1) { bush(...P(0.22, 1.8), 7, 5.5, PAL.moss); rock(...P(0.5, 1.88), 4.4, 3.2); }
    if (l > 2) { stoneLamp(...P(1.86, 0.72), 0.5); redLamp(...P(0.24, 1.68, 13), 0.9, PAL.ochre); }
  };

  B.kimono = function (l) {
    ground(2, 2, '#e3d3c4'); shadow(0.14, 0.12, 1.88, 1.52);
    const M = PAL.plum, w = 23, b1 = 1.42; box(0.18, 0.18, 1.82, b1, 0, w, { shade: 8 });
    quad('L', b1, 0.28, 1.72, 0, 19, PAL.dark);
    for (let k = 0; k < 6; k++) { const a = 1.0 + k * 0.11; quad('L', b1, a, a + 0.085, 1, 7 + (k % 3), [PAL.ochre, PAL.indigo, PAL.blossom][k % 3]); }   // bolts on the shelf
    noren('L', b1 + 0.01, 0.26, 1.74, 19.5, 11.5, 7, M, 1.3); lattice('R', 1.82, 0.4, 1.16, 6, 14, 6, 2, PAL.paperL);
    if (l === 1) gable(0.04, 0.03, 1.96, 1.62, w - 1, w + 26, 'plum', { lines: 13, lift: 3.5, ov: 0.14 });
    else {
      hip(0.04, 0.03, 1.96, 1.62, w - 1, w + 20, 'plum', { lines: 13, lift: 3, inset: 0.6 });
      const u = w + 6, z = u + 15; box(0.34, 0.26, 1.66, 1.26, u, z, { shade: 7 }); for (let k = 0; k < 3; k++) lattice('L', 1.26, 0.42 + k * 0.4, 0.75 + k * 0.4, u + 5, z - 3, 4, 1, LIT, PAL.dark); lattice('R', 1.66, 0.44, 1.08, u + 5, z - 3, 6, 1, LITR, PAL.dark);
      if (l === 2) gable(0.2, 0.12, 1.8, 1.42, z - 1, z + 22, 'plum', { lines: 11, lift: 3.5, ov: 0.12 }); else formal(0.18, 0.1, 1.82, 1.44, z - 1, z + 31, 'plum', { lines: 11, lift: 5 });
    }
    robe(1.8, 0.5, 3, l > 1 ? 0.98 : 0.92, lt(M, l > 1 ? 0.1 : 0.18));
    if (l > 2) robe(1.84, 1.3, 3, 0.9, PAL.indigo);
    if (l > 1) banner(1.82, 1.66, 33, M, 1);
    else { const q = P(1.62, 1.76); [M, PAL.ochre, PAL.indigo].forEach((c, k) => { const x = q[0] - 4 + k * 4.6, y = q[1] - 2 + k * 0.8; ell(x, y, 2.2, 2.4, c); ring(x, y, 2.2, 2.4, 0.9, 0.8); ell(x, y, 0.7, 0.8, PAL.paperL); }); }
  };

  function stall(a, b, w, d, col, goods, z) {
    shadow(a, b, a + w - 0.06, b + d, 0.8);
    quad('L', b + 0.06, a + 0.04, a + w - 0.04, 0, z, mix(PAL.dark, PAL.woodD, 0.35)); quad('R', a + w - 0.03, b + 0.06, b + d * 0.5, 0, z, PAL.woodD);
    box(a + 0.03, b + d * 0.42, a + w - 0.03, b + d - 0.06, 0, 8, { L: PAL.wood, R: PAL.woodD, top: lt(PAL.wood, 0.45), w: 1 });
    const n = Math.round(w * 6.5); for (let i = 0; i < n; i++) { const q = P(a + 0.1 + (w - 0.2) * i / (n - 1), b + d * 0.68, 9.6); ell(q[0], q[1], 2.3, 2, i % 3 ? goods : lt(goods, 0.4)); ring(q[0], q[1], 2.3, 2, 0.6, 0.6); }
    for (const q of [[a + 0.03, b + d - 0.05], [a + w - 0.03, b + d - 0.05], [a + w - 0.03, b + 0.08]]) post(q[0], q[1], 0, z - 1, 1.3, PAL.wood);
    /* striped cloth awning, tilted to the front with a scalloped lip */
    const m = Math.max(4, Math.round(w * 7)), hi = z + 9, lo = z - 1, pt = (t, k) => P(a - 0.03 + (w + 0.06) * t, b + 0.02 + (d + 0.02) * k, lerp(hi, lo, k));
    poly([pt(1, 0), pt(1, 1), P(a + w + 0.03, b + 0.02, lo)], dk(col, 0.4));
    for (let i = 0; i < m; i++) { const c = i % 2 ? PAL.paperL : col, p = pt(i / m, 0), q = pt((i + 1) / m, 0), r = pt((i + 1) / m, 1), s = pt(i / m, 1); trace([p, q, r, s]); C.fillStyle = grad(p, s, dk(c, 0.12), c); C.fill(); C.beginPath(); C.moveTo(s[0], s[1]); C.lineTo(r[0], r[1]); C.lineTo(r[0], r[1] + 2.6); C.quadraticCurveTo((r[0] + s[0]) / 2, (r[1] + s[1]) / 2 + 6, s[0], s[1] + 2.6); C.closePath(); C.fillStyle = dk(c, 0.12); C.fill(); }
    brush([pt(0, 1), pt(1, 1)], 1.3, { a: 0.75, tail: 0.6 }); brush([pt(0, 0), pt(1, 0)], 1.8, { a: 0.9, tail: 0.6 }); line(pt(1, 0), pt(1, 1), 1.5, { a: 0.85 }); line(pt(0, 0), pt(0, 1), 1.2, { a: 0.75 });
  }
  B.market = function (l) {
    ground(3, 3, '#e7dabd');
    for (let i = 0; i < 24; i++) { const q = P(0.4 + rnd() * 2.2, 0.9 + rnd() * 1.8); ell(q[0], q[1], 4 + rnd() * 2, 2.1, lt(PAL.stone, 0.45), 0.8); ring(q[0], q[1], 5, 2.2, 0.6, 0.35); }
    const V = PAL.vermilion, O = PAL.ochre, I = PAL.indigo;
    if (l < 3) { stall(0.16, 0.16, 1.24, 0.72, V, '#c8743e', 19); stall(1.6, 0.16, 1.22, 0.72, O, PAL.moss, 19); }
    else {                                               // the hall with its bell loft
      shadow(0.3, 0.14, 2.7, 1.12); box(0.34, 0.2, 2.66, 1.06, 0, 24, { shade: 9 }); quad('L', 1.06, 0.44, 2.56, 0, 17, PAL.dark); for (let k = 0; k <= 5; k++) post(0.42 + k * 0.432, 1.06, 0, 23, 2, PAL.wood);
      noren('L', 1.07, 0.46, 2.54, 21, 12.5, 10, V, 1.4); lattice('R', 2.66, 0.36, 0.9, 6, 16, 4, 2, LIT);
      hip(0.14, 0.04, 2.86, 1.26, 23, 45, 'tile', { lines: 18, lift: 4, inset: 0.5 }); box(1.2, 0.36, 1.8, 0.92, 38, 58, { shade: 6, L: PAL.dark, R: dk(PAL.dark, 0.3), w: 1.3 });
      for (const q of [[1.2, 0.92], [1.8, 0.92], [1.8, 0.36]]) post(q[0], q[1], 40, 58, 1.7, V);
      { const q = P(1.5, 0.92, 46); ell(q[0], q[1] - 3, 4, 5, PAL.gold); ring(q[0], q[1] - 3, 4, 5, 1.1, 0.9); hair([q[0] - 4.5, q[1] + 1.4], [q[0] + 4.5, q[1] + 1.4], 1.6, PAL.ink, 0.9); }
      hip(1.0, 0.16, 2.0, 1.12, 57, 74, 'tile', { lines: 7, lift: 3.5, ew: 1.9, rw: 1.7 });
    }
    if (l > 1) stall(0.14, 1.34, 0.98, 0.66, I, PAL.paperL, 17);
    stall(l > 1 ? 1.86 : 1.7, 1.38, l > 1 ? 0.98 : 1.1, 0.7, l > 1 ? O : I, l > 1 ? '#b7603f' : PAL.paperL, 17);
    if (l > 1) stall(0.94, 2.14, 1.1, 0.7, V, PAL.moss, 17);
    const crate = (a, b, col) => { box(a, b, a + 0.26, b + 0.26, 0, 7, { L: PAL.wood, R: PAL.woodD, top: PAL.dark, w: 1 }); const q = P(a + 0.13, b + 0.13, 7); for (const d of [[0, -1.6], [-3.5, 0], [3.5, 0], [0, 1.6]]) { ell(q[0] + d[0], q[1] + d[1], 2.6, 2.3, col); ring(q[0] + d[0], q[1] + d[1], 2.6, 2.3, 0.6, 0.6); } };
    crate(0.3, 2.42, '#cf8a45'); crate(2.42, 2.4, PAL.moss); if (l < 2) crate(0.72, 2.5, '#b7603f');
    barrel(...P(2.36, 2.76), 1.1); banner(0.14, 2.8, 36, V, 1.15); banner(2.78, 2.74, 36, I, 1.15); if (l > 2) banner(0.12, 1.2, 38, O, 1.1);
  };

  B.pine = function (l) {
    const q = P(0.5, 0.52), x = q[0], y = q[1]; softSpot(x + 1, y + 1, 20, 9); ell(x, y, 17, 7.5, mix(PAL.moss, PAL.land, 0.45), 0.9);
    tuft(x - 13, y + 3, 0.8); tuft(x + 12, y + 4, 0.9);
    if (l > 2) rock(x - 9, y + 1, 6, 4.6);
    pineTree(x + (l > 2 ? 2 : 0), y + 1, [0, 0.86, 1.06, 1.24][l], l > 1);
    if (l > 1) rock(x + 9, y + 4, 4.6, 3.4);
    if (l > 2) rope([x - 5.5, y - 12], [x + 2.5, y - 12], 1.4, 2);
  };
  B.sakura = function (l) {
    const q = P(0.5, 0.54); softSpot(q[0] + 1, q[1] + 1, 21, 9.5); ell(q[0], q[1], 18, 8, mix(PAL.blossom, PAL.land, 0.45), 0.9);
    for (let i = 0; i < 16; i++) { const t = rnd() * TAU, r = Math.sqrt(rnd()); ell(q[0] + Math.cos(t) * r * 20, q[1] + Math.sin(t) * r * 9, 1.2, 0.8, lt(PAL.blossom, 0.25)); }
    bloomTree(q[0], q[1], [0, 0.95, 1.08, 1.2][l], PAL.blossom, l - 1);
    if (l > 1) bench(0.42, 0.84, 0.8, 0.94, 4.5, l > 2 ? PAL.vermilion : PAL.wood);
    if (l > 2) redLamp(q[0] - 12, q[1] - 13, 0.95, PAL.vermilion);
  };
  B.lantern = function (l) {
    const q = P(0.5, 0.5); softSpot(q[0] + 1, q[1] + 2, 15, 7);
    if (l > 1) box(0.2, 0.2, 0.8, 0.8, 0, l > 2 ? 5 : 3, { L: PAL.stone, R: PAL.stoneD, top: lt(PAL.stone, 0.35), w: 1.2 }); else ell(q[0], q[1] + 1, 14, 6, mix(PAL.moss, PAL.land, 0.5), 0.9);
    stoneLamp(q[0], q[1] - (l > 2 ? 5 : l > 1 ? 3 : 0) + 1, [0, 0.95, 1.12, 1.32][l], l > 1);
    if (l > 2) { bush(...P(0.2, 0.84), 5.5, 4.4, PAL.moss); bush(...P(0.88, 0.3), 5, 4, PAL.moss); } else tuft(...P(0.24, 0.8), 0.9); tuft(...P(0.84, 0.7), 0.9);
  };
  B.well = function (l) {
    const q = P(0.5, 0.52), x = q[0], y = q[1]; ell(x, y, 25, 12, lt(PAL.stone, 0.3), 0.85); softSpot(x + 1, y + 2, 20, 9.5);
    for (let i = 0; i < 9; i++) { const t = i / 9 * TAU; hair([x + Math.cos(t) * 18, y + Math.sin(t) * 8.6], [x + Math.cos(t) * 24, y + Math.sin(t) * 11.5], 0.8, PAL.ink, 0.4); }
    const top = 36;
    if (l > 1) for (const u of [x - 14, x + 14]) { line([u, y - top], [u, y - 1], 3.4, { head: 1, tail: 1, wet: true }); line([u, y - top], [u, y - 1], 2, { col: PAL.wood, a: 1, head: 1, tail: 1, wet: true }); }
    ell(x, y + 0.5, 13, 6.2, PAL.stoneD);                // stone ring
    poly([[x - 13, y - 10], [x + 1, y - 10], [x + 1, y + 6.7], [x - 7, y + 5.6], [x - 12, y + 2.6], [x - 13, y + 0.5]], PAL.stone); poly([[x + 1, y - 10], [x + 13, y - 10], [x + 13, y + 0.5], [x + 7, y + 6], [x + 1, y + 6.7]], PAL.stoneD);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) { const t = Math.PI * (0.1 + (i + j * 0.5) * 0.18), u = x + Math.cos(t) * 13, v = y + Math.sin(t) * 6.2; hair([u, v - 5 * j], [u, v - 5 * j - 5], 0.9, PAL.ink, 0.6); }
    brush([[x - 13, y - 4.6], [x - 7, y + 0.6], [x, y + 1.8], [x + 7, y + 0.6], [x + 13, y - 4.6]], 1, { a: 0.6 }); brush([[x - 13, y + 0.5], [x - 8, y + 5.3], [x, y + 6.7], [x + 8, y + 5.3], [x + 13, y + 0.5]], 1.8, { a: 0.9 });
    line([x - 13, y - 10], [x - 13, y + 0.5], 1.5, { tail: 0.9 }); line([x + 13, y - 10], [x + 13, y + 0.5], 1.5, { tail: 0.9 });
    ell(x, y - 10, 13, 6.2, lt(PAL.stone, 0.45)); ell(x, y - 9.6, 9, 4, dk(PAL.waterD, 0.45)); ell(x - 1.5, y - 8.8, 5, 1.6, PAL.water, 0.9); ring(x, y - 10, 13, 6.2, 1.6, 0.92); ring(x, y - 9.8, 9, 4, 1, 0.8);
    if (l === 1) { line([x - 16, y + 3], [x + 9, y - 31], 2.4, { col: PAL.woodD, a: 1, head: 1, tail: 0.6 }); hair([x + 8, y - 30], [x + 4, y - 14], 0.9, PAL.ink, 0.85); barrel(x + 4, y - 8, 0.95); }
    else {
      beam([x - 14, y - top + 6], [x + 14, y - top + 6], 2, PAL.wood); ell(x, y - top + 7, 3, 3, PAL.woodD); ring(x, y - top + 7, 3, 3, 1, 0.9); hair([x + 2, y - top + 8], [x + 2, y - 18], 0.9, PAL.ink, 0.85); barrel(x + 2, y - 12, 0.9);
      const e = l > 2 ? 0.06 : 0.12; gable(e, 0.14, 1 - e, 0.86, top - 3, top + 11 + (l > 2 ? 4 : 0), l > 2 ? 'indigo' : 'board', { lines: 7, rows: l > 2 ? 0 : 3, lift: l > 2 ? 2.5 : 1, ew: 2, rw: 1.6, ov: 0.08 });
      if (l > 2) { redLamp(x - 17, y - 20, 0.9, PAL.ochre); bush(...P(0.2, 0.84), 5.5, 4.4, PAL.moss); }
    }
    if (l < 3) tuft(...P(0.3, 0.88), 0.9); barrel(...P(0.88, 0.7), 0.75);
  };
  B.pond = function (l) {
    ground(2, 2, mix(PAL.moss, PAL.land, 0.55)); const c = P(1, 1);
    const sh = [[-47, 1], [-38, -13], [-15, -20], [8, -17], [30, -14], [46, -2], [36, 13], [14, 13], [-2, 20], [-26, 16]].map(q => [c[0] + q[0], c[1] + q[1]]);
    puddle(sh.map(q => [lerp(c[0], q[0], 1.05), lerp(c[1], q[1], 1.08) + 0.6]), PAL.stoneD); water(sh, 10);
    C.save(); curvy(sh); C.clip(); brush(sh.slice(0, 6).map(q => [q[0], q[1] + 3]), 5, { a: 0.24, wet: true }); C.restore();
    koi(c[0] - 14, c[1] + 6, 1.15, 1); koi(c[0] + 14, c[1] + 4, 1, -1, l > 1 ? PAL.gold : PAL.vermilion); if (l > 1) koi(c[0] - 26, c[1] - 1, 0.9, -1);
    const lily = (x, y, s, f) => { C.beginPath(); C.moveTo(x, y); C.ellipse(x, y, 5 * s, 2.5 * s, 0, 0.35, TAU - 0.15); C.closePath(); C.fillStyle = PAL.moss; C.fill(); C.lineWidth = 0.8; C.strokeStyle = rgba(PAL.ink, 0.7); C.stroke(); if (f) for (const d of [-2.4, 2.4, 0]) puddle(blob(x + d * s, y - 2.6 * s - (d ? 0 : 1.2), 1.9 * s, 2.7 * s, 0.05, 7), d ? PAL.blossom : lt(PAL.blossom, 0.55)); };
    lily(c[0] + 28, c[1] - 3, 1, l > 1); lily(c[0] + 20, c[1] - 8, 0.8); lily(c[0] - 4, c[1] + 14, 0.9, l > 2);
    [[-48, 3, 7, 5], [-37, 11, 5, 4], [-36, -14, 6, 4.4], [-14, -20, 5, 3.6], [8, -18, 7, 4.6], [32, -15, 5, 3.6], [47, -1, 7, 5], [36, 11, 5, 4], [15, 14, 6, 4], [-2, 20, 5, 3.6], [-25, 17, 7, 5]]
      .forEach((q, i) => rock(c[0] + q[0], c[1] + q[1], q[2], q[3], i % 3 ? PAL.stone : mix(PAL.stone, PAL.moss, 0.3)));
    if (l > 2) stoneLamp(...P(0.34, 0.34), 0.68, true);
    if (l > 1) {                                         // arched bridge, vermilion once restored
      const col = l > 2 ? PAL.vermilion : PAL.wood, ap = (t, d, z) => { const p = P(lerp(0.16, 1.84, t), 0.92 + d); return [p[0], p[1] - 14 * Math.sin(t * Math.PI) - (z || 0)]; }, arc = (d, z) => { const o = []; for (let i = 0; i <= 12; i++) o.push(ap(i / 12, d, z)); return o; };
      const rail = d => { for (let i = 0; i <= 6; i++) { const p = ap(i / 6, d, 0), q = ap(i / 6, d, 9); line(q, p, 2.4, { head: 1, tail: 1, wet: true }); line(q, p, 1.3, { col: col, a: 1, head: 1, tail: 1, wet: true }); } brush(arc(d, 8.5), 3, { a: 0.95, head: 0.9, tail: 0.9, wet: true, raw: true }); brush(arc(d, 8.7), 1.8, { col: col, a: 1, head: 0.9, tail: 0.9, wet: true, raw: true }); };
      rail(-0.13); poly(arc(-0.13).concat(arc(0.15).reverse()), '#dcc193'); for (let i = 1; i < 16; i++) hair(ap(i / 16, -0.13), ap(i / 16, 0.15), 0.7, PAL.ink, 0.5);
      const u = arc(0.15), v = arc(0.15, -4); poly(u.concat(v.slice().reverse()), dk(col, 0.25)); brush(v, 1.3, { a: 0.9, raw: true }); rail(0.15);
    }
    tuft(...P(0.18, 1.6), 1.2); tuft(...P(1.7, 0.3), 1.2); tuft(...P(1.84, 1.7), 1);
    if (l < 2) for (let k = 0; k < 5; k++) { const p = P(0.2, 0.62); brush([[p[0] + k * 2, p[1]], [p[0] + k * 2 + jit(1), p[1] - 10], [p[0] + k * 2.6 + jit(2), p[1] - 18 - rnd() * 6]], 1.1, { a: 0.85, col: dk(PAL.moss, 0.35) }); if (k % 2 === 0) line([p[0] + k * 2.5, p[1] - 19], [p[0] + k * 2.5, p[1] - 14], 2.6, { col: PAL.woodD, a: 1, tail: 0.9 }); }
  };
  B.garden = function (l) {
    const sand = '#efe8d8', maple = '#c4563c'; shadow(0.06, 0.06, 1.9, 1.94, 0.4); box(0.05, 0.05, 1.95, 1.95, 0, 3, { L: PAL.stone, R: PAL.stoneD, top: sand, w: 1.4 });
    C.save(); trace([P(0.1, 0.1, 3), P(1.9, 0.1, 3), P(1.9, 1.9, 3), P(0.1, 1.9, 3)]); C.clip();
    for (let k = 1; k < 17; k++) { const b = 0.1 + k * 0.108, o = []; for (let i = 0; i <= 10; i++) o.push(P(0.1 + i * 0.18, b + Math.sin(i * 0.9) * 0.018, 3)); brush(o, 1, { a: 0.3, head: 0.9, tail: 0.8, wet: true }); }
    const isl = [[0.66, 0.66, 0.36], [1.36, 1.3, 0.27]]; if (l > 1) isl.push([1.44, 0.5, 0.24]);
    for (const q of isl) { const c = P(q[0], q[1], 3); for (let k = 4; k >= 1; k--) { const r = q[2] + k * 0.075; ell(c[0], c[1], r * 45, r * 22.5, sand); ring(c[0], c[1], r * 45, r * 22.5, 1, 0.4); } ell(c[0], c[1], q[2] * 45, q[2] * 22.5, PAL.moss); ring(c[0], c[1], q[2] * 45, q[2] * 22.5, 1.3, 0.6); ell(c[0] - 2, c[1] - 1.5, q[2] * 34, q[2] * 15, lt(PAL.moss, 0.2), 0.8); }
    C.restore();
    if (l > 1) for (const f of [t => P(t, 0.1, 3), t => P(0.1, t, 3)]) {   // bamboo fence on the two far sides
      for (let k = 0; k <= 9; k++) { const p = f(0.1 + k * 0.2); line([p[0], p[1] - 10], p, 1.7, { col: '#a08c50', a: 1, head: 1, tail: 1 }); hair([p[0] + 0.9, p[1] - 10], [p[0] + 0.9, p[1]], 0.6, PAL.ink, 0.75); }
      const u = f(0.1), v = f(1.9); line([u[0], u[1] - 8], [v[0], v[1] - 8], 1.4, { a: 0.85, tail: 0.9 }); line([u[0], u[1] - 3], [v[0], v[1] - 3], 1.1, { a: 0.75, tail: 0.9 });
    }
    const g = P(0.66, 0.66, 3), k = P(1.36, 1.3, 3);
    if (l > 2) { bloomTree(g[0] - 6, g[1] - 2, 1, maple, 1); rock(g[0] + 8, g[1] + 1, 8, 9); rock(g[0] - 9, g[1] + 4, 6, 6); } else { rock(g[0] - 5, g[1] + 1, 8, 15); rock(g[0] + 7, g[1] + 4, 6, 6); }
    if (l > 1) { const s = P(1.44, 0.5, 3); stoneLamp(s[0], s[1], 0.72, true); }
    rock(k[0] - 1, k[1], 8, 6.5); if (l < 3) bloomTree(...P(0.42, 1.32, 3), l < 2 ? 0.55 : 0.85, maple, l - 1); if (l < 2) bush(...P(1.52, 1.22, 3), 5, 4, PAL.moss);
    if (l > 2) {                                         // water basin fed by a bamboo spout
      bush(k[0] + 9, k[1] + 2, 6, 5, PAL.moss); const p = P(0.46, 1.46, 3), x = p[0], y = p[1]; ell(x, y - 1, 6.5, 3.6, PAL.stoneD); poly([[x - 6.5, y - 7], [x + 6.5, y - 7], [x + 6, y], [x - 6, y]], PAL.stone); ell(x, y - 7, 6.5, 3.2, PAL.water); ring(x, y - 7, 6.5, 3.2, 1.3, 0.9); line([x - 6.5, y - 7], [x - 6, y], 1.2); line([x + 6.5, y - 7], [x + 6, y], 1.2); line([x - 11, y - 15], [x + 1, y - 11], 2.4, { col: PAL.moss, a: 1, tail: 0.9 }); hair([x + 1, y - 10], [x + 1, y - 6], 1, PAL.paperL, 0.95);
    }
  };

  function toriiGate(a0, a1, b, h, w, l) {
    const V = PAL.vermilion, over = 0.2, m = (a0 + a1) / 2;
    for (const a of [a0, a1]) {
      const p = P(a, b, 0), q = P(a, b, h), x = p[0], y = p[1], f = { head: 0.86, tail: 1.05, peak: 0.98, wet: true };
      softSpot(x + 2, y + 1, 11, 5); line(q, p, w + 1.6, f); line(q, p, w, Object.assign({ col: V, a: 1 }, f)); line([x + w * 0.27, q[1]], [x + w * 0.27, y], w * 0.38, { col: dk(V, 0.5), a: 0.7, head: 0.9, tail: 1, wet: true }); hair([x - w * 0.22, q[1] + 3], [x - w * 0.24, y - 6], w * 0.16, lt(V, 0.5), 0.8);
      poly([[x - w * 0.85, y - 5], [x + w * 0.85, y - 5], [x + w * 0.95, y + 1], [x, y + 3], [x - w * 0.95, y + 1]], l > 1 ? PAL.dark : PAL.stoneD); brush([[x - w * 0.95, y + 1], [x, y + 3], [x + w * 0.95, y + 1]], 1.4);
    }
    const bm = (z, o, t, col, c) => { const n = 12, u = [], d = []; for (let i = 0; i <= n; i++) { const k = i / n, p = P(lerp(a0 - o, a1 + o, k), b, z + c * Math.pow(Math.abs(2 * k - 1), 2.4)); u.push(p); d.push([p[0], p[1] + t]); } poly(u.concat(d.slice().reverse()), col); brush(d, 1.5, { a: 0.9, raw: true, tail: 0.7 }); brush(u, 1.2, { a: 0.85, raw: true, tail: 0.7 }); line(u[0], d[0], 1.3, { tail: 0.9 }); line(u[n], d[n], 1.4, { tail: 0.9 }); return u; };
    bm(h * 0.76, 0.1, 5, dk(V, 0.05), 0);
    const p = P(m, b, h - 1); poly([[p[0] - 4.5, p[1] - 2.2], [p[0] + 4.5, p[1] + 2.2], [p[0] + 4.5, p[1] + 14], [p[0] - 4.5, p[1] + 9.6]], l > 1 ? PAL.gold : PAL.paperL); brush([[p[0] - 4.5, p[1] - 2], [p[0] - 4.5, p[1] + 9.6], [p[0] + 4.5, p[1] + 14], [p[0] + 4.5, p[1] + 2]], 1.2, { raw: true }); line([p[0], p[1] + 2.5], [p[0], p[1] + 9.5], 1.5);
    bm(h + 1, 0.12, 4.6, V, 1.5); const u = bm(h + 6.5, over, 5, dk(PAL.dark, 0.25), 5); brush(u.map(q => [q[0], q[1] + 1.6]), 1.2, { col: PAL.stone, a: 0.7, raw: true, wet: true });
    if (l > 1) rope(P(a0 + 0.04, b + 0.04, h * 0.7), P(a1 - 0.04, b + 0.04, h * 0.7), 5, 3.2);
  }
  B.torii = function (l) {
    const i = 0.06; poly([P(i, i), P(2 - i, i), P(2 - i, 1 - i), P(i, 1 - i)], '#e6dcc6', 0.95);
    for (let k = 0; k < 4; k++) { const b = 0.14 + k * 0.23; poly([P(0.68, b), P(1.32, b), P(1.32, b + 0.18), P(0.68, b + 0.18)], lt(PAL.stone, 0.35)); line(P(0.68, b + 0.18), P(1.32, b + 0.18), 1.1, { a: 0.6 }); line(P(1.32, b), P(1.32, b + 0.18), 0.9, { a: 0.5 }); }
    line(P(i, 1 - i), P(2 - i, 1 - i), 1.2, { a: 0.4 });
    if (l > 2) toriiGate(0.46, 1.54, 0.2, 48, 4.6, 1);
    toriiGate(0.32, 1.68, l > 2 ? 0.66 : 0.5, [0, 46, 54, 62][l], [0, 5.2, 6, 6.6][l], l);
    if (l > 1) { stoneLamp(...P(0.16, 0.8), 0.5, false); stoneLamp(...P(1.86, 0.8), 0.5, false); } else { tuft(...P(0.14, 0.8), 1); tuft(...P(1.86, 0.74), 1); }
  };

  B.shrine = function (l) {
    ground(3, 3, '#ddd8bd'); const V = PAL.vermilion;
    for (let k = 0; k < 4; k++) { const b = 2.42 + k * 0.135; poly([P(1.2, b), P(1.8, b), P(1.8, b + 0.115), P(1.2, b + 0.115)], lt(PAL.stone, 0.4)); line(P(1.2, b + 0.115), P(1.8, b + 0.115), 0.9, { a: 0.5 }); }
    shadow(0.36, 0.3, 2.66, 2.16);
    box(0.4, 0.34, 2.62, 2.14, 0, 9, { L: PAL.stone, R: PAL.stoneD, top: lt(PAL.stone, 0.4), w: 1.5 });
    for (let k = 1; k < 9; k++) { const z = k % 2 ? 0 : 4.5; hair(P(0.4 + k * 0.247, 2.14, z), P(0.4 + k * 0.247, 2.14, z + 4.5), 0.8, PAL.ink, 0.45); hair(P(2.62, 0.34 + k * 0.2, z), P(2.62, 0.34 + k * 0.2, z + 4.5), 0.8, PAL.ink, 0.45); } hair(P(0.4, 2.14, 4.5), P(2.62, 2.14, 4.5), 0.8, PAL.ink, 0.5); hair(P(2.62, 0.34, 4.5), P(2.62, 2.14, 4.5), 0.8, PAL.ink, 0.5);
    steps(2.14, 1.16, 1.84, 9, 3, 0.09);
    const w = 33, b1 = 1.76, a1 = 2.26; box(0.74, 0.62, a1, b1, 9, w, { shade: 10 });
    lattice('L', b1, 0.82, 1.18, 11, 25, 4, 4, PAL.paperL, PAL.dark); lattice('L', b1, 1.82, 2.18, 11, 25, 4, 4, PAL.paperL, PAL.dark); quad('L', b1, 1.24, 1.76, 9, 27, PAL.dark); { const q = P(1.5, b1, 17); ell(q[0], q[1], 4.6, 5, PAL.gold); ring(q[0], q[1], 4.6, 5, 1.2, 0.9); }
    for (let k = 0; k < 3; k++) lattice('R', a1, 0.72 + k * 0.34, 1.0 + k * 0.34, 11, 25, 3, 4, k === 1 ? LITR : PAL.paperD, PAL.dark);
    for (const q of [[2.5, 0.5], [2.5, 1.25], [0.54, 2.0], [1.16, 2.0], [1.84, 2.0], [2.5, 2.0]]) post(q[0], q[1], 9, w, 3, V);
    beam(P(0.54, 2.0, 29), P(2.5, 2.0, 29), 2.6, V); beam(P(2.5, 0.5, 29), P(2.5, 2.0, 29), 2.4, dk(V, 0.2));
    for (const s of [[0.54, 1.12], [1.88, 2.5]]) { beam(P(s[0], 2.02, 15), P(s[1], 2.02, 15), 1.5, V); hair(P(s[0], 2.02, 12), P(s[1], 2.02, 12), 1.1, V, 1); } beam(P(2.52, 0.5, 15), P(2.52, 2, 15), 1.4, dk(V, 0.2));
    if (l < 3) formal(0.2, 0.14, 2.82, 2.34, w, w + 46, 'tile', { lines: 16, lift: 7, rw: 2.6, ew: 2.8 });
    else {
      hip(0.2, 0.14, 2.82, 2.34, w, w + 31, 'tile', { lines: 16, lift: 7, inset: 0.8, ew: 2.8 }); const u = w + 14; box(0.9, 0.7, 2.12, 1.76, u, u + 14, { shade: 7, L: V, R: dk(V, 0.3) });
      for (let k = 0; k < 4; k++) lattice('L', 1.76, 0.96 + k * 0.29, 1.19 + k * 0.29, u + 4, u + 11, 3, 1, LIT, PAL.dark); lattice('R', 2.12, 0.82, 1.6, u + 4, u + 11, 6, 1, LITR, PAL.dark);
      formal(0.6, 0.42, 2.42, 2.02, u + 13, u + 49, 'tile', { lines: 12, lift: 6.5, rw: 2.5, ew: 2.5 });
    }
    { const zr = l < 3 ? w + 46 : w + 63, r0 = l < 3 ? 0.84 : 1.05, r1 = l < 3 ? 2.18 : 1.97, bm = l < 3 ? 1.24 : 1.22;   // crossed finials and ridge billets
      for (let k = 1; k < 5; k++) { const q = P(lerp(r0, r1, k / 5), bm, zr + 2); line([q[0] - 4, q[1] - 0.5], [q[0] + 4, q[1] - 3], 3.2, { tail: 0.9, col: l > 1 ? PAL.woodD : PAL.ink, a: 1 }); }
      for (const a of [r0, r1]) { const q = P(a, bm, zr); line([q[0] - 6, q[1] + 4], [q[0] + 6, q[1] - 13], 2.8, { a: 0.95, tail: 0.9 }); line([q[0] + 6, q[1] + 4], [q[0] - 6, q[1] - 13], 2.8, { a: 0.95, tail: 0.9 }); if (l > 1) for (const d of [-5.8, 5.8]) ell(q[0] + d, q[1] - 12.6, 1.8, 1.8, PAL.gold); } }
    if (l > 1) rope(P(1.16, 2.04, 28), P(1.84, 2.04, 28), 4, 4);
    if (l > 1) bloomTree(...P(0.24, 2.3), 0.66, l > 2 ? PAL.blossom : '#8f9c5c', 1);
    stoneLamp(...P(0.92, 2.62), 0.74, l > 1); stoneLamp(...P(2.14, 2.62), 0.74, l > 1);
    if (l > 1) bush(...P(2.68, 2.5), 8, 6, PAL.moss); if (l > 2) { banner(1.02, 2.84, 34, V, 1); banner(2.02, 2.84, 34, V, 1); }
  };

  B.pagoda = function (l) {
    ground(3, 3, '#dcd9bd'); const V = PAL.vermilion, m = 1.4, n = l === 3 ? 5 : 3;
    shadow(0.5, 0.5, 2.34, 2.34);
    const base = l > 1 ? 11 : 7; box(0.5, 0.5, 2.3, 2.3, 0, base, { L: PAL.stone, R: PAL.stoneD, top: lt(PAL.stone, 0.4), w: 1.5 });
    for (let k = 1; k < 7; k++) { hair(P(0.5 + k * 0.257, 2.3, 0), P(0.5 + k * 0.257, 2.3, base), 0.8, PAL.ink, 0.38); hair(P(2.3, 0.5 + k * 0.257, 0), P(2.3, 0.5 + k * 0.257, base), 0.8, PAL.ink, 0.38); }
    steps(2.3, 1.14, 1.66, base, 3, 0.09);
    let z = base; const r0 = l === 1 ? 1.12 : 1.2;
    for (let i = 0; i < n; i++) {
      const r = r0 * (1 - i * (n === 5 ? 0.115 : 0.17)), b = r * 0.55, wall = i ? 14 : 22, e = z + wall, f = m + b;
      box(m - b, m - b, f, f, z, e, { shade: 7, w: 1.4 });
      for (const t of [-1, -0.34, 0.34, 1]) { post(m + b * t, f, z, e, 1.9, V); if (t < 1) post(f, m + b * t, z, e, 1.7, dk(V, 0.15)); }
      quad('L', f, m - b * 0.28, m + b * 0.28, z, z + wall * 0.7, i ? LIT : PAL.dark); if (!i) hair(P(m, f, z), P(m, f, z + wall * 0.7), 1, PAL.gold, 0.9); lattice('R', f, m - b * 0.26, m + b * 0.26, z + wall * 0.18, z + wall * 0.7, 3, 1, LITR, PAL.dark);
      if (i) { const c = b + 0.1, W = m - c, Q = m + c; for (const y of [2, 5]) { line(P(W, Q, z + y), P(Q, Q, z + y), 1.3, { col: V, a: 1, tail: 0.95 }); line(P(Q, W, z + y), P(Q, Q, z + y), 1.2, { col: dk(V, 0.2), a: 1, tail: 0.95 }); } hair(P(W, Q, z + 5.8), P(Q, Q, z + 5.8), 0.7, PAL.ink, 0.7); hair(P(Q, W, z + 5.8), P(Q, Q, z + 5.8), 0.7, PAL.ink, 0.7); }
      const last = i === n - 1; hip(m - r, m - r, m + r, m + r, e - 1, e + (last ? 24 : r * 21), 'tile', { lines: Math.max(6, Math.round(r * 9)), lift: 7.5 - i * 0.4, ew: 2.8, rw: 2.3, sag: 0.68 });
      for (const q of [[m - r, m + r], [m + r, m + r], [m + r, m - r]]) { const c = P(q[0], q[1], e + 3.5); hair(c, [c[0], c[1] + 4], 0.7, PAL.ink, 0.8); ell(c[0], c[1] + 5.2, 1.4, 1.8, PAL.gold); }
      z = last ? e + 23 : e + r * 21 * 0.36;
    }
    const q = P(m, m, z), x = q[0], y = q[1], h = l === 3 ? 27 : 21; line([x, y - h], [x, y + 2], 2.4, { head: 0.3, tail: 1 }); for (let k = 0; k < (l === 3 ? 6 : 4); k++) { const v = y - 4 - k * 3.1, w = 4.4 - k * 0.45; hair([x - w, v], [x + w, v], 1.8, PAL.ink, 0.95); hair([x - w * 0.8, v - 0.2], [x + w * 0.8, v - 0.2], 0.8, PAL.gold, 1); } ell(x, y - h, 2, 2.4, PAL.gold); ring(x, y - h, 2, 2.4, 0.8, 0.9);
    if (l > 1) pineTree(...P(0.28, 2.34), 0.72, true); else bush(...P(0.34, 2.5), 8, 6, PAL.moss);
    stoneLamp(...P(0.92, 2.7), 0.66, l > 1); if (l > 1) { stoneLamp(...P(1.94, 2.7), 0.66, true); bush(...P(2.68, 1.1), 7, 5.5, PAL.moss); }
    if (l > 2) bloomTree(...P(2.62, 2.0), 0.66, PAL.blossom, 0); else bush(...P(2.64, 2.1), 8, 6, PAL.moss);
  };

  /* ---------------- sprite cache ---------------- */
  /* footprint w, h and the tallest level's height above the north corner */
  const DIM = { hut: [1, 1, 64], machiya: [2, 2, 100], rowhouse: [2, 2, 76], manor: [3, 3, 100], paddy: [2, 2, 40], woodyard: [2, 2, 58], teafield: [2, 2, 56], weaver: [2, 2, 62],
    noodle: [1, 1, 78], teahouse: [2, 2, 92], kimono: [2, 2, 94], market: [3, 3, 90], pine: [1, 1, 78], sakura: [1, 1, 72], lantern: [1, 1, 64], well: [1, 1, 64], pond: [2, 2, 44], garden: [2, 2, 62], torii: [2, 1, 84], shrine: [3, 3, 126], pagoda: [3, 3, 190] };
  const cache = new Map(), CACHE_MAX = 420;

  /* Scales snap UP to eighths, so common zooms are exact and the rest shrink slightly.
     w,h stay in world px: always draw with drawImage(canvas, x-ax, y-ay, w, h). */
  const snap = s => clamp(Math.ceil((+s || 1) * 8 - 0.02) / 8, 0.25, 6);
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  function cached(key, make) {                           // least recently used goes first
    let v = cache.get(key);
    if (v) { cache.delete(key); cache.set(key, v); return v; }
    v = make(); cache.set(key, v);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return v;
  }
  function paintOn(ctx, seed, fn) {                      // run a painter without disturbing nested state
    const pc = C, pr = R; C = ctx; R = seedFrom(seed); C.lineJoin = 'round'; C.lineCap = 'round';
    try { fn(); } finally { C = pc; R = pr; }
  }
  function bake(x0, y0, x1, y1, s, seed, fn) {           // world box -> canvas whose anchor lands on whole pixels
    const l = Math.ceil(-x0 * s), t = Math.ceil(-y0 * s), cv = canvas(l + Math.ceil(x1 * s), t + Math.ceil(y1 * s));
    const c = cv.getContext('2d'); c.setTransform(s, 0, 0, s, l, t); paintOn(c, seed, fn);
    return { canvas: cv, ax: l / s, ay: t / s, w: cv.width / s, h: cv.height / s };
  }
  /* the last pass: pigment pools and paper tooth, laid only where something is already painted */
  function finish(w, h, z) {
    C.save(); C.globalCompositeOperation = 'source-atop';
    const x0 = -32 * h, x1 = 32 * w, y0 = -16 - z, y1 = 16 * (w + h - 1);
    C.fillStyle = rgba(PAL.paper, 0.07); C.fillRect(x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16);
    for (let i = 0; i < 7 * Math.max(w, h); i++) {
      const x = lerp(x0, x1, rnd()), y = lerp(y0, y1, 0.2 + rnd() * 0.8), r = 9 + rnd() * 15, wet = i % 2, g = C.createRadialGradient(x, y, r * 0.2, x, y, r), c = wet ? PAL.ink : PAL.paperL, a = wet ? 0.13 : 0.1;
      g.addColorStop(0, rgba(c, a)); g.addColorStop(0.55, rgba(c, a * 0.7)); g.addColorStop(1, rgba(c, 0)); C.fillStyle = g; C.fillRect(x - r, y - r, r * 2, r * 2);
    }
    C.globalAlpha = 0.75; C.fillStyle = C.createPattern(grainTile(), 'repeat'); C.fillRect(x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16);
    C.restore();
  }
  /* Turns coloured pigment into ink on paper: light and dark become a scale from cream to warm black, most
     colour drains away, and only reds stay strong, the way a seal does on a scroll. Opacity is untouched. */
  function sumi(tone, keep) {
    const cv = C.canvas, im = C.getImageData(0, 0, cv.width, cv.height), d = im.data, ink = [27, 23, 21], pap = [245, 238, 223];
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2], l = 0.299 * r + 0.587 * g + 0.114 * b;
      const red = clamp((r - Math.max(g, b) - 28) / 55, 0, 1), k = keep + (0.92 - keep) * red;
      let q = clamp((l / 255 - 0.17) / 0.66, 0, 1); q = q * q * (3 - 2 * q) * 0.55 + q * 0.45;
      const m = tone * (1 - red * 0.75);
      for (let c = 0; c < 3; c++) d[i + c] = clamp(lerp(l, ink[c] + (pap[c] - ink[c]) * q, m) + (d[i + c] - l) * k, 0, 255);
    }
    C.putImageData(im, 0, 0);
  }
  function sprite(type, lvl, scale) {
    const s = snap(scale); lvl = clamp(Math.round(lvl) || 1, 1, 3);
    if (!B[type]) return cached('road|' + s, () => bake(-34, -20, 34, 20, s, 'road', () => roadTile(10, 0)));
    const d = DIM[type];
    return cached(type + '|' + lvl + '|' + s, () => bake(-32 * d[1] - 6, -18 - d[2], 32 * d[0] + 6, 16 * (d[0] + d[1] - 1) + 6, s, type + lvl, () => { loaded = true; try { B[type](lvl); } finally { loaded = false; } finish(d[0], d[1], d[2]); sumi(1, 0.34); }));
  }

  function site(w, h, scale) {
    const s = snap(scale); w = w || 1; h = h || 1; const H = 22 + 9 * Math.max(w, h), bam = '#c9b06d';
    return cached('site|' + w + 'x' + h + '|' + s, () => bake(-32 * h - 6, -30 - H, 32 * w + 6, 16 * (w + h - 1) + 6, s, 'site' + w + h, () => {
      const i = 0.14, a1 = w - i, b1 = h - i, na = w * 2, nb = h * 2, mid = H * 0.5; ground(w, h, '#e2d3b0'); shadow(i, i, a1, b1, 0.7);
      const pole = (a, b, z) => { const p = P(a, b, 0), q = P(a + jit(0.012), b, z); line(q, p, 2.3, { head: 0.9, tail: 1, wet: true }); line(q, p, 1.2, { col: bam, a: 1, head: 0.9, tail: 1, wet: true }); };
      const rail = (p, q) => { line(p, q, 1.9, { head: 1, tail: 0.95, wet: true }); line(p, q, 0.9, { col: bam, a: 1, head: 1, tail: 0.95, wet: true }); };
      for (let k = 0; k <= na; k++) pole(lerp(i, a1, k / na), i, H); for (let k = 1; k <= nb; k++) pole(i, lerp(i, b1, k / nb), H);
      rail(P(i, i, H - 4), P(a1, i, H - 4)); rail(P(i, i, H - 4), P(i, b1, H - 4));
      const c = i + 0.14; box(c, c, w - c, h - c, 0, mid * 1.05, { L: '#eadcbe', R: '#cdbb96', top: '#d9c9a4', w: 1.2 });   // half-raised frame
      for (let k = 0; k <= na; k++) post(lerp(c, w - c, k / na), h - c, 0, H * 0.8, 1.7, PAL.wood); for (let k = 1; k <= nb; k++) post(w - c, lerp(h - c, c, k / nb), 0, H * 0.8, 1.6, PAL.wood);
      beam(P(c, h - c, H * 0.8), P(w - c, h - c, H * 0.8), 2, PAL.wood); beam(P(w - c, c, H * 0.8), P(w - c, h - c, H * 0.8), 1.9, PAL.woodD);
      box(i, b1 - 0.12, a1, b1, mid, mid + 2, { L: PAL.wood, R: PAL.woodD, top: '#dcc193', w: 0.9 }); box(a1 - 0.12, i, a1, b1, mid, mid + 2, { L: PAL.wood, R: PAL.woodD, top: '#d0b484', w: 0.9 });
      for (let k = 0; k <= na; k++) pole(lerp(i, a1, k / na), b1, H + (k % 2) * 3); for (let k = 0; k < nb; k++) pole(a1, lerp(i, b1, k / nb), H + (k % 2) * 3);
      rail(P(i - 0.05, b1, H - 4), P(a1 + 0.04, b1, H - 4)); rail(P(a1, i - 0.05, H - 4), P(a1, b1 + 0.04, H - 4)); rail(P(i, b1, 3), P(lerp(i, a1, 0.5), b1, H - 5));
      for (let k = 0; k <= na; k++) { const q = P(lerp(i, a1, k / na), b1, H - 4); line([q[0] - 2, q[1] - 1.5], [q[0] + 2, q[1] + 1.5], 1.2, { col: PAL.paperD, a: 1 }); }
      /* an indigo dust sheet on the shaded side, and a ladder */
      const e0 = P(a1, lerp(i, b1, 0.85), H - 4), e1 = P(a1, lerp(i, b1, 0.15), H - 4), dz = mid - 6; poly([e0, e1, [e1[0], e1[1] + dz], [e0[0], e0[1] + dz + 1.5]], lt(PAL.indigo, 0.3));
      const f0 = [lerp(e0[0], e1[0], 0.4), lerp(e0[1], e1[1], 0.4)], f1 = [lerp(e0[0], e1[0], 0.6), lerp(e0[1], e1[1], 0.6)]; poly([f0, f1, [f1[0], f1[1] + dz], [f0[0], f0[1] + dz]], PAL.ink, 0.12); brush([[e0[0], e0[1] + dz + 1.5], [e1[0], e1[1] + dz]], 1.2, { a: 0.75 });
      const g0 = lerp(i, a1, 0.6), g1 = lerp(i, a1, 0.72), b2 = b1 + 0.1; line(P(g0, b2, 0), P(g1, b1, mid), 1.5); line(P(g0 + 0.13, b2, 0), P(g1 + 0.13, b1, mid), 1.5); for (let k = 1; k < 6; k++) { const t = k / 6, p = P(lerp(g0, g1, t), b2 - 0.1 * t, mid * t); hair(p, [p[0] + 4.2, p[1] + 2.1], 1.1, PAL.ink, 0.9); }
    }));
  }

  /* ---------------- ground tiles ---------------- */
  const O = 0.022;                                       // overdraw so neighbours leave no seam
  function tileBase(col) { poly([P(-O, -O), P(1 + O, -O), P(1 + O, 1 + O), P(-O, 1 + O)], col); }
  function landTile(v) {
    tileBase(PAL.land);
    for (let i = 0; i < 5; i++) { const q = P(0.3 + rnd() * 0.4, 0.3 + rnd() * 0.4); ell(q[0], q[1], 6 + rnd() * 6, 2.5 + rnd() * 2.5, rnd() < 0.5 ? PAL.moss : PAL.paperL, 0.06); }
    for (let i = 0; i < 6; i++) { const p = P(0.12 + rnd() * 0.76, 0.12 + rnd() * 0.76); hair(p, [p[0] + 1.5 + rnd() * 3, p[1] - 0.4], 0.7, PAL.moss, 0.4); }
    if (v % 3 === 0) tuft(...P(0.3 + rnd() * 0.4, 0.3 + rnd() * 0.4), 0.75, dk(PAL.moss, 0.12), 0.65);
    if (v === 4) { const q = P(0.4 + rnd() * 0.3, 0.5); ell(q[0], q[1], 2.2, 1.4, PAL.stone); ring(q[0], q[1], 2.2, 1.4, 0.7, 0.5); }
    if (v === 7) for (let i = 0; i < 3; i++) { const q = P(0.35 + rnd() * 0.3, 0.35 + rnd() * 0.3); ell(q[0], q[1], 1.1, 1, i ? PAL.blossom : PAL.paperL); hair(q, [q[0], q[1] + 2.4], 0.5, PAL.moss, 0.8); }
  }
  function lockedTile(v) {                               // land whose ink was washed away
    tileBase('#e6dfd0');
    if (v % 3 === 0) for (let i = 0; i < 4; i++) { const q = P(0.3 + rnd() * 0.4, 0.3 + rnd() * 0.4); ell(q[0], q[1], 7 + rnd() * 6, 2.4 + rnd() * 2, i % 2 ? '#9fa3a0' : PAL.paperL, 0.05); }
    if (v % 4 === 1) { const q = P(0.2 + rnd() * 0.3, 0.5 + rnd() * 0.2); brush([q, [q[0] + 8, q[1] - 1.6], [q[0] + 18, q[1] + 0.4]], 1.6, { a: 0.03, head: 0.1, tail: 0.1 }); }
  }
  function roadTile(mask, v) {
    landTile(1); const lo = 0.1, hi = 0.9, k = 0.09, n = mask & 1, e = mask & 2, s = mask & 4, w = mask & 8, X = 1 + O, p = [], segs = [];
    let cur = [];                                        // walk the outline; ink only the kerbs, not the joins
    const add = (a, b) => { p.push(P(a, b)); cur.push(P(a, b)); }, cut = () => { segs.push(cur); cur = []; };
    if (n) { add(lo, -O); cut(); add(hi, -O); } if (n || e) add(hi, lo); else { add(hi - k, lo); add(hi, lo + k); }
    if (e) { add(X, lo); cut(); add(X, hi); } if (e || s) add(hi, hi); else { add(hi, hi - k); add(hi - k, hi); }
    if (s) { add(hi, X); cut(); add(lo, X); } if (s || w) add(lo, hi); else { add(lo + k, hi); add(lo, hi - k); }
    if (w) { add(-O, hi); cut(); add(-O, lo); } if (w || n) add(lo, lo); else { add(lo, lo + k); add(lo + k, lo); }
    if (segs.length) segs[0] = cur.concat(segs[0]); else { cur.push(cur[0]); segs.push(cur); }
    poly(p, PAL.road);
    C.save(); trace(p); C.clip();
    for (let i = 0; i < 6; i++) { const q = P(0.2 + rnd() * 0.6, 0.2 + rnd() * 0.6); ell(q[0], q[1], 5 + rnd() * 5, 2 + rnd() * 2, i % 2 ? PAL.paperL : PAL.wood, 0.13); }
    for (let i = 0; i < 2 + v; i++) { const q = P(0.2 + rnd() * 0.6, 0.2 + rnd() * 0.6), r = 2.6 + rnd() * 2; puddle(blob(q[0], q[1], r, r * 0.5, 0.14, 8), '#d8ccb1'); ring(q[0], q[1], r, r * 0.5, 0.6, 0.32); }   // worn flags
    for (let i = 0; i < 6; i++) { const q = P(0.15 + rnd() * 0.7, 0.15 + rnd() * 0.7); hair(q, [q[0] + 2.4, q[1] + jit(0.5)], 0.6, PAL.woodD, 0.35); }
    C.restore();
    for (const g of segs) for (let i = 0; i < g.length - 1; i++) line(g[i], g[i + 1], 1.5, { a: 0.5, col: PAL.dark, head: 0.85, tail: 0.75, wet: true });
  }
  function ctxScale(ctx) { if (ctx.getTransform) { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) || 1; } return 1; }
  function drawTile(ctx, wx, wy, kind, seed, mask) {
    const s = snap(ctxScale(ctx)), h = seedFrom('t' + (seed || 0)); mask = (mask || 0) & 15;
    const road = kind === 'road', v = h % (road ? 4 : 8), name = road ? 'R' + mask + '.' + v : (kind === 'locked' ? 'K' : 'L') + v;
    const t = cached(name + '|' + s, () => bake(-34, -20, 34, 20, s, name, () => { if (road) roadTile(mask, v); else if (kind === 'locked') lockedTile(v); else landTile(v); sumi(0.12, 0.62); }));
    ctx.drawImage(t.canvas, wx - t.ax, wy - t.ay, t.w, t.h);
  }

  /* ---------------- paper backdrop ---------------- */
  let grain = null, sheet = null;
  function grainTile() {
    if (grain) return grain; const n = 192, cv = canvas(n, n), c = cv.getContext('2d'), im = c.createImageData(n, n), pr = R; R = 77;
    for (let i = 0; i < im.data.length; i += 4) { const k = rnd(), d = k < 0.5 ? 60 : 255; im.data[i] = d; im.data[i + 1] = d * 0.96; im.data[i + 2] = d * 0.88; im.data[i + 3] = Math.abs(k - 0.5) * 34; }
    c.putImageData(im, 0, 0); R = pr; return (grain = cv);
  }
  function paper(ctx, w, h) {                            // painted once per size, then blitted
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); const s = clamp(ctxScale(ctx), 0.5, 2), k = w + 'x' + h + 'x' + s;
    if (!sheet || sheet.k !== k) { const cv = canvas(Math.ceil(w * s), Math.ceil(h * s)), c = cv.getContext('2d'); c.scale(s, s); paintOn(c, 'paper', () => paintPaper(w, h)); sheet = { k: k, cv: cv }; }
    ctx.drawImage(sheet.cv, 0, 0, w, h);
  }
  function paintPaper(W, H) {
    C.fillStyle = PAL.paper; C.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { const x = rnd() * W, y = rnd() * H, r = 90 + rnd() * 260, g = C.createRadialGradient(x, y, 0, x, y, r), d = rnd() > 0.5 ? '#b4a892' : '#fffcf4'; g.addColorStop(0, rgba(d, 0.09)); g.addColorStop(1, rgba(d, 0)); C.fillStyle = g; C.fillRect(x - r, y - r, r * 2, r * 2); }
    { const x = W * 0.76, y = H * 0.13, r = Math.min(W, H) * 0.052; ell(x, y, r, r, PAL.vermilion, 0.26); ell(x + r * 0.05, y + r * 0.04, r * 0.93, r * 0.94, PAL.vermilion, 0.14); }
    /* ranges, far to near: each is dark along its crest and dissolves into mist */
    const range = (base, amp, fr, ph, a, col) => {
      const pts = [], n = Math.max(40, Math.floor(W / 9)), k = Math.max(0.55, W / 1100);
      for (let i = 0; i <= n; i++) { const t = i / n * k; pts.push([i / n * W, base - amp * (0.62 * Math.pow(Math.abs(Math.sin(t * fr * 3.1 + ph)), 1.5) + 0.26 * Math.abs(Math.sin(t * fr * 7.7 + ph * 2.1)) + 0.07 * Math.sin(t * fr * 31 + ph * 3.7) + 0.03 * Math.sin(t * fr * 83 + ph))]); }
      C.beginPath(); C.moveTo(0, base + amp * 1.3); for (const p of pts) C.lineTo(p[0], p[1]); C.lineTo(W, base + amp * 1.3); C.closePath();
      const g = C.createLinearGradient(0, base - amp, 0, base + amp * 1.1); g.addColorStop(0, rgba(col, a)); g.addColorStop(0.5, rgba(col, a * 0.5)); g.addColorStop(1, rgba(col, 0)); C.fillStyle = g; C.fill();
      for (let i = 0; i < pts.length - 6; i += 5 + Math.floor(rnd() * 9)) { const seg = pts.slice(i, i + 4 + Math.floor(rnd() * 9)); if (seg.length > 2 && rnd() < 0.7) brush(seg, 1.6 + rnd() * 1.6, { raw: true, a: a * 0.9, col: col, head: 0.2, tail: 0.15, wet: true }); }
      for (let i = 0; i < n / 5; i++) { const p = pts[Math.floor(rnd() * n)], l = amp * (0.1 + rnd() * 0.25), d = rnd() < 0.5 ? -1 : 1; brush([[p[0], p[1] + 3], [p[0] + d * l * 0.3, p[1] + l * 0.6], [p[0] + d * l * 0.8, p[1] + l]], 1.5, { a: a * 0.5, col: col, tail: 0.1, wet: true }); }
    };
    range(H * 0.2, H * 0.13, 0.9, 1.1, 0.16, '#7d8a90'); range(H * 0.255, H * 0.11, 1.25, 3.9, 0.21, '#66757a'); range(H * 0.31, H * 0.075, 1.8, 6.4, 0.24, '#5b6a62');
    for (let i = 0; i < 7; i++) { const x = rnd() * W, y = H * (0.17 + rnd() * 0.17), l = W * (0.12 + rnd() * 0.22), g = C.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, rgba(PAL.paper, 0.72)); g.addColorStop(1, rgba(PAL.paper, 0)); C.save(); C.translate(x, y); C.scale(l, H * 0.022 + 4); C.fillStyle = g; C.fillRect(-1, -1, 2, 2); C.restore(); }
    for (let i = 0; i < 5; i++) { const x = W * 0.62 + i * 13 + jit(5), y = H * 0.1 + Math.abs(i - 2) * 5 + jit(3), s = 0.8 + rnd() * 0.4; brush([[x - 6 * s, y - 2 * s], [x - 3 * s, y - 3 * s], [x, y], [x + 3 * s, y - 3.4 * s], [x + 6.5 * s, y - 2 * s]], 1.4, { a: 0.42, head: 0.2, tail: 0.1, wet: true }); }
    const v = C.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.25, W / 2, H * 0.46, Math.max(W, H) * 0.8); v.addColorStop(0, 'rgba(120,105,80,0)'); v.addColorStop(1, 'rgba(120,105,80,0.18)'); C.fillStyle = v; C.fillRect(0, 0, W, H);
    C.fillStyle = C.createPattern(grainTile(), 'repeat'); C.fillRect(0, 0, W, H);
  }

  /* ---------------- townspeople, bubbles, glow ---------------- */
  const FOLK = [
    { robe: PAL.indigo, sash: PAL.paperL, hat: 'kasa' }, { robe: PAL.ochre, sash: PAL.vermilion, hat: 'band' }, { robe: PAL.moss, sash: PAL.paperL, hat: 'bun' },
    { robe: PAL.plum, sash: PAL.gold, hat: 'child' }, { robe: '#77706a', sash: PAL.ochre, hat: 'bald' }];
  /* phase: distance walked in tiles (any offset); two to three strides fall in each tile. dir: +1/-1 = facing right/left; also accepts 0..3 = N,E,S,W. */
  function drawPerson(ctx, wx, wy, phase, kind, dir) {
    const f = FOLK[((Math.round(kind) || 0) % 5 + 5) % 5], h = f.hat, pc = C, s = h === 'child' ? 0.76 : 1, left = dir === -1 || dir === 2 || dir === 3, back = dir === 0 || dir === 3;
    const step = (phase || 0) * 16, sw = Math.sin(step), bob = Math.abs(Math.cos(step)) * 0.8; C = ctx; ctx.save(); ctx.translate(wx, wy); ctx.scale(left ? -s : s, s); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ell(0.6, 0.2, 5, 2, PAL.ink, 0.2);
    hair([-0.8, -4.5], [-0.8 + sw * 2, -0.2 - Math.max(0, -sw)], 1.7, PAL.ink, 0.95); hair([0.9, -4.5], [0.9 - sw * 2, -0.2 - Math.max(0, sw)], 1.7, PAL.ink, 0.95);
    ctx.translate(0, -bob); ctx.beginPath(); ctx.moveTo(-1.8, -12.5); ctx.lineTo(1.9, -12.5); ctx.quadraticCurveTo(3.4, -8, 3.7 + sw * 0.4, -3); ctx.lineTo(-3.4 + sw * 0.4, -3); ctx.quadraticCurveTo(-3.2, -8, -1.8, -12.5); ctx.closePath(); ctx.fillStyle = f.robe; ctx.fill(); ctx.lineWidth = 0.9; ctx.strokeStyle = rgba(PAL.ink, 0.85); ctx.stroke();
    hair([-2.7, -7.8], [2.9, -7.8], 1.7, f.sash, 1); hair([0.6, -11.5], [1.4 - sw * 2.4, -6.8], 1.9, dk(f.robe, 0.3), 1);
    ell(0.3, -14.9, 2.6, 2.8, PAL.skin); ctx.lineWidth = 0.7; ctx.strokeStyle = rgba(PAL.ink, 0.85); ctx.stroke();
    if (back) ell(0.1, -15.1, 2.4, 2.6, h === 'bald' ? PAL.skin : PAL.ink); else ell(1.6, -14.8, 0.45, 0.55, PAL.ink);
    if (h === 'kasa') { poly([[-5.6, -15.8], [0.2, -20.6], [6, -15.8], [0.2, -14.8]], '#d9b769'); ctx.lineWidth = 0.9; ctx.strokeStyle = rgba(PAL.ink, 0.9); ctx.stroke(); }
    else if (h === 'bald') hair([3.9, -13], [3.9, -1 + bob], 0.9, PAL.woodD, 1);
    else {
      if (!back) { ctx.beginPath(); ctx.ellipse(-0.1, -15.7, 2.7, 2.5, -0.25, Math.PI * 0.86, Math.PI * 1.98); ctx.closePath(); ctx.fillStyle = PAL.ink; ctx.fill(); }
      if (h === 'bun') ell(-1.6, -18.2, 1.5, 1.4, PAL.ink);
      if (h === 'child') { ell(0, -18.8, 1.1, 1.2, PAL.ink); hair([-1, -17.8], [1, -17.8], 0.9, PAL.vermilion, 1); }
      if (h === 'band') { hair([-2.2, -16], [2.8, -15.9], 1.2, PAL.vermilion, 1); hair([-2.4, -16], [-4.4, -14.6 + sw * 0.5], 0.9, PAL.vermilion, 1); }
    }
    ctx.restore(); C = pc;
  }

  function bubbleArt(kind) {                             // tip of the tail at (0,0)
    const dim = kind === 'nowork' || kind === 'noroad', o = blob(0, -24, 15.5, 14.5, 0.035, 18), fill = dim ? '#e5ddd0' : PAL.paperL;
    for (let k = 3; k; k--) ell(1, -22.5, 15 + k, 14 + k, PAL.ink, 0.05);
    poly([[-4.5, -12], [4.5, -12], [0.4, -0.6]], fill); puddle(o, fill); line([-4.6, -10.8], [0.2, -0.8], 1.6, { tail: 0.4 }); line([4.8, -10.8], [0.4, -0.8], 1.4, { tail: 0.4 });
    const pts = []; for (let i = 0; i <= 26; i++) { const t = Math.PI * 0.6 + i / 26 * TAU * 0.9; pts.push([Math.cos(t) * 15.2, -24 + Math.sin(t) * 14.2]); } brush(pts, 2.6, { raw: true, a: 0.92, head: 0.5, tail: 0.25, peak: 0.35, col: dim ? PAL.inkSoft : PAL.ink });
    C.save(); C.translate(-10.5, -34.5); C.scale(21 / 32, 21 / 32); glyph(kind === 'nowork' ? 'pop' : kind === 'noroad' ? 'road' : kind); C.restore();
    if (dim) line([-9.5, -15.5], [9.5, -33], 3, { col: PAL.vermilion, a: 0.95, tail: 0.4 });
  }
  /* kind: coins, ink, rice, wood, tea, cloth, idle, nowork, noroad. (wx,wy) is where the tail points; t in seconds */
  function drawBubble(ctx, wx, wy, kind, t) {
    const s = snap(ctxScale(ctx)), b = cached('B' + kind + '|' + s, () => bake(-20, -44, 20, 3, s, 'bubble' + kind, () => bubbleArt(kind)));
    const y = Math.sin((t || 0) * 3.2 + wx * 0.05) * 2.2, calm = kind === 'nowork' || kind === 'noroad' || kind === 'idle';
    ctx.drawImage(b.canvas, wx - b.ax, wy - b.ay + (calm ? y * 0.4 : y) - 2.2, b.w, b.h);
  }

  let glowCv = null;
  function glow(ctx, wx, wy, r, a) {
    if (!glowCv) { glowCv = canvas(128, 128); const c = glowCv.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,226,160,1)'); g.addColorStop(0.18, 'rgba(255,205,122,0.72)'); g.addColorStop(0.5, 'rgba(246,168,84,0.24)'); g.addColorStop(1, 'rgba(240,150,70,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
    const pa = ctx.globalAlpha, po = ctx.globalCompositeOperation; ctx.globalAlpha = pa * clamp(a === undefined ? 1 : a, 0, 1); ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(glowCv, wx - r, wy - r, r * 2, r * 2); ctx.globalAlpha = pa; ctx.globalCompositeOperation = po;
  }

  /* ---------------- icons (32x32 space) ---------------- */
  const S = brush;
  const G = {
    coins() { for (const q of [[20, 20.5], [12.5, 13.5]]) { const x = q[0], y = q[1]; ell(x + 0.7, y + 1, 9.6, 9.6, dk(PAL.coins, 0.5)); ell(x, y, 9.4, 9.4, PAL.coins); ell(x - 1.5, y - 2, 6.4, 6, lt(PAL.coins, 0.35), 0.6); ring(x, y, 9.4, 9.4, 1.7, 0.92); poly([[x - 2.6, y - 2.6], [x + 2.6, y - 2.6], [x + 2.6, y + 2.6], [x - 2.6, y + 2.6]], PAL.dark); } },
    ink() { C.beginPath(); C.moveTo(16, 2.5); C.bezierCurveTo(19, 10, 26, 14, 26, 20.5); C.arc(16, 20.5, 10, 0, Math.PI); C.bezierCurveTo(6, 14, 13, 10, 16, 2.5); C.fillStyle = grad([6, 6], [24, 30], '#5a5561', PAL.ink); C.fill(); S([[10.5, 19], [11, 23.5], [14, 26.5]], 2.2, { col: PAL.paperL, a: 0.8 }); ell(12, 15.6, 1.2, 1.5, PAL.paperL, 0.8); },
    fish() { const o = [[3, 18], [9, 11.5], [18, 11], [24, 16], [29.5, 10], [28, 18], [29.5, 26], [24, 20], [18, 25], [9, 24.5]]; puddle(o, '#8fb0b3'); S([[3, 18], [10, 11.4], [18, 11], [24, 16], [29.5, 10], [28, 18], [29.5, 26], [24, 20], [18, 25], [9, 24.5], [3, 18]], 2, { a: 0.9 }); ell(8.6, 16.4, 1.5, 1.5, PAL.ink); hair([12.4, 13.4], [12.4, 22.6], 0.9, PAL.ink, 0.6); },
    rod() { S([[6, 28], [16, 14], [24, 4]], 2.6, { col: PAL.woodD, a: 1, tail: 0.5 }); hair([24, 4], [25.6, 17], 1, PAL.ink, 0.9); ell(25.6, 19, 2.6, 3.4, '#b5321f'); hair([25.6, 22], [25.6, 25], 1, PAL.ink, 0.9); S([[25.6, 25], [25, 29], [21.6, 28.4], [21.8, 26]], 1.4, { a: 0.95 }); },
    fry() { for (const [x, y] of [[4, 11], [12, 21]]) { const o = [[x, y], [x + 4, y - 3.4], [x + 9, y - 2.6], [x + 12, y - 0.6], [x + 15.6, y - 4], [x + 15, y], [x + 15.6, y + 4], [x + 12, y + 0.8], [x + 9, y + 3], [x + 4, y + 3.4]]; puddle(o, '#c3d3d2'); S(o.concat([o[0]]), 1.6, { a: 0.85 }); ell(x + 3.6, y - 0.6, 1.1, 1.1, PAL.ink); } },
    rice() { const o = [[4, 26], [3.4, 17], [7, 12], [25, 12], [28.6, 17], [28, 26], [22, 30], [10, 30]]; puddle(o, '#dcc487'); C.save(); curvy(o); C.clip(); C.fillStyle = rgba(PAL.woodD, 0.3); C.fillRect(18, 8, 14, 26); C.restore(); for (let i = 0; i < 6; i++) hair([7 + i * 3.6, 14], [6 + i * 4, 28], 0.8, PAL.woodD, 0.6); for (const y of [17, 24.5]) S([[3.8, y], [16, y + 2], [28.2, y]], 2, { a: 0.85 }); for (let i = 0; i < 5; i++) S([[16, 12], [16 + (i - 2) * 2.4, 6], [16 + (i - 2) * 4.6, 3 + Math.abs(i - 2)]], 1.9, { col: i % 2 ? PAL.moss : '#b99a3c', a: 1, tail: 0.7 }); S(o.concat([o[0]]), 1.5, { a: 0.9 }); },
    wood() { for (const q of [[10, 22], [22, 22], [16, 11.5]]) { hair([q[0] + 3, q[1] - 4], q, 13, PAL.ink, 1); hair([q[0] + 3, q[1] - 4], q, 11, PAL.woodD, 1); ell(q[0], q[1], 5.7, 5.7, '#e8cfa0'); ring(q[0], q[1], 5.7, 5.7, 1.4, 0.92); ring(q[0], q[1], 3.4, 3.4, 0.9, 0.7, PAL.woodD); ell(q[0], q[1], 1, 1, PAL.woodD); } },
    tea() { const lf = (x, y, r, l, c) => { C.save(); C.translate(x, y); C.rotate(r); C.beginPath(); C.moveTo(0, 0); C.quadraticCurveTo(l * 0.7, -l * 0.5, 0, -l); C.quadraticCurveTo(-l * 0.7, -l * 0.5, 0, 0); C.fillStyle = c; C.fill(); for (const d of [1, -1]) S([[0, 0], [d * l * 0.3, -l * 0.35], [d * l * 0.27, -l * 0.7], [0, -l]], 1.3, { a: 0.88 }); hair([0, -1], [0, -l * 0.8], 0.8, PAL.ink, 0.6); C.restore(); }; S([[16, 30], [15.4, 22], [16, 16]], 2, { a: 0.9 }); lf(15.6, 25, -1.05, 14.5, dk(PAL.moss, 0.12)); lf(16.2, 24, 1.05, 14.5, dk(PAL.moss, 0.2)); lf(16, 19, 0, 17, lt(PAL.moss, 0.15)); },
    cloth() { const I = PAL.indigo; poly([[5, 10], [21, 5.5], [27, 9], [27, 22], [11, 27.5], [5, 23]], I); poly([[5, 10], [21, 5.5], [27, 9], [11, 14]], lt(I, 0.3)); poly([[5, 10], [11, 14], [11, 27.5], [5, 23]], dk(I, 0.3)); for (const q of [[15, 17.5], [20.4, 15.8], [15, 23], [20.4, 21]]) ell(q[0], q[1], 1.5, 1.6, PAL.paperL, 0.95); poly([[17, 6.6], [19.6, 6], [25.6, 9.4], [25.6, 22.5], [22.6, 23.5], [22.6, 10.4]], PAL.ochre, 0.95); S([[5, 10], [11, 14], [27, 9]], 1.5, { raw: true }); S([[11, 14], [11, 27.5]], 1.4); S([[27, 9], [27, 22], [11, 27.5], [5, 23], [5, 10], [21, 5.5], [27, 9]], 1.6, { raw: true, a: 0.92 }); },
    idle() { S([[25, 3], [14, 15]], 3.4, { col: PAL.wood, a: 1, tail: 1, head: 1 }); S([[26.4, 4], [15.4, 16]], 1, { a: 0.7, tail: 0.9 }); C.beginPath(); C.moveTo(15.5, 13); C.quadraticCurveTo(17, 18, 11, 22); C.quadraticCurveTo(8, 24, 5, 28); C.quadraticCurveTo(5.5, 19, 9, 15); C.quadraticCurveTo(12, 11.5, 15.5, 13); C.fillStyle = PAL.ink; C.fill(); S([[9, 28.5], [17, 26], [27, 27.5]], 2.6, { tail: 0.15 }); },
    pop() { for (const q of [[21.5, 0.85, PAL.ochre], [12, 1, PAL.indigo]]) { const x = q[0], s = q[1], y = 29; C.beginPath(); C.moveTo(x - 9 * s, y); C.quadraticCurveTo(x - 8 * s, y - 13 * s, x, y - 13 * s); C.quadraticCurveTo(x + 8 * s, y - 13 * s, x + 9 * s, y); C.closePath(); C.fillStyle = q[2]; C.fill(); S([[x - 9 * s, y], [x - 6.4 * s, y - 10 * s], [x, y - 13 * s], [x + 6.4 * s, y - 10 * s], [x + 9 * s, y]], 1.5); ell(x, y - 18 * s, 5.4 * s, 5.8 * s, PAL.skin); ring(x, y - 18 * s, 5.4 * s, 5.8 * s, 1.3, 0.9); C.beginPath(); C.ellipse(x, y - 19.4 * s, 5.5 * s, 5 * s, 0, Math.PI, TAU); C.closePath(); C.fillStyle = PAL.ink; C.fill(); ell(x, y - 25 * s, 2 * s, 1.8 * s, PAL.ink); } },
    jobs() { S([[8, 28], [21, 10]], 3.4, { col: PAL.wood, a: 1, head: 1, tail: 1 }); S([[7.4, 27], [20, 9.6]], 1, { a: 0.8, tail: 1 }); const o = [[14, 5], [21, 3], [28.5, 11], [24.5, 17]]; poly(o, PAL.stoneD); S(o.concat([o[0]]), 1.7, { raw: true }); },
    road() { poly([[10, 3], [20, 3], [28, 29], [4, 29]], PAL.road); S([[11, 3], [10, 12], [4, 29]], 2.4, { a: 0.92 }); S([[20, 3], [22, 13], [28, 29]], 2.4, { a: 0.92 }); for (const q of [[15.5, 7, 2.4], [15, 14, 3.2], [17.4, 21, 3.8], [12.4, 26, 3.6]]) { ell(q[0], q[1], q[2], q[2] * 0.52, PAL.stone); ring(q[0], q[1], q[2], q[2] * 0.52, 0.9, 0.75); } },
    erase() { S([[4, 25], [11, 21], [20, 23.5], [29, 20]], 7, { a: 0.45, wet: true, col: PAL.waterD }); S([[26, 3], [16, 14]], 4, { col: PAL.wood, a: 1, tail: 1, head: 1 }); const o = [[12, 11], [20, 17.5], [15, 25], [5, 18.5]]; poly(o, PAL.paperL); S(o.concat([o[0]]), 1.6, { raw: true }); hair([14.6, 14.4], [9.6, 20.4], 0.9); hair([17, 16.4], [12.4, 22.2], 0.9); },
    build() { poly([[8, 14], [24, 14], [24, 28], [8, 28]], PAL.wallL); poly([[3, 15], [9, 12], [16, 4], [23, 12], [29, 15], [23, 16.4], [9, 16.4]], ROOF.tile[0]); S([[2.5, 14.5], [9, 12.4], [16, 4], [23, 12.4], [29.5, 14.5]], 2.5, { tail: 0.6 }); poly([[13, 28], [13, 19], [19, 19], [19, 28]], PAL.vermilion); S([[8, 16], [8, 28], [24, 28], [24, 16]], 1.7, { raw: true }); },
    quest() { poly([[7, 6], [25, 6], [25, 26], [7, 26]], PAL.paperL); for (const y of [5.5, 26.5]) { S([[4, y], [28, y]], 4.2, { head: 1, tail: 1, wet: true }); S([[5, y], [27, y]], 2.4, { col: PAL.vermilion, a: 1, head: 1, tail: 1, wet: true }); } hair([7, 6], [7, 26], 1.2, PAL.ink, 0.9); hair([25, 6], [25, 26], 1.2, PAL.ink, 0.9); for (let i = 0; i < 3; i++) S([[21 - i * 5, 10.5], [21 - i * 5, 21.5 - i * 2.4]], 1.8, { tail: 0.4 }); },
    menu() { for (let i = 0; i < 3; i++) S([[5, 8 + i * 8], [16, 7.4 + i * 8], [27, 8.4 + i * 8]], 3.4, { tail: 0.3 }); },
    charm() { for (let i = 0; i < 5; i++) { const t = i / 5 * TAU - 1.57, x = 16 + Math.cos(t) * 7.2, y = 16.5 + Math.sin(t) * 7.2; puddle(blob(x, y, 5.8, 5.8, 0.06, 9), PAL.blossom); ring(x, y, 5.6, 5.6, 1, 0.6, dk(PAL.plum, 0.2)); } ell(16, 16.5, 5, 5, lt(PAL.blossom, 0.5)); for (let i = 0; i < 7; i++) { const t = i / 7 * TAU, x = 16 + Math.cos(t) * 4.7, y = 16.5 + Math.sin(t) * 4.7; hair([16, 16.5], [x, y], 0.8, PAL.plum, 0.9); ell(x, y, 0.9, 0.9, PAL.gold); } },
    xp() { const o = []; for (let i = 0; i < 10; i++) { const t = i / 10 * TAU - 1.57, r = i % 2 ? 6 : 13.4; o.push([16 + Math.cos(t) * r, 17 + Math.sin(t) * r]); } poly(o, PAL.gold); poly([o[0], [16, 17], o[5], o[4], o[3], o[2], o[1]], PAL.ink, 0.14); S(o.concat([o[0]]), 1.8, { raw: true }); },
    lock() { S([[10, 15], [10, 7], [16, 3.5], [22, 7], [22, 15]], 2.8, { tail: 0.8 }); const o = [[6, 14], [26, 14], [26, 28], [6, 28]]; poly(o, PAL.ochre); S(o.concat([o[0]]), 1.8, { raw: true }); ell(16, 19.5, 2.2, 2.2, PAL.ink); S([[16, 20], [16, 25]], 2); },
    time() { ell(16, 17, 12, 12, PAL.paperL); ring(16, 17, 12, 12, 2.4, 0.92); S([[16, 17], [16, 9.4]], 2, { tail: 0.6 }); S([[16, 17], [21.5, 20]], 2, { tail: 0.6 }); ell(16, 17, 1.4, 1.4, PAL.vermilion); },
    move() { for (let i = 0; i < 4; i++) { C.save(); C.translate(16, 16); C.rotate(i * 1.5708); S([[0, -3], [0, -12]], 2.4, { tail: 0.8 }); S([[-4.5, -8.6], [0, -13.6]], 2.2, { tail: 0.7 }); S([[4.5, -8.6], [0, -13.6]], 2.2, { tail: 0.7 }); C.restore(); } },
    upgrade() { const m = { col: PAL.moss, a: 1, tail: 0.8 }; S([[16, 28], [16, 7]], 4.6, m); S([[6, 16], [11, 11], [16, 4.5]], 4, m); S([[26, 16], [21, 11], [16, 4.5]], 4, m); },
    check() { S([[5, 17], [8.5, 21], [12, 25], [19, 15], [27, 6]], 4.4, { raw: true, col: PAL.moss, a: 1, tail: 0.35 }); },
    close() { S([[7, 7], [25, 25]], 3.6, { tail: 0.4 }); S([[25, 7], [7, 25]], 3.4, { tail: 0.4 }); },
    sound() { poly([[4, 12], [10, 12], [17, 6], [17, 26], [10, 20], [4, 20]], PAL.ink); S([[21, 11], [23.4, 16], [21, 21]], 2.2); S([[25, 7.5], [29, 16], [25, 24.5]], 2.2); },
    plots() { const o = [[3, 18], [16, 27], [29, 18], [16, 9]]; poly(o, PAL.land); S(o.concat([o[0]]), 1.8, { raw: true }); S([[16, 20], [16, 4]], 1.8); poly([[16, 4], [25, 7], [16, 10.5]], PAL.vermilion); }
  };
  G.coin = G.coins; G.level = G.xp; G.quests = G.quest; G.remove = G.erase; G.locked = G.lock;
  function glyph(k) { (G[k] || G.idle)(); }
  const dpr = () => clamp(window.devicePixelRatio || 1, 1, 3);
  function clone(src, size) {                            // fresh canvas each time: a DOM node can only live in one place
    const c = canvas(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); c.style.width = c.style.height = size + 'px'; return c;
  }
  const boxes = {};
  function inkBox(type) {                                // painted bounds of level 1, in world px from the anchor
    if (boxes[type]) return boxes[type];
    const sp = sprite(type, 1, 0.5), cv = sp.canvas, W = cv.width, H = cv.height, t = canvas(W, H), c = t.getContext('2d', { willReadFrequently: true }); c.drawImage(cv, 0, 0);
    const d = c.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return (boxes[type] = [x0 * 2 - sp.ax, y0 * 2 - sp.ay, (x1 + 1) * 2 - sp.ax, (y1 + 1) * 2 - sp.ay]);
  }
  /* any building id, good, or UI glyph. Backing store is size x devicePixelRatio, CSS size is set. */
  function icon(type, size) {
    size = Math.max(8, Math.round(size || 32)); const px = Math.round(size * dpr());
    const v = cached('I' + type + '|' + px, () => {
      const cv = canvas(px, px), c = cv.getContext('2d');
      if (B[type]) { const b = inkBox(type), k = px * 0.96 / Math.max(b[2] - b[0], b[3] - b[1]), sp = sprite(type, 1, k); c.imageSmoothingQuality = 'high'; c.setTransform(k, 0, 0, k, px / 2, px / 2); c.drawImage(sp.canvas, -(b[0] + b[2]) / 2 - sp.ax, -(b[1] + b[3]) / 2 - sp.ay, sp.w, sp.h); }
      else { c.scale(px / 32, px / 32); paintOn(c, 'icon' + type, () => glyph(type)); }
      return { canvas: cv };
    });
    return clone(v.canvas, size);
  }

  /* ---------------- portraits (100x100 space) ---------------- */
  function bust(col, collar) {
    C.beginPath(); C.moveTo(8, 101); C.bezierCurveTo(10, 78, 28, 72, 41, 68); C.lineTo(59, 68); C.bezierCurveTo(72, 72, 90, 78, 92, 101); C.closePath(); C.fillStyle = grad([20, 66], [84, 100], lt(col, 0.12), dk(col, 0.25)); C.fill();
    S([[8, 101], [14, 82], [28, 74], [41, 68]], 3, { a: 0.9 }); S([[59, 68], [72, 74], [86, 82], [92, 101]], 3, { a: 0.9 });
    poly([[41, 60], [59, 60], [60, 72], [50, 84], [40, 72]], dk(PAL.skin, 0.12));
    poly([[39, 66], [45, 66], [53, 84], [50, 101], [43, 90]], collar); poly([[61, 66], [55, 66], [46, 86], [40, 101], [52, 101]], collar);
    S([[39, 66], [46, 82], [52, 90]], 2, { a: 0.85 }); S([[61, 66], [54, 82], [43, 101]], 2.4, { a: 0.9 }); S([[55, 67], [48, 82]], 1.2, { a: 0.6 });
    S([[22, 82], [25, 92], [24, 100]], 1.8, { a: 0.5 }); S([[78, 82], [75, 92], [76, 100]], 1.8, { a: 0.5 });
  }
  function head(rx, ry, y, jaw) {
    const x = 50, o = [[x - rx, y - ry * 0.25], [x - rx * 0.92, y - ry * 0.75], [x, y - ry * 1.04], [x + rx * 0.92, y - ry * 0.75], [x + rx, y - ry * 0.25], [x + rx * 0.94, y + ry * 0.35], [x + rx * jaw, y + ry * 0.88], [x, y + ry * 1.06], [x - rx * jaw, y + ry * 0.88], [x - rx * 0.94, y + ry * 0.35]];
    ell(x - rx * 0.98, y + 1, 3.6, 5.2, PAL.skin); ell(x + rx * 0.98, y + 1, 3.6, 5.2, dk(PAL.skin, 0.1)); S([[x - rx - 1, y - 4], [x - rx - 3.4, y], [x - rx + 0.6, y + 6]], 1.4, { a: 0.75 }); S([[x + rx + 1, y - 4], [x + rx + 3.4, y], [x + rx - 0.6, y + 6]], 1.4, { a: 0.75 });
    puddle(o, PAL.skin); C.save(); curvy(o); C.clip(); ell(x + rx * 0.95, y + ry * 0.35, rx * 0.5, ry, dk(PAL.skin, 0.35), 0.35); C.restore();
    const e = []; for (let i = 0; i < 10; i++) { const a = o[i], b = o[(i + 1) % 10]; e.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); }   // the outline as painted
    S([e[9], e[8], e[7], e[6], e[5], e[4]], 1.9, { a: 0.85, tail: 0.6 });
  }
  function cheeks(y, d, a) { ell(50 - d, y, 4.6, 3, PAL.vermilion, a || 0.2); ell(50 + d, y, 4.6, 3, PAL.vermilion, a || 0.2); }
  const FACE = {
    keeper() {                                           // lamp keeper: hooded, snow-browed, a lit lantern on a crook
      C.beginPath(); C.moveTo(24, 82); C.bezierCurveTo(10, 38, 28, 8, 52, 9); C.bezierCurveTo(78, 10, 90, 40, 76, 82); C.closePath(); C.fillStyle = grad([20, 10], [82, 70], lt(PAL.indigo, 0.12), dk(PAL.indigo, 0.35)); C.fill(); S([[23, 78], [17.6, 46], [30, 17], [52, 9], [73, 17], [83, 46], [77, 78]], 3.4);
      bust(PAL.indigo, '#d8cbb0'); puddle([[28, 60], [25, 38], [34, 21], [50, 17], [66, 21], [75, 38], [72, 60], [50, 72]], dk(PAL.indigo, 0.6)); head(18.5, 22, 45, 0.6);
      for (const s of [-1, 1]) { S([[50 + s * 4, 38], [50 + s * 11, 35.4], [50 + s * 19.5, 41]], 4.6, { col: PAL.paperL, a: 1, tail: 0.3 }); hair([50 + s * 6, 39.6], [50 + s * 16, 39], 0.7, PAL.inkSoft, 0.8); S([[50 + s * 5.6, 45], [50 + s * 9.5, 43], [50 + s * 14, 45.4]], 1.7); hair([50 + s * 15.4, 46], [50 + s * 18, 48.6], 0.8, PAL.ink, 0.5); hair([50 + s * 6, 48.2], [50 + s * 12, 48.8], 0.7, PAL.ink, 0.35); }
      S([[50.6, 42], [52.6, 51], [48.6, 52.4]], 1.5, { a: 0.75 }); cheeks(52, 11.5);
      puddle([[34, 55], [42, 55.6], [50, 57], [58, 55.6], [66, 55], [65, 70], [58, 82], [50, 94], [43, 82], [35, 70]], '#efe9dc'); for (let i = 0; i < 9; i++) S([[37 + i * 3.2, 59 - Math.abs(i - 4) * 0.4], [39 + i * 2.7, 71], [44.6 + i * 1.4, 84]], 1, { a: 0.38, tail: 0.1 }); S([[34, 56], [35.6, 70], [43, 82], [50, 92], [57, 82], [64.6, 70], [66, 56]], 1.7, { a: 0.8 }); S([[49, 56], [42, 57], [36, 62]], 3.6, { col: PAL.paperL, a: 1 }); S([[51, 56], [58, 57], [64, 62]], 3.6, { col: PAL.paperL, a: 1 }); S([[46, 60.6], [50, 62], [54, 60.4]], 1.5, { a: 0.8 });
      const g = C.createRadialGradient(84, 58, 2, 84, 58, 24); g.addColorStop(0, rgba('#ffdf93', 0.8)); g.addColorStop(1, rgba('#ffdf93', 0)); C.fillStyle = g; C.fillRect(60, 34, 48, 48); S([[95, 101], [94, 60], [93, 34], [86, 30], [83, 38]], 3, { col: PAL.woodD, a: 1, tail: 0.8 }); hair([84, 38], [84, 47], 1, PAL.ink, 0.9); ell(84, 58, 9, 11, '#f1c564'); ell(82, 57, 4.6, 7.4, '#fff0be', 0.85); for (const y of [52, 57.5, 63]) hair([76, y], [92, y], 0.8, PAL.ink, 0.5); ring(84, 58, 9, 11, 1.5, 0.85); S([[79, 47.4], [89, 47.4]], 2.8, { tail: 0.9 }); S([[79, 69], [89, 69]], 2.8, { tail: 0.9 });
    },
    carpenter() {                                        // broad jaw, knotted headband, brush behind the ear, mallet
      S([[10, 101], [18, 60]], 5.4, { col: PAL.wood, a: 1, head: 1, tail: 1 }); S([[7.6, 101], [15.6, 60]], 1.3, { a: 0.8, tail: 1 }); const m = [[5, 42], [31, 46], [28.6, 62], [2.6, 58]]; poly(m, PAL.wood); poly([[22, 44.6], [31, 46], [28.6, 62], [20, 60.6]], PAL.woodD); S(m.concat([m[0]]), 2, { raw: true });
      bust(PAL.ochre, dk(PAL.indigo, 0.25)); puddle([[27, 46], [25, 26], [34, 12], [50, 9], [66, 12], [75, 26], [73, 46]], PAL.ink); for (let i = 0; i < 6; i++) S([[33 + i * 6.6, 16 - Math.sin(i / 5 * 3.14) * 5], [35 + i * 6.8, 12 - Math.sin(i / 5 * 3.14) * 6], [39 + i * 7, 9.5 - Math.sin(i / 5 * 3.14) * 5]], 6, { tail: 0.08 }); head(21, 23, 42, 0.78);
      poly([[28.4, 24], [50, 20.6], [71.6, 24], [72, 32], [50, 28.8], [28, 32]], PAL.paperL); S([[28.4, 24], [50, 20.6], [71.6, 24]], 1.5); S([[28, 32], [50, 28.8], [72, 32]], 1.5); S([[29, 28.2], [50, 24.8], [71.4, 28.2]], 2.2, { col: PAL.vermilion, a: 0.95, tail: 0.8 }); S([[72, 27], [80, 21], [85, 24]], 4.4); S([[72, 28], [80, 32], [83, 37]], 4.4); S([[72, 27], [80, 21], [85, 24]], 3, { col: PAL.paperL, a: 1 }); S([[72, 28], [80, 32], [83, 37]], 3, { col: PAL.paperL, a: 1 });
      S([[33, 38], [39, 35.4], [46, 38.6]], 4); S([[67, 38], [61, 35.4], [54, 38.6]], 4); for (const x of [40, 60]) { ell(x, 44, 2.1, 2.6, PAL.ink); ell(x + 0.8, 43, 0.7, 0.8, PAL.paperL); } S([[51, 42], [54, 50], [48, 51]], 1.8, { a: 0.8 }); cheeks(50, 13);
      C.beginPath(); C.moveTo(41, 55); C.quadraticCurveTo(51, 58, 60, 54); C.quadraticCurveTo(56, 63, 49, 62.4); C.quadraticCurveTo(44, 62, 41, 55); C.fillStyle = PAL.paperL; C.fill(); S([[40, 54.6], [50, 57.4], [61, 53.4]], 1.7); S([[41, 55], [46, 61.8], [54, 62], [60, 54.4]], 1.4);
      S([[69, 32], [83, 45]], 2.6, { col: PAL.wood, a: 1, tail: 0.9 }); S([[82, 44], [88, 50]], 4, { tail: 0.1 });
    },
    teamaster() {                                        // silver-streaked bun, half-closed eyes, steaming bowl
      ell(50, 11.5, 10, 8.4, PAL.ink); S([[42, 10], [50, 6.4], [57, 9]], 1.3, { col: PAL.stone, a: 0.8 }); S([[33, 8], [68, 15]], 2.4, { col: PAL.vermilion, a: 1, tail: 0.8 }); ell(33, 8, 2.8, 2.8, PAL.gold); ring(33, 8, 2.8, 2.8, 1, 0.8);
      puddle([[28, 56], [25, 34], [33, 18], [50, 14], [67, 18], [75, 34], [72, 56], [50, 62]], PAL.ink); bust(PAL.moss, '#efe6d2'); head(18, 23, 43, 0.46);
      puddle([[30, 44], [29, 26], [38, 16], [50, 14], [62, 16], [71, 26], [70, 44], [65, 31], [50, 22], [35, 31]], PAL.ink); S([[49, 17], [38, 23], [32, 35]], 2, { col: PAL.stone, a: 0.9 }); S([[52, 17], [60, 20], [66, 27]], 1.2, { col: PAL.stone, a: 0.7 });
      for (const s of [-1, 1]) { S([[50 + s * 4.6, 37.4], [50 + s * 9, 35], [50 + s * 14, 37]], 1.7, { tail: 0.2 }); S([[50 + s * 4.6, 43.4], [50 + s * 9, 45.6], [50 + s * 14.4, 42.6]], 2.1, { tail: 0.4 }); hair([50 + s * 13, 44.4], [50 + s * 15.4, 45.4], 0.9, PAL.ink, 0.8); }
      S([[50.6, 42], [52, 50], [49, 51.2]], 1.3, { a: 0.7 }); cheeks(51.4, 11, 0.22); S([[46, 56.6], [50, 58.4], [54.4, 56.2]], 2.1, { col: dk(PAL.vermilion, 0.15), a: 1 }); ell(57, 53.6, 0.8, 0.8, PAL.ink);
      C.beginPath(); C.moveTo(35, 83); C.quadraticCurveTo(36, 99, 45, 100); C.lineTo(55, 100); C.quadraticCurveTo(64, 99, 65, 83); C.closePath(); C.fillStyle = grad([35, 90], [65, 90], '#cdb793', '#8d7456'); C.fill(); ell(50, 83, 15, 4.6, '#e2d2b2'); ell(50, 83.4, 12, 3.2, '#8a9a4c'); ring(50, 83, 15, 4.6, 1.5, 0.9); S([[35, 83], [37.6, 95], [45, 100]], 1.8); S([[65, 83], [62.4, 95], [55, 100]], 1.8);
      for (const s of [-1, 1]) { puddle([[50 + s * 13, 88], [50 + s * 20, 88], [50 + s * 22, 97], [50 + s * 14, 98], [50 + s * 9, 94]], PAL.skin); S([[50 + s * 20, 88], [50 + s * 13, 88.6], [50 + s * 8, 92]], 1.3, { a: 0.8 }); S([[50 + s * 19, 92], [50 + s * 9, 95.4]], 1.1, { a: 0.65 }); } steam(51, 79, 0.95);
    },
    child() {                                            // round face, two tufts, a gap-toothed grin, paper pinwheel
      for (const s of [-1, 1]) { puddle(blob(50 + s * 24, 20, 8.6, 8, 0.12, 10), PAL.ink); for (let i = 0; i < 4; i++) S([[50 + s * 25, 20], [50 + s * (31 + i), 11 + i * 5]], 2.8, { tail: 0.1 }); hair([50 + s * 17, 19], [50 + s * 19.4, 27], 3.4, PAL.vermilion, 1); }
      puddle([[27, 54], [24, 32], [33, 15], [50, 11], [67, 15], [76, 32], [73, 54]], PAL.ink); bust(PAL.plum, PAL.gold); head(22, 21.5, 44, 0.66);
      puddle([[27, 42], [25, 24], [38, 13], [50, 11], [62, 13], [75, 24], [73, 42], [68, 31], [58, 32.4], [52, 28], [45, 32.6], [34, 31]], PAL.ink); S([[36, 18], [31, 24], [30, 31]], 1.4, { col: PAL.inkSoft, a: 0.9 });
      for (const s of [-1, 1]) { ell(50 + s * 10, 44.6, 3.5, 4.5, PAL.ink); ell(50 + s * 10 + 1.2, 42.8, 1.3, 1.5, PAL.paperL); ell(50 + s * 10 - 1.2, 46.6, 0.7, 0.8, PAL.paperL); S([[50 + s * 6.4, 37.6], [50 + s * 10, 35.8], [50 + s * 14, 37.4]], 1.7); } S([[49.2, 49], [50.6, 50.4], [52, 49]], 1.4, { a: 0.7 }); cheeks(52, 14.4, 0.3);
      C.beginPath(); C.moveTo(42.6, 54.4); C.quadraticCurveTo(50, 57, 57.4, 54.4); C.quadraticCurveTo(56, 63, 50, 63); C.quadraticCurveTo(44, 63, 42.6, 54.4); C.fillStyle = '#7d2f27'; C.fill(); poly([[45, 55.2], [49, 56], [49, 58.4], [45.4, 57.6]], PAL.paperL); S([[42, 54], [50, 56.6], [58, 54]], 1.6); S([[42.6, 54.4], [45, 61], [50, 63], [55, 61], [57.4, 54.4]], 1.4);
      S([[88, 101], [85, 66]], 2.6, { col: PAL.wood, a: 1, tail: 1 }); for (let i = 0; i < 4; i++) { C.save(); C.translate(84, 66); C.rotate(i * 1.5708 + 0.3); poly([[0, 0], [0, -14.5], [8.6, -9]], i % 2 ? PAL.paperL : PAL.vermilion); poly([[0, 0], [0, -14.5], [3.4, -7]], PAL.ink, 0.15); S([[0, 0], [0, -14.5], [8.6, -9], [0, 0]], 1.3, { raw: true }); C.restore(); } ell(84, 66, 2.2, 2.2, PAL.gold); ring(84, 66, 2.2, 2.2, 0.9, 0.9);
    },
    monk() {                                             // wide basket hat pushed back, heavy beads, a sparrow on the shoulder
      ell(50, 29, 43, 24, '#c7a462'); ell(50, 32, 37, 18, dk('#c7a462', 0.42)); for (let i = 0; i < 22; i++) { const t = i / 22 * TAU; hair([50 + Math.cos(t) * 20, 30 + Math.sin(t) * 10], [50 + Math.cos(t) * 42, 29 + Math.sin(t) * 23.4], 0.9, PAL.woodD, 0.75); } ring(50, 29, 36, 19.4, 1.1, 0.55); ring(50, 29, 43, 24, 2.8, 0.92);
      bust('#77706a', PAL.paperD); poly([[21, 78], [31, 73], [66, 101], [46, 101]], PAL.ochre); S([[31, 73], [48, 86], [66, 101]], 1.8, { a: 0.8 }); S([[21, 78], [34, 90], [46, 101]], 1.8, { a: 0.8 });
      head(19.5, 24, 42, 0.62); S([[31, 38], [33.4, 25], [50, 18], [66.6, 25], [69, 38]], 2, { a: 0.85, tail: 0.6 }); puddle([[33, 32], [36, 23], [50, 19.6], [64, 23], [67, 32], [50, 27.4]], PAL.inkSoft, 0.16);
      for (const s of [-1, 1]) { S([[50 + s * 4.6, 38], [50 + s * 10, 34.4], [50 + s * 15.6, 38]], 2.7, { tail: 0.3 }); S([[50 + s * 5, 45], [50 + s * 9.6, 42], [50 + s * 14.4, 45.2]], 2.1, { tail: 0.5 }); } S([[50.4, 42], [53, 50.4], [48, 51.6]], 1.7, { a: 0.8 }); cheeks(51.6, 12.4, 0.24); S([[42, 56], [50, 59.4], [58, 55.6]], 2, { tail: 0.4 }); S([[47, 62.6], [53, 62.6]], 1, { a: 0.4 }); S([[31, 52], [36, 66], [45, 71]], 1.6, { a: 0.75 }); S([[69, 52], [64, 66], [55, 71]], 1.6, { a: 0.75 });
      for (let i = 0; i <= 12; i++) { const t = i / 12, x = lerp(33, 67, t), y = 74 + Math.sin(t * Math.PI) * 19, r = i === 6 ? 4 : 2.9; ell(x, y, r, r, i === 6 ? PAL.vermilion : dk(PAL.woodD, 0.25)); ell(x - 0.9, y - 1, 0.9, 0.8, PAL.paperL, 0.7); }
      puddle([[76, 74], [76, 66], [81, 62], [88, 66], [90, 72], [84, 77]], PAL.woodD); ell(79.4, 63.4, 4.6, 4.2, PAL.woodD); ell(78, 65, 2.4, 2, PAL.paperL); ell(78, 62.4, 0.9, 1, PAL.ink); poly([[75.4, 63], [71.6, 64.6], [75.4, 65.4]], PAL.gold); S([[88, 69], [96, 72]], 3.4, { tail: 0.5 }); S([[76, 73], [80, 77], [88, 75]], 1.4); S([[81, 68], [86, 69], [89, 73]], 2, { a: 0.75 });
    }
  };
  const HALO = { keeper: PAL.ochre, carpenter: PAL.indigo, teamaster: PAL.blossom, child: PAL.moss, monk: PAL.water };
  function portrait(id, size) {
    size = Math.max(16, Math.round(size || 64)); const px = Math.round(size * dpr()); if (!FACE[id]) id = 'keeper';
    const v = cached('F' + id + '|' + px, () => {
      const cv = canvas(px, px), c = cv.getContext('2d'); c.scale(px / 100, px / 100);
      paintOn(c, 'face' + id, () => {
        C.fillStyle = '#efe6d3'; C.fillRect(0, 0, 100, 100); puddle(blob(50, 48, 47, 45, 0.06, 16), HALO[id], 0.34); puddle(blob(47, 44, 38, 36, 0.09, 14), PAL.paperL, 0.35);
        FACE[id](); C.fillStyle = C.createPattern(grainTile(), 'repeat'); C.fillRect(0, 0, 100, 100);
      });
      return { canvas: cv };
    });
    return clone(v.canvas, size);
  }

  const LIGHTS = {
    hut: [P(0.41, 0.82, 6)], machiya: [P(0.56, 1.7, 9), P(1.14, 1.7, 9), P(1.6, 1.7, 9)], rowhouse: [P(0.57, 1.1, 8), P(1.14, 1.1, 8), P(1.7, 1.1, 8)], manor: [P(1.2, 1.86, 11), P(1.8, 1.86, 11), P(2.5, 1.2, 11), P(1.43, 2.84, 14)],
    paddy: [], woodyard: [P(0.9, 0.8, 12)], teafield: [], weaver: [P(0.6, 0.92, 8), P(1.38, 0.92, 9)], noodle: [P(0.45, 0.87, 10), P(0.9, 0.93, 10)], teahouse: [P(0.68, 1.4, 13), P(1.22, 1.4, 11), P(1.56, 1.1, 11)], kimono: [P(0.7, 1.42, 9), P(1.3, 1.42, 9)],
    market: [P(0.8, 0.8, 14), P(2.2, 0.8, 14), P(2.3, 2, 12)], pine: [], sakura: [], lantern: [P(0.5, 0.5, 23)], well: [], pond: [], garden: [], torii: [], shrine: [P(1.5, 1.8, 17), P(0.92, 2.62, 16), P(2.14, 2.62, 16)], pagoda: [P(1.4, 2.05, 18), P(1.4, 1.95, 45), P(1.4, 1.86, 67), P(0.92, 2.7, 15)]
  };

  window.SUMI.Art = { PAL: PAL, LIGHTS: LIGHTS, paper: paper, drawTile: drawTile, sprite: sprite, site: site, drawPerson: drawPerson, drawBubble: drawBubble, glow: glow, icon: icon, portrait: portrait };
})();
