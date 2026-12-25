/* Sumi no Machi: the opening. Genbei Tomori tells the story over a pale town, then stays for three small errands.
   js/main.js decides when it runs and paints the town; this file only owns the words, the pictures and the pointers. */
window.SUMI = window.SUMI || {};
(function () {
  'use strict';
  const PICS = window.GENBEI_PICS || {};
  const STORY = [
    ['greet', 'Ah, you came. And you brought a brush.'],
    ['point', 'The flood washed the ink out of our town. The houses, the roads, even the people.'],
    ['smile', 'Paint it back with me. We’ll start small.']
  ];
  const ERRANDS = {
    1: ['point', 'Homes save up coins for the town. Tap the bubble over that roof.'],
    2: ['point', 'That will do nicely. A family is waiting at the bridge. Tap Build and paint them a hut.'],
    3: ['point', 'A fine roof. Once the paint is dry, someone will want to thank you. Tap Claim when it turns red.'],
    4: ['smile', 'That is the whole trick. The rest is yours to paint. I’ll be by my lamp.']
  };
  let root = null, E = null, step = 0, api = null;

  function el(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }
  function button(cls, text, fn) { const b = el('button', 'sm-b ' + cls, text); b.type = 'button'; b.addEventListener('click', e => { e.stopPropagation(); fn(); }); return b; }
  /* every pose sits in the same place, so changing pose is only a cross-fade */
  function figure() {
    const f = el('div', 'sm-genbei'), img = {}; f.setAttribute('aria-hidden', 'true');
    for (const k in PICS) { const i = new Image(); i.src = PICS[k]; i.alt = ''; i.draggable = false; img[k] = i; f.append(i); }
    f.append(el('span', 'sm-flame'));
    return { el: f, pose(p) { for (const k in img) img[k].classList.toggle('sm-on', k === p); } };
  }
  function name() { const c = (SUMI.DATA.CHARACTERS || {}).keeper || {}; return el('div', 'sm-who', el('b', '', c.name || ''), ' ', el('span', 'sm-dim', c.role || '')); }

  function story(a, done) {
    if (!root) return;
    drop();
    const lines = a.townName() ? STORY : STORY.concat([['smile', 'Every town needs a name. What shall we call ours?']]);
    const fig = figure(), say = el('p', 'sm-words'), dots = el('span', 'sm-dots'), born = Date.now(); let i = 0, over = false, turned = 0;
    for (const s of lines) dots.append(el('i'));
    const field = el('input', 'sm-name'); field.type = 'text'; field.maxLength = 20; field.placeholder = 'Name your village'; field.setAttribute('aria-label', 'Village name'); field.autocomplete = 'off';
    const naming = () => lines !== STORY && i === lines.length - 1;
    field.addEventListener('click', e => e.stopPropagation());
    field.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); turn(); } });
    say.setAttribute('aria-live', 'polite');
    const next = button('sm-red', 'Next', () => turn()), box = el('div', 'sm-talk', name(), say, field, el('div', 'sm-talkfoot', dots, next));
    const all = el('div', 'sm-story', fig.el, box, button('sm-line sm-skipall', 'Skip', () => end(true)));
    all.setAttribute('role', 'dialog'); all.setAttribute('aria-modal', 'true'); all.setAttribute('aria-label', 'Genbei tells the story');
    function show() { fig.pose(lines[i][0]); say.textContent = '“' + lines[i][1] + '”'; field.hidden = !naming(); next.textContent = i === lines.length - 1 ? 'Pick up the brush' : 'Next'; [...dots.children].forEach((d, k) => d.classList.toggle('sm-on', k <= i)); say.classList.remove('sm-in'); void say.offsetWidth; say.classList.add('sm-in'); }
    function turn() { if (over || Date.now() - turned < 250) return; turned = Date.now(); if (naming()) a.setTownName(field.value);
      if (++i >= lines.length) end(false); else show(); }
    function end(skipped) { if (over) return; over = true; all.classList.add('sm-gone'); root.classList.remove('sm-telling'); E = null; setTimeout(() => all.remove(), 650); done(skipped); }
    all.addEventListener('click', () => { if (Date.now() - born > 400 && !naming()) turn(); });
    all.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(true); }
      else if (e.target === all && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); turn(); }
    });
    all.tabIndex = -1;
    root.classList.add('sm-telling'); root.append(all); E = all; show(); all.focus({ preventScroll: true });
  }

  function drop() { if (E) E.remove(); E = null; step = 0; if (root) root.classList.remove('sm-errand-1', 'sm-errand-2', 'sm-errand-3', 'sm-errand-4'); }
  function finish() { drop(); if (api) api.tourAt(9); }
  let F = null, words = null, foot = null;
  function guide(n, a) {
    if (!root) return;
    drop(); api = a;
    F = figure(); words = el('p', 'sm-words'); words.setAttribute('aria-live', 'polite'); foot = el('div', 'sm-talkfoot');
    E = el('div', 'sm-guide', F.el, el('div', 'sm-talk', name(), words, foot)); root.append(E); go(n);
  }
  function go(n) {
    root.classList.remove('sm-errand-' + step); step = n; root.classList.add('sm-errand-' + n);
    F.pose(ERRANDS[n][0]); words.textContent = '“' + ERRANDS[n][1] + '”';
    foot.replaceChildren(n < 4 ? button('sm-line', 'Skip', finish) : button('sm-red', 'Thank you', finish));
    api.tourAt(n);
  }
  /* called about five times a second: moves on as soon as the errand is done, however the player did it */
  function update(g) {
    if (!step || !E) return;
    const done = { 1: () => g.stats.collected.coins > 0, 2: () => g.buildings.filter(b => b.type === 'hut').length > 2, 3: () => g.quests.done.length > 0 };
    let n = step; while (n < 4 && done[n]()) n++;
    if (n !== step) go(n);
  }

  SUMI.Intro = { init(r) { root = r; }, story, guide, update, get step() { return step; }, get open() { return !!E; } };
})();
