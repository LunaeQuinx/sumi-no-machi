/* Sumi no Machi: economy, buildings, characters and quests (SUMI.DATA).
 *
 * Balance rules to keep when editing:
 *  - Huts cost coins only, need no road and pay on a free timer, so coins can always be earned back.
 *  - A cost never uses a good whose workshop unlocks later than the building (or upgrade) asking for it.
 *  - One workshop feeds about one shop of the same level. Jobs stay the same when a building is upgraded,
 *    so an upgrade never leaves another building without workers.
 *  - charm is a percentage: a decoration gives +charm% coins to each home within radius tiles.
 *  - Homes and landmarks run on their own. Workshops and shops are started by hand.
 */
(function () {
  'use strict';
  window.SUMI = window.SUMI || {};

  var ROAD_COST = 3;

  var START = {
    coins: 150,
    ink: 5,
    goods: { rice: 0, wood: 0, tea: 0, cloth: 0 },
    plots: [5, 9],
    roads: [[8, 9], [8, 10], [8, 11], [8, 12], [8, 13]],
    buildings: [
      { type: 'hut', x: 7, y: 10, state: 'ready' },   // so the very first tap already pays
      { type: 'hut', x: 9, y: 11 }
    ]
  };

  var GOODS = {
    rice:  { name: 'Rice',  kanji: '米', color: '#b89a4a' },
    wood:  { name: 'Wood',  kanji: '木', color: '#8a6242' },
    tea:   { name: 'Tea',   kanji: '茶', color: '#6f8a56' },
    cloth: { name: 'Cloth', kanji: '布', color: '#5a6f96' }
  };

  var BUILDINGS = {
    /* ---------- homes: free timer, pay coins ---------- */
    hut: {
      name: 'Hut', kanji: '小屋', cat: 'home', w: 1, h: 1,
      cost: { coins: 40 }, buildSec: 8, unlock: 1, xp: 5, max: 8, needsRoad: false,
      desc: 'A small home. It can stand anywhere, even without a road.',
      levels: [
        { pop: 2, out: { coins: 6 },  cycleSec: 15, cycleXp: 1, upCost: { coins: 80 }, upSec: 15 },
        { pop: 3, out: { coins: 14 }, cycleSec: 25, cycleXp: 1, upCost: { coins: 220, wood: 4 }, upSec: 40 },
        { pop: 4, out: { coins: 28 }, cycleSec: 40, cycleXp: 2 }
      ]
    },
    machiya: {
      name: 'Townhouse', kanji: '町家', cat: 'home', w: 2, h: 2,
      cost: { coins: 160 }, buildSec: 25, unlock: 3, xp: 12, max: 8, needsRoad: true,
      desc: 'A wooden home for a whole family. Needs a road beside it.',
      levels: [
        { pop: 9,  out: { coins: 30 },  cycleSec: 45,  cycleXp: 2, upCost: { coins: 300, wood: 6 }, upSec: 60 },
        { pop: 12, out: { coins: 60 },  cycleSec: 75,  cycleXp: 3, upCost: { coins: 800, wood: 14 }, upSec: 150 },
        { pop: 16, out: { coins: 110 }, cycleSec: 120, cycleXp: 5 }
      ]
    },
    rowhouse: {
      name: 'Row House', kanji: '長屋', cat: 'home', w: 2, h: 2,
      cost: { coins: 800, wood: 10 }, buildSec: 90, unlock: 7, xp: 35, max: 8, needsRoad: true,
      desc: 'Many families under one long roof. Good for busy streets.',
      levels: [
        { pop: 18, out: { coins: 100 }, cycleSec: 120, cycleXp: 5, upCost: { coins: 2000, wood: 16 }, upSec: 180 },
        { pop: 24, out: { coins: 190 }, cycleSec: 200, cycleXp: 8, upCost: { coins: 5500, wood: 30, cloth: 5 }, upSec: 360 },
        { pop: 32, out: { coins: 340 }, cycleSec: 300, cycleXp: 12 }
      ]
    },
    manor: {
      name: 'Manor', kanji: '屋敷', cat: 'home', w: 3, h: 3,
      cost: { coins: 5000, wood: 30, cloth: 8 }, buildSec: 300, unlock: 10, xp: 110, max: 4, needsRoad: true,
      desc: 'A grand house with its own courtyard. It pays well.',
      levels: [
        { pop: 40, out: { coins: 420 },  cycleSec: 360, cycleXp: 14, upCost: { coins: 13000, wood: 45, cloth: 14 }, upSec: 600 },
        { pop: 52, out: { coins: 760 },  cycleSec: 540, cycleXp: 22, upCost: { coins: 30000, wood: 80, cloth: 28 }, upSec: 1200 },
        { pop: 70, out: { coins: 1300 }, cycleSec: 780, cycleXp: 34 }
      ]
    },

    /* ---------- workshops: started by hand, make goods ---------- */
    paddy: {
      name: 'Rice Paddy', kanji: '田', cat: 'work', w: 2, h: 2,
      cost: { coins: 60 }, buildSec: 12, unlock: 1, xp: 8, max: 5, needsRoad: true,
      desc: 'Grows rice. Tap to plant, then tap again to harvest.',
      levels: [
        { jobs: 2, out: { rice: 3 }, cycleSec: 20, cycleXp: 1, upCost: { coins: 140 }, upSec: 25 },
        { jobs: 2, out: { rice: 6 }, cycleSec: 35, cycleXp: 2, upCost: { coins: 420, wood: 8 }, upSec: 75 },
        { jobs: 2, out: { rice: 10 }, cycleSec: 50, cycleXp: 3 }
      ]
    },
    woodyard: {
      name: 'Woodyard', kanji: '木場', cat: 'work', w: 2, h: 2,
      cost: { coins: 260 }, buildSec: 35, unlock: 4, xp: 18, max: 4, needsRoad: true,
      desc: 'Cuts mountain cedar into beams for building and upgrades.',
      levels: [
        { jobs: 4, out: { wood: 4 }, cycleSec: 45, cycleXp: 2, upCost: { coins: 420, wood: 6 }, upSec: 75 },
        { jobs: 4, out: { wood: 7 }, cycleSec: 70, cycleXp: 3, upCost: { coins: 1100, wood: 16 }, upSec: 180 },
        { jobs: 4, out: { wood: 12 }, cycleSec: 100, cycleXp: 5 }
      ]
    },
    teafield: {
      name: 'Tea Field', kanji: '茶畑', cat: 'work', w: 2, h: 2,
      cost: { coins: 420, wood: 6 }, buildSec: 50, unlock: 5, xp: 26, max: 4, needsRoad: true,
      desc: 'Rows of tea on a gentle slope. Supplies the teahouse.',
      levels: [
        { jobs: 6, out: { tea: 4 }, cycleSec: 80, cycleXp: 3, upCost: { coins: 700, wood: 10 }, upSec: 120 },
        { jobs: 6, out: { tea: 7 }, cycleSec: 120, cycleXp: 5, upCost: { coins: 1700, wood: 22 }, upSec: 270 },
        { jobs: 6, out: { tea: 11 }, cycleSec: 170, cycleXp: 8 }
      ]
    },
    weaver: {
      name: 'Weaver', kanji: '機屋', cat: 'work', w: 2, h: 2,
      cost: { coins: 1100, wood: 16 }, buildSec: 120, unlock: 8, xp: 50, max: 4, needsRoad: true,
      desc: 'Looms that turn thread into plain, strong cloth.',
      levels: [
        { jobs: 10, out: { cloth: 3 }, cycleSec: 120, cycleXp: 6, upCost: { coins: 1800, wood: 24 }, upSec: 240 },
        { jobs: 10, out: { cloth: 5 }, cycleSec: 170, cycleXp: 9, upCost: { coins: 3800, wood: 40 }, upSec: 480 },
        { jobs: 10, out: { cloth: 9 }, cycleSec: 250, cycleXp: 14 }
      ]
    },

    /* ---------- shops: started by hand, turn goods into coins ---------- */
    noodle: {
      name: 'Noodle Stall', kanji: '麺', cat: 'shop', w: 1, h: 1,
      cost: { coins: 110 }, buildSec: 15, unlock: 2, xp: 10, max: 4, needsRoad: true,
      desc: 'Turns rice into warm bowls and quick coins.',
      levels: [
        { jobs: 1, in: { rice: 3 }, out: { coins: 30 },  cycleSec: 25, cycleXp: 2, upCost: { coins: 200 }, upSec: 30 },
        { jobs: 1, in: { rice: 6 }, out: { coins: 66 },  cycleSec: 45, cycleXp: 3, upCost: { coins: 600, wood: 8 }, upSec: 90 },
        { jobs: 1, in: { rice: 9 }, out: { coins: 115 }, cycleSec: 65, cycleXp: 5 }
      ]
    },
    teahouse: {
      name: 'Teahouse', kanji: '茶屋', cat: 'shop', w: 2, h: 2,
      cost: { coins: 800, wood: 12 }, buildSec: 75, unlock: 6, xp: 36, max: 4, needsRoad: true,
      desc: 'Serves tea and rice cakes to tired travellers.',
      levels: [
        { jobs: 5, in: { tea: 4, rice: 3 }, out: { coins: 140 }, cycleSec: 90, cycleXp: 5, upCost: { coins: 1200, wood: 16 }, upSec: 150 },
        { jobs: 5, in: { tea: 6, rice: 5 }, out: { coins: 235 }, cycleSec: 130, cycleXp: 8, upCost: { coins: 2600, wood: 32 }, upSec: 330 },
        { jobs: 5, in: { tea: 10, rice: 8 }, out: { coins: 420 }, cycleSec: 190, cycleXp: 12 }
      ]
    },
    kimono: {
      name: 'Kimono Shop', kanji: '呉服', cat: 'shop', w: 2, h: 2,
      cost: { coins: 2000, wood: 24 }, buildSec: 150, unlock: 9, xp: 70, max: 3, needsRoad: true,
      desc: 'Cuts and sews fine cloth. Each sale is a large one.',
      levels: [
        { jobs: 8, in: { cloth: 3 }, out: { coins: 300 }, cycleSec: 150, cycleXp: 9, upCost: { coins: 4500, wood: 32 }, upSec: 300 },
        { jobs: 8, in: { cloth: 5 }, out: { coins: 540 }, cycleSec: 220, cycleXp: 14, upCost: { coins: 11000, wood: 55, cloth: 10 }, upSec: 600 },
        { jobs: 8, in: { cloth: 9 }, out: { coins: 1020 }, cycleSec: 330, cycleXp: 22 }
      ]
    },
    market: {
      name: 'Market Hall', kanji: '市場', cat: 'shop', w: 3, h: 3,
      cost: { coins: 9000, wood: 45, cloth: 10 }, buildSec: 420, unlock: 11, xp: 160, max: 2, needsRoad: true,
      desc: 'Sells every kind of goods the town makes.',
      levels: [
        { jobs: 20, in: { rice: 8, wood: 5, tea: 6, cloth: 4 }, out: { coins: 1000 }, cycleSec: 360, cycleXp: 25, upCost: { coins: 22000, wood: 80, cloth: 20 }, upSec: 900 },
        { jobs: 20, in: { rice: 14, wood: 9, tea: 10, cloth: 7 }, out: { coins: 1850 }, cycleSec: 540, cycleXp: 38, upCost: { coins: 50000, wood: 130, cloth: 40 }, upSec: 1500 },
        { jobs: 20, in: { rice: 24, wood: 15, tea: 17, cloth: 12 }, out: { coins: 3300 }, cycleSec: 780, cycleXp: 60 }
      ]
    },

    bathhouse: {
      name: 'Bathhouse', kanji: '湯屋', cat: 'shop', w: 2, h: 2,
      cost: { coins: 14000, wood: 60, cloth: 14 }, buildSec: 480, unlock: 13, xp: 260, max: 2, needsRoad: true,
      desc: 'Wood heats the water, cloth makes the towels. Homes nearby like it.',
      levels: [
        { jobs: 12, in: { wood: 10, cloth: 3 }, out: { coins: 780 }, cycleSec: 240, cycleXp: 20, charm: 10, radius: 3, upCost: { coins: 30000, wood: 100, cloth: 24 }, upSec: 1000 },
        { jobs: 12, in: { wood: 16, cloth: 5 }, out: { coins: 1400 }, cycleSec: 360, cycleXp: 30, charm: 14, radius: 3, upCost: { coins: 64000, wood: 160, cloth: 45 }, upSec: 1600 },
        { jobs: 12, in: { wood: 26, cloth: 8 }, out: { coins: 2450 }, cycleSec: 520, cycleXp: 46, charm: 18, radius: 4 }
      ]
    },
    brewery: {
      name: 'Sake Brewery', kanji: '酒蔵', cat: 'shop', w: 3, h: 3,
      cost: { coins: 20000, wood: 90, cloth: 15 }, buildSec: 600, unlock: 14, xp: 340, max: 2, needsRoad: true,
      desc: 'Turns a lot of rice into a few very good barrels.',
      levels: [
        { jobs: 18, in: { rice: 26, wood: 6 }, out: { coins: 1250 }, cycleSec: 420, cycleXp: 32, upCost: { coins: 42000, wood: 150, cloth: 35 }, upSec: 1200 },
        { jobs: 18, in: { rice: 42, wood: 10 }, out: { coins: 2250 }, cycleSec: 600, cycleXp: 48, upCost: { coins: 90000, wood: 240, cloth: 70 }, upSec: 1700 },
        { jobs: 18, in: { rice: 68, wood: 16 }, out: { coins: 3900 }, cycleSec: 840, cycleXp: 72 }
      ]
    },
    theatre: {
      name: 'Theatre', kanji: '芝居小屋', cat: 'shop', w: 3, h: 3,
      cost: { coins: 45000, wood: 140, cloth: 50 }, buildSec: 900, unlock: 16, xp: 600, max: 1, needsRoad: true,
      desc: 'Costumes, tea and a drum on the roof. The whole street hears it.',
      levels: [
        { jobs: 24, in: { tea: 14, cloth: 8 }, out: { coins: 2100 }, cycleSec: 480, cycleXp: 44, charm: 20, radius: 5, upCost: { coins: 85000, wood: 220, cloth: 90 }, upSec: 1500 },
        { jobs: 24, in: { tea: 22, cloth: 13 }, out: { coins: 3700 }, cycleSec: 660, cycleXp: 66, charm: 28, radius: 5, upCost: { coins: 170000, wood: 340, cloth: 150 }, upSec: 1800 },
        { jobs: 24, in: { tea: 34, cloth: 20 }, out: { coins: 6300 }, cycleSec: 900, cycleXp: 96, charm: 36, radius: 6 }
      ]
    },

    /* ---------- decorations: charm for nearby homes ---------- */
    pine: {
      name: 'Pine', kanji: '松', cat: 'deco', w: 1, h: 1,
      cost: { coins: 30 }, buildSec: 4, unlock: 2, xp: 2, max: 20, needsRoad: false,
      desc: 'A hardy little tree. Homes close by earn a bit more.',
      levels: [{ charm: 2, radius: 2 }]
    },
    lantern: {
      name: 'Stone Lantern', kanji: '灯', cat: 'deco', w: 1, h: 1,
      cost: { coins: 90 }, buildSec: 8, unlock: 3, xp: 4, max: 16, needsRoad: false,
      desc: 'Lights the way home at night.',
      levels: [
        { charm: 4, radius: 2, upCost: { coins: 260, wood: 3 }, upSec: 30 },
        { charm: 6, radius: 2 }
      ]
    },
    well: {
      name: 'Well', kanji: '井', cat: 'deco', w: 1, h: 1,
      cost: { coins: 200 }, buildSec: 15, unlock: 4, xp: 8, max: 6, needsRoad: false,
      desc: 'Clean water and a place to share news.',
      levels: [{ charm: 6, radius: 3 }]
    },
    sakura: {
      name: 'Cherry Tree', kanji: '桜', cat: 'deco', w: 1, h: 1,
      cost: { coins: 260 }, buildSec: 20, unlock: 5, xp: 9, max: 16, needsRoad: false,
      desc: 'Grows fuller each time you tend it.',
      levels: [
        { charm: 6, radius: 2, upCost: { coins: 400 }, upSec: 60 },
        { charm: 8, radius: 3, upCost: { coins: 900 }, upSec: 180 },
        { charm: 11, radius: 3 }
      ]
    },
    pond: {
      name: 'Carp Pond', kanji: '池', cat: 'deco', w: 2, h: 2,
      cost: { coins: 650, wood: 4 }, buildSec: 60, unlock: 7, xp: 20, max: 4, needsRoad: false,
      desc: 'Still water with a few slow carp.',
      levels: [
        { charm: 12, radius: 3, upCost: { coins: 1300, wood: 10 }, upSec: 150 },
        { charm: 17, radius: 3 }
      ]
    },
    garden: {
      name: 'Moss Garden', kanji: '庭', cat: 'deco', w: 2, h: 2,
      cost: { coins: 1200, wood: 10 }, buildSec: 90, unlock: 8, xp: 30, max: 4, needsRoad: false,
      desc: 'Moss, stones and quiet. The whole block feels better.',
      levels: [
        { charm: 16, radius: 3, upCost: { coins: 3500, wood: 18 }, upSec: 240 },
        { charm: 22, radius: 4, upCost: { coins: 9000, wood: 30 }, upSec: 480 },
        { charm: 30, radius: 4 }
      ]
    },

    /* ---------- landmarks: charm, and ink on a free timer ---------- */
    torii: {
      name: 'Red Gate', kanji: '鳥居', cat: 'landmark', w: 3, h: 1, gate: true,   // the road runs under the middle tile
      cost: { coins: 900, wood: 14 }, buildSec: 90, unlock: 6, xp: 45, max: 1, needsRoad: false,
      desc: 'A gate for the mountain path. It gathers a little ink.',
      levels: [
        { charm: 10, radius: 4, out: { ink: 1 }, cycleSec: 1500, cycleXp: 5, upCost: { coins: 3000, wood: 40 }, upSec: 300 },
        { charm: 15, radius: 4, out: { ink: 1 }, cycleSec: 1080, cycleXp: 5 }
      ]
    },
    shrine: {
      name: 'Hill Shrine', kanji: '神社', cat: 'landmark', w: 3, h: 3,
      cost: { coins: 7000, wood: 40, tea: 15 }, buildSec: 480, unlock: 10, xp: 150, max: 1, needsRoad: true,
      desc: 'A quiet place to give thanks. It gathers ink over time.',
      levels: [
        { charm: 25, radius: 5, out: { ink: 2 }, cycleSec: 1500, cycleXp: 12, upCost: { coins: 20000, wood: 80, cloth: 15 }, upSec: 900 },
        { charm: 35, radius: 5, out: { ink: 3 }, cycleSec: 1500, cycleXp: 16, upCost: { coins: 45000, wood: 130, cloth: 35 }, upSec: 1500 },
        { charm: 45, radius: 6, out: { ink: 4 }, cycleSec: 1500, cycleXp: 20 }
      ]
    },
    pagoda: {
      name: 'Pagoda', kanji: '塔', cat: 'landmark', w: 3, h: 3,
      cost: { coins: 24000, wood: 80, cloth: 30, ink: 6 }, buildSec: 900, unlock: 12, xp: 400, max: 1, needsRoad: true,
      desc: 'The tallest roof in the valley. You can see it from the pass.',
      levels: [
        { charm: 40, radius: 6, out: { ink: 3 }, cycleSec: 1500, cycleXp: 20, upCost: { coins: 70000, wood: 160, cloth: 60 }, upSec: 1500 },
        { charm: 55, radius: 7, out: { ink: 4 }, cycleSec: 1500, cycleXp: 26, upCost: { coins: 140000, wood: 260, cloth: 110 }, upSec: 1800 },
        { charm: 75, radius: 8, out: { ink: 6 }, cycleSec: 1500, cycleXp: 34 }
      ]
    },
    castle: {
      name: 'Small Castle', kanji: '城', cat: 'landmark', w: 3, h: 3,
      cost: { coins: 120000, wood: 300, cloth: 120, ink: 10 }, buildSec: 1500, unlock: 18, xp: 1500, max: 1, needsRoad: true,
      desc: 'White walls on a stone foot that no flood can climb.',
      levels: [
        { charm: 70, radius: 7, out: { ink: 5 }, cycleSec: 1500, cycleXp: 40, upCost: { coins: 200000, wood: 400, cloth: 160 }, upSec: 1800 },
        { charm: 90, radius: 8, out: { ink: 7 }, cycleSec: 1500, cycleXp: 52, upCost: { coins: 340000, wood: 600, cloth: 240 }, upSec: 1800 },
        { charm: 120, radius: 9, out: { ink: 9 }, cycleSec: 1500, cycleXp: 68 }
      ]
    }
  };

  /* Total xp needed to BE level n is LEVEL_XP[n-1]. */
  var LEVEL_XP = [
    0, 60, 190, 430, 800, 1400, 2300, 3600, 5400, 7800,
    11200, 15000, 19500, 25000, 31500, 39000, 47500, 57000, 67500, 79000
  ];

  function LEVEL_REWARD(level) {
    var n = Math.max(2, Math.floor(level) || 2);
    return { coins: 20 * n + 10 * n * n, ink: n % 5 === 0 ? 4 : 2 };
  }

  /* ownedCount = plots owned now (2 at the start). Both describe the NEXT plot. */
  function plotCost(ownedCount) {
    var n = Math.max(0, (ownedCount || 0) - 2);
    return { coins: Math.round(250 * Math.pow(1.5, n) / 50) * 50 };
  }
  function plotLevel(ownedCount) {
    return Math.max(3, Math.min(16, (ownedCount || 0) + 1));
  }

  var CHARACTERS = {
    keeper:    { name: 'Genbei Tomori', role: 'Lamp keeper', kanji: '灯' },
    carpenter: { name: 'Isa Kuregi',    role: 'Carpenter',   kanji: '匠' },
    teamaster: { name: 'Fumi Hazuki',   role: 'Tea master',  kanji: '茶' },
    child:     { name: 'Pipo',          role: 'Curious child', kanji: '子' },
    monk:      { name: 'Brother Donsai', role: 'Mountain monk', kanji: '僧' }
  };

  function q(id, who, unlock, after, need, reward, title, text, done) {
    return { id: id, who: who, title: title, text: text, done: done, need: need, reward: reward, unlock: unlock, after: after };
  }

  /* Three chains run side by side: the town (a), the trades (b), and the pretty things (c). */
  var QUESTS = [
    q('a_road', 'keeper', 1, null, { kind: 'road', n: 8 }, { coins: 20, xp: 5 },
      'A Longer Street', 'The flood took our street. Paint the road until it is 8 tiles long.',
      'I can walk my lamp round again. Thank you.'),
    q('b_hut', 'carpenter', 1, null, { kind: 'build', target: 'hut', n: 3 }, { coins: 40, xp: 6 },
      'One More Roof', 'A family is waiting at the bridge. Build one more hut for them.',
      'They have moved in. Someone is already cooking.'),
    q('a_coins', 'child', 1, 'a_road', { kind: 'collect', target: 'coins', n: 40 }, { coins: 30, xp: 5 },
      'Knock, Knock', 'Homes save up coins for the town. Tap a home when its coins are ready.',
      'You got them all! I counted twice.'),
    q('b_paddy', 'teamaster', 1, 'b_hut', { kind: 'build', target: 'paddy', n: 1 }, { coins: 40, xp: 6 },
      'Something to Eat', 'We need rice before anything else. Build a paddy beside the road.',
      'Good wet soil. This will do nicely.'),
    q('b_rice', 'teamaster', 1, 'b_paddy', { kind: 'collect', target: 'rice', n: 6 }, { coins: 40, xp: 6 },
      'First Harvest', 'Tap the paddy to plant. Tap again when it is ready. Bring me 6 rice.',
      'New rice. I had almost forgotten the smell.'),
    q('a_pop', 'keeper', 1, 'a_coins', { kind: 'pop', n: 8 }, { coins: 50, xp: 8 },
      'Lights in Windows', 'Every worker needs a home. Build huts until 8 people live here.',
      'Four lit windows. It looks like a town again.'),
    q('b_noodle', 'teamaster', 2, 'b_rice', { kind: 'build', target: 'noodle', n: 1 }, { coins: 60, xp: 10 },
      'Open for Lunch', 'Rice sells better hot. Build a noodle stall next to the road.',
      'There is a queue already. Keep the rice coming.'),
    q('a_up', 'carpenter', 2, 'a_pop', { kind: 'upgrade', target: null, n: 1 }, { coins: 80, xp: 12 },
      'Better Beams', 'Patching only goes so far. Tap any building and upgrade it once.',
      'Solid work. That one will not leak.'),
    q('c_bowls', 'child', 2, 'a_coins', { kind: 'collect', target: 'coins', n: 700 }, { coins: 60, xp: 14 },
      'The Coin Jar', 'I found a big empty jar! Collect 700 coins so we can hear it rattle.',
      'It is too heavy to lift now. I tried.'),
    q('a_plot', 'keeper', 3, 'a_up', { kind: 'plots', n: 3 }, { coins: 120, ink: 1, xp: 20 },
      'Past the Fence', 'There is good land next door. Buy one plot beside the town.',
      'My grandfather had a bean patch there.'),
    q('c_pine', 'monk', 3, 'c_bowls', { kind: 'build', target: 'pine', n: 3 }, { coins: 80, xp: 14 },
      'Three Small Pines', 'Homes near trees earn more. Plant 3 pines close to where people live.',
      'They are short now. So was I, once.'),
    q('b_machiya', 'carpenter', 3, 'b_noodle', { kind: 'build', target: 'machiya', n: 2 }, { coins: 120, xp: 22 },
      'Room for Families', 'I have drawn up a proper townhouse. Build 2 of them by the road.',
      'Two floors each, and the stairs do not creak.'),
    q('b_wood', 'carpenter', 4, 'b_machiya', { kind: 'build', target: 'woodyard', n: 1 }, { coins: 140, xp: 24 },
      'Good Cedar', 'Bigger buildings need wood. Build a woodyard and staff it.',
      'Straight grain, no knots. Now we can really build.'),
    q('a_pop2', 'keeper', 4, 'a_plot', { kind: 'pop', n: 60 }, { coins: 200, xp: 30 },
      'Sixty Names', 'I am writing down everyone who comes back. Bring us to 60 residents.',
      'I had to buy a second notebook.'),
    q('b_beams', 'carpenter', 4, 'b_wood', { kind: 'collect', target: 'wood', n: 40 }, { coins: 160, ink: 1, xp: 30 },
      'Stack of Beams', 'Keep the saws moving. I need 40 wood cut for the next jobs.',
      'Stacked and drying. Plenty to start with.'),
    q('b_tea', 'teamaster', 5, 'b_beams', { kind: 'build', target: 'teafield', n: 1 }, { coins: 200, xp: 36 },
      'The Old Slope', 'I saved a pouch of tea seeds from the flood. Build a tea field.',
      'They took root. I admit I was worried.'),
    q('c_sakura', 'monk', 5, 'c_pine', { kind: 'build', target: 'sakura', n: 2 }, { coins: 220, ink: 1, xp: 36 },
      'Before Spring', 'People need something to wait for. Plant 2 cherry trees.',
      'The buds are tight. Give them time.'),
    q('a_ups', 'carpenter', 5, 'a_pop2', { kind: 'upgrade', target: null, n: 8 }, { coins: 300, xp: 45 },
      'Shop by Shop', 'My tools are sharp and I have a free week. Upgrade 8 buildings.',
      'Eight done. I will need new chisels.'),
    q('b_leaves', 'teamaster', 5, 'b_tea', { kind: 'collect', target: 'tea', n: 30 }, { coins: 300, xp: 45 },
      'Drying Racks', 'Pick while the leaves are young. Collect 30 tea and I will dry it.',
      'The whole loft smells green. Lovely.'),
    q('b_teahouse', 'teamaster', 6, 'b_leaves', { kind: 'build', target: 'teahouse', n: 1 }, { coins: 350, xp: 60 },
      'A Seat by the Door', 'Travellers are crossing the pass again. Build a teahouse for them.',
      'The first guest stayed until closing.'),
    q('c_torii', 'monk', 6, 'c_sakura', { kind: 'build', target: 'torii', n: 1 }, { coins: 350, ink: 2, xp: 60 },
      'Gate to the Path', 'The mountain path needs its red gate back. Will you raise it?',
      'I walked through it twice, just to be sure.'),
    q('c_charm', 'child', 6, 'c_torii', { kind: 'charm', n: 110 }, { coins: 500, ink: 2, xp: 85 },
      'Prettiest Town', 'My cousin says her town is nicer. Decorate until we have 110 charm!',
      'She came to look. She did not say a word.'),
    q('b_word', 'teamaster', 6, 'b_teahouse', { kind: 'level', n: 8 }, { coins: 600, ink: 1, xp: 60 },
      'Word Gets Around', 'My guests carry news over the pass. Bring the town to level 8.',
      'Three people asked me for directions here today.'),
    q('b_weaver', 'teamaster', 8, 'b_word', { kind: 'build', target: 'weaver', n: 1 }, { coins: 700, xp: 120 },
      'The Loom Room', 'My sister can weave, but her loom washed away. Build her a workshop.',
      'She has not left the loom since morning.'),
    q('a_plots', 'keeper', 7, 'a_ups', { kind: 'plots', n: 7 }, { coins: 900, ink: 2, xp: 140 },
      'The Wider Map', 'My old map has more streets than this. Grow the town to 7 plots.',
      'Nearly the size I remember.'),
    q('c_repair', 'carpenter', 8, 'c_charm', { kind: 'collect', target: 'coins', n: 30000 }, { ink: 3, xp: 220 },
      'A Wall for the River', 'If the water rises again, I want us ready. Collect 30000 coins.',
      'Stone laid, gates tested. Let it rain.'),
    q('a_pop3', 'keeper', 7, 'a_plots', { kind: 'pop', n: 280 }, { coins: 1400, ink: 2, xp: 220 },
      'A Full Notebook', 'More boats arrive every week. Make room for 280 residents.',
      'I know them all by name. Nearly all.'),
    q('b_kimono', 'teamaster', 9, 'b_weaver', { kind: 'build', target: 'kimono', n: 1 }, { coins: 1100, xp: 180 },
      'Something to Wear', 'Such good cloth should not sit on a shelf. Build a kimono shop.',
      'I bought one myself. At my age!'),
    q('b_name', 'child', 9, 'b_kimono', { kind: 'level', n: 11 }, { coins: 1500, ink: 2, xp: 200 },
      'On Every Map', 'The mapmaker only draws big towns. Get us to level 11, please!',
      'We are on the map! He spelled it right, too.'),
    q('c_shrine', 'monk', 10, 'c_repair', { kind: 'build', target: 'shrine', n: 1 }, { coins: 1800, ink: 4, xp: 300 },
      'The Hill Shrine', 'I have kept the bell safe all this time. Build it a shrine.',
      'It rings a little flat. I like it that way.'),
    q('a_manor', 'child', 10, 'a_pop3', { kind: 'build', target: 'manor', n: 1 }, { coins: 2000, ink: 2, xp: 320 },
      'The Big House', 'A lady from the coast wants a house with a courtyard. Build a manor!',
      'There is a room just for umbrellas. I checked.'),
    q('b_market', 'carpenter', 11, 'b_name', { kind: 'build', target: 'market', n: 1 }, { coins: 2500, ink: 3, xp: 400 },
      'Market Day', 'This is the biggest roof I have ever planned. Build the market hall.',
      'It stands! I may sit down for a minute.'),
    q('a_pagoda', 'keeper', 12, 'a_manor', { kind: 'build', target: 'pagoda', n: 1 }, { coins: 5000, ink: 8, xp: 900 },
      'The Last Lamp', 'One lamp is still unlit, at the top of the pagoda. Help me build it.',
      'You can see it from the pass. Everyone can find us now.'),
    q('b_bath', 'teamaster', 13, 'b_market', { kind: 'build', target: 'bathhouse', n: 1 }, { coins: 3500, ink: 3, xp: 700 },
      'Hot Water', 'Everyone here smells of river mud, me included. Build a bathhouse.',
      'I stayed in until my fingers wrinkled. No regrets.'),
    q('c_charm2', 'monk', 13, 'c_shrine', { kind: 'charm', n: 450 }, { coins: 3500, ink: 4, xp: 900 },
      'A Town Worth the Walk', 'Pilgrims choose the pretty road. Fill the town until it has 450 charm.',
      'Two of them asked to stay. I said to ask you.'),
    q('a_pop4', 'keeper', 13, 'a_pagoda', { kind: 'pop', n: 560 }, { coins: 4000, ink: 3, xp: 1000 },
      'A Lamp for Everyone', 'One lamp for each person, that is my rule. Bring us to 560 residents.',
      'It took me all evening to light them. Good evening, too.'),
    q('b_sake', 'carpenter', 14, 'b_bath', { kind: 'build', target: 'brewery', n: 1 }, { coins: 5000, ink: 3, xp: 1100 },
      'Barrels for Winter', 'I have made vats taller than I am. Now they need a brewery around them.',
      'First barrel is open. It is only polite to finish it.'),
    q('a_land', 'keeper', 14, 'a_pop4', { kind: 'plots', n: 13 }, { coins: 6000, ink: 3, xp: 1200 },
      'As Far as the Lamp Shines', 'From the pagoda I can see good ground going to waste. Grow to 13 plots.',
      'My round takes two pairs of sandals now.'),
    q('c_tea', 'teamaster', 14, 'c_charm2', { kind: 'collect', target: 'tea', n: 250 }, { coins: 5000, ink: 3, xp: 1100 },
      'Tea for the Pilgrims', 'They arrive thirsty and they arrive in crowds. Collect 250 tea.',
      'Not a dry cup in the house.'),
    q('a_wood2', 'carpenter', 15, 'a_land', { kind: 'collect', target: 'wood', n: 300 }, { coins: 8000, ink: 4, xp: 1400 },
      'Nothing Half Done', 'I keep a list of roofs that could be better. Collect 300 wood and I will see to them.',
      'The list is empty. I have started another.'),
    q('b_stage', 'child', 16, 'b_sake', { kind: 'build', target: 'theatre', n: 1 }, { coins: 9000, ink: 5, xp: 1700 },
      'The Drum on the Roof', 'Players are camped by the bridge and they have a real drum! Build a theatre!',
      'I saw it four times. The fox did it.'),
    q('c_cloth', 'teamaster', 16, 'c_tea', { kind: 'collect', target: 'cloth', n: 200 }, { coins: 9000, ink: 4, xp: 1600 },
      'Forty Costumes', 'My sister said yes before she counted. Collect 200 cloth for the players.',
      'She is asleep at the loom. Do not wake her.'),
    q('a_all', 'keeper', 17, 'a_wood2', { kind: 'plots', n: 16 }, { coins: 12000, ink: 5, xp: 1900 },
      'The Old Edge', 'Only a little of my grandfather’s map is still blank. Buy land until all 16 plots are ours.',
      'There. Not one blank corner left.'),
    q('b_castle', 'carpenter', 18, 'b_stage', { kind: 'build', target: 'castle', n: 1 }, { coins: 20000, ink: 8, xp: 3000 },
      'Stone That Stays', 'No water will ever climb this wall. Help me build the castle, and I will rest.',
      'I said I would rest. Then I saw a crooked gate.'),
    q('c_song', 'monk', 18, 'c_cloth', { kind: 'charm', n: 620 }, { coins: 15000, ink: 6, xp: 2200 },
      'Song from the Hill', 'The bell sounds better over a beautiful town. Bring us to 620 charm.',
      'Listen. It is not flat any more.'),
    q('a_last', 'keeper', 19, 'a_all', { kind: 'level', n: 20 }, { coins: 30000, ink: 10, xp: 1000 },
      'The Whole Picture', 'You came with a brush and an empty page. Reach level 20 and look at it with me.',
      'It is finished. No, it is alive, and that is better.')
  ];

  /* Travellers. They walk in along the road, ask for one small thing, and go again if the answer is no.
   * kind = which figure walks (Art.drawPerson). {n} and {good} are filled in from the request.
   * value = what one piece is worth in coins; a request pays a little more than a shop would. */
  var VISITS = {
    unlock: 3, firstSec: 40, gapSec: [150, 270], staySec: 240, pay: 1.5, inkEvery: 4,
    ask: {
      rice:  { from: 'paddy',    base: 5, perLevel: 1.6, value: 10 },
      wood:  { from: 'woodyard', base: 3, perLevel: 1.3, value: 22 },
      tea:   { from: 'teafield', base: 3, perLevel: 1.2, value: 24 },
      cloth: { from: 'weaver',   base: 1, perLevel: 0.6, value: 85 }
    },
    people: [
      { id: 'ferry',   name: 'Oren Takase',  role: 'Ferryman',        kind: 1, rice: 'Six hungry passengers and an empty pot. Could you spare {n} rice?', wood: 'My boat found a rock. {n} wood would get me home.', tea: 'It is cold on the water. {n} tea would warm the whole boat.', cloth: 'My sail is more hole than sail. Have you {n} cloth?', thanks: 'Then I can cross before dark. Thank you.' },
      { id: 'umbrella', name: 'Shino Aoyagi', role: 'Umbrella maker', kind: 0, rice: 'I walked further than I packed for. May I buy {n} rice?', wood: 'Handles, always handles. Could you part with {n} wood?', tea: 'The oil smell never leaves my hands. {n} tea might help.', cloth: 'I am trying cloth instead of paper. Just {n} cloth?', thanks: 'If it rains on you this week, blame someone else.' },
      { id: 'pedlar',  name: 'Kihei Munakata', role: 'Pedlar',        kind: 2, rice: 'The next village had a poor year. I would carry {n} rice to them.', wood: 'Both my baskets need new poles. {n} wood, if you have it?', tea: 'People over the pass ask for your tea by name. Sell me {n}?', cloth: 'I promised someone a wedding robe. I need {n} cloth.', thanks: 'My baskets are heavy and I am not complaining.' },
      { id: 'runner',  name: 'Tama',         role: 'Message runner',  kind: 3, rice: 'Grandmother says {n} rice, please, and not to eat it on the way.', wood: 'We are building a kite tower! It only needs {n} wood.', tea: 'I have to bring {n} tea and I am not allowed to spill it.', cloth: 'It is for the longest kite tail ever. {n} cloth?', thanks: 'I will run all the way back!' },
      { id: 'mapper',  name: 'Old Yasu',     role: 'Map maker',       kind: 4, rice: 'Drawing mountains makes one hungry. {n} rice for an old man?', wood: 'My map case fell in a stream. {n} wood would mend it.', tea: 'My eyes close by noon. {n} tea and I can finish the coast.', cloth: 'Paper tears. I would like to draw on {n} cloth.', thanks: 'I will draw your town a little larger than it is.' }
    ]
  };

  /* Lantern festival: comes round by itself and lasts one evening. homePct is added to what homes pay. */
  var FESTIVAL = { unlock: 5, firstSec: 600, everySec: 2400, lastSec: 180, homePct: 50 };

  window.SUMI.DATA = {
    GRID: 24,
    PLOT: 6,
    ROAD_COST: ROAD_COST,
    // villagers sent to do the tapping. Each needs one free resident, and only works while the game is open.
    HELPERS: [
      { id: 'home', name: 'Coin runner', unlock: 3, kind: 0, desc: 'Collects coins from homes.' },
      { id: 'work', name: 'Field hand', unlock: 4, kind: 2, desc: 'Collects from farms and workshops, then starts them again.' },
      { id: 'shop', name: 'Shop hand', unlock: 6, kind: 1, desc: 'Collects from shops and restocks them, using your goods.' }
    ],
    // road kinds, stored per tile as 1, 2, 3. Painting another kind over a road swaps it and charges again.
    ROADS: [
      { id: 1, name: 'Dirt road', cost: ROAD_COST, unlock: 1, desc: 'Packed earth. Cheap and honest.' },
      { id: 2, name: 'Stone path', cost: 8, unlock: 3, desc: 'Flat river stones, dry underfoot.' },
      { id: 3, name: 'Wooden walkway', cost: 15, unlock: 6, desc: 'Cedar planks for a fine street.' }
    ],
    START: START,
    GOODS: GOODS,
    BUILDINGS: BUILDINGS,
    LEVEL_XP: LEVEL_XP,
    LEVEL_REWARD: LEVEL_REWARD,
    plotCost: plotCost,
    plotLevel: plotLevel,
    SKIP_SEC_PER_INK: 60,
    CHARACTERS: CHARACTERS,
    QUESTS: QUESTS,
    VISITS: VISITS,
    FESTIVAL: FESTIVAL
  };
})();
