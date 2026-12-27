# Sumi no Machi: city-builder blueprint

An original ink-wash town builder. Genre: casual city builder (homes, jobs, timers,
quests, levels, land expansion). All names, characters, art, sound, quests and layouts
are our own. Never imitate the names, characters, art or level layouts of an existing game.

Fantasy: a flood washed the ink from a mountain town. You hold the brush. Paint it back,
one street at a time, and its people return.

No real-money purchases, ads, network calls, external assets, fonts or libraries.
Must run by double-clicking `index.html` (file://), so: classic `<script>` tags, NO ES modules, no fetch.
Must work with touch and mouse, from 360x640 to 1920x1080.

## Core loop
1. Paint roads and homes. Homes bring residents and pay coins on a timer; tap to collect.
2. Residents staff workshops. Tap to start a job, wait, tap to collect goods.
3. Shops turn goods into larger sums of coins (start, wait, collect).
4. Quests from townspeople and XP give levels, which unlock buildings.
5. Buy neighbouring land plots, upgrade buildings, add decorations (charm raises nearby home income).
Session one: the first reward within 20 seconds, level 2 within about 3 minutes, level 5 within about 25.

## Files and owners
| File | Owner | Global |
|---|---|---|
| `js/data.js` | economy designer | `SUMI.DATA` |
| `js/sim.js` | gameplay programmer | `SUMI.Sim` |
| `js/art.js` | technical artist | `SUMI.Art` |
| `js/ui.js`, `css/ui.css` | UI programmer | `SUMI.UI` |
| `js/audio.js`, `js/main.js`, `index.html` | integrator (lead) | `SUMI.Audio`, `SUMI.Main` |

Each file is an IIFE beginning `window.SUMI = window.SUMI || {};`. Edit only files you own.
`old`: the original single-file game is `index.html` right now; read it for the ink look.

## Coordinates
Grid 24x24 tiles, integer x,y. Building occupies x..x+w-1, y..y+h-1; (x,y) is its top (north) tile.
Tile (x,y) CENTRE in world px: `wx=(x-y)*32, wy=(x+y)*16`. Tile is a diamond 64 wide, 32 high.
Land is 16 plots of 6x6 tiles: plot index `p = floor(x/6) + 4*floor(y/6)`. Start owned: plots 5 and 9
(x 6..11, y 6..17).

## Building ids (fixed) `id: footprint, category`
homes: `hut` 1x1, `machiya` 2x2, `rowhouse` 2x2, `manor` 3x3
work: `paddy` 2x2, `woodyard` 2x2, `teafield` 2x2, `weaver` 2x2
shop: `noodle` 1x1, `teahouse` 2x2, `kimono` 2x2, `market` 3x3
deco: `pine` 1x1, `sakura` 1x1, `lantern` 1x1, `well` 1x1, `pond` 2x2, `garden` 2x2
landmark: `torii` 2x1, `shrine` 3x3, `pagoda` 3x3
path: `road` 1x1 (stored separately, not as a building)
Goods ids: `rice`, `wood`, `tea`, `cloth`.
Character ids: `keeper` (old lamp keeper), `carpenter`, `teamaster`, `child`, `monk`. Give them original names.

## SUMI.DATA
```
GRID:24, PLOT:6, ROAD_COST:<coins>,
START:{coins, ink, goods:{rice,wood,tea,cloth}, plots:[5,9], roads:[[x,y],...], buildings:[{type,x,y}]},
GOODS:{rice:{name,kanji,color}, ...},
BUILDINGS:{ id:{ name, kanji, cat, w, h, cost:{coins?,ink?,rice?,wood?,tea?,cloth?}, buildSec, unlock:<level>,
   xp:<on completion>, max:<count limit or null>, needsRoad:bool, desc,
   levels:[ { pop?, jobs?, out?:{coins|good:n}, in?:{good:n}, cycleSec?, cycleXp?, charm?, radius?,
              upCost?, upSec? } ] } },       // levels[0] = level 1. upCost/upSec = price to reach the NEXT level
LEVEL_XP:[0, ...],                         // LEVEL_XP[n-1] = total xp to be level n, at least 15 levels
LEVEL_REWARD:function(level)->{coins,ink},
plotCost:function(ownedCount)->{coins}, plotLevel:function(ownedCount)->minLevel,
SKIP_SEC_PER_INK:<seconds one ink drop skips>,
CHARACTERS:{id:{name, role, kanji}},
QUESTS:[ {id, who, title, text, done, need:{kind, target?, n}, reward:{coins?,ink?,xp?}, unlock:<level>, after:<questId|null>} ]
```
`ink` is a scarce currency EARNED only from levels, quests and landmarks. Never sold.
Quest kinds: `build`(target id, count existing finished), `collect`(target good or 'coins', amount gained since quest became active),
`road`(tiles existing), `pop`(total), `level`, `plots`(owned), `upgrade`(target id or null, upgrades done since active), `charm`(total).

Homes: automatic cycle, no `in`, out is coins, stops when ready until collected. Work/shop: manual start each cycle.
Jobs: work/shop use `jobs` residents while they exist and are finished; if total jobs > pop, the newest ones are unstaffed and cannot start.

## SUMI.Sim (pure logic: no DOM, no Date.now; every time is `now` in ms, passed in)
```
Sim.create(saveObjOrNull, now) -> g      Sim.serialize(g) -> plain JSON object (v:2)
g: { coins, ink, goods, xp, level, plots:[], roads:Set-like {"x,y":1}, buildings:[b], quests:{active:[{id,base}],done:[]}, stats }
b: { id, type, x, y, lvl, state:'building'|'upgrading'|'idle'|'busy'|'ready', t0, t1, flip? }   // t0..t1 = current timer
Sim.tick(g, now)                          // completes timers, activates quests; correct after long absences
Sim.canPlace(g,type,x,y,ignoreId?) -> {ok, why}       Sim.place(g,type,x,y,now) -> {ok, why, b}
Sim.setRoad(g,x,y) / Sim.clearRoad(g,x,y) -> {ok,why}
Sim.act(g,id,now) -> {ok, why, kind:'collect'|'start', gain?}   // the tap action
Sim.move(g,id,x,y) Sim.remove(g,id) (refund half the coins) Sim.upgrade(g,id,now) Sim.skip(g,id,now) (ink)
Sim.skipCost(b,now) Sim.buyPlot(g,p) Sim.plotInfo(g,p) -> {owned, adjacent, cost, level, ok, why}
Sim.claimQuest(g,questId,now) -> {ok,reward}
Sim.info(g) -> {pop, jobs, charm, xpInto, xpNeed}      Sim.buildingInfo(g,b,now) -> {def, lv, staffed, onRoad, charmPct, outNow, left, pct, canUpgrade, why}
Sim.questInfo(g,qid) -> {have, need, ok}
Sim.at(g,x,y) -> b|null                   Sim.drain(g) -> events since last call
```
events: `{type:'done'|'ready'|'level'|'quest'|'collect'|'unlock', ...}` (`level` has level and reward; `collect` has b and gain).
`why` is a short player-facing sentence. Every failure leaves state unchanged. Loading must tolerate corrupt or partial saves.

## SUMI.Art (draws into a given 2D context; no DOM besides offscreen canvases)
```
Art.PAL                                        // colours
Art.paper(ctx,w,h)                             // screen-space backdrop with mountains
Art.drawTile(ctx,wx,wy,kind,seed,mask)         // kind 'land'|'locked'|'road'; mask bits N=1(y-1) E=2(x+1) S=4(y+1) W=8(x-1)
Art.sprite(type,lvl,scale) -> {canvas, ax, ay, w, h}   // cached. (ax,ay) in WORLD px is the offset from the sprite's
                                               // top-left to the centre of the building's NORTH tile (x,y); w,h world px
Art.site(w,h,scale) -> same shape              // scaffolding shown while building
Art.drawPerson(ctx,wx,wy,phase,kind,dir)       // small walking figure, kinds 0..4
Art.drawBubble(ctx,wx,wy,kind,t)               // kind 'coins'|goodId|'idle'|'nowork'|'noroad' ; bobbing bubble above a building
Art.glow(ctx,wx,wy,r,a)                        // warm window/lantern light at night
Art.icon(type,size) -> canvas                  Art.portrait(charId,size) -> canvas
Art.LIGHTS:{type:[[dx,dy]...]}                 // light positions in world px from the north tile centre
```
Readability is the top art requirement. Every building needs an opaque paper-coloured body beneath its ink so that
whatever is behind it is hidden, must stay inside its footprint apart from height, and must be recognisable at 50% zoom
by silhouette plus ONE muted accent colour. Keep the brush character (tapered strokes, dry bristles). Levels 1-3 look visibly different.

## SUMI.UI (DOM overlay)
```
UI.init(root, api)   UI.update(g, now)   // called about 5 times a second, must be cheap and must not rebuild open panels needlessly
UI.toast(text)       UI.select(b|null)   // opens or closes the building card
UI.levelUp(level, reward, unlockedIds)   UI.setMode({mode:'normal'|'place'|'road'|'erase'|'move', type?, valid?, why?})
UI.offline(summary)  // {seconds, ready}
UI.plot(p, info)     // land purchase dialog
api: { act(id), upgrade(id), skip(id), remove(id), startMove(id), startPlace(type), startRoad(), startErase(),
       confirmPlace(), cancelMode(), claimQuest(id), buyPlot(p), toggleMute()->bool, sendNote(kind,text,contact)->Promise<bool>, resetGame(), focusQuest(id), now(), game() }
```
Layout: top bar (level + XP ring, coins, ink, residents/jobs, goods), quest scrolls at the left, bottom bar (Build, Road, Erase, Quests, Menu),
build drawer with category tabs, building card, confirm/cancel buttons while placing. Touch targets at least 44px. Escape closes things.
The overlay root has pointer-events:none; only controls take input.

## Ink edition
This folder is a separate version of the game with its own save (`sumi-no-machi-ink-v1`). `js/ink.js` loads after `js/art.js` and replaces `Art.sprite` (4th argument: variant), `site`, `icon` for buildings and `drawPerson`. It adds `Art.ready` (promise), `Art.ground(canvas, box, scale, game)` and `Art.lamps(type, lvl)`. Pictures live in `js/ink-sprites.js` as data URIs, because image files opened from disk would block pixel reads. Repaint with `python tools/bake.py [names]`.

### Added after the first ink version
- **Buildings**: `bathhouse` 2x2 (level 13), `brewery` 3x3 (14), `theatre` 3x3 (16) in shop; `castle` 3x3 (18) in landmark. 46 quests, up to level 20.
- **Quest rule**: a late quest must still be possible when everything is built and fully upgraded. `upgrade` counts from the moment the quest is given, so use it only early in the game.
- **Travellers** (`DATA.VISITS`, level 3): `Sim.visitor(g)` -> `{id, person, good, n, have, ok, yes, reward, says}` or null; `Sim.answer(g, yes, now)` -> kind `no`, `promise` or `give`. After a promise they wait for as long as it takes. Event `visit` with state `come`, `left` or `thanks`. `js/main.js` walks them in along the road; `UI.visitor()` is the talk.
- **Lantern festival** (`DATA.FESTIVAL`, level 5): `Sim.festive(g)`; homes pay `homePct` more. Event `festival` with state `start` or `end`. `UI.festival(cfg)` announces it, `Art.garland`, `Art.garlandGlow` and `Art.skyLanterns` draw it.
- `Sim.nextQuestLevel(g)`: level at which the next quest opens, 0 when none are left.
- **Opening** (`js/intro.js`, `SUMI.Intro`): `init(root)`, `story(done(skipped))`, `guide(n, api)`, `update(g)`. `main.js` keeps the step in the save as `tour`: 0 opening, 1 to 4 errands, 9 finished. A save without `tour` is an older town and counts as 9. `UI.hold(true)` keeps other dialogs waiting. While it plays the root has `sm-telling`; during errands `sm-errand-1` to `sm-errand-4` mark what to tap.
- **Genbei pictures**: `js/genbei.js` (`GENBEI_PICS.greet`, `point`, `smile`). Repaint with `python tools/genbei/bake.py`.
- **Support me**: a plain link in the Menu. Nothing in the game may depend on it.
- **Link picture**: `link-picture.jpg`. The picture tags in `index.html` are inside a comment until the web address is known.

### Added after the first release
- **Roads** (`DATA.ROADS`): tiles store 1 dirt, 2 stone, 3 wood. `Sim.setRoad(g,x,y,kind)`; painting another kind swaps and charges. Roads live in the Build drawer.
- **Helpers** (`DATA.HELPERS`): `Sim.hire/dismiss/working/helperJob`, saved as `g.helpers`. Each needs a free resident; workshops are staffed first. `main.js` walks them and calls `Sim.act`. Only while the game is open.
- **Turning**: `Sim.turn(g,id)` toggles `b.flip`; pictures `type.level.r` (model x and y swapped). Square footprints only.
- **Village name**: `town` in the save wrapper. **Backup**: `api.exportSave()` / `importSave(code)`.
- **Lessons**: errands 1 to 8, `tour` 9 = finished.
- **Sound**: two sliders, `sumi-vol-sfx` and `sumi-vol-amb`.
- One tap on a ready building also collects the same kind close by.- **Title screen** (`js/title.js`, `SUMI.Title.show(root, o)`): shown on every load. `main.js` draws the night town behind it; `api.toTitle()` returns to it.

### Added: bigger map, fishing, trips
These replace the older numbers above.
- Grid is 36x36, 36 plots, start plots 7 and 13. A save without `grid` is from the 24x24 map; `load` renumbers its plots.
- Goods also have `fish` and `fry` (small live fish, not shown in the top bar).
- Building fields: `gate` (3x1, its middle tile stays open for a road), `auto` (works by itself, never needs a start), `helper` (which helper serves it when that is not its `cat`), `gift` (cannot be bought, uses `g.gifts[type]`; removing it returns the gift), `fishing` (opens the fishing screen).
- `DATA.FISHING` (grades, rods, fish) and `DATA.TRIPS` (places, people, parties).
- `Sim.cast(g, night)`, `land(g, keep, now)`, `letGo`, `buyRod`, `sellFish`; state in `g.fishing {rod, book, pages}` and `g.line` (not saved). `js/fishing.js` (`SUMI.Fishing`) owns the waiting, hooking and drawing.
- `Sim.sendTrip(g, id, now)`, `claimTrip`, `tripInfo`; state in `g.trips`. The outcome is decided on leaving, so reloading does not change it. A person away counts as busy. Event `trip` fires once when they are home.
- Quest kinds `catch` (fish caught), `book` (kinds found), `trip` (trips brought home).
- `DATA.RIVER {y, h}`: rows 24 to 27 are water, all of it outside the old 24x24 map. `Sim.wet(x, y)`. Nothing is built there except `shore` buildings (dock, harbour: always at row 24, land beside them must be owned, never turned) and roads, which are drawn as bridges. On load, anything else standing in the river is paid back and a dock saved on land is moved to the bank.
- `Sim.reach(g, buildingOrGhost)` lists the homes a decoration helps with the percent it really adds, or the decorations that help a home. A home never gets more than 50%.
- A road over all four river rows becomes an arched bridge (`Art.arches`, `Art.archAt`, `Art.drawBridge`), drawn with the buildings so the boat passes under and people walk over. A road only part of the way is a low jetty and turns the boat back.
- The story before a new town is `js/film.js` (`SUMI.Film.open(host, look, done)`), drawn live with WebGL, about 33 seconds. It starts from Begin (and from Menu, Hear Genbei's story again), ends by itself or with Skip/Escape, and ends on the huts in `DATA.START`, lined up with the opening camera: if START changes, check `SHIFT` and `town()` in film.js. Without WebGL, or with reduced motion, Genbei tells the longer `STORY` in `js/intro.js` instead. After it comes `Intro.story`; its last button spreads the colour by itself, then the lessons, which are unchanged.

## Dev mode (js/dev.js)

- For testing only. `index.html` writes its two script tags (`js/dev-town.js`, `js/dev.js`) only when the address has `?dev`, so players never download it.
- It is loaded before `js/main.js` and gives it another save key (`SUMI.Dev.saveKey`: `sumi-no-machi-dev-1`, `-2`, `-3`, `-preview`). The real key `sumi-no-machi-ink-v1` is only ever read, for "Bring a copy of my real town".
- The game must behave the same without it: every hook in `js/main.js` starts with `Dev &&` or `Dev ?`. The film has `pause` and `jump` for it.
- Speed and skipped hours change `Date.now` inside dev mode only. Prices are changed in `SUMI.DATA` from a clean copy (`applyData`).
- The robot player (`play`) uses the real rules on a town kept in memory. Always playing: level 30 after about 20 hours. Looking every 10 minutes: about 125 hours.

## Version 1.1 (after Fay's first round)

- **Turning.** `b.flip` is 0 to 3: front left, front right, then the same two seen from behind. Gates only use 0 and 1. Old saves (`1` or `true`) still load. Back views live in `js/ink-backs.js`, which `Art.wantBacks()` fetches when somebody places, moves or turns a building; until a picture is open the front view stands in. `python tools/bake.py backs` repaints them.
- **Drawing order.** Each arched bridge is one item (`arch: true`) in main.js `stack`, next to the buildings; `order` holds only buildings. Whoever walks on a bridge is painted between its deck and its near rail. `b.span` already means something else (a three-tile gate).
- **Roads.** Every arm reaches the edge of its tile and has the same width. Corners and crossings are a middle piece plus short arms (`shape()` in ink.js, used by roads and jetties). An arched bridge must never rise faster than 16 px a tile, or its far end hides behind itself; next to a low path on the water it is drawn low (`Art.arches`) so the two meet.
- **Away.** `Sim.earnAway(g, ms)` pays homes for later rounds: at most `DATA.OFFLINE.hours`, at `DATA.OFFLINE.share` of their pace, coins only. Called once after loading and when a hidden page comes back.
- **Events.** `g.fest.kind` names one of `DATA.EVENTS`; without it the festival is the lanterns. `Sim.feast(g)` gives the event, `Sim.festive(g)` is true only for the lanterns. They take turns.
- **Modes.** Placing ends after one building (the owner's choice); roads and erasing stay on until Done. A road is planned while the finger slides (`planRoad`: straight, then one corner, stops at the first obstacle or when the coins run out) and built on release (`buildPlan`). The eraser fills in the tiles between two pointer events and saves once at the end. Erasing makes the town see-through and asks before a building goes. Buttons for placing sit in `.sm-near`, moved by `UI.anchor`.
- **Top bar.** Under 1000 px wide the goods fold into a list. `--under` is the measured bottom of the bar; hang things from it.
- **Feedback.** `api.sendNote` posts to Formspree. It is the only thing the game sends anywhere, only when Send is pressed, and the dialog lists what goes along. Tests must replace `fetch`.
- `DATA.VERSION` goes up with every release. The ASCII view is gone.

## Version 1.2 (weather, building work, patch notes)

- **Weather.** `DATA.WEATHER`; state `g.sky {kind, t0, t1}`, `g.skyAt`, `g.skies`, `g.lastSky`. `Sim.sky(g)` gives the one overhead or null. It must never harm the town: no storms, no floods, nothing broken. Never during a festival or an event, never the moment somebody comes back. The first is always rain. `hurry()` moves the timers of the workshops it suits; snow adds to what homes pay; mist gives a second roll for fish.
- `js/weather.js` only draws: `ground` under the buildings, `cap` (snow) per building, `river` and `air` above. Menu, Show weather hides the pictures and sound; the bonus stays. Key `sumi-weather`. With reduced motion only the colours change.
- **Genbei's words** at the first rain (`Intro.rain`), once per town (`g.told`), only after the lessons and with no dialog open.
- **Building work** (`js/works.js`): three parts for a new house: ground and stones (to 0.18), the timber frame `Art.site` (to 0.52), then the finished picture from below behind poles. Fields and gardens have no frame. An upgrade puts up poles, then closes over the old picture. One to three workers by size. It follows `b.t0`/`b.t1`; nothing is saved.
- **Patch notes** are `DATA.NEWS`; `DATA.VERSION` is its first entry. Key `sumi-news` remembers the last version read.

## Version 1.3 (ten new places)

- Kiln 15, plum 17, lampmaker 19, samurai 20, zen 21, watermill 23, drum 24, onsen 26, moon 27, villa 29. No unlock between 1 and 30 is empty now.
- **Their pictures are in two more files**, `js/ink-more.js` and `js/ink-more-backs.js`, so the game does not open slower. `have(name)` in `js/ink.js` fetches the file the first time one is shown; until then the timber frame stands in, and a menu icon paints itself when its picture comes (`done`). A new late place must be added to `LATE` in `js/ink.js` and in `tools/bake.py`.
- **The wheel** of the watermill is painted in six steps of 10 degrees (`watermill.1.w1` to `.w5`, wheel only). `Art.wheel` lays one over the still picture.
- **Smoke and steam**: `VENTS` and `Art.fumes` in `js/ink.js`. Smoke only while the place works. Off with reduced motion.
- A decoration has no timber frame while it is built (`soft`).

## Version 1.4 (levels 31 to 35)

- Lion-dog 31, smith 32, cedar 33, bell 34, Great Temple 35 (4x4, three levels, the biggest charm in the game). Requests `g_smith`, `g_charm`, `g_bell`, `g_temple` follow `e_last`.
- **Powers** (`power` on a building, `Sim.power(g, kind)`): Drum Tower `work: 10`, Temple Bell `fest: 60` seconds, Great Temple `homes: 10`, added after `CHARM_CAP`. They work once the place is finished and beside a road. An upgrade does not make them stronger or stop them.
- A town that was already at level 30 keeps its extra experience, so it may rise a level or more the first time it is opened.
