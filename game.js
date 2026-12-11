
  const TILE_SIZE = 48;
  const MAP_COLS = 25;
  const MAP_ROWS = 19;
  const WORLD_W = MAP_COLS * TILE_SIZE;
  const WORLD_H = MAP_ROWS * TILE_SIZE;

  const VIEW_W = 960;
  const VIEW_H = 576;

  const GAME_DURATION = 90;       // Total seconds per round
  const DASH_DURATION = 5;        // Reindeer Dash active duration (seconds)
  const DASH_COOLDOWN = 15;       // Cooldown after dash ends (seconds)

  const BASE_SPEED = 178;         // Pixels per second
  const DASH_SPEED = 315;         // Pixels per second during Reindeer Dash
  const PLAYER_HALF = 12;         // 24x24 hitbox inside 48x48 corridors

  const POINTS_CORRECT = 100;
  const POINTS_WRONG = 25;

  const STORAGE_KEY_BEST = 'sleigh_what_best_v1';
  const STORAGE_KEY_PREFS = 'sleigh_what_prefs_v1';

  const GIFTS = [
    { id: 'candy_cane',  name: 'Candy Cane',  short: 'Candy Cane',  accent: '#ef4444' },
    { id: 'golden_star', name: 'Golden Star', short: 'Golden Star', accent: '#facc15' },
    { id: 'teddy_bear',  name: 'Teddy Bear',  short: 'Teddy Bear',  accent: '#d97706' },
    { id: 'toy_train',   name: 'Toy Train',   short: 'Toy Train',   accent: '#22c55e' },
    { id: 'snow_globe',  name: 'Snow Globe',  short: 'Snow Globe',  accent: '#7dd3fc' },
  ];

  const GIFT_BY_ID = {};
  GIFTS.forEach((g) => { GIFT_BY_ID[g.id] = g; });

  /* ------------------------------------------------------------------------
     2. VILLAGE MAZE LAYOUT (25 x 19)
     Legend:
       # = Outer Snowy Pine Border (impassable)
       T = Snow-Covered Pine Tree (impassable)
       W = Snow Wall with Christmas Lights (impassable)
       F = Wooden Fence (impassable)
       R = Snow-Covered Rock & Snow Pile (impassable)
       L = Christmas Street Lamp (impassable, emits warm light)
       C = Candy Cane Post (impassable decorative landmark)
       H = Building footprint (Toy Factory 3x2 or Gingerbread Houses 2x2)
       . = Snowy Cobblestone Path (walkable)
       P = Village Plaza Tile (walkable)
     ------------------------------------------------------------------------ */

  const RAW_MAP = [
    '#########################',
    '#THHL...T..HHH..T..LHHTC#',
    '#THH..W.T..HHH..W...HH..#',
    '#....WW...PPPPP...WW...T#',
    '#.FF.......PPP.......FF.#',
    '#.T..WHH.W..L..W.HHW..T.#',
    '#.T..WHH.W.W.W.W.HHW..T.#',
    '#.R..F...L.W.W.L...F..R.#',
    '#....W.W.R.PPP.R.W.W....#',
    '#THH.W.....PLP.....W.HHT#',
    '#THH...FF..PPP..FF...HHT#',
    '#....W...W.....W...W....#',
    '#.FF.W.R.W.T.T.W.R.W.FF.#',
    '#.C...................C.#',
    '#WW.R.WHH.W.L.W.HHW.R.WW#',
    '#.....WHH.......HHW.....#',
    '#.T.F.....W.R.W.....F.T.#',
    '#L..F...............F..L#',
    '#########################'
  ];

  // 8 Gingerbread Houses (2x2 each, facing South onto open walkable paths)
  const HOUSE_DEFS = [
    { id: 1, name: 'Holly Bakery',       col: 2,  row: 1,  variant: 0 },
    { id: 2, name: 'Frostbite Manor',    col: 20, row: 1,  variant: 1 },
    { id: 3, name: 'Cinnamon Cottage',   col: 6,  row: 5,  variant: 2 },
    { id: 4, name: 'Pinecone Lodge',     col: 17, row: 5,  variant: 3 },
    { id: 5, name: 'Sugarplum Cabin',    col: 2,  row: 9,  variant: 3 },
    { id: 6, name: 'Starlight Chalet',   col: 21, row: 9,  variant: 0 },
    { id: 7, name: 'Gingerbread Inn',    col: 7,  row: 14, variant: 1 },
    { id: 8, name: 'Tinsel Homestead',   col: 16, row: 14, variant: 2 },
  ];

  // Toy Factory (3x2) in North-Center Plaza
  const FACTORY_DEF = {
    col: 11,
    row: 1,
    wTiles: 3,
    hTiles: 2,
  };

  // 5 Gift Station Pickup Pads along row 3 directly south of Toy Factory
  const GIFT_STATIONS = GIFTS.map((gift, idx) => ({
    giftId: gift.id,
    col: 10 + idx,
    row: 3,
    x: (10 + idx + 0.5) * TILE_SIZE,
    y: 3.5 * TILE_SIZE,
  }));

  /* ------------------------------------------------------------------------
     3. PIXEL-ART SPRITE ENGINE (OFFSCREEN CANVAS CACHING)
     ------------------------------------------------------------------------ */

  function createCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return c;
  }

  function drawPixelMap(ctx, rows, palette, scale, ox = 0, oy = 0) {
    for (let y = 0; y < rows.length; y++) {
      const line = rows[y];
      for (let x = 0; x < line.length; x++) {
        const ch = line[x];
        if (ch === '.' || ch === ' ') continue;
        const color = palette[ch];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
      }
    }
  }

  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  const SPRITES = {
    gifts: {},
    santa: {},
    rudolph: {},
    houses: [],
    factory: null,
    tiles: {},
  };

  function buildGiftSprites() {
    const giftMaps = {
      candy_cane: {
        palette: {
          O: '#1e1b2e',
          R: '#dc2626',
          r: '#991b1b',
          W: '#f8fafc',
          s: '#cbd5e1',
          G: '#15803d',
          g: '#22c55e',
        },
        rows: [
          '................',
          '......OOOO......',
          '....OORWWROO....',
          '...ORWWRRRWRO...',
          '...OWWROOORWO...',
          '...ORRO...ORRO..',
          '..........OWWO..',
          '.........ORRO...',
          '.......OOGgGOO..',
          '......ORWRGgGO..',
          '.......OORWRO...',
          '........OWWO....',
          '........ORRO....',
          '.......OWWsO....',
          '.......OrRO.....',
          '........OO......',
        ],
      },
      golden_star: {
        palette: {
          O: '#451a03',
          Y: '#facc15',
          L: '#fef08a',
          A: '#f59e0b',
          D: '#b45309',
        },
        rows: [
          '.......OO.......',
          '......OYLO......',
          '......OYLO......',
          '.....OYYAYO.....',
          '.OOOOOYYAYOOOOO.',
          'OLLLLYYYYYYAAAAO',
          '.OYYYYYYYYYAAAO.',
          '..OYYYYYYYYAAO..',
          '...OYYYYYYAAO...',
          '...OYYYAADYYO...',
          '..OYYYAOOAAYYO..',
          '..OYYAO..OAYYO..',
          '.OYADO....ODAYO.',
          '.OYO........OYO.',
          '.OO..........OO.',
          '................',
        ],
      },
      teddy_bear: {
        palette: {
          O: '#271306',
          B: '#b45309',
          b: '#92400e',
          T: '#fde68a',
          R: '#dc2626',
          N: '#1e293b',
        },
        rows: [
          '..OOO......OOO..',
          '.OBTBOOOOOOBTBO.',
          '.OBBBOOOOOBBBBO.',
          '..OOBBBBBBBBOO..',
          '..OBBBBBBBBBBO..',
          '..OBNBBTTBBNBO..',
          '..OBBBTNNTBBBO..',
          '...OOBTTTBOO....',
          '...OORRRRRROO...',
          '..OBBRRRRRRBBO..',
          '..OBBBBBBBBBBO..',
          '..OOBBTTTTBBOO..',
          '...OBBTTTTBBO...',
          '..OBBOOOOOOBBO..',
          '..OBBO....OBBO..',
          '...OO......OO...',
        ],
      },
      toy_train: {
        palette: {
          O: '#0f172a',
          R: '#dc2626',
          r: '#991b1b',
          G: '#15803d',
          g: '#22c55e',
          Y: '#facc15',
          I: '#bae6fd',
          W: '#f8fafc',
        },
        rows: [
          '..........OOO...',
          '.........OWsO...',
          '....OO..........',
          '...OYYO..OOOOO..',
          '...ORRO.OGGGGG0.',
          '..OOOOOOOGIIIGO.',
          '.ORRRRRRRGGGGGO.',
          '.ORYYYYYRGGGGGO.',
          '.ORRRRRRRGGGGGO.',
          'OrrrrrrrrGGGGGO.',
          'OOOOOOOOOOOOOOO.',
          '..OYYO.OYYO.OYO.',
          '..OYOY.OYOY.OYO.',
          '...OO...OO...OO.',
          '................',
          '................',
        ].map((r) => r.replace('0', 'O')),
      },
      snow_globe: {
        palette: {
          O: '#0f172a',
          I: '#bae6fd',
          B: '#38bdf8',
          W: '#f8fafc',
          G: '#15803d',
          g: '#22c55e',
          M: '#78350f',
          Y: '#facc15',
        },
        rows: [
          '.....OOOOOO.....',
          '...OOIIWWIIOO...',
          '..OIIWIIIIIIIO..',
          '.OIIIIIgIIIIIIO.',
          '.OIIIIgGgIIIIIO.',
          '.OIIWgGGGgIIIIO.',
          '.OIIIGGGGGIIIIO.',
          '.OBBIIIGIIIBBBO.',
          '..OBWWWWWWWWBO..',
          '...OOWWWWWWO....',
          '...OMMMMMMMMO...',
          '..OMMYYYYYYMMO..',
          '..OMMMMMMMMMMO..',
          '..OOOOOOOOOOOO..',
          '................',
          '................',
        ],
      },
    };

    Object.keys(giftMaps).forEach((key) => {
      const def = giftMaps[key];
      const c = createCanvas(32, 32);
      const ctx = c.getContext('2d');
      drawPixelMap(ctx, def.rows, def.palette, 2);
      SPRITES.gifts[key] = c;
    });
  }

  function buildSantaSprites() {
    const palette = {
      O: '#0f172a',
      R: '#dc2626',
      r: '#991b1b',
      W: '#f8fafc',
      S: '#fecaca',
      F: '#fed7aa',
      Y: '#facc15',
      K: '#1e293b',
      P: '#f472b6',
    };

    const down0 = [
      '......OOOO......',
      '.....ORRRRO.....',
      '....ORRRRRRO....',
      '....OWWWWWWO....',
      '....OFFFFFFO....',
      '....OFKFFKFO....',
      '....OWWPPWWO....',
      '....OWWWWWWO....',
      '...ORRRRRRRRO...',
      '..OWWRRRRRRWWO..',
      '..OFORYYYYROFO..',
      '...OORRRRRROO...',
      '....ORR..RRO....',
      '....OKK..KKO....',
      '....OOO..OOO....',
      '................',
    ];
    const down1 = [
      '......OOOO......',
      '.....ORRRRO.....',
      '....ORRRRRRO....',
      '....OWWWWWWO....',
      '....OFFFFFFO....',
      '....OFKFFKFO....',
      '....OWWPPWWO....',
      '....OWWWWWWO....',
      '...ORRRRRRRRO...',
      '..OWWRRRRRRWWO..',
      '..OFORYYYYROFO..',
      '...OORRRRRROO...',
      '....ORR..RRO....',
      '...OKKO..OKKO...',
      '...OOO....OOO...',
      '................',
    ];
    const up0 = [
      '......OOOO......',
      '.....ORRRRO.....',
      '....ORRRRRRO....',
      '....ORRRRRRO....',
      '....OWWWWWWO....',
      '....OWWWWWWO....',
      '....ORRRRRRO....',
      '...ORRRRRRRRO...',
      '..OWWRRRRRRWWO..',
      '..OFORRRRRROFO..',
      '...OOKKKKKKOO...',
      '...OORRRRRROO...',
      '....ORR..RRO....',
      '....OKK..KKO....',
      '....OOO..OOO....',
      '................',
    ];
    const up1 = [
      '......OOOO......',
      '.....ORRRRO.....',
      '....ORRRRRRO....',
      '....ORRRRRRO....',
      '....OWWWWWWO....',
      '....OWWWWWWO....',
      '....ORRRRRRO....',
      '...ORRRRRRRRO...',
      '..OWWRRRRRRWWO..',
      '..OFORRRRRROFO..',
      '...OOKKKKKKOO...',
      '...OORRRRRROO...',
      '....ORR..RRO....',
      '...OKKO..OKKO...',
      '...OOO....OOO...',
      '................',
    ];
    const right0 = [
      '.....OOOO.......',
      '....ORRRRRO.....',
      '...ORRRRRRWO....',
      '...OWWWWWWWO....',
      '....OFFFFFKO....',
      '....OFFFFPPO....',
      '....OWWWWWWO....',
      '....ORRRRRRO....',
      '...ORRRRRRWWO...',
      '...ORRYYYYRFO...',
      '...ORRRRRRRO....',
      '....ORR..RRO....',
      '....OKK..KKO....',
      '....OOO..OOO....',
      '................',
      '................',
    ];
    const right1 = [
      '.....OOOO.......',
      '....ORRRRRO.....',
      '...ORRRRRRWO....',
      '...OWWWWWWWO....',
      '....OFFFFFKO....',
      '....OFFFFPPO....',
      '....OWWWWWWO....',
      '....ORRRRRRO....',
      '...ORRRRRRWWO...',
      '...ORRYYYYRFO...',
      '...ORRRRRRRO....',
      '...OORROORRO....',
      '..OKKO....OKKO..',
      '..OOO......OOO..',
      '................',
      '................',
    ];

    function flipH(rows) {
      return rows.map((r) => r.split('').reverse().join(''));
    }

    const dirs = {
      down: [down0, down1],
      up: [up0, up1],
      right: [right0, right1],
      left: [flipH(right0), flipH(right1)],
    };

    Object.keys(dirs).forEach((dir) => {
      SPRITES.santa[dir] = dirs[dir].map((rows) => {
        const c = createCanvas(36, 36);
        const ctx = c.getContext('2d');
        drawPixelMap(ctx, rows, palette, 2, 2, 2);
        return c;
      });
    });
  }

  function buildRudolphSprites() {
    const palette = {
      O: '#1e1b18',
      B: '#92400e',
      b: '#78350f',
      T: '#d97706',
      C: '#fde68a',
      A: '#f59e0b',
      R: '#ef4444',
      G: '#facc15',
      K: '#0f172a',
    };

    const right0 = [
      '........O..O....',
      '.......OAOAO....',
      '........OAO.....',
      '......OOBBBO....',
      '.....OBBBKBBRO..',
      '......OBBBBBOO..',
      '..OO...OBGGO....',
      '.OBBOOOBBBBBO...',
      '.OBBBBBBBBBBO...',
      '..OBBCCCCBBBO...',
      '..OBBBBBBBBBO...',
      '..OBO....OBO....',
      '..OBO....OBO....',
      '..OKO....OKO....',
      '..OO......OO....',
      '................',
    ];
    const right1 = [
      '........O..O....',
      '.......OAOAO....',
      '........OAO.....',
      '......OOBBBO....',
      '.....OBBBKBBRO..',
      '......OBBBBBOO..',
      '..OO...OBGGO....',
      '.OBBOOOBBBBBO...',
      '.OBBBBBBBBBBO...',
      '..OBBCCCCBBBO...',
      '..OBBBBBBBBBO...',
      '...OBO..OBO.....',
      '..OBO....OBO....',
      '..OKO.....OKO...',
      '..OO.......OO...',
      '................',
    ];
    const down0 = [
      '...OO......OO...',
      '..OAO......OAO..',
      '...OAO....OAO...',
      '....OOBBBBOO....',
      '....OBKBBKBO....',
      '....OBBRRBBO....',
      '.....OORROO.....',
      '.....OBGGBO.....',
      '....OBBBBBBO....',
      '....OBCCCCBO....',
      '....OBBBBBBO....',
      '....OBO..OBO....',
      '....OKO..OKO....',
      '....OO....OO....',
      '................',
      '................',
    ];
    const down1 = [
      '...OO......OO...',
      '..OAO......OAO..',
      '...OAO....OAO...',
      '....OOBBBBOO....',
      '....OBKBBKBO....',
      '....OBBRRBBO....',
      '.....OORROO.....',
      '.....OBGGBO.....',
      '....OBBBBBBO....',
      '....OBCCCCBO....',
      '....OBBBBBBO....',
      '...OBO....OBO...',
      '...OKO....OKO...',
      '...OO......OO...',
      '................',
      '................',
    ];
    const up0 = [
      '...OO......OO...',
      '..OAO......OAO..',
      '...OAO....OAO...',
      '....OOBBBBOO....',
      '....OBBBBBBO....',
      '....OBBBBBBO....',
      '.....OBBBBO.....',
      '....OBBBBBBO....',
      '....OBBBBBBO....',
      '....OBBBBBBO....',
      '....OBBBBBBO....',
      '....OBO..OBO....',
      '....OKO..OKO....',
      '....OO....OO....',
      '................',
      '................',
    ];

    function flipH(rows) {
      return rows.map((r) => r.split('').reverse().join(''));
    }

    const dirs = {
      right: [right0, right1],
      left: [flipH(right0), flipH(right1)],
      down: [down0, down1],
      up: [up0, up0],
    };

    Object.keys(dirs).forEach((dir) => {
      SPRITES.rudolph[dir] = dirs[dir].map((rows) => {
        const c = createCanvas(34, 34);
        const ctx = c.getContext('2d');
        drawPixelMap(ctx, rows, palette, 2, 1, 1);
        return c;
      });
    });
  }

  function buildHouseSprites() {
    // 4 architectural gingerbread house styles, drawn at 48x48 pixel art -> scaled 2x to 96x96 (2x2 tiles)
    const variants = [
      { wall: '#92400e', wallShade: '#78350f', roof: '#b91c1c', roofTrim: '#f8fafc', door: '#451a03', accent: '#15803d' },
      { wall: '#a16207', wallShade: '#854d0e', roof: '#1e3a8a', roofTrim: '#e0f2fe', door: '#7c2d12', accent: '#dc2626' },
      { wall: '#b45309', wallShade: '#92400e', roof: '#166534', roofTrim: '#f8fafc', door: '#78350f', accent: '#facc15' },
      { wall: '#78350f', wallShade: '#5c280b', roof: '#991b1b', roofTrim: '#f1f5f9', door: '#14532d', accent: '#7dd3fc' },
    ];

    SPRITES.houses = variants.map((v) => {
      const base = createCanvas(48, 48);
      const b = base.getContext('2d');

      // Stone chimney on right side
      px(b, 33, 2, 7, 14, '#475569');
      px(b, 34, 2, 5, 12, '#64748b');
      px(b, 32, 1, 9, 3, '#f8fafc');
      px(b, 32, 3, 9, 1, '#bae6fd');

      // Main roof pitched silhouette
      for (let y = 0; y < 18; y++) {
        const inset = Math.max(0, 17 - y);
        const left = 2 + Math.floor(inset * 0.9);
        const width = 44 - Math.floor(inset * 1.8);
        px(b, left, 4 + y, width, 1, v.roof);
        if (y % 3 === 0) {
          px(b, left + 1, 4 + y, Math.max(2, width - 2), 1, 'rgba(0,0,0,0.16)');
        }
      }

      // Thick snow roof cap & icicle eaves
      for (let y = 0; y < 7; y++) {
        const inset = Math.max(0, 17 - y);
        const left = 2 + Math.floor(inset * 0.9);
        const width = 44 - Math.floor(inset * 1.8);
        px(b, left, 4 + y, width, 1, '#f8fafc');
      }
      // Eave snow trim bar
      px(b, 2, 20, 44, 3, '#f8fafc');
      px(b, 2, 23, 44, 1, '#bae6fd');
      for (let ix = 4; ix < 44; ix += 5) {
        px(b, ix, 24, 2, 2, '#e0f2fe');
      }

      // Roof attic circular window
      px(b, 21, 12, 6, 6, '#1e293b');
      px(b, 22, 13, 4, 4, '#facc15');
      px(b, 23, 13, 2, 2, '#fef08a');

      // Gingerbread main walls
      px(b, 5, 24, 38, 22, v.wall);
      px(b, 5, 24, 38, 2, v.wallShade);
      // Corner vertical icing columns
      px(b, 5, 24, 2, 22, '#f8fafc');
      px(b, 41, 24, 2, 22, '#f8fafc');
      // Candy dot icing along corner posts
      for (let iy = 26; iy < 44; iy += 4) {
        px(b, 5, iy, 2, 2, iy % 8 === 2 ? '#ef4444' : '#22c55e');
        px(b, 41, iy, 2, 2, iy % 8 === 2 ? '#22c55e' : '#ef4444');
      }

      // Glowing mullioned windows (left & right)
      [9, 31].forEach((wx) => {
        px(b, wx, 28, 8, 8, '#1e293b');
        px(b, wx + 1, 29, 6, 6, '#facc15');
        px(b, wx + 1, 29, 2, 2, '#fef08a');
        // Window cross frame
        px(b, wx + 3, 29, 2, 6, '#78350f');
        px(b, wx + 1, 31, 6, 2, '#78350f');
        // Snow sill
        px(b, wx - 1, 36, 10, 2, '#f8fafc');
      });

      // Front door center
      px(b, 19, 31, 10, 15, '#1e293b');
      px(b, 20, 32, 8, 14, v.door);
      px(b, 26, 39, 1, 2, '#facc15'); // brass doorknob
      // Festive pine wreath on door
      px(b, 22, 34, 4, 4, '#15803d');
      px(b, 23, 35, 2, 2, v.door);
      px(b, 23, 34, 2, 1, '#ef4444');

      // Snowbank along foundation
      px(b, 4, 45, 40, 3, '#f8fafc');
      px(b, 18, 45, 12, 3, '#cbd5e1'); // doorstep stone

      // Scale cleanly 2x to 96x96
      const finalCanvas = createCanvas(96, 96);
      const fctx = finalCanvas.getContext('2d');
      fctx.drawImage(base, 0, 0, 96, 96);
      return finalCanvas;
    });
  }

  function buildToyFactorySprite() {
    // 72x48 pixel art -> scaled 2x to 144x96 (3x2 tiles)
    const base = createCanvas(72, 48);
    const b = base.getContext('2d');

    // Twin brick chimneys
    [12, 53].forEach((cx) => {
      px(b, cx, 1, 7, 13, '#7f1d1d');
      px(b, cx + 1, 1, 5, 12, '#991b1b');
      px(b, cx - 1, 0, 9, 2, '#f8fafc');
    });

    // Main factory snow-covered gable roof
    px(b, 4, 10, 64, 12, '#14532d');
    px(b, 2, 10, 68, 4, '#f8fafc');
    px(b, 2, 14, 68, 1, '#bae6fd');
    // Center clock tower gable
    px(b, 26, 3, 20, 15, '#991b1b');
    px(b, 24, 3, 24, 3, '#f8fafc');
    // Clock face
    px(b, 32, 7, 8, 8, '#0f172a');
    px(b, 33, 8, 6, 6, '#fef08a');
    px(b, 35, 9, 1, 3, '#0f172a');
    px(b, 35, 11, 3, 1, '#dc2626');

    // Factory brick walls
    px(b, 4, 21, 64, 25, '#991b1b');
    px(b, 4, 21, 64, 2, '#7f1d1d');
    // Subtle brick texture
    for (let by = 24; by < 44; by += 4) {
      for (let bx = 6 + (by % 8 === 0 ? 0 : 4); bx < 64; bx += 8) {
        px(b, bx, by, 4, 2, '#b91c1c');
      }
    }

    // Tall glowing workshop windows (left & right wings)
    [9, 18, 46, 55].forEach((wx) => {
      px(b, wx, 25, 7, 11, '#0f172a');
      px(b, wx + 1, 26, 5, 9, '#facc15');
      px(b, wx + 1, 26, 2, 4, '#fef08a');
      px(b, wx + 3, 26, 1, 9, '#78350f');
      px(b, wx + 1, 30, 5, 1, '#78350f');
      px(b, wx - 1, 36, 9, 2, '#f8fafc');
    });

    // Center Candy-Striped Loading Bay Awning
    for (let ax = 26; ax < 46; ax += 2) {
      px(b, ax, 25, 2, 4, (ax / 2) % 2 === 0 ? '#dc2626' : '#f8fafc');
    }
    // Loading bay doors
    px(b, 28, 29, 16, 17, '#0f172a');
    px(b, 29, 30, 14, 16, '#15803d');
    px(b, 35, 30, 2, 16, '#0f172a');
    // Golden stars on bay doors
    px(b, 31, 35, 3, 3, '#facc15');
    px(b, 38, 35, 3, 3, '#facc15');

    // Snow foundation trim
    px(b, 3, 45, 66, 3, '#f8fafc');

    const finalCanvas = createCanvas(144, 96);
    const fctx = finalCanvas.getContext('2d');
    fctx.drawImage(base, 0, 0, 144, 96);
    SPRITES.factory = finalCanvas;
  }

  function buildTileSprites() {
    // 1. Snow Path Tile (24x24 -> 48x48)
    const pathBase = createCanvas(24, 24);
    const pb = pathBase.getContext('2d');
    px(pb, 0, 0, 24, 24, '#cbd5e1');
    px(pb, 1, 1, 22, 22, '#e2e8f0');
    // Subtle cobblestone + icy track shading
    px(pb, 3, 4, 6, 4, '#f1f5f9');
    px(pb, 12, 3, 7, 5, '#f8fafc');
    px(pb, 5, 13, 8, 5, '#f8fafc');
    px(pb, 15, 14, 6, 5, '#f1f5f9');
    px(pb, 2, 20, 9, 2, '#bae6fd');
    px(pb, 14, 9, 4, 2, '#bae6fd');
    const pathTile = createCanvas(48, 48);
    pathTile.getContext('2d').drawImage(pathBase, 0, 0, 48, 48);
    SPRITES.tiles.path = pathTile;

    // 2. Plaza Tile (48x48)
    const plazaBase = createCanvas(24, 24);
    const zb = plazaBase.getContext('2d');
    px(zb, 0, 0, 24, 24, '#94a3b8');
    px(zb, 1, 1, 10, 10, '#e2e8f0');
    px(zb, 13, 1, 10, 10, '#f1f5f9');
    px(zb, 1, 13, 10, 10, '#f1f5f9');
    px(zb, 13, 13, 10, 10, '#e2e8f0');
    px(zb, 3, 3, 6, 6, '#f8fafc');
    px(zb, 15, 15, 6, 6, '#bae6fd');
    const plazaTile = createCanvas(48, 48);
    plazaTile.getContext('2d').drawImage(plazaBase, 0, 0, 48, 48);
    SPRITES.tiles.plaza = plazaTile;

    // 3. Pine Tree Tile (24x24 -> 48x48)
    const treeBase = createCanvas(24, 24);
    const tb = treeBase.getContext('2d');
    px(tb, 0, 0, 24, 24, '#cbd5e1');
    px(tb, 2, 16, 20, 7, '#e2e8f0');
    // Trunk
    px(tb, 10, 18, 4, 5, '#78350f');
    // 3 Tiers of pine boughs
    px(tb, 4, 14, 16, 5, '#14532d');
    px(tb, 5, 13, 14, 3, '#15803d');
    px(tb, 6, 9, 12, 5, '#15803d');
    px(tb, 8, 5, 8, 5, '#166534');
    px(tb, 10, 2, 4, 4, '#15803d');
    // Snow caps
    px(tb, 10, 2, 4, 2, '#f8fafc');
    px(tb, 8, 6, 8, 2, '#f8fafc');
    px(tb, 6, 11, 12, 2, '#f8fafc');
    // Ornaments
    px(tb, 9, 9, 2, 2, '#ef4444');
    px(tb, 14, 10, 2, 2, '#facc15');
    px(tb, 8, 15, 2, 2, '#38bdf8');
    px(tb, 14, 15, 2, 2, '#ef4444');
    const treeTile = createCanvas(48, 48);
    treeTile.getContext('2d').drawImage(treeBase, 0, 0, 48, 48);
    SPRITES.tiles.tree = treeTile;

    // 4. Snow Wall with Christmas Garland (48x48)
    const wallBase = createCanvas(24, 24);
    const wb = wallBase.getContext('2d');
    px(wb, 0, 0, 24, 24, '#bae6fd');
    px(wb, 1, 2, 22, 18, '#e0f2fe');
    px(wb, 1, 2, 22, 7, '#f8fafc');
    px(wb, 2, 17, 20, 5, '#7dd3fc');
    // Pine garland strip
    px(wb, 1, 8, 22, 3, '#14532d');
    px(wb, 3, 9, 2, 2, '#ef4444');
    px(wb, 8, 8, 2, 2, '#facc15');
    px(wb, 13, 9, 2, 2, '#38bdf8');
    px(wb, 18, 8, 2, 2, '#ef4444');
    const wallTile = createCanvas(48, 48);
    wallTile.getContext('2d').drawImage(wallBase, 0, 0, 48, 48);
    SPRITES.tiles.wall = wallTile;

    // 5. Wooden Fence (48x48)
    const fenceBase = createCanvas(24, 24);
    const fb = fenceBase.getContext('2d');
    px(fb, 0, 0, 24, 24, '#e2e8f0');
    // Horizontal rails
    px(fb, 0, 10, 24, 3, '#78350f');
    px(fb, 0, 16, 24, 3, '#78350f');
    // Posts
    px(fb, 3, 5, 4, 16, '#92400e');
    px(fb, 17, 5, 4, 16, '#92400e');
    // Snow on posts & top rail
    px(fb, 2, 4, 6, 3, '#f8fafc');
    px(fb, 16, 4, 6, 3, '#f8fafc');
    px(fb, 0, 9, 24, 2, '#f8fafc');
    const fenceTile = createCanvas(48, 48);
    fenceTile.getContext('2d').drawImage(fenceBase, 0, 0, 48, 48);
    SPRITES.tiles.fence = fenceTile;

    // 6. Snow-Covered Rock & Snow Pile (48x48)
    const rockBase = createCanvas(24, 24);
    const rb = rockBase.getContext('2d');
    px(rb, 0, 0, 24, 24, '#e2e8f0');
    px(rb, 4, 11, 16, 10, '#475569');
    px(rb, 6, 8, 12, 11, '#64748b');
    px(rb, 6, 7, 11, 5, '#f8fafc');
    px(rb, 4, 11, 6, 3, '#bae6fd');
    px(rb, 13, 15, 7, 5, '#f8fafc');
    const rockTile = createCanvas(48, 48);
    rockTile.getContext('2d').drawImage(rockBase, 0, 0, 48, 48);
    SPRITES.tiles.rock = rockTile;

    // 7. Street Lamp (48x48)
    const lampBase = createCanvas(24, 24);
    const lb = lampBase.getContext('2d');
    px(lb, 0, 0, 24, 24, '#e2e8f0');
    px(lb, 9, 20, 6, 3, '#1e293b');
    px(lb, 11, 8, 2, 13, '#0f172a');
    px(lb, 8, 4, 8, 5, '#0f172a');
    px(lb, 9, 5, 6, 3, '#facc15');
    px(lb, 10, 5, 4, 2, '#fef08a');
    px(lb, 8, 2, 8, 2, '#f8fafc');
    const lampTile = createCanvas(48, 48);
    lampTile.getContext('2d').drawImage(lampBase, 0, 0, 48, 48);
    SPRITES.tiles.lamp = lampTile;

    // 8. Candy Cane Post (48x48)
    const caneBase = createCanvas(24, 24);
    const cb = caneBase.getContext('2d');
    px(cb, 0, 0, 24, 24, '#e2e8f0');
    px(cb, 9, 18, 6, 4, '#f8fafc');
    px(cb, 10, 5, 3, 15, '#f8fafc');
    px(cb, 10, 4, 7, 3, '#f8fafc');
    px(cb, 15, 6, 3, 3, '#dc2626');
    px(cb, 10, 6, 3, 2, '#dc2626');
    px(cb, 10, 10, 3, 2, '#dc2626');
    px(cb, 10, 14, 3, 2, '#dc2626');
    px(cb, 10, 18, 3, 2, '#dc2626');
    const caneTile = createCanvas(48, 48);
    caneTile.getContext('2d').drawImage(caneBase, 0, 0, 48, 48);
    SPRITES.tiles.cane = caneTile;
  }

  function initAllSprites() {
    buildGiftSprites();
    buildSantaSprites();
    buildRudolphSprites();
    buildHouseSprites();
    buildToyFactorySprite();
    buildTileSprites();
  }

  /* ------------------------------------------------------------------------
     4. WEB AUDIO SYNTHESIZER (MUSIC + SFX)
     ------------------------------------------------------------------------ */

  const AudioEngine = {
    ctx: null,
    musicEnabled: true,
    sfxEnabled: true,
    musicTimer: null,
    noteStep: 0,

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },

    playTone(freq, duration, type = 'triangle', gainVal = 0.12, delay = 0) {
      if (!this.sfxEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(gainVal, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    },

    playButton() {
      this.playTone(660, 0.07, 'square', 0.06, 0);
      this.playTone(880, 0.08, 'triangle', 0.07, 0.04);
    },

    playCollect() {
      this.playTone(523.25, 0.1, 'triangle', 0.14, 0);
      this.playTone(659.25, 0.1, 'triangle', 0.14, 0.07);
      this.playTone(783.99, 0.16, 'triangle', 0.14, 0.14);
    },

    playDeliverSuccess() {
      this.playTone(523.25, 0.11, 'square', 0.08, 0);
      this.playTone(659.25, 0.11, 'square', 0.08, 0.08);
      this.playTone(783.99, 0.11, 'square', 0.08, 0.16);
      this.playTone(1046.5, 0.28, 'triangle', 0.16, 0.24);
    },

    playDeliverWrong() {
      this.playTone(260, 0.14, 'sawtooth', 0.08, 0);
      this.playTone(195, 0.24, 'sawtooth', 0.08, 0.12);
    },

    playDash() {
      this.playTone(587.33, 0.08, 'sine', 0.12, 0);
      this.playTone(880, 0.1, 'sine', 0.12, 0.05);
      this.playTone(1174.66, 0.18, 'triangle', 0.12, 0.11);
    },

    playRoundEnd() {
      this.playTone(783.99, 0.14, 'triangle', 0.12, 0);
      this.playTone(659.25, 0.14, 'triangle', 0.12, 0.13);
      this.playTone(523.25, 0.35, 'triangle', 0.14, 0.26);
    },

    startMusic() {
      if (!this.musicEnabled || this.musicTimer) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      // Cheerful original holiday sleigh-bell chiptune loop (16-step sequence)
      const melody = [
        659.25, 659.25, 659.25, 0,
        659.25, 659.25, 659.25, 0,
        659.25, 783.99, 523.25, 587.33,
        659.25, 0, 783.99, 0,
        698.46, 698.46, 698.46, 698.46,
        698.46, 659.25, 659.25, 659.25,
        659.25, 587.33, 587.33, 659.25,
        587.33, 0, 783.99, 0,
      ];
      const bass = [
        130.81, 0, 196.0, 0,
        130.81, 0, 196.0, 0,
        130.81, 0, 196.0, 0,
        130.81, 0, 196.0, 0,
        174.61, 0, 130.81, 0,
        130.81, 0, 196.0, 0,
        146.83, 0, 196.0, 0,
        196.0, 0, 130.81, 0,
      ];

      this.musicTimer = window.setInterval(() => {
        if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const idx = this.noteStep % melody.length;
        this.noteStep++;

        const mFreq = melody[idx];
        const bFreq = bass[idx];
        const now = this.ctx.currentTime;

        if (mFreq > 0) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(mFreq, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.exponentialRampToValueAtTime(0.042, now + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + 0.21);
        }

        if (bFreq > 0) {
          const bOsc = this.ctx.createOscillator();
          const bGain = this.ctx.createGain();
          bOsc.type = 'sine';
          bOsc.frequency.setValueAtTime(bFreq, now);
          bGain.gain.setValueAtTime(0.001, now);
          bGain.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
          bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
          bOsc.connect(bGain);
          bGain.connect(this.ctx.destination);
          bOsc.start(now);
          bOsc.stop(now + 0.27);
        }
      }, 220);
    },

    stopMusic() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    },
  };

  /* ------------------------------------------------------------------------
     5. GAME STATE & MAP HELPERS
     ------------------------------------------------------------------------ */

  const state = {
    screen: 'start',       // 'start' | 'briefing' | 'howto' | 'settings' | 'game' | 'end'
    previousScreen: 'start',
    mode: 'MENU',          // 'MENU' | 'PLAYING' | 'PAUSED' | 'HELP' | 'ENDED'
    timeLeft: GAME_DURATION,
    score: 0,
    deliveries: 0,
    mistakes: 0,
    wave: 1,
    carryingGift: null,    // giftId or null
    dashActiveLeft: 0,
    dashCooldownLeft: 0,
    showMinimap: true,

    santa: {
      x: 12.5 * TILE_SIZE,
      y: 4.5 * TILE_SIZE,
      dir: 'down',
      walkTimer: 0,
      moving: false,
    },
    rudolph: {
      x: 11.7 * TILE_SIZE,
      y: 4.5 * TILE_SIZE,
      dir: 'down',
      walkTimer: 0,
    },
    trail: [],
    houses: [],
    particles: [],
    floatingTexts: [],
    snowflakes: [],
    smokePuffs: [],
    keys: new Set(),
    toastTimer: 0,
    bestRecord: { score: 0, deliveries: 0 },
  };

  function isTileWalkable(col, row) {
    if (col < 0 || col >= MAP_COLS || row < 0 || row >= MAP_ROWS) return false;
    const ch = RAW_MAP[row][col];
    return ch === '.' || ch === 'P';
  }

  function assignHouseRequests() {
    // Guarantee all 5 gift types appear across the 8 houses each wave
    const pool = [
      'candy_cane',
      'golden_star',
      'teddy_bear',
      'toy_train',
      'snow_globe',
      GIFTS[Math.floor(Math.random() * GIFTS.length)].id,
      GIFTS[Math.floor(Math.random() * GIFTS.length)].id,
      GIFTS[Math.floor(Math.random() * GIFTS.length)].id,
    ];
    // Fisher-Yates shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }

    state.houses = HOUSE_DEFS.map((h, i) => ({
      ...h,
      doorX: (h.col + 1) * TILE_SIZE,
      doorY: (h.row + 2.35) * TILE_SIZE,
      requestedGift: pool[i],
      delivered: false,
      celebrateTimer: 0,
    }));
  }

  function initSnowflakes() {
    state.snowflakes = [];
    for (let i = 0; i < 85; i++) {
      state.snowflakes.push({
        x: Math.random() * VIEW_W,
        y: Math.random() * VIEW_H,
        r: Math.random() < 0.65 ? 2 : 3,
        vy: 22 + Math.random() * 34,
        vx: -10 + Math.random() * 20,
      });
    }
  }

  function loadPersistence() {
    try {
      const bestRaw = localStorage.getItem(STORAGE_KEY_BEST);
      if (bestRaw) {
        const parsed = JSON.parse(bestRaw);
        if (typeof parsed.score === 'number') {
          state.bestRecord = parsed;
        }
      }
      const prefsRaw = localStorage.getItem(STORAGE_KEY_PREFS);
      if (prefsRaw) {
        const prefs = JSON.parse(prefsRaw);
        if (typeof prefs.music === 'boolean') AudioEngine.musicEnabled = prefs.music;
        if (typeof prefs.sfx === 'boolean') AudioEngine.sfxEnabled = prefs.sfx;
      }
    } catch (_) {}
  }

  function saveBestRecord() {
    if (
      state.score > state.bestRecord.score ||
      (state.score === state.bestRecord.score && state.deliveries > state.bestRecord.deliveries)
    ) {
      state.bestRecord = { score: state.score, deliveries: state.deliveries };
      try {
        localStorage.setItem(STORAGE_KEY_BEST, JSON.stringify(state.bestRecord));
      } catch (_) {}
    }
  }

  function saveAudioPrefs() {
    try {
      localStorage.setItem(
        STORAGE_KEY_PREFS,
        JSON.stringify({
          music: AudioEngine.musicEnabled,
          sfx: AudioEngine.sfxEnabled,
        })
      );
    } catch (_) {}
  }

  /* ------------------------------------------------------------------------
     6. DOM REFERENCES & SCREEN NAVIGATION
     ------------------------------------------------------------------------ */

  const dom = {
    screens: {
      start: document.getElementById('screen-start'),
      briefing: document.getElementById('screen-briefing'),
      howto: document.getElementById('screen-howto'),
      settings: document.getElementById('screen-settings'),
      game: document.getElementById('screen-game'),
      end: document.getElementById('screen-end'),
    },
    startBgCanvas: document.getElementById('start-bg-canvas'),
    startBestScore: document.getElementById('start-best-score'),
    briefingGiftList: document.getElementById('briefing-gift-list'),
    howtoGiftList: document.getElementById('howto-gift-list'),

    toggleMusic: document.getElementById('toggle-music'),
    toggleSfx: document.getElementById('toggle-sfx'),

    hudTimer: document.getElementById('hud-timer'),
    hudScore: document.getElementById('hud-score'),
    hudDeliveries: document.getElementById('hud-deliveries'),
    hudGiftCanvas: document.getElementById('hud-gift-canvas'),
    hudGiftName: document.getElementById('hud-gift-name'),
    hudDashStatus: document.getElementById('hud-dash-status'),
    hudDashFill: document.getElementById('hud-dash-fill'),

    gameCanvas: document.getElementById('game-canvas'),
    minimapWrap: document.getElementById('minimap-wrap'),
    minimapCanvas: document.getElementById('minimap-canvas'),
    contextPrompt: document.getElementById('context-prompt'),
    gameToast: document.getElementById('game-toast'),

    modalHelp: document.getElementById('modal-help'),
    modalPause: document.getElementById('modal-pause'),

    endResultTitle: document.getElementById('end-result-title'),
    endResultDesc: document.getElementById('end-result-desc'),
    endScore: document.getElementById('end-score'),
    endDeliveries: document.getElementById('end-deliveries'),
    endMistakes: document.getElementById('end-mistakes'),
    endBest: document.getElementById('end-best'),
  };

  function showScreen(name) {
    if (name !== state.screen) {
      state.previousScreen = state.screen;
    }
    state.screen = name;
    Object.keys(dom.screens).forEach((key) => {
      const el = dom.screens[key];
      const active = key === name;
      el.hidden = !active;
      if (active) {
        requestAnimationFrame(() => el.classList.add('screen--active'));
      } else {
        el.classList.remove('screen--active');
      }
    });
    updateBestScoreLabel();
  }

  function updateBestScoreLabel() {
    if (state.bestRecord.score > 0 || state.bestRecord.deliveries > 0) {
      dom.startBestScore.textContent =
        `Best Run: ${state.bestRecord.score} pts • ${state.bestRecord.deliveries} deliveries`;
    } else {
      dom.startBestScore.textContent = 'Ready for your first Christmas Eve run';
    }
  }

  function populateGiftLegends() {
    [dom.briefingGiftList, dom.howtoGiftList].forEach((ul) => {
      ul.innerHTML = '';
      GIFTS.forEach((gift) => {
        const li = document.createElement('li');
        li.className = 'gift-legend-item';
        const iconCanvas = document.createElement('canvas');
        iconCanvas.width = 32;
        iconCanvas.height = 32;
        iconCanvas.className = 'pixel-canvas';
        const ictx = iconCanvas.getContext('2d');
        ictx.imageSmoothingEnabled = false;
        ictx.drawImage(SPRITES.gifts[gift.id], 0, 0, 32, 32);

        const label = document.createElement('span');
        label.className = 'gift-legend-name';
        label.textContent = gift.name;

        li.appendChild(iconCanvas);
        li.appendChild(label);
        ul.appendChild(li);
      });
    });
  }

  function updateSettingsUI() {
    dom.toggleMusic.setAttribute('aria-checked', String(AudioEngine.musicEnabled));
    dom.toggleMusic.querySelector('.toggle-state').textContent = AudioEngine.musicEnabled ? 'On' : 'Off';
    dom.toggleSfx.setAttribute('aria-checked', String(AudioEngine.sfxEnabled));
    dom.toggleSfx.querySelector('.toggle-state').textContent = AudioEngine.sfxEnabled ? 'On' : 'Off';
  }

  /* ------------------------------------------------------------------------
     7. GAMEPLAY ACTIONS: START, PAUSE, DASH, COLLECT, DELIVER
     ------------------------------------------------------------------------ */

  function resetAndStartGame() {
    state.mode = 'PLAYING';
    state.timeLeft = GAME_DURATION;
    state.score = 0;
    state.deliveries = 0;
    state.mistakes = 0;
    state.wave = 1;
    state.carryingGift = null;
    state.dashActiveLeft = 0;
    state.dashCooldownLeft = 0;
    state.particles = [];
    state.floatingTexts = [];
    state.smokePuffs = [];
    state.keys.clear();

    state.santa.x = 12.5 * TILE_SIZE;
    state.santa.y = 4.5 * TILE_SIZE;
    state.santa.dir = 'down';
    state.santa.walkTimer = 0;
    state.santa.moving = false;

    state.rudolph.x = 11.7 * TILE_SIZE;
    state.rudolph.y = 4.5 * TILE_SIZE;
    state.rudolph.dir = 'down';
    state.rudolph.walkTimer = 0;

    state.trail = [];
    for (let i = 0; i < 20; i++) {
      state.trail.push({
        x: state.santa.x - i * 1.4,
        y: state.santa.y,
        dir: 'down',
      });
    }

    assignHouseRequests();
    dom.modalHelp.hidden = true;
    dom.modalPause.hidden = true;
    dom.minimapWrap.hidden = !state.showMinimap;

    showScreen('game');
    updateHUD();
    showToast('Collect a gift at the Toy Factory and deliver it!', 'info', 2600);
    AudioEngine.startMusic();
  }

  function togglePause(forcePause) {
    if (state.screen !== 'game' || state.mode === 'ENDED') return;
    if (state.mode === 'HELP') {
      closeHelpModal();
      return;
    }
    const shouldPause = typeof forcePause === 'boolean' ? forcePause : state.mode === 'PLAYING';
    if (shouldPause) {
      state.mode = 'PAUSED';
      state.keys.clear();
      dom.modalPause.hidden = false;
    } else {
      state.mode = 'PLAYING';
      dom.modalPause.hidden = true;
    }
  }

  function openHelpModal() {
    if (state.screen !== 'game' || state.mode === 'ENDED') return;
    state.mode = 'HELP';
    state.keys.clear();
    dom.modalHelp.hidden = false;
  }

  function closeHelpModal() {
    if (state.mode !== 'HELP') return;
    dom.modalHelp.hidden = true;
    state.mode = 'PLAYING';
  }

  function toggleMinimap() {
    state.showMinimap = !state.showMinimap;
    dom.minimapWrap.hidden = !state.showMinimap;
    dom.minimapWrap.classList.toggle('minimap-wrap--force-mobile', state.showMinimap);
    AudioEngine.playButton();
  }

  function activateDash() {
    if (state.mode !== 'PLAYING') return;
    if (state.dashActiveLeft > 0 || state.dashCooldownLeft > 0) return;

    state.dashActiveLeft = DASH_DURATION;
    AudioEngine.playDash();
    spawnBurst(state.rudolph.x, state.rudolph.y, '#7dd3fc', 16);
    spawnFloatingText(state.santa.x, state.santa.y - 26, 'REINDEER DASH!', '#7dd3fc');
    updateHUD();
  }

  function findNearbyTarget() {
    const sx = state.santa.x;
    const sy = state.santa.y;

    // 1. Check Gift Station pads
    let bestStation = null;
    let bestStationDist = 42;
    for (let i = 0; i < GIFT_STATIONS.length; i++) {
      const st = GIFT_STATIONS[i];
      const d = Math.hypot(sx - st.x, sy - st.y);
      if (d < bestStationDist) {
        bestStationDist = d;
        bestStation = st;
      }
    }
    if (bestStation) {
      return { type: 'station', station: bestStation };
    }

    // 2. Check House front doors
    let bestHouse = null;
    let bestHouseDist = 56;
    for (let i = 0; i < state.houses.length; i++) {
      const h = state.houses[i];
      const d = Math.hypot(sx - h.doorX, sy - h.doorY);
      if (d < bestHouseDist) {
        bestHouseDist = d;
        bestHouse = h;
      }
    }
    if (bestHouse) {
      return { type: 'house', house: bestHouse };
    }

    return null;
  }

  function handleInteract() {
    if (state.mode !== 'PLAYING') return;
    const target = findNearbyTarget();

    if (!target) {
      showToast('Move closer to a Gift Pad or House door!', 'info', 1400);
      return;
    }

    if (target.type === 'station') {
      const gift = GIFT_BY_ID[target.station.giftId];
      if (state.carryingGift !== null) {
        const held = GIFT_BY_ID[state.carryingGift];
        showToast(`Already carrying ${held.name}! Deliver it first.`, 'info', 1600);
        return;
      }
      state.carryingGift = gift.id;
      AudioEngine.playCollect();
      spawnBurst(target.station.x, target.station.y, gift.accent, 14);
      spawnFloatingText(state.santa.x, state.santa.y - 24, `Got ${gift.name}!`, '#facc15');
      updateHUD();
      return;
    }

    if (target.type === 'house') {
      const house = target.house;
      if (house.delivered) {
        showToast(`${house.name} already got their present!`, 'info', 1400);
        return;
      }
      if (!state.carryingGift) {
        showToast('Pick up a gift at the Toy Factory first!', 'info', 1600);
        return;
      }

      if (state.carryingGift === house.requestedGift) {
        // Correct delivery!
        state.score += POINTS_CORRECT;
        state.deliveries += 1;
        state.carryingGift = null;
        house.delivered = true;
        house.celebrateTimer = 1.4;

        AudioEngine.playDeliverSuccess();
        spawnBurst(house.doorX, house.doorY - 24, '#facc15', 22);
        spawnBurst(house.doorX, house.doorY - 24, '#22c55e', 12);
        spawnFloatingText(house.doorX, house.doorY - 36, `+${POINTS_CORRECT}!`, '#4ade80');

        // Check if all 8 houses in the village are complete
        if (state.houses.every((h) => h.delivered)) {
          state.wave += 1;
          showToast(`Village Wave Complete! Fresh wish lists arrived!`, 'success', 2400);
          window.setTimeout(() => {
            if (state.mode === 'PLAYING' || state.mode === 'PAUSED') {
              assignHouseRequests();
            }
          }, 900);
        } else {
          showToast(`Delivered to ${house.name}! +100 pts`, 'success', 1600);
        }
      } else {
        // Wrong delivery! Deduct exactly 25 points, keep gift with Santa
        state.score -= POINTS_WRONG;
        state.mistakes += 1;
        const wanted = GIFT_BY_ID[house.requestedGift];

        AudioEngine.playDeliverWrong();
        spawnBurst(house.doorX, house.doorY - 16, '#ef4444', 12);
        spawnFloatingText(house.doorX, house.doorY - 32, `-${POINTS_WRONG}`, '#f87171');
        showToast(`Wrong house! ${house.name} wants a ${wanted.name}.`, 'error', 2100);
      }

      updateHUD();
    }
  }

  function endGame() {
    state.mode = 'ENDED';
    state.timeLeft = 0;
    state.keys.clear();
    dom.modalHelp.hidden = true;
    dom.modalPause.hidden = true;

    saveBestRecord();
    AudioEngine.playRoundEnd();

    let rankTitle = 'Apprentice Sleigh Driver';
    let rankDesc = 'The elves are cheering for your midnight dash through the snowy lanes!';
    if (state.score >= 800) {
      rankTitle = 'Christmas Legend!';
      rankDesc = 'Blistering speed and spotless navigation — every chimney is glowing!';
    } else if (state.score >= 500) {
      rankTitle = 'Master Gift Courier';
      rankDesc = 'Santa and Rudolph blazed across the village with impressive precision!';
    } else if (state.score >= 200) {
      rankTitle = 'Jolly Village Hero';
      rankDesc = 'Presents reached cozy homes just in time for Christmas morning!';
    }

    dom.endResultTitle.textContent = rankTitle;
    dom.endResultDesc.textContent = rankDesc;
    dom.endScore.textContent = String(state.score);
    dom.endDeliveries.textContent = String(state.deliveries);
    dom.endMistakes.textContent = String(state.mistakes);
    dom.endBest.textContent = String(state.bestRecord.score);

    showScreen('end');
  }

  /* ------------------------------------------------------------------------
     8. COLLISION, MOVEMENT & PARTICLES
     ------------------------------------------------------------------------ */

  function canOccupy(cx, cy) {
    const minCol = Math.floor((cx - PLAYER_HALF) / TILE_SIZE);
    const maxCol = Math.floor((cx + PLAYER_HALF) / TILE_SIZE);
    const minRow = Math.floor((cy - PLAYER_HALF) / TILE_SIZE);
    const maxRow = Math.floor((cy + PLAYER_HALF) / TILE_SIZE);

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (!isTileWalkable(c, r)) return false;
      }
    }
    return true;
  }

  function moveSanta(vx, vy, dt) {
    const dist = Math.hypot(vx, vy) * dt;
    if (dist <= 0.0001) {
      state.santa.moving = false;
      return;
    }

    state.santa.moving = true;
    state.santa.walkTimer += dt * (state.dashActiveLeft > 0 ? 14 : 9);

    if (Math.abs(vx) >= Math.abs(vy)) {
      state.santa.dir = vx > 0 ? 'right' : 'left';
    } else {
      state.santa.dir = vy > 0 ? 'down' : 'up';
    }

    // Sub-step so high dash speed never tunnels through 48px walls
    const steps = Math.max(1, Math.ceil(dist / 5));
    const stepX = (vx * dt) / steps;
    const stepY = (vy * dt) / steps;

    for (let s = 0; s < steps; s++) {
      // Horizontal step + corner assist
      if (stepX !== 0) {
        const nx = state.santa.x + stepX;
        if (canOccupy(nx, state.santa.y)) {
          state.santa.x = nx;
        } else {
          // Gentle corner slide toward nearest tile center row
          const centerY = (Math.floor(state.santa.y / TILE_SIZE) + 0.5) * TILE_SIZE;
          const diffY = centerY - state.santa.y;
          if (Math.abs(diffY) > 1 && Math.abs(diffY) <= 14) {
            const nudge = Math.sign(diffY) * Math.min(Math.abs(diffY), Math.abs(stepX) * 0.85);
            if (canOccupy(state.santa.x, state.santa.y + nudge)) {
              state.santa.y += nudge;
            }
          }
        }
      }

      // Vertical step + corner assist
      if (stepY !== 0) {
        const ny = state.santa.y + stepY;
        if (canOccupy(state.santa.x, ny)) {
          state.santa.y = ny;
        } else {
          const centerX = (Math.floor(state.santa.x / TILE_SIZE) + 0.5) * TILE_SIZE;
          const diffX = centerX - state.santa.x;
          if (Math.abs(diffX) > 1 && Math.abs(diffX) <= 14) {
            const nudge = Math.sign(diffX) * Math.min(Math.abs(diffX), Math.abs(stepY) * 0.85);
            if (canOccupy(state.santa.x + nudge, state.santa.y)) {
              state.santa.x += nudge;
            }
          }
        }
      }
    }

    // Record breadcrumb trail for Rudolph to follow smoothly along valid paths
    const head = state.trail[0];
    if (!head || Math.hypot(state.santa.x - head.x, state.santa.y - head.y) >= 3) {
      state.trail.unshift({
        x: state.santa.x,
        y: state.santa.y,
        dir: state.santa.dir,
      });
      if (state.trail.length > 26) state.trail.pop();
    }

    // Position Rudolph ~26px behind Santa along the trail
    let accum = 0;
    let targetNode = state.trail[state.trail.length - 1];
    for (let i = 1; i < state.trail.length; i++) {
      const prev = state.trail[i - 1];
      const curr = state.trail[i];
      accum += Math.hypot(curr.x - prev.x, curr.y - prev.y);
      if (accum >= 26) {
        targetNode = curr;
        break;
      }
    }

    const rdx = targetNode.x - state.rudolph.x;
    const rdy = targetNode.y - state.rudolph.y;
    const rDist = Math.hypot(rdx, rdy);
    if (rDist > 0.5) {
      const followRate = Math.min(1, dt * 14);
      state.rudolph.x += rdx * followRate;
      state.rudolph.y += rdy * followRate;
      state.rudolph.walkTimer += dt * (state.dashActiveLeft > 0 ? 15 : 10);
      if (Math.abs(rdx) >= Math.abs(rdy)) {
        state.rudolph.dir = rdx > 0 ? 'right' : 'left';
      } else {
        state.rudolph.dir = rdy > 0 ? 'down' : 'up';
      }
    }
  }

  function spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 40 + Math.random() * 110;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 3 + Math.floor(Math.random() * 3),
        color,
      });
    }
  }

  function spawnFloatingText(x, y, text, color) {
    state.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 1.15,
      maxLife: 1.15,
    });
  }

  function showToast(message, tone = 'info', duration = 1800) {
    dom.gameToast.textContent = message;
    dom.gameToast.className = 'game-toast';
    if (tone === 'success') dom.gameToast.classList.add('game-toast--success');
    if (tone === 'error') dom.gameToast.classList.add('game-toast--error');
    dom.gameToast.hidden = false;
    state.toastTimer = duration / 1000;
  }

  /* ------------------------------------------------------------------------
     9. HUD & UPDATE LOOP
     ------------------------------------------------------------------------ */

  function updateHUD() {
    const secs = Math.max(0, Math.ceil(state.timeLeft));
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    dom.hudTimer.textContent = `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    dom.hudTimer.classList.toggle('hud-value--urgent', secs <= 15 && secs > 0);

    dom.hudScore.textContent = String(state.score);
    dom.hudDeliveries.textContent = String(state.deliveries);

    const gctx = dom.hudGiftCanvas.getContext('2d');
    gctx.imageSmoothingEnabled = false;
    gctx.clearRect(0, 0, 32, 32);
    if (state.carryingGift) {
      const g = GIFT_BY_ID[state.carryingGift];
      gctx.drawImage(SPRITES.gifts[g.id], 0, 0, 32, 32);
      dom.hudGiftName.textContent = g.name;
    } else {
      dom.hudGiftName.textContent = 'Empty — Visit Factory';
    }

    if (state.dashActiveLeft > 0) {
      dom.hudDashStatus.textContent = `ACTIVE ${state.dashActiveLeft.toFixed(1)}s`;
      dom.hudDashStatus.className = 'hud-dash-status hud-dash-status--active';
      dom.hudDashFill.className = 'hud-dash-fill hud-dash-fill--active';
      dom.hudDashFill.style.transform = `scaleX(${Math.max(0, state.dashActiveLeft / DASH_DURATION)})`;
    } else if (state.dashCooldownLeft > 0) {
      dom.hudDashStatus.textContent = `COOLING ${state.dashCooldownLeft.toFixed(1)}s`;
      dom.hudDashStatus.className = 'hud-dash-status hud-dash-status--cooldown';
      dom.hudDashFill.className = 'hud-dash-fill hud-dash-fill--cooldown';
      const pct = 1 - state.dashCooldownLeft / DASH_COOLDOWN;
      dom.hudDashFill.style.transform = `scaleX(${Math.max(0, Math.min(1, pct))})`;
    } else {
      dom.hudDashStatus.textContent = 'READY [Shift]';
      dom.hudDashStatus.className = 'hud-dash-status';
      dom.hudDashFill.className = 'hud-dash-fill';
      dom.hudDashFill.style.transform = 'scaleX(1)';
    }
  }

  function updateContextPrompt() {
    if (state.mode !== 'PLAYING') {
      dom.contextPrompt.hidden = true;
      return;
    }
    const target = findNearbyTarget();
    if (!target) {
      dom.contextPrompt.hidden = true;
      return;
    }

    if (target.type === 'station') {
      const g = GIFT_BY_ID[target.station.giftId];
      if (state.carryingGift) {
        dom.contextPrompt.textContent = `Carrying ${GIFT_BY_ID[state.carryingGift].name} — Deliver to a House`;
      } else {
        dom.contextPrompt.textContent = `[SPACE] Pick up ${g.name}`;
      }
      dom.contextPrompt.hidden = false;
    } else if (target.type === 'house') {
      const h = target.house;
      if (h.delivered) {
        dom.contextPrompt.textContent = `${h.name} — Delivery Complete`;
      } else if (state.carryingGift) {
        const held = GIFT_BY_ID[state.carryingGift];
        dom.contextPrompt.textContent = `[SPACE] Deliver ${held.name} to ${h.name}`;
      } else {
        const req = GIFT_BY_ID[h.requestedGift];
        dom.contextPrompt.textContent = `${h.name} wants ${req.name} (Visit Toy Factory)`;
      }
      dom.contextPrompt.hidden = false;
    }
  }

  function updatePlaying(dt) {
    // 1. Countdown Timer
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      endGame();
      return;
    }

    // 2. Dash & Cooldown Timers
    if (state.dashActiveLeft > 0) {
      state.dashActiveLeft -= dt;
      if (state.dashActiveLeft <= 0) {
        state.dashActiveLeft = 0;
        state.dashCooldownLeft = DASH_COOLDOWN;
      } else if (Math.random() < 0.65) {
        state.particles.push({
          x: state.rudolph.x + (Math.random() - 0.5) * 10,
          y: state.rudolph.y + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 35,
          vy: (Math.random() - 0.5) * 35,
          life: 0.35,
          maxLife: 0.35,
          size: 3,
          color: Math.random() < 0.55 ? '#7dd3fc' : '#facc15',
        });
      }
    } else if (state.dashCooldownLeft > 0) {
      state.dashCooldownLeft = Math.max(0, state.dashCooldownLeft - dt);
    }

    // 3. Movement Input
    let ix = 0;
    let iy = 0;
    if (state.keys.has('ArrowLeft') || state.keys.has('KeyA') || state.keys.has('TouchLeft')) ix -= 1;
    if (state.keys.has('ArrowRight') || state.keys.has('KeyD') || state.keys.has('TouchRight')) ix += 1;
    if (state.keys.has('ArrowUp') || state.keys.has('KeyW') || state.keys.has('TouchUp')) iy -= 1;
    if (state.keys.has('ArrowDown') || state.keys.has('KeyS') || state.keys.has('TouchDown')) iy += 1;

    if (ix !== 0 && iy !== 0) {
      const inv = 1 / Math.SQRT2;
      ix *= inv;
      iy *= inv;
    }

    const spd = state.dashActiveLeft > 0 ? DASH_SPEED : BASE_SPEED;
    moveSanta(ix * spd, iy * spd, dt);

    // 4. House celebration timers & chimney smoke
    state.houses.forEach((h) => {
      if (h.celebrateTimer > 0) h.celebrateTimer = Math.max(0, h.celebrateTimer - dt);
    });

    if (Math.random() < 0.14) {
      // Chimney smoke from factory & random houses
      const src = Math.random() < 0.35
        ? { x: (FACTORY_DEF.col + 0.32) * TILE_SIZE, y: FACTORY_DEF.row * TILE_SIZE + 2 }
        : (() => {
            const h = state.houses[Math.floor(Math.random() * state.houses.length)];
            return { x: h.col * TILE_SIZE + 72, y: h.row * TILE_SIZE + 4 };
          })();
      state.smokePuffs.push({
        x: src.x,
        y: src.y,
        vy: -16 - Math.random() * 10,
        vx: 5 + Math.random() * 8,
        life: 1.5,
        maxLife: 1.5,
        size: 5,
      });
    }

    for (let i = state.smokePuffs.length - 1; i >= 0; i--) {
      const p = state.smokePuffs[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) state.smokePuffs.splice(i, 1);
    }

    // 5. Particles & Floating Text
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.y -= 26 * dt;
      ft.life -= dt;
      if (ft.life <= 0) state.floatingTexts.splice(i, 1);
    }

    // 6. Toast timer
    if (state.toastTimer > 0) {
      state.toastTimer -= dt;
      if (state.toastTimer <= 0) {
        dom.gameToast.hidden = true;
      }
    }

    updateHUD();
    updateContextPrompt();
  }

  function updateSnowflakes(dt) {
    for (let i = 0; i < state.snowflakes.length; i++) {
      const f = state.snowflakes[i];
      f.y += f.vy * dt;
      f.x += f.vx * dt;
      if (f.y > VIEW_H) {
        f.y = -4;
        f.x = Math.random() * VIEW_W;
      }
      if (f.x < 0) f.x += VIEW_W;
      if (f.x > VIEW_W) f.x -= VIEW_W;
    }
  }

  /* ------------------------------------------------------------------------
     10. WORLD & MINIMAP & START-SCREEN BACKDROP RENDERERS
     ------------------------------------------------------------------------ */

  function renderGameWorld(nowMs) {
    const ctx = dom.gameCanvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    // Camera clamped smoothly to map bounds
    const camX = Math.max(0, Math.min(WORLD_W - VIEW_W, Math.round(state.santa.x - VIEW_W / 2)));
    const camY = Math.max(0, Math.min(WORLD_H - VIEW_H, Math.round(state.santa.y - VIEW_H / 2)));

    ctx.fillStyle = '#091224';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.save();
    ctx.translate(-camX, -camY);

    // 1. Draw Base Map Tiles
    const startCol = Math.max(0, Math.floor(camX / TILE_SIZE));
    const endCol = Math.min(MAP_COLS - 1, Math.ceil((camX + VIEW_W) / TILE_SIZE));
    const startRow = Math.max(0, Math.floor(camY / TILE_SIZE));
    const endRow = Math.min(MAP_ROWS - 1, Math.ceil((camY + VIEW_H) / TILE_SIZE));

    const lamps = [];

    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const ch = RAW_MAP[r][c];
        const tx = c * TILE_SIZE;
        const ty = r * TILE_SIZE;

        if (ch === 'P') {
          ctx.drawImage(SPRITES.tiles.plaza, tx, ty);
        } else {
          ctx.drawImage(SPRITES.tiles.path, tx, ty);
        }

        if (ch === '#' || ch === 'T') {
          ctx.drawImage(SPRITES.tiles.tree, tx, ty);
        } else if (ch === 'W') {
          ctx.drawImage(SPRITES.tiles.wall, tx, ty);
          // Animated twinkling Christmas lights on snow walls
          const blink = Math.floor(nowMs / 450 + c + r) % 3;
          const colors = ['#ef4444', '#facc15', '#38bdf8'];
          ctx.fillStyle = colors[blink];
          ctx.fillRect(tx + 12, ty + 16, 4, 4);
          ctx.fillStyle = colors[(blink + 1) % 3];
          ctx.fillRect(tx + 30, ty + 16, 4, 4);
        } else if (ch === 'F') {
          ctx.drawImage(SPRITES.tiles.fence, tx, ty);
        } else if (ch === 'R') {
          ctx.drawImage(SPRITES.tiles.rock, tx, ty);
        } else if (ch === 'L') {
          ctx.drawImage(SPRITES.tiles.lamp, tx, ty);
          lamps.push({ x: tx + 24, y: ty + 14 });
        } else if (ch === 'C') {
          ctx.drawImage(SPRITES.tiles.cane, tx, ty);
        }
      }
    }

    // 2. Draw Toy Factory & Gift Station Pads
    const fx = FACTORY_DEF.col * TILE_SIZE;
    const fy = FACTORY_DEF.row * TILE_SIZE;
    ctx.drawImage(SPRITES.factory, fx, fy);

    // Toy Factory banner plaque
    ctx.fillStyle = 'rgba(9, 18, 36, 0.88)';
    ctx.fillRect(fx + 14, fy - 22, 116, 18);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(fx + 14, fy - 22, 116, 18);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('TOY FACTORY', fx + 72, fy - 9);

    // 5 Gift Pads in front of Toy Factory
    GIFT_STATIONS.forEach((st) => {
      const g = GIFT_BY_ID[st.giftId];
      const bob = Math.round(Math.sin(nowMs / 280 + st.col) * 2);

      // Glowing pad base
      ctx.fillStyle = 'rgba(15, 29, 56, 0.78)';
      ctx.fillRect(st.x - 19, st.y - 17, 38, 34);
      ctx.strokeStyle = g.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(st.x - 19, st.y - 17, 38, 34);

      // Gift sprite
      ctx.drawImage(SPRITES.gifts[g.id], st.x - 16, st.y - 16 + bob, 32, 32);
    });

    // 3. Draw Gingerbread Houses & Request Signboards
    state.houses.forEach((h) => {
      const hx = h.col * TILE_SIZE;
      const hy = h.row * TILE_SIZE;

      // Subtle warm glow on doorstep
      ctx.fillStyle = h.delivered ? 'rgba(34, 197, 94, 0.22)' : 'rgba(250, 204, 21, 0.16)';
      ctx.fillRect(hx + 28, hy + TILE_SIZE * 2, 40, 24);

      ctx.drawImage(SPRITES.houses[h.variant], hx, hy);

      // Chimney smoke puffs (drawn behind roof sign)
      // Animated string lights on eaves
      const lightPhase = Math.floor(nowMs / 380 + h.id) % 3;
      const eaveColors = ['#ef4444', '#facc15', '#38bdf8'];
      for (let lx = 8; lx < 88; lx += 14) {
        ctx.fillStyle = eaveColors[(lightPhase + lx) % 3];
        ctx.fillRect(hx + lx, hy + 42, 4, 4);
      }

      // Signboard above house showing requested gift or completion check
      const signX = hx + 48;
      const signY = hy - 14;
      if (h.delivered) {
        ctx.fillStyle = '#14532d';
        ctx.fillRect(signX - 24, signY - 14, 48, 22);
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2;
        ctx.strokeRect(signX - 24, signY - 14, 48, 22);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('DONE', signX, signY + 1);
      } else {
        const req = GIFT_BY_ID[h.requestedGift];
        const pulse = Math.round(Math.sin(nowMs / 320 + h.id) * 2);
        ctx.fillStyle = 'rgba(15, 29, 56, 0.94)';
        ctx.fillRect(signX - 18, signY - 18 + pulse, 36, 34);
        ctx.strokeStyle = req.accent;
        ctx.lineWidth = 2;
        ctx.strokeRect(signX - 18, signY - 18 + pulse, 36, 34);
        ctx.drawImage(SPRITES.gifts[req.id], signX - 14, signY - 15 + pulse, 28, 28);
      }
    });

    // 4. Chimney Smoke Puffs
    state.smokePuffs.forEach((p) => {
      ctx.globalAlpha = Math.max(0, (p.life / p.maxLife) * 0.55);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    });
    ctx.globalAlpha = 1;

    // 5. Draw Rudolph & Santa (Depth-sorted by Y)
    const actors = [
      { kind: 'rudolph', y: state.rudolph.y },
      { kind: 'santa', y: state.santa.y },
    ].sort((a, b) => a.y - b.y);

    actors.forEach((actor) => {
      if (actor.kind === 'rudolph') {
        const frame = Math.floor(state.rudolph.walkTimer) % 2;
        const spr = SPRITES.rudolph[state.rudolph.dir][frame];

        // Ground shadow
        ctx.fillStyle = 'rgba(9, 18, 36, 0.35)';
        ctx.fillRect(Math.round(state.rudolph.x - 11), Math.round(state.rudolph.y + 11), 22, 6);

        // Glowing red nose halo (stronger during Reindeer Dash!)
        const noseGlowR = state.dashActiveLeft > 0 ? 28 : 14;
        const grad = ctx.createRadialGradient(
          state.rudolph.x, state.rudolph.y - 4, 2,
          state.rudolph.x, state.rudolph.y - 4, noseGlowR
        );
        grad.addColorStop(0, state.dashActiveLeft > 0 ? 'rgba(250, 204, 21, 0.65)' : 'rgba(239, 68, 68, 0.45)');
        grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(state.rudolph.x, state.rudolph.y - 4, noseGlowR, 0, Math.PI * 2);
        ctx.fill();

        ctx.drawImage(spr, Math.round(state.rudolph.x - 17), Math.round(state.rudolph.y - 18));
      } else {
        const frame = state.santa.moving ? Math.floor(state.santa.walkTimer) % 2 : 0;
        const spr = SPRITES.santa[state.santa.dir][frame];

        // Ground shadow
        ctx.fillStyle = 'rgba(9, 18, 36, 0.38)';
        ctx.fillRect(Math.round(state.santa.x - 12), Math.round(state.santa.y + 12), 24, 6);

        // Dash aura ring
        if (state.dashActiveLeft > 0) {
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.8)';
          ctx.lineWidth = 2;
          ctx.strokeRect(
            Math.round(state.santa.x - 18),
            Math.round(state.santa.y - 18),
            36,
            36
          );
        }

        ctx.drawImage(spr, Math.round(state.santa.x - 18), Math.round(state.santa.y - 20));

        // Miniature carried gift bobbing beside Santa
        if (state.carryingGift) {
          const g = GIFT_BY_ID[state.carryingGift];
          ctx.drawImage(
            SPRITES.gifts[g.id],
            Math.round(state.santa.x + 8),
            Math.round(state.santa.y - 24),
            18,
            18
          );
        }
      }
    });

    // 6. Warm Street Lamp Light Pools
    lamps.forEach((lamp) => {
      const grad = ctx.createRadialGradient(lamp.x, lamp.y, 4, lamp.x, lamp.y, 64);
      grad.addColorStop(0, 'rgba(250, 204, 21, 0.25)');
      grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 64, 0, Math.PI * 2);
      ctx.fill();
    });

    // 7. Particles & Floating Score Text
    state.particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    });
    ctx.globalAlpha = 1;

    state.floatingTexts.forEach((ft) => {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = 'bold 14px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#091224';
      ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    });
    ctx.globalAlpha = 1;

    ctx.restore();

    // 8. Foreground Falling Snow Overlay (Viewport space)
    ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
    state.snowflakes.forEach((f) => {
      ctx.fillRect(Math.round(f.x), Math.round(f.y), f.r, f.r);
    });
  }

  function renderMinimap() {
    if (!state.showMinimap) return;
    const mc = dom.minimapCanvas;
    const ctx = mc.getContext('2d');
    const cell = 8; // 25*8 = 200, 19*8 = 152

    ctx.fillStyle = '#091224';
    ctx.fillRect(0, 0, mc.width, mc.height);

    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const ch = RAW_MAP[r][c];
        if (ch === '.' || ch === 'P') {
          ctx.fillStyle = ch === 'P' ? '#334155' : '#1e293b';
        } else if (ch === 'H') {
          ctx.fillStyle = '#92400e';
        } else if (ch === 'T' || ch === '#') {
          ctx.fillStyle = '#14532d';
        } else {
          ctx.fillStyle = '#475569';
        }
        ctx.fillRect(c * cell, r * cell, cell, cell);
      }
    }

    // Toy Factory highlight
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(
      FACTORY_DEF.col * cell,
      FACTORY_DEF.row * cell,
      FACTORY_DEF.wTiles * cell,
      FACTORY_DEF.hTiles * cell
    );

    // Houses status markers
    state.houses.forEach((h) => {
      ctx.fillStyle = h.delivered ? '#22c55e' : '#facc15';
      ctx.fillRect(h.col * cell + 2, h.row * cell + 2, cell * 2 - 4, cell * 2 - 4);
    });

    // Santa dot
    const sx = (state.santa.x / TILE_SIZE) * cell;
    const sy = (state.santa.y / TILE_SIZE) * cell;
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(Math.round(sx - 3), Math.round(sy - 3), 6, 6);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(sx - 3), Math.round(sy - 3), 6, 6);
  }

  function renderStartBackdrop(nowMs) {
    const canvas = dom.startBgCanvas;
    const w = 480;
    const h = 270;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    // 1. Midnight sky gradient bands (pixel-art stepped sky)
    const bands = ['#071022', '#0a162e', '#0e2040', '#132a52', '#1a3666'];
    bands.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(0, i * 34, w, 34);
    });

    // Crescent Moon
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(402, 24, 20, 20);
    ctx.fillStyle = '#0a162e';
    ctx.fillRect(408, 22, 16, 16);

    // Twinkling pixel stars
    for (let i = 0; i < 36; i++) {
      const sx = (i * 53 + 17) % w;
      const sy = (i * 29 + 11) % 120;
      const twinkle = Math.floor(nowMs / 450 + i) % 3 === 0;
      ctx.fillStyle = twinkle ? '#fef08a' : '#bae6fd';
      ctx.fillRect(sx, sy, twinkle ? 2 : 1, twinkle ? 2 : 1);
    }

    // Distant snow-capped peaks
    for (let pxX = -20; pxX < w + 40; pxX += 90) {
      for (let row = 0; row < 55; row++) {
        const span = row * 2;
        ctx.fillStyle = row < 16 ? '#e2e8f0' : '#1e3a68';
        ctx.fillRect(pxX + 45 - row, 110 + row, span, 1);
      }
    }

    // Background pine tree ridge
    for (let tx = 8; tx < w; tx += 22) {
      const th = 22 + (tx % 15);
      ctx.fillStyle = '#14532d';
      ctx.fillRect(tx - 6, 165 - th, 12, th);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(tx - 4, 165 - th, 8, 4);
    }

    // Rolling snow village ground
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 165, w, 105);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 174, w, 96);
    // Village snow road
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 220, w, 26);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 223, w, 20);

    // Toy Factory & Gingerbread Houses along the village lane
    ctx.drawImage(SPRITES.factory, 26, 124);
    ctx.drawImage(SPRITES.houses[0], 190, 126);
    ctx.drawImage(SPRITES.houses[2], 318, 126);

    // Street lamps & pine trees between buildings
    ctx.drawImage(SPRITES.tiles.lamp, 162, 168, 32, 32);
    ctx.drawImage(SPRITES.tiles.lamp, 294, 168, 32, 32);
    ctx.drawImage(SPRITES.tiles.tree, 424, 160, 40, 40);

    // Animated Santa & Rudolph trotting across the village road!
    const cycle = (nowMs / 18) % (w + 120);
    const rx = cycle - 50;
    const sx = rx - 30;
    const frame = Math.floor(nowMs / 170) % 2;
    ctx.drawImage(SPRITES.rudolph.right[frame], Math.round(rx), 210);
    ctx.drawImage(SPRITES.santa.right[frame], Math.round(sx), 208);

    // Foreground pixel snowfall
    ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
    for (let i = 0; i < state.snowflakes.length; i++) {
      const f = state.snowflakes[i];
      ctx.fillRect(Math.round((f.x / VIEW_W) * w), Math.round((f.y / VIEW_H) * h), 2, 2);
    }
  }

  /* ------------------------------------------------------------------------
     11. MAIN ANIMATION LOOP & INPUT WIRING
     ------------------------------------------------------------------------ */

  let lastTs = 0;
  function tick(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    updateSnowflakes(dt);

    if (state.screen === 'start') {
      renderStartBackdrop(ts);
    } else if (state.screen === 'game') {
      if (state.mode === 'PLAYING') {
        updatePlaying(dt);
      }
      renderGameWorld(ts);
      renderMinimap();
    }

    requestAnimationFrame(tick);
  }

  function setupInputs() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (state.screen === 'game') e.preventDefault();
      }

      if (e.code === 'Escape') {
        if (state.screen === 'game') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (e.code === 'KeyM') {
        if (state.screen === 'game' && state.mode === 'PLAYING') {
          e.preventDefault();
          toggleMinimap();
        }
        return;
      }

      if (e.code === 'Space') {
        if (state.screen === 'game' && state.mode === 'PLAYING' && !e.repeat) {
          e.preventDefault();
          handleInteract();
        }
        return;
      }

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (state.screen === 'game' && state.mode === 'PLAYING' && !e.repeat) {
          activateDash();
        }
        return;
      }

      state.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      state.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      state.keys.clear();
    });

    // Touch D-Pad & Action Buttons
    const dirMap = {
      up: 'TouchUp',
      down: 'TouchDown',
      left: 'TouchLeft',
      right: 'TouchRight',
    };

    document.querySelectorAll('.touch-btn').forEach((btn) => {
      const code = dirMap[btn.getAttribute('data-dir')];
      const press = (ev) => {
        ev.preventDefault();
        state.keys.add(code);
      };
      const release = (ev) => {
        ev.preventDefault();
        state.keys.delete(code);
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    });

    document.getElementById('touch-interact').addEventListener('click', () => handleInteract());
    document.getElementById('touch-dash').addEventListener('click', () => activateDash());
  }

  function setupButtons() {
    const click = (id, fn) => {
      document.getElementById(id).addEventListener('click', () => {
        AudioEngine.ensureContext();
        AudioEngine.playButton();
        fn();
      });
    };

    // Start Screen
    click('btn-play', () => {
      AudioEngine.startMusic();
      showScreen('briefing');
    });
    click('btn-how-to-play', () => showScreen('howto'));
    click('btn-settings', () => {
      updateSettingsUI();
      showScreen('settings');
    });

    // Briefing Screen
    click('btn-briefing-back', () => showScreen('start'));
    click('btn-begin-rush', () => resetAndStartGame());

    // How To Play Screen
    click('btn-howto-back', () => showScreen('start'));

    // Settings Screen
    click('toggle-music', () => {
      AudioEngine.musicEnabled = !AudioEngine.musicEnabled;
      saveAudioPrefs();
      updateSettingsUI();
      if (AudioEngine.musicEnabled) {
        AudioEngine.startMusic();
      } else {
        AudioEngine.stopMusic();
      }
    });

    click('toggle-sfx', () => {
      AudioEngine.sfxEnabled = !AudioEngine.sfxEnabled;
      saveAudioPrefs();
      updateSettingsUI();
    });

    click('btn-settings-back', () => {
      if (state.previousScreen === 'game') {
        showScreen('game');
        dom.modalPause.hidden = false;
      } else {
        showScreen('start');
      }
    });

    // Gameplay HUD Buttons
    click('btn-minimap-toggle', () => toggleMinimap());
    click('btn-help', () => openHelpModal());
    click('btn-pause', () => togglePause(true));

    // Help Modal
    click('btn-help-close', () => closeHelpModal());

    // Pause Modal
    click('btn-resume', () => togglePause(false));
    click('btn-restart', () => resetAndStartGame());
    click('btn-pause-settings', () => {
      dom.modalPause.hidden = true;
      updateSettingsUI();
      showScreen('settings');
    });
    click('btn-pause-menu', () => {
      state.mode = 'MENU';
      dom.modalPause.hidden = true;
      showScreen('start');
    });

    // End Screen
    click('btn-play-again', () => resetAndStartGame());
    click('btn-end-menu', () => {
      state.mode = 'MENU';
      showScreen('start');
    });
  }

  /* ------------------------------------------------------------------------
     12. INITIALIZATION
     ------------------------------------------------------------------------ */

  function init() {
    if (window.__SLEIGH_WHAT_INITIALIZED__) return;
    window.__SLEIGH_WHAT_INITIALIZED__ = true;
    initAllSprites();
    initSnowflakes();
    loadPersistence();
    populateGiftLegends();
    updateSettingsUI();
    updateBestScoreLabel();
    setupInputs();
    setupButtons();
    showScreen('start');
    requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

