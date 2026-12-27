/* Sumi no Machi: game rules. Pure logic: no DOM, no clock. Every `now` is ms, passed in.
   The contract is design/BLUEPRINT.md. SUMI.DATA is read lazily, so load order does not matter. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';

  var MAX_ACTIVE = 3, CHARM_CAP = 50, MAX_EVENTS = 1000;
  var BIG = 1e12, MAX_TIME = 8.64e15;

  function D() { return window.SUMI.DATA; }
  function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function isInt(v) { return isNum(v) && Math.floor(v) === v; }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function fail(why, code) { var r = { ok: false, why: why }; if (code) r.code = code; return r; }
  function key(x, y) { return x + ',' + y; }

  // ---------- definitions ----------
  function defOf(type) { return own(D().BUILDINGS, type) && type !== 'road' ? D().BUILDINGS[type] : null; }
  function lvOf(b, lvl) { var ls = defOf(b.type).levels; return ls[clamp(lvl || b.lvl, 1, ls.length) - 1] || {}; }
  function hasKeys(o) { for (var k in o) if (own(o, k)) return true; return false; }
  function isManual(def) { return !def.auto && (def.cat === 'work' || def.cat === 'shop'); }
  // Homes, and anything else that pays without being staffed (landmarks), run by themselves.
  function isAuto(def, lv) { return !isManual(def) && lv.cycleSec > 0 && hasKeys(lv.out); }
  function duration(b) {
    var def = defOf(b.type), s = 0;
    if (b.state === 'building') s = def.buildSec;
    else if (b.state === 'upgrading') s = lvOf(b).upSec;
    else if (b.state === 'busy') s = lvOf(b).cycleSec;
    return Math.max(0, Math.round((s || 0) * 1000));
  }
  function timed(b) { return b.state === 'building' || b.state === 'upgrading' || b.state === 'busy'; }
  function finished(b) { return b.state !== 'building'; }
  function goodName(k) {
    if (k === 'coins') return 'coins';
    if (k === 'ink') return 'ink';
    return own(D().GOODS, k) && D().GOODS[k].name ? String(D().GOODS[k].name).toLowerCase() : k;
  }

  // ---------- wallet ----------
  function have(g, k) { return k === 'coins' || k === 'ink' ? g[k] : (g.goods[k] || 0); }
  function add(g, k, n) {
    if (!isNum(n)) return;
    var v = clamp(have(g, k) + n, 0, BIG);
    if (k === 'coins' || k === 'ink') g[k] = v;
    else if (own(g.goods, k)) g.goods[k] = v;
  }
  function shortOf(g, cost) {
    var miss = [];
    for (var k in cost) if (own(cost, k) && have(g, k) < cost[k]) miss.push((cost[k] - have(g, k)) + ' more ' + goodName(k));
    return miss.length ? 'You need ' + miss.join(' and ') + '.' : '';
  }
  function pay(g, cost) { for (var k in cost) if (own(cost, k)) add(g, k, -cost[k]); }
  function grant(g, r) { for (var k in r) if (own(r, k) && k !== 'xp') add(g, k, r[k]); }

  function emit(g, e) { g.events.push(e); if (g.events.length > MAX_EVENTS) g.events.shift(); }

  function maxLevel() { return D().LEVEL_XP.length; }
  function addXp(g, n) {
    if (!(isNum(n) && n > 0)) return;
    var T = D().LEVEL_XP;
    g.xp = Math.min(BIG, g.xp + n);
    while (g.level < T.length && g.xp >= T[g.level]) {
      g.level++;
      var r = D().LEVEL_REWARD(g.level) || {}, ids = [];
      grant(g, r);
      emit(g, { type: 'level', level: g.level, reward: r });
      for (var id in D().BUILDINGS) if (defOf(id) && defOf(id).unlock === g.level) ids.push(id);
      if (ids.length) emit(g, { type: 'unlock', level: g.level, ids: ids });
    }
  }

  // ---------- geometry ----------
  function inGrid(x, y) { return isInt(x) && isInt(y) && x >= 0 && y >= 0 && x < D().GRID && y < D().GRID; }
  function perSide() { return Math.round(D().GRID / D().PLOT); }
  function plotAt(x, y) { return Math.floor(x / D().PLOT) + perSide() * Math.floor(y / D().PLOT); }
  function wet(x, y) { var r = D().RIVER; return !!r && y >= r.y && y < r.y + r.h; }
  function owned(g, p) { return g.plots.indexOf(p) >= 0; }

  // a gate turns its footprint with it; everything else is square
  function dim(type, flip) { var d = defOf(type); return d.gate && flip ? { w: d.h, h: d.w } : d; }
  // the one tile of a gate a road may run under
  function passOf(type, x, y, flip) { return defOf(type).gate ? (flip ? [x, y + 1] : [x + 1, y]) : null; }
  function isPass(b, x, y) { var p = passOf(b.type, b.x, b.y, b.flip); return !!p && p[0] === x && p[1] === y; }
  function at(g, x, y) {
    for (var i = 0; i < g.buildings.length; i++) {
      var b = g.buildings[i], d = dim(b.type, b.flip);
      if (x >= b.x && y >= b.y && x < b.x + d.w && y < b.y + d.h) return b;
    }
    return null;
  }
  function byId(g, id) {
    for (var i = 0; i < g.buildings.length; i++) if (g.buildings[i].id === id) return g.buildings[i];
    return null;
  }
  // '' when the footprint is free, otherwise why not.
  // on: 'shore' = stands in the river against the near bank, 'road' = may cross the river as a bridge, otherwise dry land only.
  function blocked(g, w, h, x, y, ignoreId, roadsOk, pass, on) {
    var i, j, b, bank = false;
    if (!inGrid(x, y) || !inGrid(x + w - 1, y + h - 1)) return 'That is beyond the edge of the paper.';
    if (on === 'shore') {
      if (!D().RIVER || y !== D().RIVER.y) return 'This stands in the river, against the bank.';
      for (i = x; i < x + w; i++) if (owned(g, plotAt(i, y - 1))) bank = true;
      if (!bank) return 'Buy the land beside the river first.';
    } else for (j = y; j < y + h; j++) for (i = x; i < x + w; i++) {
      if (!owned(g, plotAt(i, j))) return 'That land is not yours yet.';
      if (on !== 'road' && wet(i, j)) return 'That is the river.';
    }
    for (j = y; j < y + h; j++) for (i = x; i < x + w; i++) {
      b = at(g, i, j);
      if (b && b.id !== ignoreId && !(roadsOk && isPass(b, i, j))) return 'Something already stands there.';
      if (!roadsOk && own(g.roads, key(i, j)) && !(pass && pass[0] === i && pass[1] === j)) return 'A road runs through there.';
    }
    return '';
  }
  function placing(type) { return defOf(type).shore ? 'shore' : ''; }
  function touchesRoad(g, b) {
    var d = dim(b.type, b.flip), i;
    for (i = 0; i < d.w; i++) if (own(g.roads, key(b.x + i, b.y - 1)) || own(g.roads, key(b.x + i, b.y + d.h))) return true;
    for (i = 0; i < d.h; i++) if (own(g.roads, key(b.x - 1, b.y + i)) || own(g.roads, key(b.x + d.w, b.y + i))) return true;
    return false;
  }
  function onRoad(g, b) { return !defOf(b.type).needsRoad || touchesRoad(g, b); }
  function paused(g, b) { return b.state === 'busy' && !isManual(defOf(b.type)) && !onRoad(g, b); }
  // Tiles between two footprints, diagonals counting as one step. Touching = 1.
  function distance(a, b) {
    var p = dim(a.type, a.flip), q = dim(b.type, b.flip);
    var dx = Math.max(0, a.x - (b.x + q.w - 1), b.x - (a.x + p.w - 1));
    var dy = Math.max(0, a.y - (b.y + q.h - 1), b.y - (a.y + p.h - 1));
    return Math.max(dx, dy);
  }

  // ---------- town totals ----------
  function sumOf(g, field) {
    var n = 0;
    g.buildings.forEach(function (b) { if (finished(b)) n += lvOf(b)[field] || 0; });
    return n;
  }
  function jobsOf(b) { return finished(b) && isManual(defOf(b.type)) ? lvOf(b).jobs || 0 : 0; }
  function totalJobs(g) { return g.buildings.reduce(function (n, b) { return n + jobsOf(b); }, 0); }
  // The oldest workplaces are filled first, so the newest go without.
  function isStaffed(g, b) {
    var need = jobsOf(b);
    if (!need) return true;
    g.buildings.forEach(function (o) { if (o.id < b.id) need += jobsOf(o); });
    return need <= sumOf(g, 'pop');
  }
  function charmPct(g, b) {
    if (defOf(b.type).cat !== 'home') return 0;
    var n = 0;
    g.buildings.forEach(function (o) {
      if (o === b || !finished(o)) return;
      var lv = lvOf(o);
      if (lv.charm > 0 && lv.radius > 0 && distance(o, b) <= lv.radius) n += lv.charm;
    });
    return Math.min(CHARM_CAP, n);
  }
  // Who a decoration helps, or, for a home, which decorations help it. s may be a building or one still being placed.
  // gain = what it really adds, because a home never earns more than CHARM_CAP percent extra.
  function reach(g, s) {
    var def = defOf(s.type), lv = def.levels[(s.lvl || 1) - 1], home = def.cat === 'home', list = [], pct = 0;
    if (!home && !(lv.charm > 0 && lv.radius > 0)) return null;
    g.buildings.forEach(function (o) {
      if (o.id === s.id) return;
      var other = lvOf(o);
      if (home) { if (finished(o) && other.charm > 0 && other.radius > 0 && distance(o, s) <= other.radius) { list.push({ b: o, gain: Math.min(CHARM_CAP, other.charm) }); pct += other.charm; } return; }
      if (defOf(o.type).cat !== 'home' || distance(s, o) > lv.radius) return;
      var n = 0;
      g.buildings.forEach(function (k) { if (k !== o && k.id !== s.id && finished(k)) { var q = lvOf(k); if (q.charm > 0 && q.radius > 0 && distance(k, o) <= q.radius) n += q.charm; } });
      list.push({ b: o, gain: Math.min(CHARM_CAP, n + lv.charm) - Math.min(CHARM_CAP, n) });
    });
    return { home: home, radius: home ? 0 : lv.radius, charm: lv.charm || 0, list: list, pct: Math.min(CHARM_CAP, pct), cap: CHARM_CAP };
  }
  // What the great landmarks do for the whole town (def.power), as long as they stand beside a road:
  // work = workshops are that many percent faster, fest = festivals last that many seconds longer, homes = percent more coins, above CHARM_CAP.
  function power(g, kind) {
    return g.buildings.reduce(function (n, b) { var p = defOf(b.type).power; return n + (p && p[kind] && finished(b) && onRoad(g, b) ? p[kind] : 0); }, 0);
  }
  function festLast(g) { return D().FESTIVAL.lastSec + power(g, 'fest'); }
  function outputOf(g, b) {
    var lv = lvOf(b, b.held || b.lvl), pct = charmPct(g, b), out = {};
    if (defOf(b.type).cat === 'home') pct += power(g, 'homes') + (festive(g) ? D().FESTIVAL.homePct : 0);
    var ev = feast(g), w = sky(g);
    if (w && w.homes && defOf(b.type).cat === 'home') pct += w.pct;
    for (var k in lv.out) if (own(lv.out, k)) out[k] = k === 'coins' ? Math.round(lv.out[k] * (100 + pct) / 100) : ev && ev.good === k ? Math.ceil(lv.out[k] * (100 + ev.pct) / 100) : lv.out[k];
    return out;
  }

  // ---------- timers ----------
  function begin(b, state, from, progress) {
    b.state = state;
    var d = duration(b);
    b.t0 = Math.round(from - d * (progress || 0));
    b.t1 = b.t0 + d;
  }
  function rest(b, t) { b.state = 'idle'; b.t0 = b.t1 = t; }
  // What a building does once nothing else is happening to it.
  function settle(b, t) {
    if (b.held) { b.state = 'ready'; b.t0 = b.t1 = t; return; }
    if (isAuto(defOf(b.type), lvOf(b))) begin(b, 'busy', t, b.prog); else rest(b, t);
    delete b.prog;
  }
  // Good weather: a workshop it suits gets pct percent more done in the same time. The Drum Tower does that for all of them, always.
  function hurry(g, from, to) {
    var w = g.sky && skyDef(g.sky.kind), more = w && w.goods ? Math.max(0, Math.round((Math.min(to, g.sky.t1) - Math.max(from, g.sky.t0)) * w.pct / 100)) : 0;
    var drum = power(g, 'work'), all = Math.floor(to * drum / 100) - Math.floor(from * drum / 100);      // counted from the clock, so short steps do not round it away
    if (!more && !all) return;
    g.buildings.forEach(function (b) {
      if (b.state !== 'busy' || paused(g, b) || b.t1 <= from) return;
      var out = lvOf(b).out || {}, n = (defOf(b.type).cat === 'work' ? all : 0) + (more && w.goods.some(function (k) { return own(out, k); }) ? more : 0);
      b.t0 -= n; b.t1 -= n;
    });
  }
  // Brings the world from g.now to now.
  function advance(g, now) {
    if (!isNum(now)) return;
    now = Math.round(now);
    var prev = g.now, shift = now - prev, xp = [];
    g.now = now;
    if (shift < 0) { // the device clock went back: keep every remaining time as it was
      g.buildings.forEach(function (b) { b.t0 += shift; b.t1 += shift; });
      if (g.visit) g.visit.t1 += shift;
      if (g.fest) { g.fest.t0 += shift; g.fest.t1 += shift; }
      if (g.visitAt != null) g.visitAt += shift;
      if (g.festAt != null) g.festAt += shift;
      if (g.sky) { g.sky.t0 += shift; g.sky.t1 += shift; }
      if (g.skyAt != null) g.skyAt += shift;
      g.trips.forEach(function (t) { t.t0 += shift; t.t1 += shift; });
      return;
    }
    hurry(g, prev, now);
    g.buildings.forEach(function (b) {
      var t = prev, was;
      while (timed(b)) {
        if (paused(g, b)) { b.t0 += now - t; b.t1 += now - t; return; }
        if (b.t1 > now) return;
        t = Math.max(t, b.t1);
        if (b.state === 'busy') {
          b.state = 'ready';
          emit(g, { type: 'ready', b: b });
          return;
        }
        was = b.state;
        if (was === 'upgrading') {
          b.lvl++;
          g.stats.upgrades[b.type] = Math.min(BIG, (g.stats.upgrades[b.type] || 0) + 1);
        } else g.stats.built = Math.min(BIG, g.stats.built + 1);
        settle(b, t);
        xp.push({ t: t, b: b, was: was });
      }
    });
    xp.sort(function (a, b) { return a.t - b.t || a.b.id - b.b.id; });
    xp.forEach(function (e) {
      emit(g, { type: 'done', b: e.b, what: e.was });
      addXp(g, defOf(e.b.type).xp); // upgrades teach the same as building does
    });
  }

  // While nobody plays, homes keep earning, more slowly and for a limited time (D().OFFLINE). Every timer has already
  // finished its first round by itself; this adds the rounds after it. Coins only. Returns what was added, or null.
  function earnAway(g, ms) {
    var O = D().OFFLINE, n = 0;
    if (!O || !(ms > 60000)) return null;
    var sec = Math.min(ms / 1000, O.hours * 3600) * O.share;
    g.buildings.forEach(function (b) {
      var lv = lvOf(b, b.held || b.lvl), def = defOf(b.type);
      if (b.state !== 'ready' || !isAuto(def, lv) || !(lv.out.coins > 0) || !onRoad(g, b)) return;
      n += Math.max(0, Math.floor(sec / lv.cycleSec) - 1) * Math.round(lv.out.coins * (100 + charmPct(g, b) + (def.cat === 'home' ? power(g, 'homes') : 0)) / 100);
    });
    if (!n) return null;
    add(g, 'coins', n);
    g.stats.collected.coins = Math.min(BIG, (g.stats.collected.coins || 0) + n);
    refreshQuests(g);
    return { coins: n };
  }

  // ---------- quests ----------
  function questDef(id) {
    var q = D().QUESTS;
    for (var i = 0; i < q.length; i++) if (q[i].id === id) return q[i];
    return null;
  }
  // Running totals (the ones measured since activation) and plain standing counts.
  function counter(g, need) {
    if (need.kind === 'collect') return g.stats.collected[need.target || 'coins'] || 0;
    if (need.kind === 'catch') return g.stats.caught;
    if (need.kind === 'trip') return g.stats.trips;
    var n = 0, k;
    if (need.kind === 'upgrade') {
      if (need.target) return g.stats.upgrades[need.target] || 0;
      for (k in g.stats.upgrades) n += g.stats.upgrades[k];
    }
    return n;
  }
  function standing(g, need) {
    switch (need.kind) {
      case 'build': return g.buildings.filter(function (b) { return finished(b) && (!need.target || b.type === need.target); }).length;
      case 'road': return Object.keys(g.roads).length;
      case 'pop': return sumOf(g, 'pop');
      case 'level': return g.level;
      case 'plots': return g.plots.length;
      case 'charm': return sumOf(g, 'charm');
      case 'book': return Object.keys(g.fishing.book).length;
    }
    return 0;
  }
  function relative(need) { return /^(collect|upgrade|catch|trip)$/.test(need.kind); }
  function knownKind(need) { return !!need && (relative(need) || /^(build|road|pop|level|plots|charm|book)$/.test(need.kind)); }
  function activeQuest(g, id) {
    for (var i = 0; i < g.quests.active.length; i++) if (g.quests.active[i].id === id) return g.quests.active[i];
    return null;
  }
  function questInfo(g, qid) {
    var q = questDef(qid);
    if (!q || !q.need) return { have: 0, need: 0, ok: false };
    var need = isNum(q.need.n) ? q.need.n : 1, a = activeQuest(g, qid);
    if (g.quests.done.indexOf(qid) >= 0) return { have: need, need: need, ok: false, done: true };
    if (!a) return { have: 0, need: need, ok: false };
    var n = relative(q.need) ? counter(g, q.need) - a.base : standing(g, q.need);
    return { have: clamp(n, 0, need), need: need, ok: n >= need };
  }
  function refreshQuests(g) {
    var A = g.quests.active, done = g.quests.done;
    D().QUESTS.forEach(function (q) {
      if (A.length >= MAX_ACTIVE || done.indexOf(q.id) >= 0 || activeQuest(g, q.id)) return;
      if (!knownKind(q.need) || g.level < (q.unlock || 1) || (q.after && done.indexOf(q.after) < 0)) return;
      A.push({ id: q.id, base: relative(q.need) ? counter(g, q.need) : 0 });
      emit(g, { type: 'quest', id: q.id, state: 'active' });
    });
    A.forEach(function (a) {
      if (!a.told && questInfo(g, a.id).ok) { a.told = 1; emit(g, { type: 'quest', id: a.id, state: 'complete' }); }
    });
  }

  // ---------- travellers and the lantern festival ----------
  // Both only ever begin at the moment of a tick, so a long absence never piles them up: one is waiting on return.
  function roll(g) { g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0; return g.seed / 4294967296; }
  // The lantern festival and the smaller events take turns. g.fest.kind names the event; without one it is the lanterns.
  function festive(g) { return !!g.fest && !g.fest.kind && g.now < g.fest.t1; }
  function eventDef(id) { return (D().EVENTS || []).filter(function (e) { return e.id === id; })[0] || null; }
  function feast(g) { return g.fest && g.fest.kind && g.now < g.fest.t1 ? eventDef(g.fest.kind) : null; }
  function skyDef(id) { var W = D().WEATHER; return W ? W.kinds.filter(function (k) { return k.id === id; })[0] || null : null; }
  function sky(g) { return g.sky && g.now < g.sky.t1 ? skyDef(g.sky.kind) : null; }
  // Clear sky most of the time. A festival always has the evening to itself.
  function weather(g) {
    var W = D().WEATHER, F = D().FESTIVAL, gap = function () { return Math.round((W.gapSec[0] + (W.gapSec[1] - W.gapSec[0]) * roll(g)) * 1000); };
    if (!W || g.level < W.unlock) return;
    if (g.skyAt == null) g.skyAt = g.now + W.firstSec * 1000;
    if (g.sky && (g.now >= g.sky.t1 || g.fest)) { var was = g.sky.kind; g.sky = null; g.skyAt = g.now + gap(); emit(g, { type: 'sky', state: 'end', kind: was }); }
    if (g.sky || g.now < g.skyAt) return;
    if (g.now - g.skyAt > 60000) { g.skyAt = g.now + 60000 + Math.round(roll(g) * 180000); return; }       // the game was closed: do not greet everyone with weather
    if (g.fest) { g.skyAt = g.fest.t1 + 60000; return; }
    if (F && g.festAt != null && g.festAt - g.now < W.lastSec * 1000) { g.skyAt = Math.max(g.now, g.festAt) + festLast(g) * 1000 + 60000; return; }
    var can = W.kinds.filter(function (k) { return k.id !== g.lastSky && (!k.fish || !!dockOf(g)); }), kind = g.skies ? can[Math.floor(roll(g) * can.length)].id : W.kinds[0].id;
    g.sky = { kind: kind, t0: g.now, t1: g.now + W.lastSec * 1000 }; g.skies++; g.lastSky = kind;
    emit(g, { type: 'sky', state: 'start', kind: kind });
  }
  function loadSky(g, s) {
    var W = D().WEATHER, far = function (t, sec) { return isNum(t) ? Math.round(clamp(t, -MAX_TIME, g.now + sec * 1000)) : null; };
    g.sky = null; g.skies = count(s.skies, 0); g.lastSky = skyDef(s.lastSky) ? s.lastSky : ''; g.told = s.told ? 1 : 0;
    g.skyAt = W ? far(s.skyAt, Math.max(W.firstSec, W.gapSec[1]) + 600) : null;
    if (W && isObj(s.sky) && skyDef(s.sky.kind) && isNum(s.sky.t1)) { var t1 = far(s.sky.t1, W.lastSec); g.sky = { kind: s.sky.kind, t0: t1 - W.lastSec * 1000, t1: t1 }; }
  }
  function nextFeast(g) {
    if (g.feasts % 2 === 0) return '';                                  // every other one is the lanterns
    var can = (D().EVENTS || []).filter(function (e) { return e.id !== g.lastFeast && (e.fish ? !!dockOf(g) : g.buildings.some(function (b) { return finished(b) && lvOf(b).out && own(lvOf(b).out, e.good); })); });
    return can.length ? can[Math.floor(roll(g) * can.length)].id : '';
  }
  function canAsk(g, k) {
    var a = D().VISITS.ask[k];
    return own(g.goods, k) && g.buildings.some(function (b) { return b.type === a.from && finished(b); });
  }
  function arrive(g) {
    var V = D().VISITS, goods = Object.keys(V.ask).filter(function (k) { return canAsk(g, k); });
    if (!goods.length || !Object.keys(g.roads).length) return false;
    var k = goods[Math.floor(roll(g) * goods.length)], a = V.ask[k], who = Math.floor(roll(g) * V.people.length);
    if (V.people[who].id === g.lastGuest) who = (who + 1) % V.people.length;
    var n = Math.max(1, Math.round((a.base + a.perLevel * g.level) * (0.8 + 0.4 * roll(g))));
    g.visits++;
    g.visit = { id: g.visits, who: V.people[who].id, good: k, n: n, t1: g.now + V.staySec * 1000, reward: { coins: Math.round(n * a.value * V.pay / 5) * 5, xp: 6 + 3 * g.level } };
    if (g.visits % V.inkEvery === 0) g.visit.reward.ink = 1;
    g.lastGuest = g.visit.who;
    return true;
  }
  function farewell(g) {
    var V = D().VISITS;
    g.visit = null;
    g.visitAt = g.now + Math.round((V.gapSec[0] + (V.gapSec[1] - V.gapSec[0]) * roll(g)) * 1000);
  }
  function wander(g) {
    var V = D().VISITS, F = D().FESTIVAL;
    if (V && g.level >= V.unlock) {
      if (g.visitAt == null) g.visitAt = g.now + V.firstSec * 1000;
      if (g.visit && !g.visit.yes && g.now >= g.visit.t1) { emit(g, { type: 'visit', state: 'left', visit: g.visit }); farewell(g); }
      if (!g.visit && g.now >= g.visitAt && arrive(g)) emit(g, { type: 'visit', state: 'come', visit: g.visit });
    }
    if (F && g.level >= F.unlock) {
      if (g.festAt == null) g.festAt = g.now + F.firstSec * 1000;
      if (g.fest && g.now >= g.fest.t1) { var over = g.fest.kind || ''; g.fest = null; g.festAt = g.now + F.everySec * (D().EVENTS ? 500 : 1000); emit(g, { type: 'festival', state: 'end', kind: over }); }
      if (!g.fest && g.now >= g.festAt) {
        g.fest = { t0: g.now, t1: g.now + festLast(g) * 1000 }; var kind = nextFeast(g); g.feasts++;
        if (kind) { g.fest.kind = kind; g.lastFeast = kind; }
        emit(g, { type: 'festival', state: 'start', kind: kind });
      }
    }
  }
  function visitor(g) {
    var v = g.visit, V = D().VISITS;
    if (!v || !V) return null;
    var p = V.people.filter(function (k) { return k.id === v.who; })[0];
    return { id: v.id, person: p, good: v.good, n: v.n, have: Math.min(v.n, have(g, v.good)), ok: have(g, v.good) >= v.n, yes: !!v.yes, reward: v.reward,
      says: p[v.good].replace('{n}', v.n) };
  }
  // yes: hand it over when there is enough, otherwise promise it. A promise keeps the traveller waiting for as long as it takes.
  function answer(g, yes, now) {
    tick(g, now);
    var v = g.visit, cost = {};
    if (!v) return fail('They have already gone on their way.');
    if (!yes) { emit(g, { type: 'visit', state: 'left', visit: v }); farewell(g); return { ok: true, why: '', kind: 'no' }; }
    cost[v.good] = v.n;
    if (shortOf(g, cost)) {
      if (v.yes) return fail(shortOf(g, cost));
      v.yes = 1;
      return { ok: true, why: '', kind: 'promise' };
    }
    pay(g, cost);
    grant(g, v.reward);
    emit(g, { type: 'visit', state: 'thanks', visit: v });
    farewell(g);
    addXp(g, v.reward.xp);
    refreshQuests(g);
    return { ok: true, why: '', kind: 'give', reward: v.reward };
  }
  function loadWander(g, s) {
    var V = D().VISITS, F = D().FESTIVAL, v = s.visit, far = function (t, sec) { return isNum(t) ? Math.round(clamp(t, -MAX_TIME, g.now + sec * 1000)) : null; };
    g.seed = isInt(s.seed) && s.seed >= 0 && s.seed < 4294967296 ? s.seed : Math.abs(g.now) % 4294967296;
    g.visits = count(s.visits, 0); g.visit = null; g.fest = null;
    g.lastGuest = typeof s.lastGuest === 'string' ? s.lastGuest : '';
    g.visitAt = V ? far(s.visitAt, Math.max(V.firstSec, V.gapSec[1])) : null;
    g.festAt = F ? far(s.festAt, Math.max(F.firstSec, F.everySec)) : null;
    if (V && isObj(v) && typeof v.good === 'string' && own(V.ask, v.good) && own(g.goods, v.good) && V.people.some(function (p) { return p.id === v.who; }) && isInt(v.n) && v.n > 0 && v.n < 1e4) {
      var r = isObj(v.reward) ? v.reward : {};
      g.visit = { id: count(v.id, g.visits), who: v.who, good: v.good, n: v.n, t1: far(v.t1, V.staySec) || g.now, reward: { coins: Math.min(count(r.coins, 0), 1e6), xp: Math.min(count(r.xp, 0), 1e4) } };
      if (r.ink) g.visit.reward.ink = 1;
      if (v.yes) g.visit.yes = 1;
    }
    if (F && isObj(s.fest) && isNum(s.fest.t1)) {
      var most = F.lastSec, k; for (k in D().BUILDINGS) most += (D().BUILDINGS[k].power || {}).fest || 0;
      var t1 = far(s.fest.t1, most); g.fest = { t0: clamp(isNum(s.fest.t0) ? Math.round(s.fest.t0) : t1, t1 - most * 1000, t1 - F.lastSec * 1000), t1: t1 };
      if (eventDef(s.fest.kind)) g.fest.kind = s.fest.kind; }
    g.feasts = count(s.feasts, 0); g.lastFeast = eventDef(s.lastFeast) ? s.lastFeast : '';
    loadSky(g, s);
  }

  // ---------- fishing ----------
  // The screen does the waiting and the hooking. Which fish it is, and what it is worth, is decided here.
  function F() { return D().FISHING; }
  function fishDef(id) { return F() ? F().fish.filter(function (f) { return f.id === id; })[0] || null : null; }
  function dockOf(g) { return g.buildings.filter(function (b) { return defOf(b.type).fishing && finished(b); })[0] || null; }
  function cast(g, night) {
    if (!F() || !dockOf(g)) return fail('Build a Fishing Dock first.');
    var names = Object.keys(F().grades), odds = F().rods[g.fishing.rod].odds, r = roll(g) * 100, i = 0, ev = feast(g), air = sky(g);
    if ((ev && ev.fish) || (air && air.fish)) r = Math.max(r, roll(g) * 100);                    // a second chance at something better
    while (i < names.length - 1 && r >= odds[i]) r -= odds[i++];
    var pool = [];
    for (; i >= 0 && !pool.length; i--) pool = F().fish.filter(function (f) { return f.grade === names[i] && (!f.night || night) && (!f.fest || festive(g)) && (!f.rod || g.fishing.rod >= f.rod); });
    var it = pool[Math.floor(roll(g) * pool.length)], cm = it.cm[0] + (it.cm[1] - it.cm[0]) * Math.pow(roll(g), 1.7);
    g.line = { fish: it.id, cm: Math.round(cm * 10) / 10 };
    return { ok: true, why: '', fish: it, cm: g.line.cm, waitMs: Math.round(3000 + 6500 * roll(g)), windowMs: F().grades[it.grade].windowMs };
  }
  // keep: true puts it with the small fish for the pond, otherwise it is sold on the spot
  function land(g, keep, now) {
    tick(g, now);
    var l = g.line, it = l && fishDef(l.fish);
    if (!it) return fail('There is nothing on the line.');
    g.line = null;
    var gr = F().grades[it.grade], b = g.fishing.book[it.id], gain = keep ? { fry: gr.fry } : { coins: gr.coins }, r = { ok: true, why: '', fish: it, cm: l.cm, gain: gain, first: !b, best: !b || l.cm > b.best };
    if (!b) b = g.fishing.book[it.id] = { n: 0, best: 0 };
    b.n = Math.min(BIG, b.n + 1); b.best = Math.max(b.best, l.cm);
    g.stats.caught = Math.min(BIG, g.stats.caught + 1);
    grant(g, gain);
    if (!g.fishing.pages[it.grade] && F().fish.every(function (f) { return f.grade !== it.grade || g.fishing.book[f.id]; })) {
      g.fishing.pages[it.grade] = 1; r.page = it.grade; r.reward = gr.page; r.gift = 'koinobori';
      grant(g, gr.page); g.gifts.koinobori = (g.gifts.koinobori || 0) + 1;
    }
    addXp(g, gr.xp);
    refreshQuests(g);
    return r;
  }
  function letGo(g) { g.line = null; }
  function buyRod(g, i) {
    var rod = F() && F().rods[i];
    if (!rod) return fail('There is no such rod.');
    if (i <= g.fishing.rod) return fail('You already have a rod as good as that.');
    if (g.level < rod.unlock) return fail('Unlocks at level ' + rod.unlock + '.');
    var why = shortOf(g, { coins: rod.cost });
    if (why) return fail(why);
    pay(g, { coins: rod.cost });
    g.fishing.rod = i;
    return { ok: true, why: '' };
  }
  function sellFish(g, n) {
    n = Math.min(count(n, 0), g.goods.fish || 0);
    if (!n) return fail('There are no grown fish to sell.');
    var coins = n * F().price;
    add(g, 'fish', -n); add(g, 'coins', coins);
    return { ok: true, why: '', n: n, coins: coins };
  }

  // ---------- trips ----------
  function placeDef(id) { return D().TRIPS ? D().TRIPS.places.filter(function (p) { return p.id === id; })[0] || null : null; }
  function away(g) { return g.trips.length; }
  function tripMax(g) { return D().TRIPS ? D().TRIPS.parties.filter(function (l) { return g.level >= l; }).length : 0; }
  // Knowing the road helps: trouble gets rarer with every level past the first visit.
  function tripRisk(g, p, lvl) { return p.risk * Math.max(0.4, 1 - 0.04 * Math.max(0, (lvl || g.level) - p.unlock)); }
  function tripGain(p, t) {
    var from = t.ok ? p.gain : p.poor, up = 1 + 0.06 * Math.max(0, t.lvl - p.unlock), out = {};
    for (var k in from) out[k] = k === 'ink' ? from[k] : Math.round(from[k] * up);
    return out;
  }
  function tripWhy(g, p) {
    if (g.level < p.unlock) return 'Opens at level ' + p.unlock + '.';
    if (g.trips.some(function (t) { return t.id === p.id; })) return 'Someone is already on that road.';
    if (away(g) >= tripMax(g)) return tripMax(g) === 1 ? 'Only one villager can be away at a time for now.' : 'Only ' + tripMax(g) + ' villagers can be away at a time.';
    if (sumOf(g, 'pop') - totalJobs(g) - hired(g).length - away(g) < 1) return 'Nobody is free. Build or upgrade a home.';
    return '';
  }
  function sendTrip(g, id, now) {
    tick(g, now);
    var p = placeDef(id), why = p ? tripWhy(g, p) : 'Nobody knows that road.';
    if (why) return fail(why);
    var P = D().TRIPS.people, who = Math.floor(roll(g) * P.length);
    while (g.trips.some(function (t) { return t.who === who; })) who = (who + 1) % P.length;
    var t = { id: id, who: who, t0: g.now, t1: g.now + p.sec * 1000, lvl: g.level, ok: roll(g) >= tripRisk(g, p) ? 1 : 0, say: Math.floor(roll(g) * 2) };
    if (t.ok && p.gift && roll(g) < p.gift[1]) t.gift = 1;
    g.trips.push(t);
    return { ok: true, why: '', trip: t };
  }
  function tripInfo(g, id) {
    var p = placeDef(id), t = g.trips.filter(function (k) { return k.id === id; })[0] || null;
    if (!p) return null;
    return { place: p, trip: t, home: !!t && g.now >= t.t1, left: t ? Math.max(0, t.t1 - g.now) : 0, person: t ? D().TRIPS.people[t.who] : null, why: tripWhy(g, p), risk: tripRisk(g, p) };
  }
  function claimTrip(g, id, now) {
    tick(g, now);
    var i = tripInfo(g, id);
    if (!i || !i.trip) return fail('Nobody is on that road.');
    if (!i.home) return fail(i.person.name + ' is still on the road.');
    var t = i.trip, p = i.place, gain = tripGain(p, t), r = { ok: true, why: '', place: p, person: i.person, good: !!t.ok, gain: gain, says: (t.ok ? p.good : p.bad)[t.say], xp: p.xp };
    g.trips.splice(g.trips.indexOf(t), 1);
    grant(g, gain);
    if (t.gift) { r.gift = p.gift[0]; g.gifts[r.gift] = (g.gifts[r.gift] || 0) + 1; }
    g.stats.trips = Math.min(BIG, g.stats.trips + 1);
    addXp(g, p.xp);
    refreshQuests(g);
    return r;
  }
  function homecoming(g) {
    g.trips.forEach(function (t) { if (!t.told && g.now >= t.t1) { t.told = 1; emit(g, { type: 'trip', trip: t, person: D().TRIPS.people[t.who] }); } });
  }
  function loadOutings(g, s) {
    var st = isObj(s.stats) ? s.stats : {}, f = isObj(s.fishing) ? s.fishing : {}, T = D().TRIPS, k;
    g.stats.caught = count(st.caught, 0); g.stats.trips = count(st.trips, 0);
    g.fishing = { rod: F() ? clamp(count(f.rod, 0), 0, F().rods.length - 1) : 0, book: {}, pages: {} };
    g.line = null; g.gifts = {}; g.trips = [];
    if (F()) {
      if (isObj(f.book)) F().fish.forEach(function (d) { var b = own(f.book, d.id) && f.book[d.id]; if (isObj(b) && count(b.n, 0) > 0) g.fishing.book[d.id] = { n: count(b.n, 1), best: isNum(b.best) ? clamp(b.best, d.cm[0], d.cm[1]) : d.cm[0] }; });
      if (isObj(f.pages)) for (k in F().grades) if (f.pages[k] === 1) g.fishing.pages[k] = 1;
    }
    if (isObj(s.gifts)) for (k in s.gifts) if (own(s.gifts, k) && defOf(k) && defOf(k).gift && count(s.gifts[k], 0)) g.gifts[k] = Math.min(99, count(s.gifts[k], 0));
    if (T && Array.isArray(s.trips)) s.trips.forEach(function (r) {
      var p = isObj(r) && typeof r.id === 'string' ? placeDef(r.id) : null;
      if (!p || g.trips.length >= T.parties.length || g.trips.some(function (t) { return t.id === p.id; })) return;
      var t1 = isNum(r.t1) ? Math.round(clamp(r.t1, -MAX_TIME, g.now + p.sec * 1000)) : g.now, t = { id: p.id, who: count(r.who, 0) % T.people.length, t0: t1 - p.sec * 1000, t1: t1, lvl: clamp(count(r.lvl, 1), 1, g.level), ok: r.ok ? 1 : 0, say: r.say ? 1 : 0 };
      if (r.gift && p.gift && t.ok) t.gift = 1;
      if (r.told) t.told = 1;
      g.trips.push(t);
    });
  }

  // ---------- saves ----------
  function count(v, dflt) { return isNum(v) ? clamp(Math.floor(v), 0, BIG) : dflt; }

  function load(s, now) {
    var data = D(), S = data.START, fresh = !s, g, k, i;
    if (fresh) s = {};
    g = {
      coins: count(s.coins, count(S.coins, 0)), ink: count(s.ink, count(S.ink, 0)), goods: {},
      xp: count(s.xp, 0), level: 1, plots: [], roads: {}, buildings: [],
      quests: { active: [], done: [] }, stats: { collected: {}, upgrades: {}, built: 0 }, helpers: {},
      now: isNum(s.now) && s.now >= 0 && s.now <= MAX_TIME ? Math.round(s.now) : now, nextId: 1, events: []
    };
    var goods = isObj(s.goods) ? s.goods : {}, sg = S.goods || {};
    for (k in data.GOODS) if (own(data.GOODS, k)) g.goods[k] = count(goods[k], fresh ? count(sg[k], 0) : 0);

    // Level and xp must agree; trust whichever is further on, and never re-pay level rewards.
    g.level = clamp(count(s.level, 1), 1, maxLevel());
    while (g.level < maxLevel() && g.xp >= data.LEVEL_XP[g.level]) g.level++;
    g.xp = Math.max(g.xp, data.LEVEL_XP[g.level - 1]);

    // Land is numbered row by row, so a town saved on the older, smaller map is renumbered. Nothing on it moves.
    var was = Math.round((isInt(s.grid) && s.grid > 0 ? s.grid : fresh ? D().GRID : 24) / D().PLOT), own1 = Array.isArray(s.plots) ? s.plots : [];
    if (was !== perSide()) own1 = own1.filter(function (p) { return isInt(p) && p >= 0 && p < was * was; }).map(function (p) { return p % was + perSide() * Math.floor(p / was); });
    S.plots.concat(own1).forEach(function (p) {
      if (isInt(p) && p >= 0 && p < perSide() * perSide() && !owned(g, p)) g.plots.push(p);
    });

    var list = Array.isArray(s.buildings) ? s.buildings : S.buildings, ids = {}, late = [], top = 0, back = [];
    var gates = function (r) { return isObj(r) && typeof r.type === 'string' && !!(defOf(r.type) || {}).gate; };
    // gates go last: one saved when it was two tiles wide has to find room for a third
    list.filter(function (r) { return !gates(r); }).concat(list.filter(gates)).forEach(function (r) {
      var b = isObj(r) ? (gates(r) && !r.span ? loadOldGate(g, r, s) : loadBuilding(g, r)) : null;
      if (!b && isObj(r)) b = washedOut(g, r, back);
      if (!b) return;
      if (isInt(r.id) && r.id > 0 && r.id < 1e9 && !ids[r.id]) { b.id = r.id; ids[b.id] = 1; top = Math.max(top, b.id); }
      else late.push(b);
      g.buildings.push(b);
    });
    late.forEach(function (b) { b.id = ++top; });
    g.nextId = Math.max(top + 1, isInt(s.nextId) && s.nextId < 1e9 ? s.nextId : 1);

    if (isObj(s.roads)) for (k in s.roads) {
      var m = own(s.roads, k) && s.roads[k] && /^(\d{1,3}),(\d{1,3})$/.exec(k);
      if (m && !blocked(g, 1, 1, +m[1], +m[2], null, true, null, 'road')) g.roads[key(+m[1], +m[2])] = roadKind(s.roads[k]).id;
    }
    else (S.roads || []).forEach(function (r) { if (!blocked(g, 1, 1, r[0], r[1])) g.roads[key(r[0], r[1])] = 1; });
    if (!homes(g)) rescueHome(g);

    var st = isObj(s.stats) ? s.stats : {}, sc = isObj(st.collected) ? st.collected : {}, su = isObj(st.upgrades) ? st.upgrades : {};
    for (k in sc) if (own(sc, k) && (k === 'coins' || k === 'ink' || own(g.goods, k))) g.stats.collected[k] = count(sc[k], 0);
    for (k in su) if (own(su, k) && defOf(k)) g.stats.upgrades[k] = count(su[k], 0);
    g.stats.built = count(st.built, 0);
    (data.HELPERS || []).forEach(function (h) { if (isObj(s.helpers) && s.helpers[h.id] === true) g.helpers[h.id] = true; });

    loadOutings(g, s);      // before the requests: some of them count trips and fish
    var q = isObj(s.quests) ? s.quests : {}, done = Array.isArray(q.done) ? q.done : [], act = Array.isArray(q.active) ? q.active : [];
    done.forEach(function (id) { if (typeof id === 'string' && questDef(id) && g.quests.done.indexOf(id) < 0) g.quests.done.push(id); });
    for (i = 0; i < act.length && g.quests.active.length < MAX_ACTIVE; i++) {
      var a = act[i], d = isObj(a) && typeof a.id === 'string' ? questDef(a.id) : null;
      if (!d || !knownKind(d.need) || g.quests.done.indexOf(a.id) >= 0 || activeQuest(g, a.id)) continue;
      if (d.after && g.quests.done.indexOf(d.after) < 0) continue;
      // up to 1.4 a reload lost the starting number of trip and fishing requests, so those now count everything done so far
      var c = counter(g, d.need), lost = /^(trip|catch)$/.test(d.need.kind) ? 0 : c, e = { id: a.id, base: Math.min(c, count(a.base, lost)) };
      if (a.told) e.told = 1;
      g.quests.active.push(e);
    }
    loadWander(g, s);
    back.forEach(function (t) { g.gifts[t] = (g.gifts[t] || 0) + 1; });
    return g;
  }

  function loadBuilding(g, r) {
    var def = typeof r.type === 'string' ? defOf(r.type) : null;
    if (!def) return null;
    var size = dim(r.type, r.flip);
    if (blocked(g, size.w, size.h, r.x, r.y, null, false, null, placing(r.type))) return null;
    var b = { id: 0, type: r.type, x: r.x, y: r.y, lvl: clamp(count(r.lvl, 1), 1, def.levels.length), state: 'idle', t0: g.now, t1: g.now };
    if (r.flip && !def.shore) b.flip = r.flip === true ? true : def.gate ? 1 : clamp(count(r.flip, 1), 1, 3);
    if (def.gate) b.span = 1;
    var lv = lvOf(b), auto = isAuto(def, lv), works = auto || (isManual(def) && hasKeys(lv.out));
    if (works && isInt(r.held) && r.held >= 1) b.held = Math.min(r.held, b.lvl);
    if (auto && isNum(r.prog) && r.prog > 0) b.prog = Math.min(r.prog, 1);
    var st = r.state;
    if (st === 'building' || (st === 'upgrading' && b.lvl < def.levels.length) || (st === 'busy' && works)) {
      b.state = st;
      if (st !== 'upgrading') { delete b.held; delete b.prog; }
      var d = duration(b);
      b.t1 = isNum(r.t1) ? Math.round(clamp(r.t1, -MAX_TIME, g.now + d)) : g.now + d;
      b.t0 = b.t1 - d;
    } else if (st === 'ready' && works) { b.state = 'ready'; delete b.prog; }
    else settle(b, g.now);
    if (!timed(b) && isNum(r.t0) && isNum(r.t1)) { // when it last finished; only for show
      b.t1 = Math.round(clamp(r.t1, -MAX_TIME, g.now));
      b.t0 = Math.round(clamp(r.t0, -MAX_TIME, b.t1));
    }
    return b;
  }
  // Something saved where the river now runs, or a dock saved on dry land: find it a place at the bank, or give the price back.
  function washedOut(g, r, back) {
    var def = typeof r.type === 'string' ? defOf(r.type) : null, i, x, b, k;
    if (!def || !D().RIVER || !inGrid(r.x, r.y)) return null;
    var size = dim(r.type, r.flip), hit = def.shore && owned(g, plotAt(r.x, r.y));
    for (i = 0; i < size.h; i++) if (wet(r.x, r.y + i)) hit = true;
    if (!hit) return null;
    if (def.shore) for (i = 0; i < 2 * D().GRID; i++) {
      x = r.x + (i % 2 ? -1 : 1) * Math.ceil(i / 2);
      if (isInt(x) && (b = loadBuilding(g, Object.assign({}, r, { x: x, y: D().RIVER.y })))) return b;
    }
    if (def.gift) back.push(r.type);
    for (k in def.cost) add(g, k, def.cost[k]);
    return null;
  }
  // Widen an old gate where it stands, preferring the side that puts a road under its middle.
  function loadOldGate(g, r, s) {
    var roads = isObj(s.roads) ? s.roads : {}, has = function (x, y) { return !!roads[key(x, y)]; }, n = D().GRID, spots = [], all = [], i, f;
    if (!isInt(r.x) || !isInt(r.y)) return null;
    [r.x - 1, r.x].forEach(function (x) { spots.push([x, r.y, 0]); });
    spots.sort(function (a, b) { var score = function (p) { return has(p[0] + 1, p[1] - 1) + has(p[0] + 1, p[1] + 1); }; return score(b) - score(a); });
    for (i = 0; i < n * n; i++) for (f = 0; f < 2; f++) all.push([i % n, Math.floor(i / n), f]);
    all.sort(function (a, b) { return Math.abs(a[0] - r.x) + Math.abs(a[1] - r.y) - Math.abs(b[0] - r.x) - Math.abs(b[1] - r.y); });
    spots = spots.concat(all);
    for (i = 0; i < spots.length; i++) {
      var x = spots[i][0], y = spots[i][1], flip = spots[i][2], size = dim(r.type, flip), pass = passOf(r.type, x, y, flip), clear = true, a, b;
      if (blocked(g, size.w, size.h, x, y)) continue;
      for (a = x; a < x + size.w; a++) for (b = y; b < y + size.h; b++) if (has(a, b) && !(pass[0] === a && pass[1] === b)) clear = false;
      if (clear) return loadBuilding(g, Object.assign({}, r, { x: x, y: y, flip: flip }));
    }
    var cost = defOf(r.type).cost || {};              // no room anywhere: give the price back
    add(g, 'coins', cost.coins || 0); if (cost.wood) g.goods.wood = (g.goods.wood || 0) + cost.wood;
    return null;
  }
  function homes(g) { return g.buildings.filter(function (b) { return defOf(b.type).cat === 'home'; }).length; }
  // A town with no home can never earn again, so a damaged save gets its first one back.
  function rescueHome(g) {
    var first = D().START.buildings.filter(function (b) { return defOf(b.type) && defOf(b.type).cat === 'home'; })[0];
    if (!first) return;
    var def = defOf(first.type), spots = [[first.x, first.y]], n = D().GRID, i, b;
    for (i = 0; i < n * n; i++) spots.push([i % n, Math.floor(i / n)]);
    for (i = 0; i < spots.length; i++) if (!blocked(g, def.w, def.h, spots[i][0], spots[i][1])) {
      b = loadBuilding(g, { type: first.type, x: spots[i][0], y: spots[i][1] });
      b.id = g.nextId++;
      g.buildings.push(b);
      return;
    }
  }

  function create(save, now) {
    if (!isNum(now)) now = 0;
    var usable = isObj(save) && (save.v == null || Number(save.v) === 2) && (Array.isArray(save.buildings) || isNum(save.coins) || isNum(save.xp));
    var g = load(usable ? save : null, Math.round(now));
    advance(g, now);
    refreshQuests(g);
    return g;
  }
  function serialize(g) {
    return JSON.parse(JSON.stringify({
      v: 2, grid: D().GRID, now: g.now, nextId: g.nextId, coins: g.coins, ink: g.ink, goods: g.goods, xp: g.xp, level: g.level,
      plots: g.plots, roads: g.roads, buildings: g.buildings, quests: g.quests, stats: g.stats, helpers: g.helpers,
      seed: g.seed, visits: g.visits, lastGuest: g.lastGuest, visit: g.visit, visitAt: g.visitAt, fest: g.fest, festAt: g.festAt, feasts: g.feasts, lastFeast: g.lastFeast,
      sky: g.sky, skyAt: g.skyAt, skies: g.skies, lastSky: g.lastSky, told: g.told,
      fishing: g.fishing, gifts: g.gifts, trips: g.trips
    }));
  }
  function tick(g, now) { advance(g, now); refreshQuests(g); wander(g); weather(g); homecoming(g); }

  // ---------- building ----------
  function canPlace(g, type, x, y, ignoreId, flip) {
    if (type === 'road') return canRoad(g, x, y);
    var def = defOf(type), why;
    if (!def) return fail('Nobody knows how to paint that.');
    if (ignoreId == null) {
      if (g.level < (def.unlock || 1)) return fail('Reach level ' + def.unlock + ' to paint this.');
      if (def.max != null && g.buildings.filter(function (b) { return b.type === type; }).length >= def.max)
        return fail('The town has room for only ' + def.max + ' of these.');
      if (def.gift && !g.gifts[type]) return fail(def.gift + '.');
    }
    var size = dim(type, flip);
    why = blocked(g, size.w, size.h, x, y, ignoreId, false, passOf(type, x, y, flip), placing(type)) || (ignoreId == null ? shortOf(g, def.cost) : '');
    return why ? fail(why) : { ok: true, why: '' };
  }
  function place(g, type, x, y, now, flip) {
    if (type === 'road') return setRoad(g, x, y);
    var c = canPlace(g, type, x, y, null, flip);
    // Something finishing right now may pay for it or unlock it.
    if (!c.ok) { tick(g, now); c = canPlace(g, type, x, y, null, flip); if (!c.ok) return c; } else advance(g, now);
    var b = { id: g.nextId++, type: type, x: x, y: y, lvl: 1, state: 'building', t0: 0, t1: 0 };
    if (flip && !defOf(type).shore) b.flip = defOf(type).gate ? 1 : flip;
    if (defOf(type).gift) g.gifts[type]--;
    if (defOf(type).gate) b.span = 1;
    pay(g, defOf(type).cost);
    begin(b, 'building', g.now);
    g.buildings.push(b);
    tick(g, g.now);
    return { ok: true, why: '', b: b };
  }
  function roadKind(type) {
    var all = D().ROADS || [], i;
    for (i = 0; i < all.length; i++) if (all[i].id === type) return all[i];
    return { id: 1, cost: D().ROAD_COST || 0, unlock: 1 };
  }
  function canRoad(g, x, y, type) {
    var k = roadKind(type);
    if (inGrid(x, y) && own(g.roads, key(x, y)) && g.roads[key(x, y)] === k.id) return fail('There is already a road here.');
    if (g.level < k.unlock) return fail('Unlocks at level ' + k.unlock + '.');
    var why = blocked(g, 1, 1, x, y, null, true, null, 'road') || shortOf(g, { coins: k.cost });
    return why ? fail(why) : { ok: true, why: '' };
  }
  function setRoad(g, x, y, type) {
    var c = canRoad(g, x, y, type), k = roadKind(type);
    if (!c.ok) return c;
    pay(g, { coins: k.cost });
    g.roads[key(x, y)] = k.id;
    refreshQuests(g);
    return c;
  }
  function clearRoad(g, x, y) {
    if (!own(g.roads, key(x, y))) return fail('There is no road here.');
    delete g.roads[key(x, y)];
    return { ok: true, why: '' };
  }
  // turn a building a quarter round (0 front left, 1 front right, 2 and 3 seen from behind); it changes nothing but the picture
  function turn(g, id) {
    var b = byId(g, id);
    if (!b) return fail('That building is gone.');
    if (defOf(b.type).shore) return fail('It has to face the river.');
    var flip = defOf(b.type).gate ? (b.flip ? 0 : 1) : ((+b.flip || 0) + 1) % 4;
    if (defOf(b.type).gate) {                       // a gate swings round the tile the road runs under
      var x = b.x + (flip ? 1 : -1), y = b.y + (flip ? -1 : 1), c = canPlace(g, b.type, x, y, id, flip);
      if (!c.ok) return c;
      b.x = x; b.y = y;
    }
    if (flip) b.flip = flip; else delete b.flip;
    return { ok: true, why: '' };
  }
  function move(g, id, x, y, flip) {
    var b = byId(g, id);
    if (!b) return fail('That building is gone.');
    if (flip === undefined) flip = b.flip;
    var c = canPlace(g, b.type, x, y, id, flip);
    if (c.ok) { b.x = x; b.y = y; if (flip) b.flip = defOf(b.type).gate ? 1 : flip; else delete b.flip; }
    return c;
  }
  function remove(g, id) {
    var b = byId(g, id), def = b && defOf(b.type);
    if (!b) return fail('That building is gone.');
    if (def.cat === 'home' && homes(g) <= 1) return fail('The last home must stay.');
    var coins = Math.floor(((def.cost && def.cost.coins) || 0) / 2);
    g.buildings.splice(g.buildings.indexOf(b), 1);
    if (def.gift) g.gifts[b.type] = (g.gifts[b.type] || 0) + 1;   // a gift goes back in its box
    add(g, 'coins', coins);
    refreshQuests(g);
    return { ok: true, why: '', refund: { coins: coins } };
  }

  // ---------- running ----------
  function clockText(ms) {
    var s = Math.max(1, Math.ceil(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60);
    return h ? h + 'h ' + (m % 60) + 'm' : m ? m + 'm ' + (s % 60) + 's' : s + 's';
  }
  function busyWhy(g, b) {
    if (paused(g, b)) return 'This needs a road beside it.';
    var left = clockText(b.t1 - g.now);
    return b.state === 'building' ? 'Still being painted: ' + left + ' left.'
      : b.state === 'upgrading' ? 'Being repainted: ' + left + ' left.' : 'Busy: ' + left + ' left.';
  }
  function startCheck(g, b) {
    if (timed(b)) return fail(busyWhy(g, b), paused(g, b) ? 'noroad' : 'busy');
    if (b.state === 'ready') return fail('Collect what is ready first.', 'ready');
    var lv = lvOf(b), why;
    if (!isManual(defOf(b.type)) || !hasKeys(lv.out)) return fail('It simply looks lovely.', 'nothing');
    if (!onRoad(g, b)) return fail('This needs a road beside it.', 'noroad');
    if (!isStaffed(g, b)) return fail('Not enough residents to work here. Build more homes.', 'nowork');
    why = shortOf(g, lv.in);
    return why ? fail(why, 'goods') : { ok: true, why: '' };
  }
  function act(g, id, now) {
    tick(g, now);
    var b = byId(g, id);
    if (!b) return fail('That building is gone.');
    if (b.state === 'ready') {
      var gain = outputOf(g, b), lv = lvOf(b, b.held || b.lvl), k;
      grant(g, gain);
      for (k in gain) g.stats.collected[k] = Math.min(BIG, (g.stats.collected[k] || 0) + gain[k]);
      delete b.held;
      settle(b, g.now);
      emit(g, { type: 'collect', b: b, gain: gain, xp: lv.cycleXp || 0 });
      addXp(g, lv.cycleXp);
      tick(g, g.now);
      return { ok: true, why: '', kind: 'collect', gain: gain };
    }
    var c = startCheck(g, b);
    if (!c.ok) return c;
    pay(g, lvOf(b).in);
    begin(b, 'busy', g.now);
    tick(g, g.now);
    return { ok: true, why: '', kind: 'start' };
  }

  function upgradeCheck(g, b) {
    var lv = lvOf(b), auto = isAuto(defOf(b.type), lv), why;
    if (b.lvl >= defOf(b.type).levels.length) return fail('Already at its finest.');
    if (b.state === 'building' || b.state === 'upgrading') return fail(busyWhy(g, b));
    if (b.state === 'busy' && !auto) return fail('Wait for the work here to finish.');
    why = shortOf(g, lv.upCost);
    return why ? fail(why) : { ok: true, why: '' };
  }
  function upgrade(g, id, now) {
    tick(g, now);
    var b = byId(g, id);
    if (!b) return fail('That building is gone.');
    var c = upgradeCheck(g, b);
    if (!c.ok) return c;
    pay(g, lvOf(b).upCost);
    // Finished goods and half-run timers wait out the work and come back afterwards.
    if (b.state === 'ready') b.held = b.held || b.lvl;
    else if (b.state === 'busy' && g.now > b.t0) b.prog = b.t1 > b.t0 ? clamp((g.now - b.t0) / (b.t1 - b.t0), 0, 1) : 0;
    begin(b, 'upgrading', g.now);
    tick(g, g.now);
    return c;
  }
  function skipCost(b, now) {
    if (!timed(b) || !(b.t1 > now)) return 0;
    return Math.max(1, Math.ceil((b.t1 - now) / 1000 / (D().SKIP_SEC_PER_INK || 60)));
  }
  function skip(g, id, now) {
    tick(g, now);
    var b = byId(g, id);
    if (!b) return fail('That building is gone.');
    if (!timed(b)) return fail('There is nothing to hurry here.');
    if (paused(g, b)) return fail('This needs a road beside it.', 'noroad');
    var cost = skipCost(b, g.now), why = shortOf(g, { ink: cost });
    if (why) return fail(why);
    add(g, 'ink', -cost);
    b.t0 -= b.t1 - g.now;
    b.t1 = g.now;
    tick(g, g.now);
    return { ok: true, why: '', cost: cost };
  }

  // ---------- land ----------
  function plotInfo(g, p) {
    var n = perSide(), r = { owned: false, adjacent: false, cost: { coins: 0 }, level: 1, ok: false, why: '' };
    if (!isInt(p) || p < 0 || p >= n * n) { r.why = 'There is no land there.'; return r; }
    r.owned = owned(g, p);
    var px = p % n;
    r.adjacent = (px > 0 && owned(g, p - 1)) || (px < n - 1 && owned(g, p + 1)) || owned(g, p - n) || owned(g, p + n);
    if (r.owned) { r.why = 'This land is already yours.'; return r; }
    r.cost = D().plotCost(g.plots.length) || {};
    r.level = D().plotLevel(g.plots.length) || 1;
    r.why = !r.adjacent ? 'Only land beside your own can be bought.'
      : g.level < r.level ? 'Reach level ' + r.level + ' to buy this land.' : shortOf(g, r.cost);
    r.ok = !r.why;
    return r;
  }
  function buyPlot(g, p) {
    var i = plotInfo(g, p);
    if (!i.ok) return fail(i.why);
    pay(g, i.cost);
    g.plots.push(p);
    refreshQuests(g);
    return { ok: true, why: '' };
  }

  // ---------- quests and views ----------
  function claimQuest(g, qid, now) {
    tick(g, now);
    var a = activeQuest(g, qid);
    if (!a) return fail(g.quests.done.indexOf(qid) >= 0 ? 'That thank-you is already yours.' : 'Nobody has asked for that yet.');
    if (!questInfo(g, qid).ok) return fail('That is not finished yet.');
    var r = questDef(qid).reward || {};
    g.quests.active.splice(g.quests.active.indexOf(a), 1);
    g.quests.done.push(qid);
    grant(g, r);
    emit(g, { type: 'quest', id: qid, state: 'claimed', reward: r });
    addXp(g, r.xp);
    refreshQuests(g);
    return { ok: true, why: '', reward: r };
  }
  // The level that brings the next request, or 0 when every quest is done. Only asked when none is active.
  function nextQuestLevel(g) {
    var best = 0;
    D().QUESTS.forEach(function (q) {
      if (g.quests.done.indexOf(q.id) >= 0 || (q.after && g.quests.done.indexOf(q.after) < 0)) return;
      if (!best || (q.unlock || 1) < best) best = q.unlock || 1;
    });
    return best;
  }
  function info(g) {
    var T = D().LEVEL_XP, top = g.level >= T.length, lo = T[g.level - 1], need = top ? 0 : T[g.level] - lo;
    return {
      pop: sumOf(g, 'pop'), jobs: totalJobs(g) + hired(g).length + away(g), charm: sumOf(g, 'charm'),
      xpInto: g.xp - lo, xpNeed: need   // xpNeed is 0 at the top level
    };
  }
  function buildingInfo(g, b, now) {
    var up = upgradeCheck(g, b), t = isNum(now) && !paused(g, b) ? now : g.now, on = timed(b);
    return {
      def: defOf(b.type), lv: lvOf(b), staffed: isStaffed(g, b), onRoad: onRoad(g, b),
      charmPct: charmPct(g, b), outNow: outputOf(g, b),
      left: on ? clamp(b.t1 - t, 0, b.t1 - b.t0) : 0,                                   // ms
      pct: on ? (b.t1 > b.t0 ? clamp((t - b.t0) / (b.t1 - b.t0), 0, 1) : 1) : b.state === 'ready' ? 1 : 0, // 0..1
      canUpgrade: up.ok, why: up.why, start: startCheck(g, b)
    };
  }
  // ---------- helpers: a free resident who does the tapping ----------
  function helperDef(id) { return (D().HELPERS || []).filter(function (h) { return h.id === id; })[0] || null; }
  function hired(g) { return (D().HELPERS || []).filter(function (h) { return g.helpers[h.id]; }); }
  function working(g, id) {             // workshops keep their people first; helpers come from whoever is left
    var list = hired(g).map(function (h) { return h.id; }), i = list.indexOf(id);
    return i >= 0 && totalJobs(g) + away(g) + i + 1 <= sumOf(g, 'pop');
  }
  function hire(g, id) {
    var h = helperDef(id);
    if (!h) return fail('There is no such helper.');
    if (g.helpers[id]) return fail('Already at work.');
    if (g.level < h.unlock) return fail('Unlocks at level ' + h.unlock + '.');
    if (sumOf(g, 'pop') - totalJobs(g) - hired(g).length - away(g) < 1) return fail('Nobody is free. Build or upgrade a home.');
    g.helpers[id] = true;
    return { ok: true, why: '' };
  }
  function dismiss(g, id) {
    if (!g.helpers[id]) return fail('Nobody is doing that.');
    delete g.helpers[id];
    return { ok: true, why: '' };
  }
  // helpers get better as the town grows: faster feet, shorter rests, a longer reach
  function helperSkill(g) {
    return { speed: Math.min(6.5, 2.6 + 0.2 * g.level), rest: Math.max(0.3, 1.1 - 0.06 * g.level), reach: 1 + Math.floor(g.level / 5) };
  }
  // everything this helper could do now: collecting comes before starting
  function helperJobs(g, id) {
    if (!working(g, id)) return [];
    var mine = g.buildings.filter(function (b) { var d = defOf(b.type); return (d.helper || d.cat) === id; });
    var ready = mine.filter(function (b) { return b.state === 'ready'; });
    if (ready.length || id === 'home') return ready;
    return mine.filter(function (b) { return b.state === 'idle' && startCheck(g, b).ok; });
  }
  // the nearest of them to where the helper stands
  function helperJob(g, id, from) {
    var best = null, score = 1e9;
    helperJobs(g, id).forEach(function (b) {
      var d = from ? Math.abs(b.x - from[0]) + Math.abs(b.y - from[1]) : 0;
      if (d < score) { score = d; best = b; }
    });
    return best;
  }
  function drain(g) { var e = g.events; g.events = []; return e; }

  window.SUMI.Sim = { CHARM_CAP: CHARM_CAP,
    create: create, serialize: serialize, tick: tick, canPlace: canPlace, place: place, setRoad: setRoad, canRoad: canRoad, clearRoad: clearRoad,
    act: act, turn: turn, move: move, remove: remove, upgrade: upgrade, skip: skip, skipCost: skipCost, buyPlot: buyPlot, plotInfo: plotInfo,
    claimQuest: claimQuest, hire: hire, dismiss: dismiss, helperJob: helperJob, helperJobs: helperJobs, helperSkill: helperSkill, dim: dim, wet: wet, reach: reach, passOf: passOf, cast: cast, land: land, letGo: letGo, buyRod: buyRod, sellFish: sellFish, fishDef: fishDef, dockOf: dockOf,
    sendTrip: sendTrip, claimTrip: claimTrip, tripInfo: tripInfo, tripMax: tripMax, distance: distance, working: working, info: info, buildingInfo: buildingInfo, questInfo: questInfo, nextQuestLevel: nextQuestLevel, visitor: visitor, answer: answer, festive: festive, feast: feast, sky: sky, power: power, festLast: festLast, earnAway: earnAway, at: at, drain: drain
  };
})();
