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
    goods: { rice: 0, wood: 0, tea: 0, cloth: 0, fish: 0, fry: 0 },
    plots: [7, 13],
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
    cloth: { name: 'Cloth', kanji: '布', color: '#5a6f96' },
    fish:  { name: 'Fish',  kanji: '魚', color: '#4f7f86' },
    fry:   { name: 'Small fish', kanji: '稚', color: '#7d9aa0' }   // live ones, kept until the fish pond has room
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
      cost: { coins: 30 }, buildSec: 4, unlock: 2, xp: 2, max: 60, needsRoad: false,
      desc: 'A hardy little tree. Homes close by earn a bit more.',
      levels: [{ charm: 2, radius: 2 }]
    },
    lantern: {
      name: 'Stone Lantern', kanji: '灯', cat: 'deco', w: 1, h: 1,
      cost: { coins: 90 }, buildSec: 8, unlock: 3, xp: 4, max: 50, needsRoad: false,
      desc: 'Lights the way home at night.',
      levels: [
        { charm: 4, radius: 2, upCost: { coins: 260, wood: 3 }, upSec: 30 },
        { charm: 6, radius: 2 }
      ]
    },
    well: {
      name: 'Well', kanji: '井', cat: 'deco', w: 1, h: 1,
      cost: { coins: 200 }, buildSec: 15, unlock: 4, xp: 8, max: 16, needsRoad: false,
      desc: 'Clean water and a place to share news.',
      levels: [{ charm: 6, radius: 3 }]
    },
    sakura: {
      name: 'Cherry Tree', kanji: '桜', cat: 'deco', w: 1, h: 1,
      cost: { coins: 260 }, buildSec: 20, unlock: 5, xp: 9, max: 60, needsRoad: false,
      desc: 'Grows fuller each time you tend it.',
      levels: [
        { charm: 6, radius: 2, upCost: { coins: 400 }, upSec: 60 },
        { charm: 8, radius: 3, upCost: { coins: 900 }, upSec: 180 },
        { charm: 11, radius: 3 }
      ]
    },
    pond: {
      name: 'Carp Pond', kanji: '池', cat: 'deco', w: 2, h: 2,
      cost: { coins: 650, wood: 4 }, buildSec: 60, unlock: 7, xp: 20, max: 12, needsRoad: false,
      desc: 'Still water with a few slow carp.',
      levels: [
        { charm: 12, radius: 3, upCost: { coins: 1300, wood: 10 }, upSec: 150 },
        { charm: 17, radius: 3 }
      ]
    },
    garden: {
      name: 'Moss Garden', kanji: '庭', cat: 'deco', w: 2, h: 2,
      cost: { coins: 1200, wood: 10 }, buildSec: 90, unlock: 8, xp: 30, max: 12, needsRoad: false,
      desc: 'Moss, stones and quiet. The whole block feels better.',
      levels: [
        { charm: 16, radius: 3, upCost: { coins: 3500, wood: 18 }, upSec: 240 },
        { charm: 22, radius: 4, upCost: { coins: 9000, wood: 30 }, upSec: 480 },
        { charm: 30, radius: 4 }
      ]
    },

    maple: {
      name: 'Maple', kanji: '楓', cat: 'deco', w: 1, h: 1,
      cost: { coins: 320 }, buildSec: 20, unlock: 6, xp: 10, max: 60, needsRoad: false,
      desc: 'Red all year round. Nobody has asked it why.',
      levels: [{ charm: 7, radius: 2, upCost: { coins: 800 }, upSec: 90 }, { charm: 10, radius: 3 }]
    },
    bamboo: {
      name: 'Bamboo Grove', kanji: '竹', cat: 'deco', w: 1, h: 1,
      cost: { coins: 280 }, buildSec: 15, unlock: 7, xp: 9, max: 60, needsRoad: false,
      desc: 'It creaks a little when the wind is up.',
      levels: [{ charm: 7, radius: 2 }]
    },
    wisteria: {
      name: 'Wisteria Arch', kanji: '藤', cat: 'deco', w: 3, h: 1, gate: true,
      cost: { coins: 1500, wood: 12 }, buildSec: 90, unlock: 9, xp: 35, max: 12, needsRoad: false,
      desc: 'Flowers over the road. Stand it across a street and walk beneath.',
      levels: [{ charm: 17, radius: 3 }]
    },
    bridge: {
      name: 'Red Bridge', kanji: '橋', cat: 'deco', w: 2, h: 2,
      cost: { coins: 2800, wood: 24 }, buildSec: 120, unlock: 10, xp: 45, max: 8, needsRoad: false,
      desc: 'A small bridge over a smaller stream.',
      levels: [{ charm: 22, radius: 3 }]
    },
    fox: {
      name: 'Guardian Fox', kanji: '狐', cat: 'deco', w: 1, h: 1, gift: 'Sometimes brought home from the Mountain Temple',
      cost: {}, buildSec: 5, unlock: 14, xp: 20, max: 6, needsRoad: false,
      desc: 'A gift from the temple. It watches the street and says nothing.',
      levels: [{ charm: 20, radius: 4 }]
    },
    koinobori: {
      name: 'Carp Streamers', kanji: '鯉幟', cat: 'deco', w: 1, h: 1, gift: 'Given for each full page of the fish book',
      cost: {}, buildSec: 5, unlock: 5, xp: 15, max: 4, needsRoad: false,
      desc: 'Three painted carp, swimming in the wind.',
      levels: [{ charm: 16, radius: 4 }]
    },

    /* ---------- the river trades ---------- */
    dock: {
      name: 'Fishing Dock', kanji: '釣', cat: 'work', w: 3, h: 3, auto: true, fishing: true, helper: 'fish',
      cost: { coins: 600, wood: 6 }, buildSec: 45, unlock: 5, xp: 30, max: 1, needsRoad: true, shore: true,
      desc: 'Stands in the river. Go fishing here yourself. A net in the shallows catches small fish on its own.',
      levels: [
        { out: { fry: 2 }, cycleSec: 120, cycleXp: 3, upCost: { coins: 6000, wood: 60 }, upSec: 300 },
        { out: { fry: 4 }, cycleSec: 120, cycleXp: 5 }
      ]
    },
    fishpond: {
      name: 'Fish Pond', kanji: '生簀', cat: 'work', w: 2, h: 2, helper: 'fish',
      cost: { coins: 500, wood: 4 }, buildSec: 45, unlock: 5, xp: 24, max: 3, needsRoad: true,
      desc: 'Put small fish in, wait, and take grown ones out.',
      levels: [
        { jobs: 2, in: { fry: 3 }, out: { fish: 4 }, cycleSec: 120, cycleXp: 5, upCost: { coins: 2400, wood: 20 }, upSec: 180 },
        { jobs: 3, in: { fry: 5 }, out: { fish: 7 }, cycleSec: 150, cycleXp: 8, upCost: { coins: 9000, wood: 60 }, upSec: 420 },
        { jobs: 4, in: { fry: 8 }, out: { fish: 12 }, cycleSec: 180, cycleXp: 13 }
      ]
    },
    sushi: {
      name: 'Sushi Stall', kanji: '寿司', cat: 'shop', w: 2, h: 2,
      cost: { coins: 1800, wood: 20 }, buildSec: 120, unlock: 7, xp: 60, max: 3, needsRoad: true,
      desc: 'Fish, rice, and a cook who does not like to be hurried.',
      levels: [
        { jobs: 5, in: { fish: 4, rice: 6 }, out: { coins: 270 }, cycleSec: 150, cycleXp: 10, upCost: { coins: 6500, wood: 45 }, upSec: 300 },
        { jobs: 7, in: { fish: 8, rice: 10 }, out: { coins: 590 }, cycleSec: 210, cycleXp: 17, upCost: { coins: 24000, wood: 90, cloth: 12 }, upSec: 700 },
        { jobs: 9, in: { fish: 14, rice: 16, tea: 4 }, out: { coins: 1250 }, cycleSec: 300, cycleXp: 28 }
      ]
    },
    harbour: {
      name: 'Harbour', kanji: '港', cat: 'work', w: 3, h: 3,
      cost: { coins: 180000, wood: 400, cloth: 80 }, buildSec: 1500, unlock: 22, xp: 1800, max: 1, needsRoad: true, shore: true,
      desc: 'Stands in the river. A quay, a shed and a boat that comes home full.',
      levels: [
        { jobs: 20, out: { fish: 24 }, cycleSec: 300, cycleXp: 44, charm: 10, radius: 4, upCost: { coins: 260000, wood: 500, cloth: 160 }, upSec: 1800 },
        { jobs: 26, out: { fish: 46 }, cycleSec: 420, cycleXp: 74, charm: 16, radius: 4 }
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
    bigcastle: {
      name: 'Great Castle', kanji: '大城', cat: 'landmark', w: 4, h: 4,
      cost: { coins: 500000, wood: 700, cloth: 300, ink: 15 }, buildSec: 2400, unlock: 25, xp: 5000, max: 1, needsRoad: true,
      desc: 'Walls, towers and a red gate. It rises a storey at a time.',
      levels: [
        { charm: 130, radius: 9, out: { ink: 8 }, cycleSec: 1500, cycleXp: 80, upCost: { coins: 800000, wood: 900, cloth: 400 }, upSec: 3000 },
        { charm: 170, radius: 10, out: { ink: 10 }, cycleSec: 1500, cycleXp: 110, upCost: { coins: 1200000, wood: 1200, cloth: 600 }, upSec: 3600 },
        { charm: 220, radius: 12, out: { ink: 12 }, cycleSec: 1500, cycleXp: 150 }
      ]
    },
    square: {
      name: 'Festival Square', kanji: '櫓', cat: 'landmark', w: 3, h: 3,
      cost: { coins: 900000, wood: 600, cloth: 300, ink: 15 }, buildSec: 1800, unlock: 28, xp: 6000, max: 1, needsRoad: true,
      desc: 'A drum tower and lanterns on strings. The whole town fits, if it stands close.',
      levels: [{ charm: 120, radius: 9, out: { ink: 6 }, cycleSec: 1200, cycleXp: 90 }]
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
    },

    /* ---------- version 1.3: something new at every level from 15 to 29. Their pictures are in js/ink-more.js ---------- */
    kiln: {
      name: 'Pottery Kiln', kanji: '窯', cat: 'shop', w: 2, h: 2,
      cost: { coins: 32000, wood: 110, cloth: 20 }, buildSec: 660, unlock: 15, xp: 420, max: 2, needsRoad: true,
      desc: 'Wood goes in, bowls come out. Most of them round.',
      levels: [
        { jobs: 14, in: { wood: 18 }, out: { coins: 1350 }, cycleSec: 340, cycleXp: 32, upCost: { coins: 58000, wood: 180, cloth: 45 }, upSec: 1300 },
        { jobs: 14, in: { wood: 30 }, out: { coins: 2350 }, cycleSec: 500, cycleXp: 48, upCost: { coins: 110000, wood: 280, cloth: 85 }, upSec: 1700 },
        { jobs: 14, in: { wood: 48 }, out: { coins: 4000 }, cycleSec: 720, cycleXp: 72 }
      ]
    },
    plum: {
      name: 'Plum Tree', kanji: '梅', cat: 'deco', w: 1, h: 1,
      cost: { coins: 900 }, buildSec: 25, unlock: 17, xp: 14, max: 60, needsRoad: false,
      desc: 'It flowers before the snow is gone. A little proud of it.',
      levels: [
        { charm: 10, radius: 3, upCost: { coins: 2400 }, upSec: 180 },
        { charm: 14, radius: 3 }
      ]
    },
    lampmaker: {
      name: 'Lantern Maker', kanji: '提灯', cat: 'shop', w: 2, h: 2,
      cost: { coins: 75000, wood: 160, cloth: 70 }, buildSec: 960, unlock: 19, xp: 900, max: 2, needsRoad: true,
      desc: 'Bamboo, paper and paste. The whole street glows by evening.',
      levels: [
        { jobs: 20, in: { wood: 12, cloth: 9 }, out: { coins: 2400 }, cycleSec: 500, cycleXp: 50, charm: 10, radius: 3, upCost: { coins: 130000, wood: 260, cloth: 110 }, upSec: 1600 },
        { jobs: 20, in: { wood: 19, cloth: 14 }, out: { coins: 4200 }, cycleSec: 680, cycleXp: 74, charm: 14, radius: 3, upCost: { coins: 220000, wood: 380, cloth: 170 }, upSec: 1800 },
        { jobs: 20, in: { wood: 30, cloth: 22 }, out: { coins: 7000 }, cycleSec: 920, cycleXp: 108, charm: 18, radius: 4 }
      ]
    },
    samurai: {
      name: 'Samurai House', kanji: '武家屋敷', cat: 'home', w: 3, h: 3,
      cost: { coins: 60000, wood: 220, cloth: 80 }, buildSec: 900, unlock: 20, xp: 900, max: 4, needsRoad: true,
      desc: 'Black boards, a long gate, and somebody practising at dawn.',
      levels: [
        { pop: 90, out: { coins: 1100 }, cycleSec: 400, cycleXp: 34, upCost: { coins: 120000, wood: 280, cloth: 110 }, upSec: 1500 },
        { pop: 115, out: { coins: 1950 }, cycleSec: 560, cycleXp: 50, upCost: { coins: 240000, wood: 400, cloth: 170 }, upSec: 1800 },
        { pop: 150, out: { coins: 3300 }, cycleSec: 800, cycleXp: 76 }
      ]
    },
    zen: {
      name: 'Stone Garden', kanji: '石庭', cat: 'deco', w: 3, h: 3,
      cost: { coins: 26000, wood: 40 }, buildSec: 300, unlock: 21, xp: 260, max: 6, needsRoad: false,
      desc: 'Raked sand and five rocks. Nobody agrees on what it means.',
      levels: [
        { charm: 48, radius: 5, upCost: { coins: 60000, wood: 120 }, upSec: 900 },
        { charm: 66, radius: 5 }
      ]
    },
    watermill: {
      name: 'Watermill', kanji: '水車', cat: 'work', w: 2, h: 2, shore: true,
      cost: { coins: 110000, wood: 320, cloth: 40 }, buildSec: 1200, unlock: 23, xp: 1500, max: 2, needsRoad: true,
      desc: 'Stands in the river. The water does the work and the rice comes out white.',
      levels: [
        { jobs: 12, out: { rice: 90 }, cycleSec: 240, cycleXp: 36, upCost: { coins: 180000, wood: 420, cloth: 90 }, upSec: 1700 },
        { jobs: 14, out: { rice: 150 }, cycleSec: 330, cycleXp: 54, upCost: { coins: 280000, wood: 560, cloth: 150 }, upSec: 1800 },
        { jobs: 16, out: { rice: 240 }, cycleSec: 460, cycleXp: 84 }
      ]
    },
    drum: {
      name: 'Drum Tower', kanji: '太鼓櫓', cat: 'landmark', w: 2, h: 2,
      cost: { coins: 260000, wood: 380, cloth: 140, ink: 10 }, buildSec: 1500, unlock: 24, xp: 3000, max: 1, needsRoad: true, power: { work: 10 },
      desc: 'It tells the town the hour, whether the town asked or not.',
      levels: [
        { charm: 80, radius: 8, out: { ink: 5 }, cycleSec: 1500, cycleXp: 60, upCost: { coins: 380000, wood: 520, cloth: 220 }, upSec: 1800 },
        { charm: 110, radius: 9, out: { ink: 7 }, cycleSec: 1500, cycleXp: 80 }
      ]
    },
    onsen: {
      name: 'Hot Spring Inn', kanji: '温泉', cat: 'shop', w: 3, h: 3,
      cost: { coins: 320000, wood: 450, cloth: 160 }, buildSec: 1700, unlock: 26, xp: 3600, max: 2, needsRoad: true,
      desc: 'Tea, grilled fish and hot water. Guests forget to go home.',
      levels: [
        { jobs: 34, in: { tea: 26, fish: 18 }, out: { coins: 5200 }, cycleSec: 600, cycleXp: 90, charm: 24, radius: 5, upCost: { coins: 450000, wood: 600, cloth: 260 }, upSec: 2000 },
        { jobs: 34, in: { tea: 40, fish: 28 }, out: { coins: 8800 }, cycleSec: 800, cycleXp: 130, charm: 32, radius: 5, upCost: { coins: 700000, wood: 800, cloth: 380 }, upSec: 2400 },
        { jobs: 34, in: { tea: 60, fish: 42 }, out: { coins: 14500 }, cycleSec: 1080, cycleXp: 190, charm: 42, radius: 6 }
      ]
    },
    moon: {
      name: 'Moon Bridge Pond', kanji: '月橋', cat: 'deco', w: 3, h: 3,
      cost: { coins: 90000, wood: 120 }, buildSec: 600, unlock: 27, xp: 800, max: 4, needsRoad: false,
      desc: 'Seen in still water, the bridge makes a full moon.',
      levels: [
        { charm: 80, radius: 6, upCost: { coins: 180000, wood: 260, cloth: 60 }, upSec: 1500 },
        { charm: 110, radius: 6 }
      ]
    },
    villa: {
      name: 'Noble’s Villa', kanji: '御殿', cat: 'home', w: 4, h: 4,
      cost: { coins: 420000, wood: 500, cloth: 240 }, buildSec: 2000, unlock: 29, xp: 5000, max: 2, needsRoad: true,
      desc: 'Covered walks round a private lake. There is a boat for looking at the moon.',
      levels: [
        { pop: 180, out: { coins: 3400 }, cycleSec: 540, cycleXp: 80, upCost: { coins: 600000, wood: 700, cloth: 340 }, upSec: 2400 },
        { pop: 230, out: { coins: 5800 }, cycleSec: 720, cycleXp: 116, upCost: { coins: 900000, wood: 950, cloth: 480 }, upSec: 3000 },
        { pop: 300, out: { coins: 9600 }, cycleSec: 1000, cycleXp: 170 }
      ]
    },

    /* ---------- version 1.4: levels 31 to 35 ---------- */
    liondog: {
      name: 'Stone Lion-Dog', kanji: '狛犬', cat: 'deco', w: 1, h: 1,
      cost: { coins: 12000 }, buildSec: 120, unlock: 31, xp: 120, max: 12, needsRoad: false,
      desc: 'It guards the way in. Its mouth is open because it has something to say.',
      levels: [
        { charm: 24, radius: 4 }
      ]
    },
    smith: {
      name: 'Swordsmith', kanji: '刀鍛冶', cat: 'shop', w: 2, h: 2,
      cost: { coins: 480000, wood: 500, cloth: 120 }, buildSec: 1800, unlock: 32, xp: 5000, max: 2, needsRoad: true,
      desc: 'Fire, water and a hammer before sunrise. The neighbours are used to it.',
      levels: [
        { jobs: 30, in: { wood: 60, cloth: 6 }, out: { coins: 6200 }, cycleSec: 560, cycleXp: 110, upCost: { coins: 700000, wood: 700, cloth: 240 }, upSec: 2400 },
        { jobs: 30, in: { wood: 90, cloth: 10 }, out: { coins: 10500 }, cycleSec: 760, cycleXp: 160, upCost: { coins: 1000000, wood: 950, cloth: 400 }, upSec: 3000 },
        { jobs: 30, in: { wood: 140, cloth: 15 }, out: { coins: 17200 }, cycleSec: 1000, cycleXp: 230 }
      ]
    },
    cedar: {
      name: 'Great Cedar', kanji: '御神木', cat: 'deco', w: 2, h: 2,
      cost: { coins: 240000, tea: 200 }, buildSec: 900, unlock: 33, xp: 2400, max: 3, needsRoad: false,
      desc: 'Older than the town. The flood went round it.',
      levels: [
        { charm: 95, radius: 7 }
      ]
    },
    bell: {
      name: 'Temple Bell', kanji: '鐘楼', cat: 'landmark', w: 2, h: 2,
      cost: { coins: 1400000, wood: 800, cloth: 400, ink: 20 }, buildSec: 2400, unlock: 34, xp: 9000, max: 1, needsRoad: true, power: { fest: 60 },
      desc: 'One deep note at sunset. You feel it before you hear it.',
      levels: [
        { charm: 140, radius: 10, out: { ink: 8 }, cycleSec: 1500, cycleXp: 160, upCost: { coins: 1600000, wood: 1100, cloth: 550 }, upSec: 3000 },
        { charm: 180, radius: 11, out: { ink: 10 }, cycleSec: 1500, cycleXp: 200 }
      ]
    },
    temple: {
      name: 'Great Temple', kanji: '大寺', cat: 'landmark', w: 4, h: 4,
      cost: { coins: 2500000, wood: 1500, cloth: 800, ink: 30 }, buildSec: 3600, unlock: 35, xp: 15000, max: 1, needsRoad: true, power: { homes: 10 },
      desc: 'A hall wide enough for everybody. That was always the plan.',
      levels: [
        { charm: 260, radius: 12, out: { ink: 15 }, cycleSec: 1500, cycleXp: 250, upCost: { coins: 3000000, wood: 1800, cloth: 1000 }, upSec: 3600 },
        { charm: 330, radius: 13, out: { ink: 18 }, cycleSec: 1500, cycleXp: 320, upCost: { coins: 4000000, wood: 2200, cloth: 1300 }, upSec: 3600 },
        { charm: 420, radius: 15, out: { ink: 22 }, cycleSec: 1500, cycleXp: 400 }
      ]
    }
  };

  /* Total xp needed to BE level n is LEVEL_XP[n-1]. */
  var LEVEL_XP = [
    0, 60, 190, 430, 800, 1400, 2300, 3600, 5400, 7800,
    11200, 15000, 19500, 25000, 31500, 39000, 47500, 57000, 67500, 79000,
    92000, 107000, 124000, 143000, 164000, 188000, 215000, 245000, 278000, 315000,
    356000, 402000, 453000, 510000, 575000
  ];

  function LEVEL_REWARD(level) {
    var n = Math.max(2, Math.floor(level) || 2);
    return { coins: 20 * n + 10 * n * n, ink: n % 5 === 0 ? 4 : 2 };
  }

  /* ownedCount = plots owned now (2 at the start). Both describe the NEXT plot. */
  function plotCost(ownedCount) {
    var n = Math.max(0, (ownedCount || 0) - 2);
    if (n > 13) return { coins: Math.round(52000 * Math.pow(1.07, n - 14) / 1000) * 1000 };   // the outer land: dear, but never out of reach
    return { coins: Math.round(250 * Math.pow(1.5, n) / 50) * 50 };
  }
  function plotLevel(ownedCount) {
    var n = ownedCount || 0;
    return n < 16 ? Math.max(3, n + 1) : Math.min(28, 17 + Math.floor((n - 16) / 2));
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
      'The Old Edge', 'My grandfather’s map stops here. Buy land until 16 plots are ours, and we will stand on its edge.',
      'There. And look, the land goes on.'),
    q('b_castle', 'carpenter', 18, 'b_stage', { kind: 'build', target: 'castle', n: 1 }, { coins: 20000, ink: 8, xp: 3000 },
      'Stone That Stays', 'No water will ever climb this wall. Help me build the castle, and I will rest.',
      'I said I would rest. Then I saw a crooked gate.'),
    q('c_song', 'monk', 18, 'c_cloth', { kind: 'charm', n: 620 }, { coins: 15000, ink: 6, xp: 2200 },
      'Song from the Hill', 'The bell sounds better over a beautiful town. Bring us to 620 charm.',
      'Listen. It is not flat any more.'),
    q('a_last', 'keeper', 19, 'a_all', { kind: 'level', n: 20 }, { coins: 30000, ink: 10, xp: 1000 },
      'The Whole Picture', 'You came with a brush and an empty page. Reach level 20 and look at it with me.',
      'It is finished. No, it is alive, and that is better.'),

    /* the river and the road (d), beside the three older chains */
    q('d_dock', 'child', 5, null, { kind: 'build', target: 'dock', n: 1 }, { coins: 250, xp: 40 },
      'Something Moved in the Water', 'I saw a tail in the river! Buy land down to the bank, then build a Fishing Dock on the water.',
      'I am going to name every single one.'),
    q('d_catch', 'child', 5, 'd_dock', { kind: 'catch', n: 3 }, { coins: 200, xp: 40 },
      'Hold Still, Hold Still', 'Tap the dock and choose Go fishing. Wait for the float to dip, then hook it. Catch 3 fish.',
      'You waited so well. I did not wait at all.'),
    q('d_pond', 'teamaster', 5, 'd_catch', { kind: 'build', target: 'fishpond', n: 1 }, { coins: 250, xp: 40 },
      'Small Fish, Big Plans', 'Small fish are not supper yet. Build a Fish Pond and let them grow.',
      'They already look at me as if I owe them breakfast.'),
    q('d_trip', 'keeper', 5, 'd_pond', { kind: 'trip', n: 1 }, { coins: 300, xp: 50 },
      'The Road Goes Both Ways', 'Travellers come to us. Tap Trips and send someone to see where they come from.',
      'Back safe, with mud to the knee. A good trip.'),
    q('d_sushi', 'teamaster', 7, 'd_trip', { kind: 'build', target: 'sushi', n: 1 }, { coins: 500, ink: 1, xp: 80 },
      'Rice Under, Fish Over', 'A cook is asking about our river. Build a Sushi Stall for him.',
      'He tasted one, nodded, and unpacked his knives.'),
    q('d_book', 'child', 8, 'd_sushi', { kind: 'book', n: 10 }, { coins: 700, ink: 2, xp: 110 },
      'Ten Different Tails', 'My fish book is mostly empty pages. Find 10 kinds of fish.',
      'Page one is full of drawings. And a little water.'),
    q('d_trips', 'keeper', 9, 'd_book', { kind: 'trip', n: 6 }, { coins: 1200, ink: 2, xp: 160 },
      'Known on the Road', 'Let the other villages learn our name again. Bring home 6 trips.',
      'They leave a lamp lit for us now, over the pass.'),
    q('d_book2', 'child', 12, 'd_trips', { kind: 'book', n: 20 }, { coins: 3000, ink: 4, xp: 500 },
      'Twenty Different Tails', 'The rare ones come to a better rod. Find 20 kinds of fish.',
      'I showed it to the ferryman. He said a word I may not repeat.'),

    /* the wider land: levels 21 to 30 */
    q('e_land', 'keeper', 21, 'a_last', { kind: 'plots', n: 20 }, { coins: 40000, ink: 6, xp: 4000 },
      'Past the Edge of the Map', 'My grandfather stopped drawing here. We need not. Grow to 20 plots.',
      'I have bought new paper. A great deal of it.'),
    q('e_harbour', 'carpenter', 22, 'e_land', { kind: 'build', target: 'harbour', n: 1 }, { coins: 60000, ink: 6, xp: 5000 },
      'A Door on the Water', 'The flood came by water. Let good things come that way for once. Build the Harbour.',
      'First boat in, and it was full. I may have shouted.'),
    q('e_charm', 'monk', 23, 'e_harbour', { kind: 'charm', n: 850 }, { coins: 60000, ink: 8, xp: 6000 },
      'A Quiet Kind of Wealth', 'Count the trees, not the coins. Bring the town to 850 charm.',
      'I sat down to count and forgot to. Excellent.'),
    q('e_castle', 'carpenter', 25, 'e_charm', { kind: 'build', target: 'bigcastle', n: 1 }, { coins: 100000, ink: 12, xp: 9000 },
      'The Great Castle', 'One more. The big one. I have drawn it every night since the water left.',
      'Now I will rest. No, truly. Well. After lunch.'),
    q('e_book', 'child', 26, 'e_castle', { kind: 'book', n: 27 }, { coins: 80000, ink: 10, xp: 9000 },
      'The Ones Nobody Believes', 'There are fish in the stories that are in the river too. Find 27 kinds.',
      'I believed you. I want that written down.'),
    q('e_square', 'keeper', 28, 'e_book', { kind: 'build', target: 'square', n: 1 }, { coins: 150000, ink: 12, xp: 12000 },
      'Somewhere to Dance', 'A town needs one place with nothing to sell. Build the Festival Square.',
      'I danced. Nobody is to mention it.'),
    q('e_last', 'keeper', 29, 'e_square', { kind: 'level', n: 30 }, { coins: 300000, ink: 20, xp: 1000 },
      'The Lamp Goes On', 'I lit this lamp for a town that was gone. Reach level 30, and carry it a while.',
      'It is yours now. I will just walk behind, and look at everything.'),

    /* the places of version 1.3 */
    q('f_kiln', 'teamaster', 15, null, { kind: 'build', target: 'kiln', n: 1 }, { coins: 8000, ink: 3, xp: 1200 },
      'Bowls That Match', 'I serve forty guests from nineteen bowls. Build a Pottery Kiln.',
      'None of them match. I find I prefer it.'),
    q('f_house', 'carpenter', 20, 'f_kiln', { kind: 'build', target: 'samurai', n: 1 }, { coins: 20000, ink: 4, xp: 2500 },
      'A Quiet Sword', 'A samurai family is walking the pass, looking for walls. Build a Samurai House.',
      'He bowed to my hammer. I bowed to his sword. We are friends now.'),
    q('f_mill', 'child', 23, 'f_house', { kind: 'build', target: 'watermill', n: 1 }, { coins: 40000, ink: 6, xp: 4500 },
      'The River Can Help', 'If the river is so strong, why does it not work? Build a Watermill.',
      'It goes round and round and it never gets dizzy. I did.'),
    q('f_inn', 'teamaster', 26, 'f_mill', { kind: 'build', target: 'onsen', n: 1 }, { coins: 80000, ink: 8, xp: 8000 },
      'Hot Water, No Hurry', 'There is a warm spring under the reeds. Build the Hot Spring Inn round it.',
      'I went in to test it. That was yesterday.'),
    q('f_villa', 'monk', 29, 'f_inn', { kind: 'build', target: 'villa', n: 1 }, { coins: 120000, ink: 12, xp: 10000 },
      'Even Nobles Get Wet Feet', 'A noble family has heard of us, and of how we came back. Build the Noble’s Villa.',
      'They asked who rules here. I pointed at the lamp.'),

    /* the last hill: levels 31 to 35 */
    q('g_smith', 'carpenter', 32, 'e_last', { kind: 'build', target: 'smith', n: 1 }, { coins: 200000, ink: 12, xp: 12000 },
      'Better Nails', 'For the last big job I need good iron, and somebody who loves it. Build the Swordsmith.',
      'She made me one nail. I have hung it on the wall.'),
    q('g_charm', 'child', 33, 'g_smith', { kind: 'charm', n: 1500 }, { coins: 250000, ink: 12, xp: 14000 },
      'Can You See It From the Moon?', 'I want the moon to notice us. Bring the town to 1,500 charm.',
      'It came up early tonight. I am telling you it did.'),
    q('g_bell', 'monk', 34, 'g_charm', { kind: 'build', target: 'bell', n: 1 }, { coins: 400000, ink: 15, xp: 16000 },
      'One Deep Note', 'The old bell is still at the bottom of the river. Let it rest. Build a new Temple Bell.',
      'I rang it once. In the river, something answered.'),
    q('g_temple', 'keeper', 35, 'g_bell', { kind: 'build', target: 'temple', n: 1 }, { coins: 1000000, ink: 50, xp: 1000 },
      'A Roof for Everybody', 'The night of the flood I promised them a roof wide enough for us all. Build the Great Temple.',
      'Everyone who left has come home. Sit with me a moment. Then show me what you will build next.')
  ];

  /* ---------- fishing ----------
   * odds are for common, uncommon, rare, legendary. windowMs = how long the float stays down.
   * look: body depth, back, belly, pattern, pattern colour, shape (js/fishing.js draws from it). */
  function f(id, name, kanji, grade, lo, hi, look, when) { var o = { id: id, name: name, kanji: kanji, grade: grade, cm: [lo, hi], look: look }; for (var k in when) o[k] = when[k]; return o; }
  var FISHING = {
    price: 18,                          // what one grown fish from the pond sells for
    grades: {
      common:    { name: 'Common',    coins: 10,   fry: 1,  xp: 3,  windowMs: 1300, page: { coins: 1500, ink: 3 } },
      uncommon:  { name: 'Uncommon',  coins: 40,   fry: 3,  xp: 6,  windowMs: 1050, page: { coins: 4000, ink: 5 } },
      rare:      { name: 'Rare',      coins: 200,  fry: 8,  xp: 15, windowMs: 850,  page: { coins: 15000, ink: 8 } },
      legendary: { name: 'Legendary', coins: 2000, fry: 30, xp: 80, windowMs: 650,  page: { coins: 60000, ink: 20 } }
    },
    rods: [
      { name: 'Bamboo rod',  kanji: '竹', cost: 0,     unlock: 1,  odds: [80, 18, 2, 0],      desc: 'Cut from the grove. It has always been here.' },
      { name: 'Cedar rod',   kanji: '杉', cost: 800,   unlock: 5,  odds: [70, 23, 6.5, 0.5],  desc: 'Straight and springy.' },
      { name: 'Lacquer rod', kanji: '漆', cost: 5000,  unlock: 9,  odds: [58, 28, 12, 2],     desc: 'Black and red, and light in the hand.' },
      { name: 'Master’s rod', kanji: '匠', cost: 25000, unlock: 14, odds: [45, 32, 18, 5],    desc: 'It knows before you do.' }
    ],
    fish: [
      f('medaka', 'Medaka', '目高', 'common', 2, 4, [0.24, '#8a8a63', '#ece4c8', '', '', 'small']),
      f('dojo', 'Dojo loach', '泥鰌', 'common', 8, 18, [0.13, '#6d5a3c', '#dcc999', 'spots', '#4a3c28', 'eel whisker']),
      f('funa', 'Funa', '鮒', 'common', 10, 28, [0.40, '#5f5a45', '#d9cfa8', 'scales', '#4a4534', '']),
      f('oikawa', 'Oikawa', '追河', 'common', 9, 17, [0.26, '#4f7c80', '#f0d9c4', 'bars', '#c96b4c', 'longfin']),
      f('moroko', 'Moroko', '諸子', 'common', 6, 13, [0.22, '#7f7551', '#eee3c2', 'stripe', '#4b4a3c', '']),
      f('tanago', 'Tanago', '鱮', 'common', 5, 10, [0.42, '#5a7089', '#e8c5bd', 'stripe', '#3f8a8c', '']),
      f('kawamutsu', 'Kawamutsu', '河鯥', 'common', 9, 18, [0.26, '#7b6a3b', '#f0dfb0', 'stripe', '#2f3950', '']),
      f('ugui', 'Ugui', '石斑魚', 'common', 14, 36, [0.24, '#53595a', '#ece6d6', 'stripe', '#b5523a', '']),
      f('wakasagi', 'Wakasagi', '公魚', 'common', 6, 14, [0.18, '#8b9a92', '#f4f0e2', 'stripe', '#c3cdc8', 'small']),
      f('donko', 'Donko', '鈍甲', 'common', 8, 22, [0.30, '#4b3d2d', '#a58c62', 'patch', '#2d241b', 'round bighead']),
      f('kamatsuka', 'Kamatsuka', '鎌柄', 'common', 10, 20, [0.18, '#a08a5c', '#efe2bd', 'spots', '#5d4f35', 'whisker']),
      f('yoshinobori', 'River goby', '葦登', 'common', 4, 9, [0.24, '#8a7347', '#e9d9ae', 'spots', '#a2493a', 'round bighead']),
      f('ayu', 'Ayu', '鮎', 'uncommon', 14, 28, [0.24, '#66753f', '#f2e7b8', 'cheek', '#e0b23c', '']),
      f('namazu', 'Catfish', '鯰', 'uncommon', 30, 68, [0.27, '#3b3833', '#b9ad92', 'patch', '#28251f', 'eel whisker bighead']),
      f('koi', 'Koi', '鯉', 'uncommon', 30, 75, [0.34, '#6b5a38', '#dbc68e', 'scales', '#4a3d25', 'whisker']),
      f('iwana', 'Iwana', '岩魚', 'uncommon', 18, 42, [0.25, '#4c5a48', '#e5c08c', 'dots', '#f3ecd2', '']),
      f('yamame', 'Yamame', '山女魚', 'uncommon', 16, 32, [0.28, '#6a7a5e', '#f3e6cc', 'bars', '#4a5a70', '']),
      f('nijimasu', 'Rainbow trout', '虹鱒', 'uncommon', 22, 55, [0.28, '#56694f', '#ecdfcb', 'rainbow', '#c65a5c', '']),
      f('unagi', 'Eel', '鰻', 'uncommon', 40, 95, [0.09, '#34362c', '#cfc39a', '', '', 'eel']),
      f('hera', 'Hera carp', '箆鮒', 'uncommon', 22, 48, [0.48, '#6f7774', '#efe9d6', 'scales', '#565d5b', '']),
      f('amago', 'Amago', '天魚', 'rare', 18, 34, [0.28, '#61705a', '#f5e6cb', 'amago', '#c2402f', '']),
      f('biwamasu', 'Biwa trout', '琵琶鱒', 'rare', 30, 62, [0.28, '#53708c', '#f2ece0', 'dots', '#33455a', '']),
      f('sakuramasu', 'Cherry salmon', '桜鱒', 'rare', 35, 68, [0.30, '#7a6470', '#f4d3cd', 'bars', '#d0788a', '']),
      f('akame', 'Akame', '赤目', 'rare', 50, 125, [0.40, '#5d6266', '#e6e2d4', 'scales', '#474c50', 'redeye']),
      f('itou', 'Giant huchen', '伊富', 'rare', 70, 150, [0.22, '#6b5546', '#e7c8a4', 'dots', '#33271f', '']),
      f('kinkoi', 'Golden koi', '黄金', 'rare', 40, 85, [0.34, '#c8942c', '#f6dc8e', 'scales', '#a5701c', 'whisker']),
      f('sumikoi', 'Ink Koi', '墨鯉', 'legendary', 60, 110, [0.34, '#15120f', '#3a342c', 'brush', '#f3ead6', 'whisker long']),
      f('tsukikoi', 'Moon Carp', '月鯉', 'legendary', 60, 105, [0.36, '#a9b4c4', '#fbfaf2', 'glow', '#e9eefc', 'whisker long'], { night: 1, hint: 'Only at night' }),
      f('chochin', 'Lantern Fish', '提灯魚', 'legendary', 45, 80, [0.50, '#a2321f', '#f3c069', 'glow', '#ffd98a', 'round long'], { fest: 1, hint: 'Only during the Lantern festival' }),
      f('ryu', 'River Dragon', '川龍', 'legendary', 180, 420, [0.12, '#2f5f59', '#e0d08e', 'scales', '#1e3f3b', 'eel whisker long mane'], { night: 1, rod: 3, hint: 'At night, with the Master’s rod' })
    ]
  };

  /* ---------- trips: a free villager goes, waits out the road, and comes home with something ----------
   * risk = chance of trouble. Nobody is ever lost; they only bring home less. */
  var TRIPS = {
    unlock: 5, parties: [5, 10, 18],    // the levels at which one more villager may be away at once
    people: [{ name: 'Haru', kind: 0 }, { name: 'Kenta', kind: 1 }, { name: 'Mio', kind: 3 }, { name: 'Sota', kind: 2 }, { name: 'Yui', kind: 0 }, { name: 'Riku', kind: 4 }],
    places: [
      { id: 'fishers', name: 'Fishing Village', kanji: '漁村', unlock: 5, sec: 300, risk: 0.10, xp: 12, gain: { coins: 120, rice: 10, fry: 6 }, poor: { coins: 30, fry: 2 },
        text: 'Nets on every fence. They trade kindly.', good: ['They filled my basket and would not let me carry it myself.', 'I helped pull one net. They paid me for ten.'], bad: ['It rained the whole way. The rice did not like it.', 'The boats stayed in. I came home with small ones.'] },
      { id: 'forest', name: 'Forest Village', kanji: '森村', unlock: 8, sec: 1800, risk: 0.18, xp: 40, gain: { coins: 350, wood: 30, tea: 14 }, poor: { coins: 80, wood: 8 },
        text: 'Cedar smoke and steep paths.', good: ['They let me choose the straightest logs.', 'I was given tea at four houses. I ran home.'], bad: ['A tree lay over the path, and it was not a small tree.', 'I lost an hour to a very confident goat.'] },
      { id: 'weavers', name: 'Weavers’ Town', kanji: '織町', unlock: 11, sec: 3600, risk: 0.24, xp: 80, gain: { coins: 1200, cloth: 16 }, poor: { coins: 350, cloth: 3 },
        text: 'You hear the looms before you see the roofs.', good: ['They liked our story, so they rounded up.', 'Look at this blue. Look at it by the window.'], bad: ['Bandits at the ford. I gave them my lunch and half the cloth.', 'Market day was yesterday. It is always yesterday.'] },
      { id: 'temple', name: 'Mountain Temple', kanji: '山寺', unlock: 14, sec: 7200, risk: 0.30, xp: 140, gain: { coins: 1500, ink: 4 }, poor: { coins: 300, ink: 1 }, gift: ['fox', 0.35],
        text: 'Two thousand steps. The monks make ink from pine smoke.', good: ['I stopped counting the steps. That was the lesson, they said.', 'They ground the ink while I slept.'], bad: ['The bridge was washed out. I waved to them from this side.', 'Snow at the gate. In this month!'] },
      { id: 'port', name: 'Southern Port', kanji: '南港', unlock: 18, sec: 14400, risk: 0.35, xp: 260, gain: { coins: 7000, fish: 30, cloth: 26, ink: 2 }, poor: { coins: 1800, fish: 8 },
        text: 'Ships from places nobody can spell.', good: ['I sold everything twice. I am still not sure how.', 'A captain gave me cloth for a song. A bad song.'], bad: ['A storm held every ship outside the bay.', 'I was seasick, and I was standing on the quay.'] }
    ]
  };

  /* Travellers. They walk in along the road, ask for one small thing, and go again if the answer is no.
   * kind = which figure walks (Art.drawPerson). {n} and {good} are filled in from the request.
   * value = what one piece is worth in coins; a request pays a little more than a shop would. */
  var VISITS = {
    unlock: 3, firstSec: 40, gapSec: [150, 270], staySec: 240, pay: 1.5, inkEvery: 4,
    ask: {
      rice:  { from: 'paddy',    base: 5, perLevel: 1.6, value: 10 },
      wood:  { from: 'woodyard', base: 3, perLevel: 1.3, value: 22 },
      tea:   { from: 'teafield', base: 3, perLevel: 1.2, value: 24 },
      cloth: { from: 'weaver',   base: 1, perLevel: 0.6, value: 85 },
      fish:  { from: 'fishpond', base: 3, perLevel: 0.9, value: 28 }
    },
    people: [
      { id: 'ferry',   name: 'Oren Takase',  role: 'Ferryman',        kind: 1, rice: 'Six hungry passengers and an empty pot. Could you spare {n} rice?', wood: 'My boat found a rock. {n} wood would get me home.', tea: 'It is cold on the water. {n} tea would warm the whole boat.', cloth: 'My sail is more hole than sail. Have you {n} cloth?', fish: 'A ferryman with no fish. Laugh, then sell me {n}?', thanks: 'Then I can cross before dark. Thank you.' },
      { id: 'umbrella', name: 'Shino Aoyagi', role: 'Umbrella maker', kind: 0, rice: 'I walked further than I packed for. May I buy {n} rice?', wood: 'Handles, always handles. Could you part with {n} wood?', tea: 'The oil smell never leaves my hands. {n} tea might help.', cloth: 'I am trying cloth instead of paper. Just {n} cloth?', fish: 'I have eaten nothing but dumplings since the pass. {n} fish, please.', thanks: 'If it rains on you this week, blame someone else.' },
      { id: 'pedlar',  name: 'Kihei Munakata', role: 'Pedlar',        kind: 2, rice: 'The next village had a poor year. I would carry {n} rice to them.', wood: 'Both my baskets need new poles. {n} wood, if you have it?', tea: 'People over the pass ask for your tea by name. Sell me {n}?', cloth: 'I promised someone a wedding robe. I need {n} cloth.', fish: 'They have no river over the pass. {n} fish, and I will walk fast.', thanks: 'My baskets are heavy and I am not complaining.' },
      { id: 'runner',  name: 'Tama',         role: 'Message runner',  kind: 3, rice: 'Grandmother says {n} rice, please, and not to eat it on the way.', wood: 'We are building a kite tower! It only needs {n} wood.', tea: 'I have to bring {n} tea and I am not allowed to spill it.', cloth: 'It is for the longest kite tail ever. {n} cloth?', fish: 'We need {n} fish. One is for a cat, but do not say so.', thanks: 'I will run all the way back!' },
      { id: 'mapper',  name: 'Old Yasu',     role: 'Map maker',       kind: 4, rice: 'Drawing mountains makes one hungry. {n} rice for an old man?', wood: 'My map case fell in a stream. {n} wood would mend it.', tea: 'My eyes close by noon. {n} tea and I can finish the coast.', cloth: 'Paper tears. I would like to draw on {n} cloth.', fish: 'I draw rivers all day and never taste them. {n} fish?', thanks: 'I will draw your town a little larger than it is.' }
    ]
  };

  /* Lantern festival: comes round by itself and lasts one evening. homePct is added to what homes pay. */
  var FESTIVAL = { unlock: 5, firstSec: 600, everySec: 2400, lastSec: 180, homePct: 50 };

  /* smaller events, taking turns with the lanterns. good: workshops that make it give pct percent more; fish: better fish bite */
  var EVENTS = [
    { id: 'harvest', name: 'Rice Harvest', kanji: '稔', good: 'rice', pct: 50, fleck: '#d9a93a', text: 'The paddies have turned gold, and everyone is out with a sickle.', gives: 'Rice paddies give 50% more rice', button: 'To the fields', end: 'The last sheaf is in. What a harvest.' },
    { id: 'cedar', name: 'Cedar Days', kanji: '杉', good: 'wood', pct: 50, fleck: '#6f7f4a', text: 'Good dry weather, sharp axes, and songs from the hill.', gives: 'Woodyards give 50% more wood', button: 'Sharpen the axes', end: 'The axes are put away. The yard smells of cedar.' },
    { id: 'tea', name: 'First Tea', kanji: '茶', good: 'tea', pct: 50, fleck: '#8fae4e', text: 'The first leaves of the year. The whole town smells green.', gives: 'Tea fields give 50% more tea', button: 'Bring the baskets', end: 'The first tea is picked and drying.' },
    { id: 'loom', name: 'Weavers’ Fair', kanji: '織', good: 'cloth', pct: 50, fleck: '#b5523e', text: 'Bright cloth hangs in every lane, and the looms do not stop.', gives: 'Weavers give 50% more cloth', button: 'Hang the cloth', end: 'The cloth is folded away until next time.' },
    { id: 'carp', name: 'Carp Day', kanji: '鯉', fish: 1, fleck: '#6f9bab', text: 'The river is high and full of shadows. Bring your rod.', gives: 'Better fish bite', button: 'To the river', end: 'The river is quiet again.' }
  ];

  /* what homes earn with the game closed: for this many hours at most, at this share of their usual pace */
  var OFFLINE = { hours: 8, share: 0.25 };

  /* Weather: always kind, never does harm, and never during a festival or an event. goods: workshops making it work pct percent
     faster; fish: better fish bite; homes: they pay pct percent more. The very first one is always rain, because Genbei has
     something to say about it (js/intro.js). */
  var WEATHER = { unlock: 3, firstSec: 240, gapSec: [420, 780], lastSec: 210, kinds: [
    { id: 'rain', name: 'Soft rain', kanji: '雨', goods: ['rice', 'tea'], pct: 50, gives: 'rice and tea grow faster', start: 'A soft rain begins.' },
    { id: 'mist', name: 'Morning mist', kanji: '霧', fish: 1, gives: 'better fish bite', start: 'Mist rises from the river.' },
    { id: 'wind', name: 'Windy day', kanji: '風', goods: ['wood'], pct: 50, gives: 'woodyards work faster', start: 'The wind picks up.' },
    { id: 'snow', name: 'Quiet snow', kanji: '雪', homes: 1, pct: 25, gives: 'homes pay 25% more', start: 'It is snowing.' }
  ] };

  /* Patch notes, newest first. The game's version IS the first one here, so every change players can notice gets an entry:
     small fixes raise the last number (1.2 to 1.2.1), new things raise the middle one (1.2 to 1.3). */
  var NEWS = [
    { v: '1.4.1', date: '27 December 2026', title: 'Requests that never finished', items: [
      'Fixed: “The Road Goes Both Ways” and “Known on the Road” did not count your trips after the game was closed and opened again. The fishing request “Hold Still, Hold Still” had the same problem.',
      'If you were stuck, the trips and fish you already brought home now count. Open Quests and claim your reward.',
      'The game has its own icon now: a pagoda in front of a red sun.'
    ] },
    { v: '1.4', date: '27 December 2026', title: 'The Great Temple', items: [
      'Five more levels: the town now grows to level 35.',
      'The Great Temple, the biggest building so far. It grows twice.',
      'Also new: Stone Lion-Dog, Swordsmith, Great Cedar and Temple Bell.',
      'Three landmarks now help the whole town. Drum Tower: workshops 10% faster. Temple Bell: festivals 1 minute longer. Great Temple: every home earns 10% more, even above the usual limit.',
      'Four new requests, and Genbei’s last promise.',
      'Building is one at a time again. Only roads and erasing stay on until you press Done.',
      'Roads: slide to see the road and its price first, let go to build it. No more gaps or stray tiles.',
      'Fixed: big landmarks now say how much more homes really earn (50% at most).'] },
    { v: '1.3', date: '27 December 2026', title: 'Ten new places', items: [
      'Something new at every level from 15 to 29.',
      'Shops: Pottery Kiln, Lantern Maker and Hot Spring Inn.',
      'Homes: Samurai House and Noble’s Villa.',
      'Work: a Watermill that stands in the river, with a wheel that really turns.',
      'Landmark: the Drum Tower.',
      'Decorations: Plum Tree, Stone Garden and Moon Bridge Pond.',
      'Smoke rises from the kiln while it works, and steam from the hot spring.',
      'Five new requests from the villagers.'] },
    { v: '1.2', date: '27 December 2026', title: 'Weather over the town', items: [
      'Weather: soft rain, morning mist, windy days and quiet snow. It never harms the town, and each one helps a little.',
      'Genbei has something to say when the first rain falls.',
      'Watch your buildings go up: stones first, then the timber frame, then walls and roof, with a crew that hammers, saws and carries. Upgrades too.',
      'This page. You find it under Menu, What’s new.'] },
    { v: '1.1', date: '27 December 2026', title: 'A smoother town', items: [
      'Homes keep earning for up to 8 hours while the game is closed.',
      'Five new events: Rice Harvest, Cedar Days, First Tea, Weavers’ Fair and Carp Day.',
      'Buildings turn all four ways.',
      'Building and erasing stay on until you press Done, and erasing makes the town see-through.',
      'Many more trees, lanterns and gardens can be placed.',
      'Send feedback or report a bug from the Menu.',
      'Fixed: bridges, wooden walkways, wide roads and the red gate now join up properly.',
      'Fixed: the top bar and the building buttons fit on phones.'] },
    { v: '1.0', date: '26 December 2026', title: 'The town returns', items: [
      'The opening story of the flood and the last lamp.',
      'A bigger map with a river, arched bridges and a boat.',
      'Fishing with 30 kinds of fish, a fish pond, and trips to other villages.',
      'Levels up to 30 and the Great Castle.'] }
  ];
  var VERSION = NEWS[0].v;               // shown in the menu and on the title, and sent with feedback

  window.SUMI.DATA = {
    GRID: 36,
    PLOT: 6,
    ROAD_COST: ROAD_COST,
    // villagers sent to do the tapping. Each needs one free resident, and only works while the game is open.
    HELPERS: [
      { id: 'home', name: 'Coin runner', unlock: 3, kind: 0, desc: 'Collects coins from homes.' },
      { id: 'fish', name: 'Fisher', unlock: 5, kind: 4, desc: 'Empties the net at the dock and tends the fish pond. Common fish only: the rare ones are yours to catch.' },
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
    FESTIVAL: FESTIVAL,
    VERSION: VERSION,
    NEWS: NEWS,
    WEATHER: WEATHER,
    EVENTS: EVENTS,
    OFFLINE: OFFLINE,
    RIVER: { y: 24, h: 4 },             // crosses the whole map just past the edge of the first one, so no older town stands in it
    FISHING: FISHING,
    TRIPS: TRIPS
  };
})();
