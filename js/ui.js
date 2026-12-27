/* Sumi no Machi: DOM overlay (SUMI.UI). Reads SUMI.DATA, SUMI.Sim and SUMI.Art lazily.
   All game text goes in through textContent; innerHTML is used only for the constant icons below. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';

  let root, api, G = null, T = 0;
  let mode = { mode: 'normal' };
  const E = {};                       // long-lived elements
  const D = () => SUMI.DATA || {};
  const defOf = id => (D().BUILDINGS || {})[id] || null;
  const GOODS = ['rice', 'wood', 'tea', 'cloth', 'fish'];
  const CATS = [['road', 'Roads'], ['home', 'Homes'], ['work', 'Work'], ['shop', 'Shops'], ['deco', 'Decor'], ['landmark', 'Landmarks']];
  const catOf = d => { const c = String(d.cat || ''); return /^home/.test(c) ? 'home' : c; };

  /* ---------- constant icons ---------- */
  const S = (body, vb) => '<svg viewBox="0 0 ' + (vb || '24 24') + '" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  const ICON = {
    coins: S('<circle cx="12" cy="12" r="9" fill="#d9b35c"/><rect x="9" y="9" width="6" height="6" fill="#f6f0e3"/>'),
    ink: S('<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" fill="currentColor"/>'),
    pop: S('<circle cx="12" cy="7" r="4"/><path d="M4 21c0-5 3.500-8 8-8s8 3 8 8"/>'),
    xp: S('<path d="M12 3l2.700 5.800 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.800z"/>'),
    rice: S('<path d="M12 21V7M12 7c-3 0-4-2-4-4 3 0 4 2 4 4zM12 7c3 0 4-2 4-4-3 0-4 2-4 4zM12 13c-4 0-5-2-5-4 3 0 5 1 5 4zM12 13c4 0 5-2 5-4-3 0-5 1-5 4z"/>'),
    wood: S('<circle cx="7" cy="14" r="4"/><path d="M7 10h11a4 4 0 0 1 0 8H7M7 14h.010"/>'),
    tea: S('<path d="M4 10h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 11h2a2 2 0 0 1 0 5h-2M8 3v3M13 3v3"/>'),
    cloth: S('<path d="M5 4h14v13H5zM5 8h14M5 17l2 4 2.500-4 2.500 4 2.500-4 2.500 4 2-4"/>'),
    fish: S('<path d="M3 12c4-6 11-6 15 0-4 6-11 6-15 0zM18 12l4-4v8zM8 11h.01"/>'),
    fry: S('<path d="M3 8c3-3 7-3 9 0-2 3-6 3-9 0zM12 8l3-2v4zM9 17c3-3 7-3 9 0-2 3-6 3-9 0zM18 17l3-2v4z"/>'),
    trip: S('<path d="M7 21l3-7M17 21l-3-7M12 8v6M3 8c4-1 7-3 9-5 2 2 5 4 9 5zM20 11v10"/>'),
    build: S('<path d="M2 11c4-1 7-4 10-7 3 3 6 6 10 7M5 11v9h14v-9M10 20v-5h4v5"/>'),
    road: S('<path d="M8 3L4 21M16 3l4 18M12 4v3M12 11v3M12 18v3"/>'),
    erase: S('<path d="M9 20l-6-6L14 3l7 7-10 10zM8 9l7 7M9 20h12"/>'),
    quests: S('<path d="M6 4h12v16H6zM3 4h18M3 20h18M9 9h6M9 13h6"/>'),
    menu: S('<path d="M4 6h16M4 12h16M4 18h16"/>'),
    close: S('<path d="M6 6l12 12M18 6L6 18"/>'),
    lock: S('<rect x="5" y="11" width="14" height="9"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    land: S('<path d="M12 5l10 6-10 6-10-6zM12 9v4M10 11h4"/>'),
    move: S('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'),
    goods: S('<path d="M4 9l8-5 8 5v10l-8 3-8-3zM4 9l8 3 8-3M12 12v10"/>')
  };

  /* ---------- small DOM helpers: every setter is a no-op when nothing changed ---------- */
  function h(tag, cls, ...kids) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    for (const k of kids) if (k != null) e.append(k);
    return e;
  }
  function icon(name) { const s = h('span', 'sm-i'); s.innerHTML = ICON[name] || ''; return s; }
  function txt(e, v) { v = String(v); if (e._t !== v) { e._t = v; e.textContent = v; } }
  function show(e, on) { on = !!on; if (e.hidden === on) e.hidden = !on; }
  function cls(e, c, on) { on = !!on; if (e.classList.contains(c) !== on) e.classList.toggle(c, on); }
  function attr(e, k, v) { v = String(v); if (e.getAttribute(k) !== v) e.setAttribute(k, v); }
  function css(e, k, v) { const m = e._c || (e._c = {}); if (m[k] !== v) { m[k] = v; e.style.setProperty(k, v); } }
  function btn(c, fn, ...kids) {
    const b = h('button', 'sm-b ' + (c || ''), ...kids);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function closeBtn(fn) { const b = btn('sm-x', fn, icon('close')); b.setAttribute('aria-label', 'Close'); return b; }
  function kanji(k, c) { const s = h('span', 'sm-kanji ' + (c || ''), k || ''); s.lang = 'ja'; s.setAttribute('aria-hidden', 'true'); return s; }
  // Buttons that cannot be used stay tappable, so a tap can say why.
  function off(b, on) { attr(b, 'aria-disabled', on ? 'true' : 'false'); }
  const isOff = b => b.getAttribute('aria-disabled') === 'true';

  // Art may hand back one cached canvas, so copy it: a DOM node can only be in one place.
  function art(fn, id, px, fallback) {
    const c = h('canvas', 'sm-art');
    c.setAttribute('aria-hidden', 'true');
    c.style.width = c.style.height = px + 'px';
    const s = Math.round(px * Math.min(3, Math.max(1, window.devicePixelRatio || 1)));
    c.width = c.height = s;
    const x = c.getContext('2d');
    try {
      const src = SUMI.Art[fn](id, s), put = () => { const k = Math.min(s / src.width, s / src.height); x.drawImage(src, (s - src.width * k) / 2, (s - src.height * k) / 2, src.width * k, src.height * k); };
      if (src.width > 1) put(); else src.done = put;                  // its picture is still on the way
    } catch (err) {
      x.fillStyle = '#1a1712'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = Math.round(s * .55) + 'px serif'; x.fillText((fallback || '墨').charAt(0), s / 2, s / 2);
    }
    return c;
  }
  const bIcon = (id, px) => art('icon', id, px, (defOf(id) || {}).kanji);
  const portrait = (id, px) => art('portrait', id, px, ((D().CHARACTERS || {})[id] || {}).kanji);

  /* ---------- words and numbers ---------- */
  function fmt(n) {
    n = Math.floor(Number(n) || 0);
    if (n >= 1e6) return (Math.floor(n / 1e4) / 100) + 'M';
    if (n >= 1e5) return Math.floor(n / 1e3) + 'k';
    return String(n).replace(/\B(?=(\d{3})+$)/g, ',');
  }
  function dur(s) {
    s = Math.max(0, Math.ceil(Number(s) || 0));
    if (s < 60) return s + 's';
    const m = Math.floor(s / 60), H = Math.floor(m / 60);
    if (H >= 24) return Math.floor(H / 24) + 'd ' + (H % 24) + 'h';
    if (H) return H + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '');
    return m + 'm' + (s % 60 ? ' ' + (s % 60) + 's' : '');
  }
  function resName(k, n) {
    if (k === 'coins') return n === 1 ? 'coin' : 'coins';
    if (k === 'ink') return 'ink';
    if (k === 'xp') return 'XP';
    const g = (D().GOODS || {})[k];
    return g ? String(g.name).toLowerCase() : k;
  }
  const have = (g, k) => (k === 'coins' || k === 'ink' ? g[k] : (g.goods || {})[k]) || 0;
  const pairs = o => typeof o === 'number' ? [['coins', o]] : Object.keys(o || {}).filter(k => o[k] > 0).map(k => [k, o[k]]);
  const list = o => pairs(o).map(p => fmt(p[1]) + ' ' + resName(p[0], p[1])).join(' and ');
  function lack(cost, g) {
    const m = pairs(cost).filter(p => have(g, p[0]) < p[1]).map(p => {
      const n = Math.ceil(p[1] - have(g, p[0]));
      return fmt(n) + ' more ' + resName(p[0], n);
    });
    return m.length ? 'Need ' + m.join(' and ') : '';
  }
  function maker(good) {
    const B = D().BUILDINGS || {};
    const id = Object.keys(B).find(i => ((B[i].levels || [])[0] || {}).out && B[i].levels[0].out[good]);
    return id ? B[id].name : '';
  }
  function amounts(o, sign) {
    const w = h('span', 'sm-amts');
    for (const p of pairs(o)) {
      const a = h('span', 'sm-amt', icon(p[0]), (sign || '') + fmt(p[1]) + ' ' + resName(p[0], p[1]));
      w.append(a);
    }
    return w;
  }
  function costRow(cost) {
    const el = h('span', 'sm-amts'), items = pairs(cost).map(p => {
      const a = h('span', 'sm-amt', icon(p[0]), fmt(p[1]) + ' ' + resName(p[0], p[1]));
      el.append(a); return [p, a];
    });
    if (!items.length) el.append(h('span', 'sm-amt', 'Free'));
    return { el, update(g) { for (const i of items) cls(i[1], 'sm-short', have(g, i[0][0]) < i[0][1]); } };
  }
  const POWER = { work: n => 'all workshops work ' + n + '% faster', fest: n => 'festivals last ' + dur(n) + ' longer', homes: n => 'every home in town earns ' + n + '% more, above the limit' };
  function gives(d, lv) {
    const out = pairs(d.power).map(p => POWER[p[0]](p[1]));
    if (lv.pop) out.push('+' + lv.pop + (lv.pop === 1 ? ' resident' : ' residents'));
    if (pairs(lv.out).length) out.push(list(lv.out) + (lv.cycleSec ? ' every ' + dur(lv.cycleSec) : ''));
    if (lv.charm) out.push('+' + lv.charm + ' charm' + (lv.radius ? ': homes within ' + lv.radius + ' tiles earn ' + Math.min(lv.charm, SUMI.Sim.CHARM_CAP) + '% more' + (lv.charm >= SUMI.Sim.CHARM_CAP ? ', the most a home can get' : '') : ''));
    return out;
  }
  function needs(d, lv) {
    const out = [];
    if (lv.jobs) out.push(lv.jobs + (lv.jobs === 1 ? ' worker' : ' workers'));
    if (pairs(lv.in).length) out.push(list(lv.in) + ' each time');
    if (d.needsRoad) out.push('a road');
    return out;
  }
  function goal(q) {
    const n = q.need || {}, t = n.target, d = t && defOf(t);
    switch (n.kind) {
      case 'build': return n.n > 1 ? 'Build ' + n.n + ' of: ' + (d ? d.name : t) : 'Build: ' + (d ? d.name : t);
      case 'collect': return 'Collect ' + fmt(n.n) + ' ' + resName(t || 'coins', n.n);
      case 'road': return 'Paint roads: ' + n.n + ' tiles in all';
      case 'pop': return 'Reach ' + n.n + ' residents';
      case 'level': return 'Reach level ' + n.n;
      case 'plots': return 'Own ' + n.n + ' plots of land';
      case 'upgrade': return 'Upgrade ' + (d ? d.name : 'any building') + (n.n > 1 ? ' ' + n.n + ' times' : '');
      case 'charm': return 'Reach ' + n.n + ' charm in total';
      case 'catch': return 'Catch ' + n.n + ' fish yourself';
      case 'book': return 'Find ' + n.n + ' kinds of fish';
      case 'trip': return n.n > 1 ? 'Bring home ' + n.n + ' trips' : 'Send a villager on a trip and welcome them back';
    }
    return q.title;
  }
  function tell(r) { if (r && r.ok === false && r.why) toast(r.why); return r; }

  /* ---------- toast ---------- */
  let toastTimer = 0;
  function toast(t) {
    if (!root || !t) return;
    t = String(t);
    E.toast.textContent = t;
    E.toast.classList.add('sm-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => E.toast.classList.remove('sm-on'), 2200 + t.length * 35);
  }

  /* ---------- top bar ---------- */
  function buildTop() {
    const R = 20;
    const ring = h('span', 'sm-ring');
    ring.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="' + R + '" class="t"/>' +
      '<circle cx="24" cy="24" r="' + R + '" class="p" pathLength="100" stroke-dasharray="0 200"/></svg>';
    E.ringP = ring.querySelector('.p');
    E.lvl = h('b'); ring.append(E.lvl);
    E.xp = h('span', 'sm-v'); E.ink = h('span', 'sm-v'); E.coins = h('span', 'sm-v');
    E.pop = h('span', 'sm-v'); E.free = h('span', 'sm-sub');
    const stat = (c, ic, label, fn, ...v) => btn('sm-stat ' + c, fn, ic, h('span', 'sm-two', h('span', 'sm-l', label), h('span', 'sm-vs', ...v)));
    const goods = h('div', 'sm-goods');
    E.goods = {};
    for (const k of GOODS) {
      const i = icon(k), v = h('b'), gd = (D().GOODS || {})[k] || {};
      if (gd.color) i.style.color = gd.color;
      E.goods[k] = v;
      goods.append(h('span', 'sm-good', i, h('span', '', gd.name || k), v));
    }
    E.top = h('div', 'sm-top',
      stat('sm-level', ring, 'Level', () => {
        const i = info(); toast(i && !i.maxed && i.xpNeed ? fmt(i.xpNeed - i.xpInto) + ' more XP to level ' + (G.level + 1) + '. Build, collect and finish quests.' : 'You have reached the highest level.');
      }, E.xp),
      stat('', icon('coins'), 'Coins', () => toast('Coins pay for buildings and land. Collect them from homes and shops.'), E.coins),
      stat('', icon('ink'), 'Ink', () => toast('Ink finishes a timer at once. You earn it from levels, quests and landmarks.'), E.ink),
      stat('', icon('pop'), 'Residents', () => {
        const i = info(); if (i) toast(i.pop + ' residents, ' + i.jobs + ' jobs, ' + (i.charm || 0) + ' charm. Homes bring residents; work and shops need them.');
      }, E.pop, E.free),
      E.bGoods = btn('sm-stat sm-goodsbtn', () => openGoods(!root.classList.contains('sm-goods-open')), icon('goods'), h('span', '', 'Goods')), goods);
    openGoods(false);
    // everything under the bar hangs from its real height, so nothing can end up beneath it
    if (window.ResizeObserver) new ResizeObserver(() => { const r = E.top.getBoundingClientRect(); if (r.height) root.style.setProperty('--under', Math.round(r.bottom + 8) + 'px'); }).observe(E.top);
  }
  function openGoods(on) { cls(root, 'sm-goods-open', on); attr(E.bGoods, 'aria-expanded', on); }   // on small screens the goods fold away
  function info() { return G && SUMI.Sim ? SUMI.Sim.info(G) : null; }
  function updateTop() {
    const i = info(); if (!i) return;
    txt(E.lvl, G.level);
    const max = i.maxed || !(i.xpNeed > 0);
    txt(E.xp, max ? 'Max' : fmt(i.xpInto) + '/' + fmt(i.xpNeed));
    attr(E.ringP, 'stroke-dasharray', (max ? 100 : Math.max(0, Math.min(100, Math.floor(100 * i.xpInto / i.xpNeed)))) + ' 200');
    txt(E.coins, fmt(G.coins)); txt(E.ink, fmt(G.ink));
    txt(E.pop, fmt(i.pop));
    const f = i.pop - i.jobs;
    txt(E.free, f >= 0 ? f + ' free' : -f + ' short'); cls(E.free, 'sm-warn', f < 0);
    for (const k of GOODS) {
      const n = (G.goods || {})[k] || 0;                  // four of these share one 360px row
      txt(E.goods[k], n >= 1000 && n < 1e5 ? Math.floor(n / 100) / 10 + 'k' : fmt(n));
    }
  }

  /* ---------- quests: side scrolls and the full panel ---------- */
  const side = new Map(), full = new Map();
  const questDef = id => (D().QUESTS || []).find(q => q.id === id);
  let claimLock = 0;
  function claim(id) {
    if (Date.now() < claimLock) return;     // the next scroll may slide under a double tap
    claimLock = Date.now() + 400;
    tell(api.claimQuest(id));
  }
  function showMe(q) {
    const n = q.need || {};
    if (n.kind === 'build') openBuild(n.target);
    else if (n.kind === 'pop') openBuild(null, 'home');
    else if (n.kind === 'charm') openBuild(null, 'deco');
    else if (n.kind === 'road') { setPanel(null); api.startRoad(); }
    else { setPanel(null); api.focusQuest(q.id); }
  }
  function questRow(q, isSide) {
    const who = (D().CHARACTERS || {})[q.who] || {};
    const bar = h('span', 'sm-bar'), num = h('span', 'sm-num');
    const prog = h('span', 'sm-prog', bar, num);
    const claimB = btn('sm-red sm-claim', () => claim(q.id), 'Claim reward');
    claimB.setAttribute('aria-label', 'Claim reward: ' + q.title);
    let el, text, chip, pill;
    if (isSide) {
      pill = h('span', 'sm-pill');
      chip = btn('sm-chip', () => { if (el._ok) claim(q.id); else { openQuests(); } }, portrait(q.who, 44), pill);
      const open = btn('sm-qopen', openQuests, portrait(q.who, 44),
        h('span', 'sm-qt', h('b', '', q.title), h('span', '', goal(q)), prog));
      el = h('li', 'sm-scroll', chip, open, claimB);
    } else {
      text = h('p', 'sm-say');
      const go = btn('sm-line', () => showMe(q), 'Show me');
      go.setAttribute('aria-label', 'Show me: ' + goal(q));
      if ((q.need || {}).kind === 'level') go.hidden = true;
      el = h('li', 'sm-q',
        h('div', 'sm-qhead', portrait(q.who, 52), h('div', '', h('b', '', q.title), h('div', 'sm-dim', [who.name, who.role].filter(Boolean).join(', ')))),
        text, h('div', 'sm-goal', goal(q)), prog,
        h('div', 'sm-qfoot', h('span', '', h('span', 'sm-dim', 'Reward '), amounts(q.reward, '+')), go, claimB));
      el._go = go;
    }
    return { el, update() {
      const i = SUMI.Sim.questInfo(G, q.id) || { have: 0, need: 1, ok: false };
      const a = Math.min(i.have, i.need);
      el._ok = i.ok;
      cls(el, 'sm-ok', i.ok); show(claimB, i.ok);
      txt(num, fmt(a) + ' / ' + fmt(i.need));
      css(bar, '--p', Math.max(0, Math.min(1, a / (i.need || 1))).toFixed(3));
      if (isSide) {
        txt(pill, i.ok ? 'Claim' : fmt(a) + '/' + fmt(i.need));
        attr(chip, 'aria-label', (i.ok ? 'Claim reward: ' : 'Quest: ') + q.title + ', ' + goal(q) + ', ' + fmt(a) + ' of ' + fmt(i.need));
      } else { txt(text, i.ok && q.done ? q.done : q.text || ''); if ((q.need || {}).kind !== 'level') show(el._go, !i.ok); }
      return i.ok;
    } };
  }
  function syncQuests(map, ul, isSide, limit) {
    const ids = ((G.quests || {}).active || []).map(a => a.id).filter(questDef).slice(0, limit);
    for (const id of [...map.keys()]) if (!ids.includes(id)) { map.get(id).el.remove(); map.delete(id); }
    for (const id of ids) if (!map.has(id)) { const r = questRow(questDef(id), isSide); map.set(id, r); ul.append(r.el); }
    for (const r of map.values()) r.update();
  }
  function updateQuests() {
    const act = ((G.quests || {}).active || []);
    syncQuests(side, E.side, true, 3);
    let n = 0;
    for (const a of act) { const i = questDef(a.id) && SUMI.Sim.questInfo(G, a.id); if (i && i.ok) n++; }
    show(E.badge, n > 0); txt(E.badge, n);
    attr(E.bQuests, 'aria-label', n ? 'Quests, ' + n + ' ready to claim' : 'Quests');
    if (panel === 'quests') {
      syncQuests(full, E.qlist, false, 99); show(E.qnone, !full.size); syncVisitor();
      if (!full.size) { const l = SUMI.Sim.nextQuestLevel(G); txt(E.qnone, l > G.level ? 'Nobody in town needs help right now. The next request comes at level ' + l + '.' : 'You have helped everyone in town. Travellers still come up the road: look for the “!” and tap them.'); }
    }
  }
  /* the traveller also has a line in the quest panel, so nobody has to hunt for them on the map */
  let vKey = '';
  function syncVisitor() {
    const v = SUMI.Sim.visitor(G), key = v ? v.id + ':' + v.yes + ':' + v.have : '';
    show(E.visit, v); if (!v || key === vKey) return;
    vKey = key;
    E.visit.replaceChildren(h('div', 'sm-qhead', walker(v.person.kind, 52), h('div', '', h('b', '', v.person.name), h('div', 'sm-dim', v.person.role + ', passing through'))),
      h('div', 'sm-goal', 'Asks for ' + fmt(v.n) + ' ' + resName(v.good, v.n) + '. You have ' + fmt(have(G, v.good)) + '.'),
      h('div', 'sm-qfoot', h('span', '', h('span', 'sm-dim', 'Pays '), amounts(v.reward, '+')), btn('sm-line', () => { setPanel(null); if (api.findVisitor) api.findVisitor(); visitor(); }, 'Talk')));
  }
  function walker(kind, px) {             // the same small figure that walks the road, drawn large
    const c = h('canvas', 'sm-art'), k = Math.min(3, Math.max(1, window.devicePixelRatio || 1)); c.setAttribute('aria-hidden', 'true');
    c.width = c.height = Math.round(px * k); c.style.width = c.style.height = px + 'px';
    const x = c.getContext('2d'), s = c.height / 27; x.scale(s, s); SUMI.Art.drawPerson(x, 13, 25, 0, kind, 1); return c;
  }
  function openQuests() {
    // finished quests first, sorted only on opening so nothing moves under a finger later
    for (const r of full.values()) r.el.remove();
    full.clear();
    setPanel('quests');
    E.qlist.prepend(...[...full.values()].map(r => r.el).filter(e => e._ok));
    E.qlist.scrollTop = 0;
  }

  /* ---------- panels above the bottom bar: one at a time ---------- */
  let panel = null, selId = null;
  function setPanel(p) {
    if (p !== 'card' && selId != null) { selId = null; if (api.deselect) api.deselect(); }
    const hadFocus = E.panels.contains(document.activeElement), was = panel;
    panel = p; if (p) openGoods(false);
    show(E.drawer, p === 'build'); show(E.qpanel, p === 'quests'); show(E.card, p === 'card');
    cls(root, 'sm-has-panel', !!p); cls(root, 'sm-wide-panel', p === 'build' || p === 'quests');
    attr(E.bBuild, 'aria-expanded', p === 'build'); attr(E.bQuests, 'aria-expanded', p === 'quests');
    if (!p && hadFocus) (was === 'quests' ? E.bQuests : E.bBuild).focus({ preventScroll: true });
    if (G && p) refresh();
  }

  /* build drawer */
  let tab = 'home', cards = [], hot = null;
  function openBuild(type, cat) {
    const d = type && defOf(type);
    hot = d ? type : null;
    setTab(d ? catOf(d) : cat || tab);
    setPanel('build');
    const c = hot && cards.find(x => x.id === hot);
    if (c) { E.items.scrollLeft = c.el.offsetLeft - 12; c.el.focus({ preventScroll: true }); }
    else E.items.scrollLeft = 0;
  }
  function setTab(t) {
    tab = t;
    for (const k in E.tabs) attr(E.tabs[k], 'aria-pressed', k === t);
    const B = D().BUILDINGS || {};
    const ids = Object.keys(B).filter(id => id !== 'road' && catOf(B[id]) === t).sort((a, b) => (B[a].unlock || 1) - (B[b].unlock || 1));
    cards = t === 'road' ? (D().ROADS || []).map(roadItem) : ids.map(buildItem);
    E.items.replaceChildren(...cards.map(c => c.el));
    E.items.scrollLeft = 0;
    if (G) for (const c of cards) c.update();
  }
  function buildItem(id) {
    const d = defOf(id), lv = (d.levels || [])[0] || {}, cost = costRow(d.cost), why = h('span', 'sm-why');
    const lockI = icon('lock'), wt = h('span'); why.append(lockI, wt);
    const lines = h('span', 'sm-lines'), g = gives(d, lv), n = needs(d, lv);
    if (g.length) lines.append(h('span', '', h('i', '', 'Gives '), g.join(', ')));
    else if (d.desc) lines.append(h('span', '', d.desc));
    if (n.length) lines.append(h('span', '', h('i', '', 'Needs '), n.join(', ')));
    let reason = '';
    const el = btn('sm-item' + (hot === id ? ' sm-hot' : ''), () => { if (reason) toast(d.name + ': ' + reason + '.'); else tell(api.startPlace(id)); },
      h('span', 'sm-ihead', bIcon(id, 52), h('span', '', h('b', '', d.name), h('span', 'sm-dim', kanji(d.kanji), ' ' + d.w + '×' + d.h + ' tiles'))),
      lines, h('span', 'sm-ifoot', cost.el, h('span', 'sm-dim', d.buildSec ? 'Takes ' + dur(d.buildSec) : 'Instant'), why));
    el.dataset.id = id;
    return { id, el, update() {
      const locked = G.level < (d.unlock || 1);
      const count = d.max ? G.buildings.filter(b => b.type === id).length : 0;
      const box = d.gift ? (G.gifts || {})[id] || 0 : 0;
      if (d.gift) txt(cost.el, box ? 'You have ' + box : 'A gift');
      reason = d.gift && !box ? d.gift : locked ? 'Unlocks at level ' + d.unlock : d.max && count >= d.max ? 'You have the most allowed (' + d.max + ')' : lack(d.cost, G);
      txt(wt, reason); show(why, reason); show(lockI, locked || (d.gift && !box));
      off(el, !!reason); cls(el, 'sm-locked', locked || (d.gift && !box)); cost.update(G);
    } };
  }

  function roadItem(r) {
    const cost = costRow({ coins: r.cost }), why = h('span', 'sm-why'), wt = h('span'), lockI = icon('lock'); why.append(lockI, wt);
    let reason = '';
    const el = btn('sm-item', () => { if (reason) toast(r.name + ': ' + reason + '.'); else tell(api.startRoad(r.id)); },
      h('span', 'sm-ihead', h('span', 'sm-art sm-road sm-road-' + r.id), h('span', '', h('b', '', r.name), h('span', 'sm-dim', 'Each tile'))),
      h('span', 'sm-lines', h('span', '', r.desc)), h('span', 'sm-ifoot', cost.el, h('span', 'sm-dim', 'Drag to paint'), why));
    el.dataset.id = 'road' + r.id;
    return { id: 'road' + r.id, el, update() {
      const locked = G.level < r.unlock;
      reason = locked ? 'Unlocks at level ' + r.unlock : lack({ coins: r.cost }, G);
      txt(wt, reason); show(why, reason); show(lockI, locked); off(el, !!reason); cls(el, 'sm-locked', locked); cost.update(G);
    } };
  }

  /* building card */
  let C = null;                         // {id, key, update}
  function select(b) {
    if (!root) return;
    if (!b) { if (panel) setPanel(null); selId = null; return; }   // a tap on empty ground puts any panel away
    if (panel === 'card' && selId === b.id) return;
    const g = G || (api.game && api.game()); if (!g) return;
    G = g; T = api.now ? api.now() : T;
    selId = b.id; C = null;
    setPanel('card');
  }
  function diffText(a, b) {
    const o = [];
    for (const p of pairs(b.out)) { const w = (a.out || {})[p[0]] || 0; if (w !== p[1]) o.push(fmt(w) + ' → ' + fmt(p[1]) + ' ' + resName(p[0], p[1])); }
    if ((a.pop || 0) !== (b.pop || 0)) o.push((a.pop || 0) + ' → ' + (b.pop || 0) + ' residents');
    if ((a.charm || 0) !== (b.charm || 0)) o.push((a.charm || 0) + ' → ' + (b.charm || 0) + ' charm');
    if ((a.jobs || 0) !== (b.jobs || 0)) o.push((a.jobs || 0) + ' → ' + (b.jobs || 0) + ' workers');
    if (a.cycleSec && b.cycleSec && a.cycleSec !== b.cycleSec) o.push(dur(a.cycleSec) + ' → ' + dur(b.cycleSec));
    return o.join(', ');
  }
  function buildCard(b) {
    const d = defOf(b.type) || { name: b.type, levels: [{}] }, id = b.id, lvls = d.levels || [{}];
    const lv = lvls[b.lvl - 1] || lvls[0] || {}, next = lvls[b.lvl];
    const manual = /^(work|shop)$/.test(catOf(d)) && !d.auto, makes = pairs(lv.out).length > 0;
    const status = h('p', 'sm-status'), warn = h('p', 'sm-warnline');
    const mainT = h('span'), fill = h('span', 'sm-fill');
    let mainWhy = '', upWhy = '', skipWhy = '', skipAt = 0, was = '';
    const main = btn('sm-red sm-main', () => { if (mainWhy) toast(mainWhy); else tell(api.act(id)); }, fill, mainT);
    const skipT = h('span');
    const skip = btn('sm-line sm-skip', () => {
      if (Date.now() - skipAt < 600) return;            // guards ink against a double tap on Start
      if (skipWhy) toast(skipWhy); else tell(api.skip(id));
    }, icon('ink'), skipT);
    const g = gives(d, lv), n = needs(d, lv);
    const facts = h('div', 'sm-facts');
    if (g.length) facts.append(h('div', '', h('i', '', 'Gives '), g.join(', ')));
    if (n.length) facts.append(h('div', '', h('i', '', 'Needs '), n.join(', ')));
    if (!g.length && d.desc) facts.append(h('div', '', d.desc));
    const bonus = h('div'); facts.append(bonus);

    let up = null, upCost = null, upNote = null;
    const upBox = h('div', 'sm-up');
    if (next) {
      upCost = costRow(lv.upCost); upNote = h('span', 'sm-why');
      up = btn('sm-line', () => { if (upWhy) toast(upWhy); else tell(api.upgrade(id)); },
        h('span', 'sm-uph', h('b', '', 'Upgrade to level ' + (b.lvl + 1)), upCost.el),
        h('span', 'sm-dim', [diffText(lv, next), lv.upSec ? 'takes ' + dur(lv.upSec) : ''].filter(Boolean).join('; ')), upNote);
      upBox.append(up);
    } else if (lvls.length > 1) upBox.append(h('p', 'sm-dim', 'Fully upgraded'));

    const keep = btn('sm-line', () => ask(false), 'Keep it');
    const yes = btn('sm-red', () => { const r = tell(api.remove(id)); if (r && r.ok === false) ask(false); }, 'Yes, remove');
    const refund = Math.floor(((d.cost || {}).coins || 0) / 2);
    const rm = btn('sm-line', () => ask(true), 'Remove');
    const turns = SUMI.Art.turns && SUMI.Art.turns(b.type);
    const foot = h('div', 'sm-row', btn('sm-line', () => { tell(api.startMove(id)); }, 'Move'), ...(turns ? [btn('sm-line', () => { tell(api.rotate(id)); }, 'Rotate')] : []), rm);
    const sure = h('div', 'sm-sure', h('p', '', 'Remove this ' + d.name + '? ' + (d.gift ? 'It goes back in its box.' : refund ? 'You get ' + fmt(refund) + ' coins back.' : 'Nothing is refunded.')), h('div', 'sm-row', yes, keep));
    sure.hidden = true;
    function ask(on) { show(sure, on); show(foot, !on); (on ? keep : rm).focus({ preventScroll: true }); if (on) sure.scrollIntoView({ block: 'nearest' }); }

    E.card.replaceChildren(
      h('div', 'sm-head', bIcon(b.type, 52), h('div', '', h('h2', '', d.name + ' ', kanji(d.kanji)), h('div', 'sm-dim', 'Level ' + b.lvl + (lvls.length > 1 ? ' of ' + lvls.length : ''))), closeBtn(() => setPanel(null))),
      h('div', 'sm-body', status, warn, d.fishing ? btn('sm-red sm-gofish', () => api.goFishing(), icon('fish'), 'Go fishing') : null, h('div', 'sm-row sm-act', main, skip), facts, upBox, foot, sure));
    attr(E.card, 'aria-label', d.name);

    return { id, key: b.type + b.lvl, update(b) {
      const i = SUMI.Sim.buildingInfo(G, b, T) || {}, st = b.state;
      const timed = (st === 'building' || st === 'upgrading' || st === 'busy') && b.t1 > 0;
      const left = Math.max(0, i.left || 0) / 1000, pct = timed ? Math.max(0, Math.min(1, i.pct || 0)) : 0;    // left is ms, pct is 0..1
      const out = pairs(i.outNow).length ? i.outNow : lv.out;
      const noRoad = d.needsRoad && i.onRoad === false, paused = noRoad && st === 'busy' && !manual, noStaff = lv.jobs && i.staffed === false && st !== 'building';
      let w = '';
      if (noRoad) w = 'No road beside it. Paint a road next to this building.';
      else if (noStaff) w = 'Not enough residents. It needs ' + lv.jobs + (lv.jobs === 1 ? ' worker' : ' workers') + ': build more homes.';
      else if (manual && st === 'idle') {
        const miss = pairs(lv.in).filter(p => have(G, p[0]) < p[1]);
        if (miss.length) w = lack(lv.in, G) + '.' + (maker(miss[0][0]) ? ' Make it at: ' + maker(miss[0][0]) + '.' : '');
      }
      txt(warn, w); show(warn, w);
      txt(status, st === 'building' ? 'Being painted' : st === 'upgrading' ? 'Being upgraded' :
        st === 'ready' ? 'Ready to collect' : paused ? 'Paused' : st === 'busy' ? 'Making ' + list(out) :
        manual ? 'Waiting for you to start' : makes ? 'Paused' : 'In place');
      // main button: always the same element in the same spot
      show(main, timed || (makes && (st === 'ready' || manual)));
      if (paused) { txt(mainT, 'Paused: no road'); mainWhy = w; }
      else if (timed) { txt(mainT, 'Ready in ' + dur(left)); mainWhy = 'Ready in ' + dur(left) + '.'; }
      else if (st === 'ready') { txt(mainT, 'Collect ' + list(out)); mainWhy = ''; }
      else { txt(mainT, 'Start: make ' + list(out)); mainWhy = w || (i.start && !i.start.ok ? i.start.why : ''); }
      off(main, !!mainWhy); cls(main, 'sm-timed', timed); css(fill, '--p', pct.toFixed(3));
      if (timed && was !== 'timed') skipAt = Date.now();
      was = timed ? 'timed' : '';
      show(skip, timed && !paused);
      if (timed && !paused) {
        let c = SUMI.Sim.skipCost(b, T); if (c && typeof c === 'object') c = c.ink || 0;
        txt(skipT, 'Finish now: ' + fmt(c) + ' ink');
        skipWhy = G.ink < c ? 'You need ' + fmt(c) + ' ink and have ' + fmt(G.ink) + '. Levels and quests give ink.' : '';
        off(skip, !!skipWhy);
      }
      const cp = Number(i.charmPct) || 0;
      const hp = SUMI.Sim.power(G, 'homes'), wp = SUMI.Sim.power(G, 'work');
      const fp = catOf(d) === 'home' && SUMI.Sim.festive(G) ? D().FESTIVAL.homePct : 0, ev = SUMI.Sim.feast(G), air = SUMI.Sim.sky(G), more = [air && ((air.homes && catOf(d) === 'home') || (air.goods && lv.out && air.goods.some(q => lv.out[q]))) ? air.name + ': ' + (air.homes ? '+' + air.pct + '% income' : 'works ' + air.pct + '% faster') : '', cp > 0 ? 'Charm nearby: +' + Math.round(cp) + '% income' : '', catOf(d) === 'home' && hp ? 'Great Temple: +' + hp + '% income' : '', catOf(d) === 'work' && wp ? 'Drum Tower: works ' + wp + '% faster' : '', fp ? 'Lantern festival: +' + fp + '% income' : '', ev && ev.good && lv.out && lv.out[ev.good] ? ev.name + ': +' + ev.pct + '% ' + resName(ev.good, 2) : '', lv.charm && lv.radius && st !== 'building' ? api.reachWords(b.id) : ''].filter(Boolean).join('. ');
      show(bonus, more); if (more) txt(bonus, more);
      if (up) {
        upWhy = i.canUpgrade ? '' : i.why || 'This cannot be upgraded right now.';
        txt(upNote, upWhy); show(upNote, upWhy); off(up, !!upWhy); upCost.update(G);
      }
    } };
  }
  function updateCard() {
    const b = (G.buildings || []).find(x => x.id === selId);
    if (!b) { setPanel(null); return; }
    if (!C || C.id !== b.id || C.key !== b.type + b.lvl) C = buildCard(b);
    C.update(b);
  }

  /* ---------- dialogs ---------- */
  let dlg = null, dlgAt = 0, back = null;
  const queue = [];
  function openDlg(o) {
    if (!dlg) back = document.activeElement;
    dlg = o; dlgAt = Date.now();
    E.dlgBox.replaceChildren(...o.nodes);
    E.dlgBox.className = 'sm-dlg sm-dlg-' + o.kind;
    attr(E.dlgBox, 'aria-label', o.label);
    show(E.dlg, true);
    for (const e of [E.top, E.side, E.town, E.near, E.bottom, E.panels]) e.inert = true;
    E.dlgBox.scrollTop = 0;
    E.dlgBox.focus({ preventScroll: true });
    if (o.update && G) o.update();
  }
  function closeDlg() {
    if (!dlg) return;
    dlg = null; show(E.dlg, false);
    for (const e of [E.top, E.side, E.town, E.near, E.bottom, E.panels]) e.inert = false;
    if (back && back.isConnected && root.contains(back)) back.focus({ preventScroll: true });
    pump();
  }
  // Celebrations wait until nothing else is open and the player is not in the middle of placing something.
  let held = false;                     // true while the opening plays
  function hold(on) { held = !!on; if (!held) pump(); }
  function pump() { if (!dlg && !held && queue.length && mode.mode === 'normal') openDlg(queue.shift()()); }
  function later(make) { queue.push(make); pump(); }
  const early = () => Date.now() - dlgAt < 350;       // a tap meant for the town must not dismiss a new dialog
  const okBtn = t => btn('sm-red sm-main', () => { if (!early()) closeDlg(); }, t);
  const dlgHead = (t, k) => h('div', 'sm-head', h('h2', '', t + ' ', kanji(k)), closeBtn(closeDlg));

  function levelUp(level, reward, ids) {
    if (!root) return;
    later(() => {
      const u = (ids || []).filter(defOf), nodes = [
        h('div', 'sm-big', kanji('祝', 'sm-stamp'), h('h2', '', 'Level ' + level), h('p', '', 'More of the town remembers itself.'))];
      if (pairs(reward).length) nodes.push(h('p', 'sm-mid', 'You receive ', amounts(reward, '+')));
      if (u.length) {
        const ul = h('ul', 'sm-unl');
        for (const id of u) { const d = defOf(id); ul.append(h('li', '', bIcon(id, 48), h('span', '', h('b', '', d.name), h('span', 'sm-dim', gives(d, (d.levels || [{}])[0] || {}).join(', ') || d.desc || '')))); }
        nodes.push(h('h3', '', 'You can now build'), ul);
      }
      nodes.push(okBtn('Continue'));
      return { kind: 'level', label: 'Level ' + level + ' reached', nodes };
    });
  }
  function offline(s) {
    if (!root || !s) return;
    later(() => {
      const n = s.ready || 0;
      return { kind: 'offline', label: 'Welcome back', nodes: [
        h('div', 'sm-big', kanji('帰', 'sm-stamp'), h('h2', '', api.townName() ? 'Welcome back to ' + api.townName() : 'Welcome back'), h('p', '', 'You were away for ' + dur(s.seconds) + '.')),
        s.earned ? h('div', 'sm-got', h('b', '', 'Your homes earned'), amounts({ coins: s.earned }, '+'), h('span', 'sm-dim', 'Already in your purse.')) : null,
        n ? h('div', 'sm-got', h('b', '', 'Waiting on ' + n + (n === 1 ? ' roof' : ' roofs')), amounts(s.wait), h('span', 'sm-dim', 'Tap the bubbles to collect.')) : h('p', 'sm-mid', 'Nothing is waiting to be collected yet.'),
        h('p', 'sm-dim', awayWords()), okBtn('Back to town')].filter(Boolean) };
    });
  }
  const awayWords = () => { const o = D().OFFLINE; return 'With the game closed, homes keep earning for up to ' + o.hours + ' hours, at ' + (o.share === 0.25 ? 'a quarter' : o.share === 0.5 ? 'half' : Math.round(o.share * 100) + '%') + ' of their usual pace. Workshops and shops finish what they were making, then wait for you.'; };
  function festival(f) {
    if (!root) return;
    if (f.id) return later(() => ({ kind: 'fest', label: f.name, nodes: [
      h('div', 'sm-big', kanji(f.kanji, 'sm-stamp'), h('h2', '', f.name), h('p', '', f.text)),
      h('p', 'sm-mid', f.gives + ' for ' + dur(SUMI.Sim.festLast(G)) + '.'), okBtn(f.button)] }));
    later(() => ({ kind: 'fest', label: 'Lantern festival', nodes: [
      h('div', 'sm-big', kanji('祭', 'sm-stamp'), h('h2', '', 'Lantern festival'), h('p', '', 'Tonight every street hangs up its lanterns.')),
      h('p', 'sm-mid', 'Homes pay ' + f.homePct + '% more until the lights go out.'),
      okBtn('Light the lanterns')] }));
  }
  function updateFest() {
    const on = SUMI.Sim.festive(G), ev = SUMI.Sim.feast(G), air = SUMI.Sim.sky(G); show(E.fest, on || ev || air); cls(E.fest, 'sm-sky', !on && !ev && !!air);
    if (air && !on && !ev) { txt(E.festK, air.kanji); txt(E.festT, air.name + ': ' + air.gives + ' for ' + dur((G.sky.t1 - T) / 1000)); }
    if (on || ev) { txt(E.festK, ev ? ev.kanji : '祭'); txt(E.festT, (ev ? ev.name + ': ' + (ev.good ? '+' + ev.pct + '% ' + resName(ev.good, 2) : 'better fish bite') : 'Lantern festival: homes pay ' + D().FESTIVAL.homePct + '% more') + ' for ' + dur((G.fest.t1 - T) / 1000)); }
  }
  function visitor() {
    const v = root && G && SUMI.Sim.visitor(G);
    if (!v || (dlg && dlg.kind !== 'visit')) return;
    const p = v.person, what = fmt(v.n) + ' ' + resName(v.good, v.n), then = yes => () => { if (early()) return; closeDlg(); tell(api.answerVisit(yes)); }, shape = v.ok + ':' + v.yes;
    const hv = h('p', 'sm-dim'), row = v.ok ? [btn('sm-red', then(true), 'Give ' + what)] : v.yes ? [btn('sm-red', () => { if (!early()) closeDlg(); }, 'I’m working on it')] : [btn('sm-red', then(true), 'Yes, I’ll get it')];
    row.push(btn('sm-line', then(false), v.yes ? 'I can’t after all' : 'Not today'));
    openDlg({ kind: 'visit', label: p.name + ' asks for ' + what, nodes: [
      h('div', 'sm-head', walker(p.kind, 76), h('div', '', h('h2', '', p.name), h('div', 'sm-dim', p.role)), closeBtn(closeDlg)),
      h('p', 'sm-ask', '“' + v.says + '”'), h('p', '', 'Pays ', amounts(v.reward, '+')), hv, h('div', 'sm-row', ...row)],
      update() {
        const n = SUMI.Sim.visitor(G);
        if (!n || n.id !== v.id) { closeDlg(); return; }
        if (n.ok + ':' + n.yes !== shape) { visitor(); return; }
        const m = maker(v.good); txt(hv, 'You have ' + fmt(have(G, v.good)) + ' ' + resName(v.good, 2) + '.' + (v.ok ? '' : (m ? ' Make more at: ' + m + '.' : '') + (v.yes ? '' : ' If you say yes, they wait for as long as it takes.')));
      } });
  }
  function plot(p, inf) {
    if (!root || !inf || inf.owned) return;
    if (dlg && dlg.kind !== 'plot') return;
    let why = '';
    const c = costRow(inf.cost), wt = h('p', 'sm-warnline'), hv = h('p', 'sm-dim');
    const buy = btn('sm-red sm-main', () => {
      if (early()) return;
      if (why) toast(why); else { closeDlg(); tell(api.buyPlot(p)); }
    }, 'Buy this land');
    openDlg({ kind: 'plot', label: 'Buy land', nodes: [
      dlgHead('New land', '土地'),
      h('p', '', 'Clear the flood from this plot and build on ' + (D().PLOT || 6) + '×' + (D().PLOT || 6) + ' more tiles.'),
      SUMI.Sim.wet(0, Math.floor(p / (D().GRID / D().PLOT)) * D().PLOT) ? h('p', '', h('b', '', 'The river is part of this plot. '), 'The water becomes yours too: a dock or a harbour can stand on its bank, and a road can cross it as a bridge. Other buildings go on the dry tiles.') : null,
      h('p', 'sm-price', 'Price ', c.el), hv, wt, h('div', 'sm-row', buy, btn('sm-line', () => closeDlg(), 'Not now'))].filter(Boolean),
      update() {
        const i = (SUMI.Sim && SUMI.Sim.plotInfo && SUMI.Sim.plotInfo(G, p)) || inf;
        if (i.owned) { closeDlg(); return; }
        why = i.ok ? '' : i.adjacent === false ? 'Buy the land next to your town first.' :
          i.level && G.level < i.level ? 'Unlocks at level ' + i.level + '. You are level ' + G.level + '.' : lack(i.cost, G) || i.why || 'You cannot buy this yet.';
        c.update(G); txt(hv, 'You have ' + fmt(G.coins) + ' coins'); txt(wt, why); show(wt, why); off(buy, !!why);
      } });
  }

  /* erasing: a building always asks first, and the player stays in the erase tool either way */
  function askRemove(b) {
    if (!root || dlg) return; const d = defOf(b.type), back = Math.floor(((d.cost || {}).coins || 0) / 2);
    openDlg({ kind: 'sure', label: 'Remove ' + d.name, nodes: [
      h('div', 'sm-head', bIcon(b.type, 52), h('div', '', h('h2', '', 'Remove this ' + d.name + '?'), h('div', 'sm-dim', 'Level ' + b.lvl)), closeBtn(closeDlg)),
      h('p', '', d.gift ? 'It goes back in its box.' : back ? 'You get ' + fmt(back) + ' coins back.' : 'Nothing is refunded.'),
      h('div', 'sm-row', btn('sm-red', () => { if (early()) return; closeDlg(); tell(api.remove(b.id)); }, 'Yes, remove'), btn('sm-line', () => closeDlg(), 'Keep it'))] });
  }

  /* a few words to the maker. Nothing leaves the game until Send is pressed, and the dialog says what goes along */
  let draft = { kind: 'Bug', text: '', from: '' };
  function feedback() {
    const kinds = [['Bug', 'Something is broken'], ['Idea', 'I have an idea'], ['Other', 'Something else']], note = h('p', 'sm-dim'), box = h('textarea', 'sm-code sm-write'), from = h('input', 'sm-name');
    box.rows = 5; box.maxLength = 2000; box.value = draft.text; box.setAttribute('aria-label', 'Your message'); from.type = 'text'; from.maxLength = 100; from.value = draft.from; from.placeholder = 'Email or name, if you want a reply'; from.setAttribute('aria-label', 'Email or name, optional');
    const hint = () => { box.placeholder = draft.kind === 'Bug' ? 'What happened, and what were you doing just before?' : draft.kind === 'Idea' ? 'What would make the town better?' : 'Write anything you like.'; };
    const picks = kinds.map(k => { const b = btn('sm-line sm-pick', () => { draft.kind = k[0]; paint(); }, k[1]); return b; }), paint = () => { picks.forEach((b, i) => attr(b, 'aria-pressed', kinds[i][0] === draft.kind)); hint(); };
    box.addEventListener('input', () => { draft.text = box.value; }); from.addEventListener('input', () => { draft.from = from.value; }); paint();
    let busy = false;
    const send = btn('sm-red sm-main', () => {
      if (busy) return; if (draft.text.trim().length < 3) { txt(note, 'Write a few words first.'); box.focus(); return; }
      busy = true; off(send, true); txt(note, 'Sending…');
      api.sendNote(draft.kind, draft.text.trim(), draft.from.trim()).then(ok => {
        busy = false; off(send, false); if (!ok) { txt(note, 'It could not be sent. Check your connection and try again. Your words are still here.'); return; }
        draft = { kind: 'Bug', text: '', from: '' }; if (dlg && dlg.kind === 'note') closeDlg(); toast('Sent. Thank you for helping the town.');
      });
    }, 'Send');
    openDlg({ kind: 'note', label: 'Feedback', nodes: [dlgHead('Feedback', '便り'), h('div', 'sm-picks', ...picks), box, from,
      h('p', 'sm-dim', 'Sent with it: the game version, your level, your screen size and your browser’s name. Your town is not sent.'), note, send] });
  }

  /* patch notes. A small mark on the button until this version's notes have been opened */
  const SEEN = 'sumi-news';
  const unread = () => { try { return localStorage.getItem(SEEN) !== D().VERSION; } catch (e) { return false; } };
  function news() {
    try { localStorage.setItem(SEEN, D().VERSION); } catch (e) { /* storage blocked */ }
    openDlg({ kind: 'news', label: 'What’s new', nodes: [dlgHead('What’s new', '新着'),
      ...(D().NEWS || []).map(n => h('section', 'sm-news', h('h3', '', 'Version ' + n.v + ': ' + n.title), h('div', 'sm-dim', n.date), h('ul', '', ...n.items.map(t => h('li', '', t))))), okBtn('Close')] });
  }
  let muted = false;
  function menu() {
    if (SUMI.Audio && typeof SUMI.Audio.muted === 'boolean') muted = SUMI.Audio.muted;    // the choice outlives a reload
    const sw = (label, get, flip) => {
      const v = h('b'), paint = () => { txt(v, get() ? 'On' : 'Off'); attr(b, 'aria-pressed', get()); };
      const b = btn('sm-line sm-sw', () => { flip(); paint(); }, h('span', '', label), v);
      paint(); return b;
    };
    const again = btn('sm-line sm-danger', () => ask(true), 'Start over');
    const no = btn('sm-line', () => ask(false), 'Keep my town');
    const sure = h('div', 'sm-sure', h('p', '', 'Erase the whole town and begin again? This cannot be undone.'),
      h('div', 'sm-row', btn('sm-red', () => { closeDlg(); setPanel(null); api.resetGame(); }, 'Yes, erase it'), no));
    sure.hidden = true;
    function ask(on) { show(sure, on); show(again, !on); (on ? no : again).focus({ preventScroll: true }); if (on) sure.scrollIntoView({ block: 'nearest' }); }
    openDlg({ kind: 'menu', label: 'Menu', nodes: [
      dlgHead(api.townName() || 'Menu', '墨の町'),
      h('div', 'sm-stack',
        sw('Sound', () => !muted, () => { const r = api.toggleMute(); muted = typeof r === 'boolean' ? r : !muted; }),
        slider('Game sounds', 'sfx'), slider('Wind', 'amb'),
        sw('Show weather', () => api.weather(), () => api.weather(!api.weather())),
        btn('sm-line', help, 'How to play'),
        btn('sm-line' + (unread() ? ' sm-unread' : ''), news, 'What’s new', ...(unread() ? [h('b', '', 'New')] : [])),
        btn('sm-line', () => { closeDlg(); setPanel(null); api.toTitle(); }, 'Main menu'),
        btn('sm-line', () => { closeDlg(); setPanel(null); api.replayIntro(); }, 'Hear Genbei’s story again'),
        btn('sm-line', rename, api.townName() ? 'Rename village' : 'Name your village'),
        btn('sm-line', backup, 'Save backup'),
        btn('sm-line', feedback, 'Feedback or a bug'),
        support(), again, sure), h('p', 'sm-dim sm-mid', 'Version ' + D().VERSION)] });
  }
  function helpers() {
    const rows = (D().HELPERS || []).map(d => {
      const state = h('span', 'sm-dim'), b = btn('sm-line', () => { if (early()) return; (G.helpers[d.id] ? api.dismiss : api.hire)(d.id); paint(); }, '');
      const paint = () => {
        const on = !!G.helpers[d.id], locked = G.level < d.unlock;
        txt(state, locked ? 'Unlocks at level ' + d.unlock : !on ? d.desc : SUMI.Sim.working(G, d.id) ? 'At work. ' + d.desc : 'Waiting: no free resident.');
        txt(b, on ? 'Send home' : 'Assign'); cls(b, 'sm-red', !on && !locked); cls(b, 'sm-line', on || locked); off(b, locked);
      };
      return { paint, el: h('div', 'sm-helper', h('div', '', h('b', '', d.name), state), b) };
    });
    const free = h('p', 'sm-dim'), update = () => { const i = SUMI.Sim.info(G); const k = SUMI.Sim.helperSkill(G); txt(free, 'Free residents: ' + Math.max(0, i.pop - i.jobs) + '. Each helper needs one, and works while the game is open. They get quicker as your town levels up: at level ' + G.level + ' they reach ' + k.reach + (k.reach === 1 ? ' tile' : ' tiles') + ' around them.'); rows.forEach(r => r.paint()); };
    openDlg({ kind: 'helpers', label: 'Helpers', nodes: [dlgHead('Helpers', '手伝い'), free, ...rows.map(r => r.el), okBtn('Done')], update });
    update();
  }
  /* ---------- trips ---------- */
  const luck = r => r < 0.12 ? 'Trouble is rare' : r < 0.2 ? 'A little risky' : 'Risky: 1 in ' + Math.round(1 / r) + ' goes wrong';
  function trips() {
    const T0 = D().TRIPS; if (!T0) return;
    const rows = T0.places.map(p => {
      const note = h('span', 'sm-dim'), b = btn('sm-line', () => {
        if (early()) return; const i = SUMI.Sim.tripInfo(G, p.id);
        if (i.home) tripHome(p.id); else if (i.trip) toast(i.person.name + ' will be back in ' + dur(i.left / 1000) + '.'); else if (i.why) toast(i.why); else { tell(api.sendTrip(p.id)); update(); }
      }, '');
      const brings = pairs(p.gain).map(q => resName(q[0], 2)).join(', ') + (p.gift ? ', sometimes a ' + defOf(p.gift[0]).name : '');
      return { el: h('div', 'sm-trip', kanji(p.kanji, 'sm-stampy'), h('div', '', h('b', '', p.name), h('span', 'sm-dim', p.text), h('span', '', dur(p.sec) + '. Brings ' + brings + '.'), note), b), paint() {
        const i = SUMI.Sim.tripInfo(G, p.id), locked = G.level < p.unlock;
        txt(note, locked ? '' : i.home ? i.person.name + ' is waiting by the road.' : i.trip ? i.person.name + ' is on the way.' : luck(i.risk) + '.');
        txt(b, i.home ? 'Welcome back' : i.trip ? dur(i.left / 1000) : locked ? 'Level ' + p.unlock : 'Send');
        cls(b, 'sm-red', i.home || (!i.trip && !i.why)); cls(b, 'sm-line', !(i.home || (!i.trip && !i.why))); off(b, !i.home && (!!i.trip || !!i.why));
      } };
    });
    const free = h('p', 'sm-dim'), update = () => { const i = SUMI.Sim.info(G); txt(free, 'Free residents: ' + Math.max(0, i.pop - i.jobs) + '. Away now: ' + G.trips.length + ' of ' + SUMI.Sim.tripMax(G) + '. Everyone always comes home, even with the game closed.'); rows.forEach(r => r.paint()); };
    openDlg({ kind: 'trips', label: 'Trips', nodes: [dlgHead('Trips', '旅'), free, ...rows.map(r => r.el), okBtn('Done')], update });
    update();
  }
  function tripHome(id) {
    const i = SUMI.Sim.tripInfo(G, id); if (!i || !i.home) return;
    const r = api.claimTrip(id); if (!r.ok) { tell(r); return; }
    openDlg({ kind: 'trip', label: r.person.name + ' is back', nodes: [
      h('div', 'sm-head', walker(r.person.kind, 76), h('div', '', h('h2', '', r.person.name + ' is back'), h('div', 'sm-dim', 'from the ' + r.place.name)), closeBtn(closeDlg)),
      h('p', 'sm-ask', '“' + r.says + '”'), h('p', 'sm-mid', r.good ? 'Brought home ' : 'Trouble on the road. Brought home ', amounts(r.gain, '+')),
      r.gift ? h('p', 'sm-gift', bIcon(r.gift, 52), h('span', '', 'And a gift: a ', h('b', '', defOf(r.gift).name), '. Find it under Build, Decor.')) : null, okBtn('Thank you')].filter(Boolean) });
  }
  function updateTrips() {
    const on = !!D().TRIPS && G.level >= D().TRIPS.unlock, n = G.trips ? G.trips.filter(t => T >= t.t1).length : 0;
    show(E.bTrips, on); show(E.tbadge, n); if (n) txt(E.tbadge, n);
  }
  /* the village's name hangs under the top bar; tap it to change it */
  function updateTown() {
    const n = api.townName ? api.townName() : ''; show(E.town, !!n);
    if (n && E.townT.textContent !== n) { E.townT.textContent = n; attr(E.town, 'aria-label', 'Village of ' + n + '. Rename'); }
  }
  function rename() {
    const f = h('input', 'sm-name'); f.type = 'text'; f.maxLength = 20; f.value = api.townName(); f.placeholder = 'Name your village'; f.setAttribute('aria-label', 'Village name');
    const ok = () => { const n = api.setTownName(f.value); closeDlg(); if (n) toast('Your village is now ' + n + '.'); };
    f.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    openDlg({ kind: 'name', label: 'Village name', nodes: [dlgHead('Village name', '名前'), f, h('div', 'sm-row', btn('sm-red', ok, 'Keep this name'), btn('sm-line', closeDlg, 'Cancel'))] });
  }
  function settings() {
    openDlg({ kind: 'settings', label: 'Settings', nodes: [dlgHead('Settings', '設定'), slider('Game sounds', 'sfx'), slider('Wind', 'amb'), okBtn('Done')] });
  }
  function slider(label, key) {
    const r = h('input'); r.type = 'range'; r.min = 0; r.max = 100; r.step = 5;
    r.value = Math.round((api.volume ? api.volume(key) : 1) * 100);
    r.addEventListener('input', () => api.setVolume(key, r.value / 100));
    return h('label', 'sm-vol', h('span', '', label), r);
  }
  function backup() {
    const box = h('textarea', 'sm-code'), note = h('p', 'sm-dim');
    box.rows = 4; box.spellcheck = false; box.setAttribute('aria-label', 'Town code');
    openDlg({ kind: 'backup', label: 'Save backup', nodes: [
      dlgHead('Save backup', '控え'),
      h('p', '', 'Copy your town code and keep it in your notes. To bring a town back, paste its code here and load it.'),
      box,
      h('div', 'sm-row',
        btn('sm-red', () => { box.value = api.exportSave(); box.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } txt(note, ok ? 'Copied. Paste it somewhere safe.' : 'Select all of the code and copy it.'); }, 'Copy my town'),
        btn('sm-line', () => { if (!box.value.trim()) { txt(note, 'Paste a town code first.'); return; } const r = api.importSave(box.value); if (!r.ok) txt(note, r.why); }, 'Load this code')),
      note, okBtn('Close')] });
  }
  /* a plain link to the maker's page; nothing in the game depends on it */
  function support() {
    const a = h('a', 'sm-b sm-line sm-support', h('b', '', 'Support me'), h('span', 'sm-dim', 'Buy me a coffee. It changes nothing in the game.'));
    a.href = 'https://buymeacoffee.com/lunaequinx'; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
  }
  function help() {
    const li = (i, t, s) => h('li', '', icon(i), h('span', '', h('b', '', t), h('span', '', s)));
    openDlg({ kind: 'help', label: 'How to play', nodes: [
      dlgHead('How to play', '遊び方'),
      h('ul', 'sm-help',
        li('build', 'Build homes', 'Tap Build and pick a home. Homes bring residents. Most other buildings need a road beside them.'),
        li('coins', 'Collect coins', 'When a bubble floats above a roof, tap it. Neighbours of the same kind are gathered too.'),
        li('pop', 'Send helpers', 'Tap Helpers to give a free resident the collecting.'),
        li('rice', 'Make goods', 'Residents staff workshops. Tap one to start, wait, then tap to collect.'),
        li('cloth', 'Run shops', 'Shops turn goods into larger sums of coins.'),
        li('fish', 'Go fishing', 'Build a Fishing Dock, tap it and choose Go fishing. Cast, wait for the float to go under, then hook. Small fish grow in the Fish Pond.'),
        li('trip', 'Send a trip', 'From level 5, a free resident can visit another village and bring things home.'),
        li('quests', 'Help the townspeople', 'Quests give coins, ink and XP. XP raises your level and unlocks buildings.'),
        li('pop', 'Meet travellers', 'Someone with a “!” over their head wants to ask for something. Saying no costs nothing.'),
        li('land', 'Grow', 'Tap the misty land beside your town to buy it. Trees and lanterns add charm, so nearby homes earn more. The gold area shows how far each one reaches.'),
        li('tea', 'Watch the sky', 'Rain helps rice and tea, mist brings better fish, wind helps the woodyards, and in the snow homes pay more. Weather never harms the town.'),
        li('coins', 'Come back later', awayWords()),
        li('build', 'Move, turn, erase', 'Tap a building to move or turn it. Erase makes the town see-through, so you can reach roads behind roofs.'),
        li('ink', 'Spend ink with care', 'Ink finishes a timer at once. It is only ever earned by playing.')),
      okBtn('Got it')] });
  }

  /* ---------- modes ---------- */
  function setMode(m) {
    if (!root) return;
    const was = mode.mode; mode = m && m.mode ? m : { mode: 'normal' };
    const k = mode.mode, on = k !== 'normal', put = k === 'place' || k === 'move';
    if (was !== k) {
      const f = E.bottom.contains(document.activeElement) || E.panels.contains(document.activeElement);
      if (on) setPanel(null);
      show(E.nav, !on); show(E.modebar, on); cls(root, 'sm-moding', on);
      for (const q of ['place', 'move', 'road', 'erase']) cls(root, 'sm-m-' + q, q === k);      // each tool has its own colour, sign and name
      if (on) E.mI.replaceChildren(icon(k === 'place' ? 'build' : k));
      (put ? E.near : E.modebar).append(E.mRow); show(E.near, put);                             // the choices stand beside the building itself
      show(E.mYes, put);
      txt(E.mYes, k === 'move' ? 'Move here' : 'Build here');
      cls(E.mNo, 'sm-red', !put); cls(E.mNo, 'sm-line', put);
      if (f) (on ? E.mNo : E.bBuild).focus({ preventScroll: true });
    }
    if (on) {
      txt(E.mNo, put ? 'Cancel' : 'Done');
      const d = mode.type && defOf(mode.type), nm = d ? d.name : 'building', rk = (D().ROADS || []).find(r => r.id === mode.road), rc = rk ? rk.cost : D().ROAD_COST;
      txt(E.mT, k === 'place' ? 'Building: ' + nm : k === 'move' ? 'Moving: ' + nm : k === 'road' ? 'Painting roads' : 'Erasing');
      const bad = mode.valid === false;
      txt(E.mS, bad ? mode.why || 'It does not fit here.' : put ? mode.note || 'Good spot. Tap or drag on the town to change it.' :
        mode.why || (k === 'road' ? 'Slide across your land, then let go.' + (rc ? ' Each tile costs ' + rc + (rc === 1 ? ' coin.' : ' coins.') : '') : 'Tap or drag over roads. Tap the ground under a building to remove it.'));
      cls(E.mS, 'sm-warn', bad); off(E.mYes, bad); show(E.mRot, put && !!mode.turns);
    } else pump();
  }

  /* x, foot: the middle of the ghost's near edge on the screen; head: the top of its picture. Keeps the buttons in view */
  function anchor(x, foot, head, W, H) {
    if (!root || E.near.hidden) return;
    const w = E.near.offsetWidth, t = E.near.offsetHeight, top = E.top.offsetHeight + 12, low = H - E.bottom.offsetHeight - 16 - t;
    let y = foot + 12; if (y > low) y = head - t - 10; y = Math.max(top, Math.min(low, y)); x = Math.max(8, Math.min(W - w - 8, x - w / 2));
    css(E.near, 'transform', 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)');
  }

  /* ---------- build the overlay ---------- */
  function init(r, a) {
    root = r; api = a || {};
    root.classList.add('sumi-ui');
    root.replaceChildren();
    side.clear(); full.clear(); C = null; panel = null; selId = null; dlg = null; queue.length = 0; mode = { mode: 'normal' };

    buildTop();
    E.side = h('ul', 'sm-side'); E.side.setAttribute('aria-label', 'Quests');

    const nb = (ic, label, fn) => btn('sm-nav', fn, icon(ic), h('span', '', label));
    E.bBuild = nb('build', 'Build', e => { if (panel === 'build') setPanel(null); else { openBuild(); if (e.detail === 0) E.tabs[tab].focus(); } });
    E.bQuests = nb('quests', 'Quests', e => { if (panel === 'quests') setPanel(null); else { openQuests(); if (e.detail === 0) E.qpanel.focus(); } });
    E.badge = h('span', 'sm-badge'); E.badge.hidden = true; E.bQuests.append(E.badge);
    E.bTrips = nb('trip', 'Trips', trips); E.tbadge = h('span', 'sm-badge'); E.tbadge.hidden = true; E.bTrips.append(E.tbadge); E.bTrips.hidden = true;
    E.nav = h('div', 'sm-navs', E.bBuild, nb('erase', 'Erase', () => tell(api.startErase())), nb('pop', 'Helpers', helpers), E.bTrips, E.bQuests, nb('menu', 'Menu', menu));

    E.mT = h('b'); E.mS = h('span'); E.mS.setAttribute('aria-live', 'polite');
    E.mYes = btn('sm-red', () => { if (isOff(E.mYes)) toast(mode.why || 'It does not fit here.'); else tell(api.confirmPlace()); });
    E.mNo = btn('', () => api.cancelMode());
    E.mRot = btn('sm-line', () => api.rotateGhost(), 'Rotate'); E.mRot.hidden = true;
    E.mI = h('span', 'sm-mi'); E.mRow = h('div', 'sm-row', E.mNo, E.mRot, E.mYes); E.near = h('div', 'sm-near'); E.near.hidden = true;
    E.modebar = h('div', 'sm-modebar', h('div', 'sm-mhead', E.mI, h('div', 'sm-mtext', E.mT, E.mS)), E.mRow);
    E.modebar.hidden = true;
    E.bottom = h('div', 'sm-bottom', E.nav, E.modebar);

    E.tabs = {};
    const tabs = h('div', 'sm-tabs');
    for (const c of CATS) { const b = btn('sm-tab', () => { hot = null; setTab(c[0]); }, c[1]); E.tabs[c[0]] = b; tabs.append(b); }
    tabs.append(closeBtn(() => setPanel(null)));
    E.items = h('div', 'sm-items');
    E.items.addEventListener('wheel', e => { if (!e.deltaX && E.items.scrollWidth > E.items.clientWidth) { E.items.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    E.drawer = h('section', 'sm-panel sm-drawer', tabs, E.items); attr(E.drawer, 'aria-label', 'Build');

    E.qlist = h('ul', 'sm-qlist'); E.qnone = h('p', 'sm-dim sm-body'); E.visit = h('div', 'sm-q sm-visit'); E.visit.hidden = true; vKey = '';
    E.qpanel = h('section', 'sm-panel sm-qpanel', h('div', 'sm-head', h('h2', '', 'Quests ', kanji('頼み事')), closeBtn(() => setPanel(null))), E.visit, E.qlist, E.qnone);
    attr(E.qpanel, 'aria-label', 'Quests'); E.qpanel.tabIndex = -1;
    E.card = h('section', 'sm-panel sm-card');
    E.panels = h('div', 'sm-panels', E.drawer, E.qpanel, E.card);
    E.drawer.hidden = E.qpanel.hidden = E.card.hidden = true;

    E.dlgBox = h('div', 'sm-dlg'); E.dlgBox.tabIndex = -1;
    E.dlgBox.setAttribute('role', 'dialog'); E.dlgBox.setAttribute('aria-modal', 'true');
    E.dlg = h('div', 'sm-back', E.dlgBox); E.dlg.hidden = true;
    E.dlg.addEventListener('click', e => { if (e.target === E.dlg && !early()) closeDlg(); });

    E.festT = h('span'); E.festK = kanji('祭'); E.fest = h('div', 'sm-fest', E.festK, E.festT); E.fest.hidden = true;
    E.toast = h('div', 'sm-toast'); E.toast.setAttribute('role', 'status');
    E.townT = h('b'); E.town = h('button', 'sm-town', kanji('町'), E.townT); E.town.type = 'button'; E.town.hidden = true; E.town.addEventListener('click', () => rename());
    root.append(E.near, E.top, E.side, E.town, E.fest, E.bottom, E.panels, E.dlg, E.toast);
  }

  // Capture phase, so one Escape closes one thing and the game never sees it.
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !root) return;
    if (dlg) closeDlg();
    else if (panel) setPanel(null);
    else if (mode.mode !== 'normal') api.cancelMode();
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  function refresh() {
    updateTop(); updateQuests(); updateFest(); updateTown(); updateTrips();
    if (panel === 'build') for (const c of cards) c.update();
    else if (panel === 'card') updateCard();
    if (dlg && dlg.update) dlg.update();
  }
  function update(g, now) {
    if (!root || !g) return;
    G = g; if (now != null) T = now;
    refresh();
  }

  SUMI.UI = {
    news, busy: () => !!dlg || queue.length > 0 || root.classList.contains('sm-has-panel') || root.classList.contains('sm-at-water'),
    trips, tripHome, init, update, toast, select, levelUp, setMode, anchor, askRemove, feedback, offline, plot, visitor, festival, hold,
    // extras beyond the contract, all optional to use
    selected: () => selId, blocking: () => !!dlg, help: () => { if (root) help(); },
    settings: () => { if (root) settings(); }, backup: () => { if (root) backup(); }
  };
})();
