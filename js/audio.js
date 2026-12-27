/* Sumi no Machi: every sound is synthesised. Nothing plays before the first touch. */
window.SUMI = window.SUMI || {};
(function () {
  "use strict";
  let ac = null, master = null, amb = null, wind = null, windLp = null, muted = false, lastNight = -1, air = null, airKind = '';
  const last = {};
  try { muted = localStorage.getItem('sumi-muted') === '1'; } catch (e) { /* storage blocked */ }
  const vol = { sfx: 1, amb: 1 };   // two sliders in the Menu, 0..1
  for (const k in vol) try { const v = parseFloat(localStorage.getItem('sumi-vol-' + k)); if (v >= 0 && v <= 1) vol[k] = v; } catch (e) { /* storage blocked */ }
  const SCALE = [0, 2, 3, 7, 8, 12, 14, 15, 19, 20];

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.32 * vol.sfx; master.connect(ac.destination);
    amb = ac.createGain(); amb.gain.value = muted ? 0 : 0.32 * vol.amb; amb.connect(ac.destination);
    const src = ac.createBufferSource(); src.buffer = hiss(4); src.loop = true;
    windLp = ac.createBiquadFilter(); windLp.type = 'lowpass'; windLp.frequency.value = 620;
    wind = ac.createGain(); wind.gain.value = 0.045;
    src.connect(windLp); windLp.connect(wind); wind.connect(amb); src.start();
    lastNight = -1;
  }
  function hiss(sec) {
    const b = ac.createBuffer(1, Math.floor(ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0);
    let l = 0;
    for (let i = 0; i < d.length; i++) { l = l * 0.94 + (Math.random() * 2 - 1) * 0.06; d[i] = l * 3.2; }
    return b;
  }
  // the same sound twice within a moment is noise, not feedback
  function ok(name, gap) { if (!ac || muted) return false; const t = ac.currentTime; if (t - (last[name] || -9) < gap) return false; last[name] = t; return true; }

  function pluck(deg, delay, gain) {
    const f = 220 * Math.pow(2, (SCALE[deg % 10] + 12 * Math.floor(deg / 10)) / 12), dur = 1.5, sr = ac.sampleRate;
    const n = Math.max(2, Math.round(sr / f)), buf = ac.createBuffer(1, Math.floor(sr * dur), sr), d = buf.getChannelData(0), ring = new Float32Array(n);
    for (let i = 0; i < n; i++) ring[i] = Math.random() * 2 - 1;
    for (let i = 0, k = 0; i < d.length; i++, k = (k + 1) % n) { d[i] = ring[k]; ring[k] = (ring[k] + ring[(k + 1) % n]) * 0.49825; }
    const s = ac.createBufferSource(), v = ac.createGain(), t = ac.currentTime + (delay || 0);
    s.buffer = buf; v.gain.setValueAtTime(gain || 0.2, t); v.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(v); v.connect(master); s.start(t);
  }
  function drum(vol) {
    const t = ac.currentTime, o = ac.createOscillator(), v = ac.createGain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    o.connect(v); v.connect(master); o.start(t); o.stop(t + 0.6);
  }
  function swish() {
    const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = hiss(0.26); f.type = 'bandpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.2);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.16, t + 0.04); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    s.connect(f); f.connect(v); v.connect(master); s.start(t);
  }

  function level() {
    if (!master) return;
    master.gain.setTargetAtTime(muted ? 0 : 0.32 * vol.sfx, ac.currentTime, 0.05);
    amb.gain.setTargetAtTime(muted ? 0 : 0.32 * vol.amb, ac.currentTime, 0.05);
  }
  SUMI.Audio = {
    init,
    brush() { if (ok('brush', 0.09)) swish(); },
    place() { if (ok('place', 0.1)) { drum(0.45); swish(); } },
    collect() { if (ok('collect', 0.05)) { const k = Math.floor(Math.random() * 4); pluck(5 + k, 0, 0.17); pluck(7 + k, 0.07, 0.13); } },
    /* a mallet on wood, now and then two or three in a row */
    knock() {
      if (!ok('knock', 1.1 + Math.random() * 1.6)) return; const n = 1 + Math.floor(Math.random() * 3), f = 380 + Math.random() * 160;
      for (let i = 0; i < n; i++) { const t = ac.currentTime + i * 0.31, o = ac.createOscillator(), v = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.09, t + 0.004); v.gain.exponentialRampToValueAtTime(0.0008, t + 0.09); o.connect(v); v.connect(master); o.start(t); o.stop(t + 0.1); }
    },
    ready() { if (ok('ready', 2.5)) pluck(3, 0, 0.07); },
    done() { if (ok('done', 0.4)) { drum(0.3); pluck(4, 0.05, 0.16); } },
    quest() { if (ok('quest', 0.3)) [2, 5, 7].forEach((d, i) => pluck(d, i * 0.12, 0.18)); },
    level() { if (ok('level', 0.5)) { drum(0.55); [0, 3, 5, 8, 10].forEach((d, i) => pluck(d, i * 0.13, 0.2)); } },
    no() { if (ok('no', 0.2)) drum(0.16); },
    setNight(a) {
      if (!ac || Math.abs(a - lastNight) < 0.05) return;
      lastNight = a;
      wind.gain.setTargetAtTime(0.045 + 0.03 * a, ac.currentTime, 1.2);
      windLp.frequency.setTargetAtTime(640 - 340 * a, ac.currentTime, 1.2);
    },
    /* rain and rising water for the flood scene; set(rain, flood) takes 0..1 */
    storm() {
      if (!ac) return null;
      const loop = (type, hz, q) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = hiss(4); s.loop = true; f.type = type; f.frequency.value = hz; f.Q.value = q; v.gain.value = 0; s.connect(f); f.connect(v); v.connect(amb); s.start(); return { s, f, v }; };
      const fall = loop('highpass', 1500, 0.4), roar = loop('lowpass', 260, 0.8), wash = loop('bandpass', 620, 0.6), all = [fall, roar, wash], to = (p, x) => p.setTargetAtTime(Math.max(0, x), ac.currentTime, 0.25);
      return { set(r, f) { to(fall.v.gain, 1.5 * r); to(roar.v.gain, 1.7 * f); to(wash.v.gain, 0.55 * f); to(wash.f.frequency, 420 + 420 * f); }, drum(x) { if (!muted) drum(x); }, pluck(d, w, x) { if (!muted) pluck(d, w, x); }, stop() { for (const o of all) { to(o.v.gain, 0); o.s.stop(ac.currentTime + 2); } } };
    },
    /* soft weather: a quiet rain or a little more wind. Told again and again by the drawing loop, so it starts with the first touch */
    weather(kind) {
      if (!ac) return; const w = kind === 'rain' || kind === 'wind' ? kind : ''; if (w === airKind) return; airKind = w;
      if (air) { const old = air; old.set(0, 0); old.stop(); air = null; }
      if (w) { air = this.storm(); if (air) air.set(w === 'rain' ? 0.28 : 0, w === 'wind' ? 0.22 : 0); }
    },
    toggleMute() {
      init(); muted = !muted;
      level();
      try { localStorage.setItem('sumi-muted', muted ? '1' : '0'); } catch (e) { /* storage blocked */ }
      return muted;
    },
    volume: k => vol[k],
    setVolume(k, v) {
      if (!(k in vol)) return;
      init(); vol[k] = Math.min(1, Math.max(0, +v || 0)); level();
      try { localStorage.setItem('sumi-vol-' + k, String(vol[k])); } catch (e) { /* storage blocked */ }
    },
    get muted() { return muted; }
  };
})();
