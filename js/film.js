/* Sumi no Machi: the story told before a new town. The village as it was, the night the river rose, and what was left.
   The village is painted once with the game's own pictures; a small WebGL program then lets the paint run like wet ink.
   It ends on the same two huts and the same road a new town starts with, seen from where js/main.js will look at them. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';
  const HW = 32, HH = 16, STEP = 1 / 30, END = 33.4, RISE = 12.2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const iso = (x, y) => [(x - y) * HW, (x + y) * HH], canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const hs = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const SAY = [[0, 5.0, 'There was once a town painted in ink.'], [8.6, 12.3, 'One night, the rain did not stop.'], [13.2, 19.6, 'The river rose, and washed it all away.'], [22.6, 26.6, 'Only one lamp stayed lit.'], [28.0, 32.6, 'But ink remembers.']];
  /* what the flood spares: the start of every new town (DATA.START), moved by SHIFT tiles, and the last lamp */
  const SHIFT = [9, 8], LAMP = [18, 20], OLD = [18.95, 20.35], SAVED = () => SUMI.DATA.START.buildings.map(b => [b.x + SHIFT[0], b.y + SHIFT[1]]);

  /* ---------- the town before ---------- */
  function town() {
    const D = SUMI.DATA, N = D.GRID, g = { plots: [], roads: {} }, used = {}, list = [], R = D.RIVER;
    for (let p = 0; p < Math.pow(N / D.PLOT, 2); p++) g.plots.push(p);
    const road = (x, y) => { g.roads[x + ',' + y] = 2; used[x + ',' + y] = 1; };
    for (let y = 0; y < N; y++) for (const x of [17]) road(x, y);
    for (const x of [5, 11, 23, 29]) for (let y = 0; y < N; y++) if (y < R.y || y >= R.y + R.h) road(x, y);
    for (const y of [5, 11, 17, 22, 29, 34]) for (let x = 0; x < N; x++) road(x, y);
    const free = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (x + i >= N || y + j >= N || used[(x + i) + ',' + (y + j)] || (y + j >= R.y && y + j < R.y + R.h)) return false; return true; };
    const put = (type, lvl, x, y) => { const d = D.BUILDINGS[type]; while (lvl > 1 && !window.INK_SPRITES[type + '.' + lvl]) lvl--; if (!free(x, y, d.w, d.h)) return false; for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) used[(x + i) + ',' + (y + j)] = 1; list.push({ type, lvl, x, y, w: d.w, h: d.h, id: list.length }); return true; };
    const put2 = (type, lvl, x, y) => list.push({ type, lvl, x, y, w: 1, h: 1, id: list.length });
    // the lamp's own corner stays open, so it can be seen
    list.push({ type: 'lantern', lvl: 2, x: LAMP[0], y: LAMP[1], w: 1, h: 1, id: 0, saved: true, lamp: true }); for (let y = 18; y < 22; y++) for (let x = 18; x < 23; x++) used[x + ',' + y] = 1; for (let y = 18; y < 22; y++) for (const x of [15, 16]) used[x + ',' + y] = 1; for (let x = 13; x < 23; x++) used[x + ',23'] = used[x + ',16'] = used[x + ',15'] = 1;   // and nothing stands in front of it
    SAVED().forEach((p, i) => list.push({ type: 'hut', lvl: 1, x: p[0], y: p[1], w: 1, h: 1, id: i + 1, saved: true })); put2('sakura', 2, 22, 20);
    put('pagoda', 2, 12, 18); put('market', 2, 18, 30); put('teahouse', 3, 14, 30); put('castle', 2, 18, 12); put('bathhouse', 2, 24, 18); put('shrine', 2, 8, 30);
    const HOMES = ['machiya', 'rowhouse', 'machiya', 'kimono', 'teahouse', 'rowhouse', 'weaver', 'noodle'], SMALL = ['hut', 'sakura', 'maple', 'pine', 'hut', 'noodle', 'bamboo', 'lantern'].filter(k => D.BUILDINGS[k]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (used[x + ',' + y]) continue; const q = hs(x, y);
      if (y === R.y - 1 || y === R.y + R.h) { if (q < 0.42) put(SMALL[1 + Math.floor(q / 0.42 * 3) % (SMALL.length - 1)], 1 + Math.floor(hs(y, x) * 3), x, y); continue; }   // the banks are only trees and lamps
      if (!put(HOMES[Math.floor(q * HOMES.length)], 1 + Math.floor(hs(y, x) * 3), x, y)) put(SMALL[Math.floor(q * SMALL.length)], 1 + Math.floor(hs(y, x) * 3), x, y);
    }
    list.sort((a, b) => (a.x + a.y + (a.w + a.h) / 2) - (b.x + b.y + (b.w + b.h) / 2));
    return { g, list };
  }

  /* pic: the town at night. eve: the same at sundown. map: red = how far from the river its foot stands, green = how high above its foot, blue = will be washed away */
  async function paint(T, view, w, h, k, rest) {
    const Art = SUMI.Art, R = SUMI.DATA.RIVER, x0 = view.x - w / k / 2, y0 = view.y - h / k / 2, box = { x: x0, y: y0, w: w / k, h: h / k };
    const pic = canvas(w, h), c = pic.getContext('2d'), ground = canvas(1, 1), map = canvas(w / 2, h / 2), m = map.getContext('2d');
    c.fillStyle = '#e9e3d5'; c.fillRect(0, 0, w, h); await rest(); Art.ground(ground, box, k, T.g); await rest(); c.drawImage(ground, 0, 0, w, h);
    const world = (q, s) => q.setTransform(k * s, 0, 0, k * s, -x0 * k * s, -y0 * k * s); world(c, 1); world(m, 0.5);
    const FAR = 26, P = b => { const o = iso(17, 0); return [o[0] - (b - 0.5) * HW, o[1] + (b - 0.5) * HH]; };
    { // lines of equal b run along (2,1), so the gradient goes across them
      const a = P(R.y - FAR), n = [-1, 2], b = P(R.y + R.h + FAR), l = ((b[0] - a[0]) * n[0] + (b[1] - a[1]) * n[1]) / 5, G = m.createLinearGradient(a[0], a[1], a[0] + n[0] * l, a[1] + n[1] * l), all = R.h + FAR * 2;
      G.addColorStop(0, 'rgb(255,0,0)'); G.addColorStop(FAR / all, 'rgb(0,0,0)'); G.addColorStop((FAR + R.h) / all, 'rgb(0,0,0)'); G.addColorStop(1, 'rgb(255,0,0)'); m.fillStyle = G; m.fillRect(x0, y0, box.w, box.h);
    }
    const tint = (sp, wx, wy, far, lit) => {                  // the shape of a picture, filled with its two numbers
      const q = canvas(sp.w, sp.h), t = q.getContext('2d'), G = t.createLinearGradient(0, sp.ay + 8, 0, sp.ay - 232), r = Math.round(clamp(far / FAR, 0, 1) * 255);
      t.drawImage(sp.canvas, 0, 0, sp.w, sp.h); t.globalCompositeOperation = 'source-in'; G.addColorStop(0, `rgb(${r},0,${lit ? 0 : 255})`); G.addColorStop(1, `rgb(${r},255,${lit ? 0 : 255})`); t.fillStyle = G; t.fillRect(0, 0, sp.w, sp.h); m.drawImage(q, wx - sp.ax, wy - sp.ay);
    };
    const near = b => { const y = b.y + b.h / 2; return y < R.y ? R.y - y : Math.max(0, y - R.y - R.h); }, seen = b => { const p = iso(b.x, b.y); return p[0] > x0 - 260 && p[0] < x0 + box.w + 260 && p[1] > y0 - 160 && p[1] < y0 + box.h + 330; };
    const deck = part => { for (let y = R.y; y < R.y + R.h; y++) Art.drawBridge(c, 17, y, part, [false, false]); };
    let bridged = false; const bridge = () => { bridged = true; deck(0); deck(1); m.fillStyle = 'rgb(0,60,255)'; m.beginPath(); for (let i = 0; i <= 12; i++) { const b = R.y - 0.35 + (R.h + 0.7) * i / 12, p = iso(16.4, b - 0.5); m.lineTo(p[0], p[1] - Art.archAt(b) - 24); } for (let i = 12; i >= 0; i--) { const b = R.y - 0.35 + (R.h + 0.7) * i / 12, p = iso(17.6, b - 0.5); m.lineTo(p[0], p[1] - Art.archAt(b) + 12); } { const p = iso(17.6, R.y - 0.95); m.lineTo(p[0], p[1] - 24); } m.fill(); };
    for (const b of T.list) {
      if (!bridged && b.x + b.y > 17 + R.y + R.h) bridge(); if (!seen(b)) continue; await rest();
      const sp = Art.sprite(b.type, b.lvl, k, b.id), p = iso(b.x, b.y); c.drawImage(sp.canvas, p[0] - sp.ax, p[1] - sp.ay, sp.w, sp.h); tint(sp, p[0], p[1], near(b), b.saved);
    }
    if (!bridged) bridge();
    const light = (cv, col, k1, k2, sav) => { const q = cv.getContext('2d'); q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'multiply'; q.fillStyle = col; q.fillRect(0, 0, w, h); q.restore(); for (const b of T.list) if (seen(b) && (sav || !b.saved)) { const p = iso(b.x, b.y); for (const l of Art.lamps(b.type, b.lvl)) Art.glow(q, p[0] + l[0], p[1] + l[1], b.type === 'lantern' ? 46 : 24, b.type === 'lantern' ? k1 : k2); } };
    const eve = canvas(w, h), e = eve.getContext('2d'); e.drawImage(pic, 0, 0); world(e, 1); await rest();
    light(pic, 'rgb(132,146,190)', 0.8, 0.5, true); await rest(); light(eve, 'rgb(255,232,204)', 0.35, 0.22, false); await rest();
    return { pic, map, eve };
  }

  /* ---------- the running ink ---------- */
  const VERT = 'attribute vec2 a; varying vec2 v; void main(){ v = a * .5 + .5; v.y = 1. - v.y; gl_Position = vec4(a, 0., 1.); }';
  const HEAD = `precision highp float; varying vec2 v; uniform sampler2D pic, map, ink, eve; uniform vec2 size, lamp; uniform vec4 road; uniform float t, flip, dry, dawn, dusk;
    float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ return n(p) * .5 + n(p * 2.03 + 7.1) * .27 + n(p * 4.1 + 3.7) * .15 + n(p * 8.3 + 1.3) * .08; }
    vec2 along(vec2 w){ return vec2(dot(w, vec2(.894, .447)), dot(w, vec2(-.447, .894))); }
    /* how far a spot is from the little road that the flood spares; a wall counts from its foot */
    float off(vec2 uv, vec2 w){ vec2 k = vec2(1., 1.5), p = (w + vec2(0., texture2D(map, uv).g * 240.)) * k, a = road.xy * k, b = road.zw * k - a; p -= a; return length(p - b * clamp(dot(p, b) / dot(b, b), 0., 1.)); }
    float keep(vec2 uv, vec2 w){ return (1. - smoothstep(.2, .6, texture2D(map, uv).b)) * (1. - smoothstep(66., 100., off(uv, w) + (fbm(w * .045) - .5) * 44.)); }
    /* seconds since the water reached this spot */
    float since(vec2 uv, vec2 w){ vec4 m = texture2D(map, uv); float far = m.r * 26., up = m.g * 240.;
      float when = ${RISE.toFixed(1)} + far * .36 + up * .017 + (fbm(w * .012) - .5) * 2.6 + (fbm(w * .05 + 9.) - .5) * .9;
      return t - when - 60. * keep(uv, w); }
    const vec3 PAPER = vec3(.735, .735, .715);`;
  const FLOW = HEAD + `void main(){ vec2 w = v * size; float s = since(v, w); vec3 now = texture2D(pic, v).rgb;
      if (s <= 0.) { gl_FragColor = vec4(now, 1.); return; }
      float up = texture2D(map, v).g, wet = smoothstep(0., .9, s), e = 3.; vec2 q = w * .011 + vec2(0., -t * .10);
      vec2 curl = vec2(fbm(q + vec2(0., .06)) - fbm(q - vec2(0., .06)), fbm(q - vec2(.06, 0.)) - fbm(q + vec2(.06, 0.))) / .12;
      float drip = .35 + 1.5 * pow(n(vec2(w.x * .085, 3.)), 2.);                 // some columns run faster than their neighbours
      vec2 go = vec2(0., 1.) * drip * (26. + 150. * up) * exp(-s * .22) + vec2(.894, .447) * 30. * smoothstep(.6, 2.6, s) + curl * 34. * smoothstep(.2, 2., s);
      vec2 from = v - go * wet * ${STEP.toFixed(5)} / size, px = e / size * .5; vec2 f = vec2(from.x, mix(from.y, 1. - from.y, flip));
      vec3 c = texture2D(ink, f).rgb, b = (texture2D(ink, f + vec2(px.x, 0.)).rgb + texture2D(ink, f - vec2(px.x, 0.)).rgb + texture2D(ink, f + vec2(0., px.y)).rgb + texture2D(ink, f - vec2(0., px.y)).rgb) * .25;
      c = clamp(c + clamp(c - b, -.10, .10) * wet * (.075 - .20 * smoothstep(1.6, 4.5, s)), 0., 1.);               // keeps strands of ink from turning to fog
       float l = dot(c, vec3(.3, .59, .11));
      c = mix(c, mix(vec3(l), vec3(.20, .24, .29), .25), .018 * smoothstep(.5, 2., s));   // colour leaves first, black ink last
      c = mix(c, PAPER, (.003 + .030 * smoothstep(.22, .7, l)) * smoothstep(1.2, 4., s) + .026 * smoothstep(5., 9., s));
      gl_FragColor = vec4(c + (h(w + t) - .5) / 255., 1.); }`;
  const SHOW = HEAD + `uniform vec4 cam; void main(){ vec2 uv = cam.xy + (v - .5) * cam.zw, w = uv * size; float s = since(uv, w), own = keep(uv, w);
      vec3 day = texture2D(eve, uv).rgb, c = mix(day, texture2D(pic, uv).rgb, dusk), r = texture2D(ink, vec2(uv.x, mix(uv.y, 1. - uv.y, flip))).rgb; c = mix(c, r, smoothstep(0., .5, s));
      vec2 a = along(w); float g = fbm(w * .02);
      float sheet = smoothstep(.1, 1.6, s) * (1. - dry), tide = fbm(vec2(a.x * .004 - t * .10, a.y * .03));
      c = mix(c, vec3(.36, .43, .50) * (.75 + .5 * tide), sheet * .34);
      float bend = n(vec2(a.x * .012 - t * .5, a.y * .02)) * 2.2, row = a.y * .085 + bend, id = floor(row), lane = abs(fract(row) - .5);   // brush lines riding on the water, one to a lane
      float x = a.x * .0085 - t * (.55 + .35 * h(vec2(id, 1.))) + h(vec2(id, 2.)) * 9., part = fract(x), who = h(vec2(id, floor(x)));
      float mark1 = smoothstep(.10, .02, lane - .02 * sin(part * 3.14)) * smoothstep(.0, .25, part) * smoothstep(.62, .35, part) * step(.52, who);
      c = mix(c, who > .74 ? vec3(.93, .94, .92) : vec3(.12, .15, .20), sheet * mark1 * (who > .74 ? .36 : .30));
      float open = smoothstep(104., 140., off(uv, w));
      c = mix(c, vec3(.07, .08, .10), .72 * open * exp(-pow((s - .10) / .11, 2.)) * (.45 + .8 * g)); // a dark stained edge, then foam
      c = mix(c, vec3(.92, .94, .93), .60 * open * exp(-pow((s - .36) / .10, 2.)) * smoothstep(.40, .62, n(w * .11) * .5 + g * .6) * (1. - .85 * smoothstep(.01, .08, texture2D(map, uv).g)));
      float mark = fbm(w * .012) * 2.6 + texture2D(map, uv).r * 5.;                         // what is left: tide marks and a little grey
      c = mix(c, vec3(.42, .43, .43), dry * (1. - .7 * dawn) * smoothstep(1., 4., s) * (.20 * smoothstep(.03, 0., abs(fract(mark) - .5)) + .16 * smoothstep(.5, .8, g)));
      float d = length((w - lamp) * vec2(1., 1.25)), away = length(v - .5), night = 1. - dawn;
      vec3 pale = mix(vec3(dot(day, vec3(.3, .59, .11))), vec3(.92, .90, .855), .56) * mix(.74, 1., dawn);       // what was spared has lost its colour too
      c = mix(c, pale, own * dry * (1. - .7 * night * exp(-d * d / 2200.))); c = mix(c, c * vec3(1.275, 1.238, 1.168), dawn * (1. - own));
      c += (h(w * 2.) - .5) * .028; c *= 1. - .42 * mix(.45, 1., dusk) * night * smoothstep(.30, .78, away); c *= 1. - .30 * dry * night * smoothstep(60., 420., d);
      c += vec3(1., .72, .36) * (.34 * dry + .06 * dusk) * (1. - .72 * dawn) * exp(-d * d / 13000.) * (.95 + .05 * sin(t * 7.) * n(vec2(t * 3., 1.)));
      gl_FragColor = vec4(c, 1.); }`;

  function engine(cv, art, w, h) {
    const gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true }); if (!gl) return null;
    const make = f => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return { p, u: k => gl.getUniformLocation(p, k) }; };
    const tex = (src, tw, th) => { const o = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); return o; };
    const flow = make(FLOW), show = make(SHOW), pic = tex(art.pic), map = tex(art.map), eve = tex(art.eve), sw = Math.round(w * 0.6), sh = Math.round(h * 0.6);
    const pool = [0, 1].map(() => { const x = tex(null, sw, sh), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return { x, f }; });
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    let cur = 0;
    function run(P, to, W, H, t, see) {
      gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, W, H); [pic, map, pool[cur].x, eve].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
      ['pic', 'map', 'ink', 'eve'].forEach((k, i) => gl.uniform1i(P.u(k), i)); gl.uniform2f(P.u('size'), art.world[0], art.world[1]); gl.uniform2f(P.u('lamp'), art.lamp[0], art.lamp[1]); gl.uniform4f(P.u('road'), ...art.road); gl.uniform1f(P.u('t'), t); gl.uniform1f(P.u('flip'), 1); if (see) { gl.uniform1f(P.u('dry'), see.dry); gl.uniform1f(P.u('dawn'), see.dawn); gl.uniform1f(P.u('dusk'), see.dusk); gl.uniform4f(P.u('cam'), ...see.cam); }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return { step(t) { run(flow, pool[1 - cur].f, sw, sh, t); cur = 1 - cur; }, show(t, see) { run(show, null, cv.width, cv.height, t, see); }, free() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } };
  }

  /* ---------- the scene ---------- */
  let able = null;
  function can() { if (able === null) try { const c = canvas(1, 1), gl = c.getContext('webgl'); able = !!gl && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision > 0; const x = gl && gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { able = false; } return able; }
  /* people going about their evening, then hurrying uphill with their lanterns: [column, row when the rain starts, direction, start, pace, kind] */
  const FOLK = [[17, 21, -1, 0.0, 1.5, 0], [17, 23.5, -1, 0.2, 1.7, 3], [17, 24.1, -1, 0.3, 1.7, 3], [17, 26.5, -1, 0.5, 2.1, 2], [17, 19, -1, 0.6, 1.4, 1], [17, 28.8, 1, 0.2, 1.7, 4], [17, 31, 1, 0.0, 1.5, 0], [11, 21, -1, 0.3, 1.6, 2], [23, 21.5, -1, 0.1, 1.6, 1], [23, 19.5, -1, 0.4, 1.4, 3], [11, 33, 1, 0.2, 1.5, 1]];

  /* host: where it is shown. look: { z, dx, dy }, the zoom the game will use and how far from the middle of the two huts it looks.
     done(how) is called once: 'end', 'skip' or 'fail'. */
  function open(host, look, done) {
    const Snd = SUMI.Audio, el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
    const box = el('div', 'sm-film'), words = el('p', 'sm-filmsay'), skip = el('button', 'sm-b sm-line sm-skipall', 'Skip'); skip.type = 'button';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'The story of the town'); words.setAttribute('aria-live', 'polite'); box.append(el('i', 'sm-bar'), words, skip); host.append(box);
    let t = 0, line = '', live = true, paused = false, quiet = false, last = 0, owed = 0, E = null, cv, over, o, art, T, z, k, dpr, W, H, mid, fin, storm = null;
    const say = q => { if (q === line) return; line = q; if (q) words.textContent = q; words.classList.toggle('sm-on', !!q); };
    const finish = how => { if (!live) return; live = false; document.removeEventListener('visibilitychange', hush); if (storm) storm.stop(); box.classList.add('sm-gone'); setTimeout(() => { box.remove(); if (E) E.free(); }, 1300); done(how); };
    const hush = () => { if (storm && document.hidden) storm.set(0, 0); last = 0; };
    document.addEventListener('visibilitychange', hush);
    skip.addEventListener('click', e => { e.stopPropagation(); finish('skip'); });
    box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); finish('skip'); } });
    box.addEventListener('pointerdown', () => { if (Snd) Snd.init(); });
    skip.focus({ preventScroll: true }); requestAnimationFrame(() => say(SAY[0][2]));     // the first words are read while the town is being painted

    async function ready() {
      W = host.clientWidth; H = host.clientHeight; dpr = Math.min(window.devicePixelRatio || 1, 2); z = clamp(Math.min(W, H * 1.15) / 640, 0.86, 1.9);
      const huts = SAVED().map(p => iso(p[0], p[1])), c = [0, 1].map(i => huts.reduce((a, p) => a + p[i], 0) / huts.length); mid = iso(17.6, 23.2); fin = [c[0] + look.dx, c[1] + look.dy];
      const half = (p, q) => [p[0] - W / q / 2, p[1] - H / q / 2, p[0] + W / q / 2, p[1] + H / q / 2], A = half(mid, z), B = half(fin, look.z), x0 = Math.min(A[0], B[0]), y0 = Math.min(A[1], B[1]), ww = Math.max(A[2], B[2]) - x0, wh = Math.max(A[3], B[3]) - y0;
      k = Math.min(z * Math.max(dpr, 1.35), 2048 / Math.max(ww, wh)); let slept = performance.now(); const rest = async () => { if (performance.now() - slept < 14) return; await new Promise(f => setTimeout(f)); slept = performance.now(); if (!live) throw 'over'; };
      T = town(); art = await paint(T, { x: x0 + ww / 2, y: y0 + wh / 2 }, Math.round(ww * k), Math.round(wh * k), k, rest);
      const lp = iso(...LAMP), ra = iso(17, 17), rb = iso(17, 21); Object.assign(art, { x0, y0, world: [ww, wh], lamp: [lp[0] + 10 - x0, lp[1] - 12 - y0], road: [ra[0] - x0, ra[1] - y0, rb[0] - x0, rb[1] - y0] });
      cv = canvas(W * dpr, H * dpr); over = canvas(W * dpr, H * dpr); o = over.getContext('2d'); E = engine(cv, art, art.pic.width, art.pic.height); if (!E) throw new Error('no WebGL'); art.pic = art.map = art.eve = null; E.step(0); draw(); box.prepend(cv, over); void cv.offsetWidth; box.classList.add('sm-lit');
    }
    const sound = () => { if (!storm && Snd && Snd.storm) storm = Snd.storm(); return storm; };
    const cues = [[1.2, a => a.pluck(5, 0, 0.13)], [2.0, a => a.pluck(7, 0, 0.12)], [3.0, a => a.pluck(8, 0, 0.12)], [4.6, a => a.pluck(5, 0, 0.11)], [6.0, a => a.pluck(3, 0, 0.11)], [13.0, a => a.drum(0.5)], [14.4, a => a.drum(0.35)], [23.0, a => a.pluck(5, 0, 0.16)], [24.0, a => a.pluck(3, 0, 0.13)], [25.2, a => a.pluck(7, 0, 0.13)], [28.2, a => a.pluck(5, 0, 0.14)], [28.9, a => a.pluck(7, 0, 0.14)], [29.6, a => a.pluck(10, 0, 0.15)]];

    function people() {
      if (t > 18) return; const R = SUMI.DATA.RIVER, rows = [], T0 = 9.2;
      for (const [x, y, d, at, v, kind] of FOLK) { const q = t - T0 - at, go = 0.42 * Math.min(0, q) + Math.max(0, q) * v * ss(-0.6, 1, q), yy = y + d * go, a = 1 - ss(7, 10, go); if (a > 0.01) rows.push({ d: x + yy + 1, x, y: yy, go, a, kind, dir: d < 0 ? 1 : -1 }); }
      const all = rows.concat(T.list.filter(b => b.x > 9 && b.x < 27).map(b => ({ d: b.x + b.y + (b.w + b.h) / 2, b }))).sort((p, q) => p.d - q.d), lit = ss(5.5, 9.5, t); let any = 0;
      for (const q of all) {
        if (q.b) {                                       // whoever is behind a house is rubbed out by its shape
          if (!any) continue; const p = iso(q.b.x, q.b.y); if (!rows.some(r => { const m = iso(r.x, r.y); return r.d < q.d && Math.abs(m[0] - p[0]) < 110 && p[1] - m[1] < 190 && m[1] - p[1] < 70; })) continue;
          const sp = SUMI.Art.sprite(q.b.type, q.b.lvl, k, q.b.id); o.globalCompositeOperation = 'destination-out'; o.drawImage(sp.canvas, p[0] - sp.ax, p[1] - sp.ay, sp.w, sp.h); o.globalCompositeOperation = 'source-over'; continue;
        }
        any = 1; const p = iso(q.x, q.y), up = q.y > R.y - 1 && q.y < R.y + R.h ? SUMI.Art.archAt(q.y + 0.5) : 0; o.globalAlpha = q.a; SUMI.Art.drawPerson(o, p[0], p[1] - up, q.go, q.kind, q.dir); o.globalAlpha = q.a * 0.85 * lit; if (lit > 0.02) SUMI.Art.glow(o, p[0] + q.dir * 5, p[1] - up - 8, 17, 0.9); o.globalAlpha = 1;
      }
    }
    function brush(a) {                                  // the brush the water left behind, lying in the grass
      const p = iso(OLD[0] + 0.55, OLD[1] - 0.12); o.save(); o.globalAlpha = a; SUMI.Art.glow(o, p[0] + 4, p[1], 26, 0.55); o.translate(p[0], p[1]); o.rotate(-0.36); o.lineCap = 'round'; o.lineJoin = 'round';
      o.fillStyle = 'rgba(28,24,22,.25)'; o.beginPath(); o.ellipse(2, 3, 17, 2.2, 0, 0, 7); o.fill();
      for (const [c, w] of [['#1d1713', 3.8], ['#a9522f', 2.4]]) { o.strokeStyle = c; o.lineWidth = w; o.beginPath(); o.moveTo(-5, 0); o.lineTo(17, 0); o.stroke(); } o.strokeStyle = '#1d1713'; o.lineWidth = 3.8; o.beginPath(); o.moveTo(-6, 0); o.lineTo(-5, 0); o.stroke();
      o.fillStyle = '#17120f'; o.beginPath(); o.moveTo(-6, -2.4); o.quadraticCurveTo(-11, -3.4, -17, 0.6); o.quadraticCurveTo(-11, 3.2, -6, 2.4); o.closePath(); o.fill(); o.restore();
    }
    function rain(amount, pale) {                        // short brush strokes on the slant, near ones longer
      if (amount <= 0) return; o.setTransform(dpr, 0, 0, dpr, 0, 0); o.lineCap = 'round'; const n = Math.round(clamp(W * H / 3400, 110, 380) * amount);
      for (let i = 0; i < n; i++) {
        const near = hs(i, 1), life = 0.62 - 0.26 * near, u = t / life + hs(i, 2), row = Math.floor(u), f = u - row, x = hs(i, row * 3 + 5) * (W + 160) - 40 - f * 46, y = -60 + f * (H + 120), l = 16 + 34 * near;
        o.strokeStyle = pale ? `rgba(228,235,242,${0.12 + 0.26 * near})` : `rgba(50,54,60,${0.10 + 0.20 * near})`; o.lineWidth = 0.6 + near * 0.9; o.beginPath(); o.moveTo(x, y); o.lineTo(x - l * 0.09, y + l); o.stroke();
      }
    }
    function draw() {
      const near = ss(20.2, 26.5, t), far = ss(29.4, 33, t), close = [art.x0 + art.lamp[0] - 14, art.y0 + art.lamp[1] + 6], mix = (a, b, q) => a + (b - a) * q, zoom = Math.exp(mix(mix(Math.log(z * (1 + 0.05 * ss(0, 20, t))), Math.log(z * 1.8), near), Math.log(look.z), far));
      const c = [0, 1].map(i => mix(mix(mid[i], close[i], near), fin[i], far)), vw = [W / zoom, H / zoom], S = zoom * dpr, dawn = ss(26.8, 30, t);
      E.show(t, { dry: ss(20.6, 24, t), dawn, dusk: ss(4.6, 9.4, t), cam: [(c[0] - art.x0) / art.world[0], (c[1] - art.y0) / art.world[1], vw[0] / art.world[0], vw[1] / art.world[1]] });
      o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, over.width, over.height); o.setTransform(S, 0, 0, S, W * dpr / 2 - c[0] * S, H * dpr / 2 - c[1] * S);
      if (t < 10) { const p = iso(18.7 + t * 0.62, 25.5); o.globalAlpha = 1 - ss(8, 10, t); SUMI.Art.drawBoat(o, p[0], p[1], 1, t); o.globalAlpha = 1; }
      people(); { const p = iso(...OLD); o.save(); o.translate(p[0], p[1]); o.scale(1.7, 1.7); SUMI.Art.drawPerson(o, 0, 0, 0, 4, -1); o.restore(); }
      if (t > 26.8) brush(ss(27, 28.2, t)); rain((0.25 * ss(7.6, 9, t) + 0.75 * ss(8.6, 13, t)) * (1 - ss(20.5, 23.5, t)), t < 18.5);
      say((SAY.find(q => t >= q[0] && t < q[1]) || [])[2] || '');
    }
    function step() {
      const was = t; t += STEP; if (t > RISE - 2.4 && t < 27) E.step(t);
      if (!quiet && sound()) { storm.set(0.3 * ss(7.4, 9, t) + 0.7 * ss(8, 13, t) - ss(20.5, 23.5, t), ss(RISE - 0.8, 15.5, t) * (1 - ss(19.5, 23.5, t))); for (const q of cues) if (was < q[0] && t >= q[0]) q[1](storm); }
    }
    const me = {
      seek(to) { while (t < to) step(); draw(); return [cv, over, line]; },
      get t() { return t; }, get live() { return live; }, skip: () => finish('skip'),
      /* for js/dev.js */
      get paused() { return paused; }, pause(on) { paused = on; if (on && storm) storm.set(0, 0); },
      jump(to) { if (!E || !live) return; quiet = true; if (to < t) { t = 0; E.step(0); } while (t < to) step(); quiet = false; owed = 0; draw(); }
    };
    const tick = at => { if (!live) return; if (last && !paused) owed = Math.min(owed + (at - last) / 1000, 0.1); last = at; try { while (owed >= STEP) { owed -= STEP; step(); } draw(); } catch (e) { console.error(e); return finish('fail'); } if (t >= END) return finish('end'); requestAnimationFrame(tick); };   // a slow phone runs a little slower, it does not skip
    me.ready = ready().then(() => { if (live && !look.still) requestAnimationFrame(tick); }, e => { if (e !== 'over') { console.error(e); finish('fail'); } });
    return me;
  }
  SUMI.Film = { open, can, END };
})();
