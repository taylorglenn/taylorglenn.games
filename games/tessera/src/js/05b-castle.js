// ===== Thornwall Castle =====
// Every level of every building is an ASCII floor plan, and buildCastle() turns the plans into stone.
//
//   #  wall              .  floor (passage)              a–z  floor of a named room (see each legend)
//   D  doorway           W  window                       S    secret passage behind a bookcase
//   =  battlement        _  open-air floor (roofs, wall walks)
//   o  open to the level below (stairwells, the library's double-height void)
//   ^ v < >  stairs that rise one storey in that direction          (space)  nothing here

const TILE = 2;
const STOREY = 5;
const SLAB = 0.5;
const CASTLE_LEVELS = [-1, 0, 1, 2, 3];
const CASTLE = { name: 'Thornwall Castle', center: { x: 40, z: -118 }, width: 64, depth: 48, plateau: null, plan: null };
const CASTLE_ORIGIN = { x: CASTLE.center.x - (CASTLE.width * TILE) / 2, z: CASTLE.center.z - (CASTLE.depth * TILE) / 2 };
const MOAT = { apron: 10, innerBank: 15, outerFloor: 24, outerBank: 34, floor: -2.5 };
const LEVEL_NAMES = { [-1]: 'below ground', 0: 'ground floor', 1: 'first floor', 2: 'second floor', 3: 'rooftop' };
const WALL_WALK = { title: 'The Wall Walk', subtitle: 'Thornwall Castle', indoor: false };
const COURTYARD = { title: 'The Courtyard', subtitle: 'Thornwall Castle', indoor: false };
SITES.castle = CASTLE.center;

const levelElevation = (level) => CASTLE.plateau + 0.3 + level * STOREY;
const tileToWorldX = (u) => CASTLE_ORIGIN.x + u * TILE;
const tileToWorldZ = (v) => CASTLE_ORIGIN.z + v * TILE;

// ----- Floor plans -----

const KEEP = {
  building: 'The Keep',
  at: [19, 6],
  legend: {
    i: 'The Wine Cellar', d: 'The Dungeon', j: 'The Dungeon Cells', z: 'The Vault', a: 'The Crypt',
    p: 'The Pantry', s: 'The Grand Stair', r: 'The Guard Room', k: 'The Kitchens', g: 'The Great Hall', t: 'The Hall of Banners',
    m: 'The Map Room', q: 'The Guest Chambers', l: 'The Library', h: 'The Throne Room', c: 'The Council Chamber',
    w: 'The Scriptorium', u: 'The Solar', y: 'The Library Gallery', n: 'The Long Gallery', b: 'The Lord’s Bedchamber',
    _: 'The Keep Roof',
  },
  levels: {
    [-1]: [
      '##########################',
      '#iiiiii#jjj#jjj#jj#zzzzzz#',
      '#iiiiii#jjj#jjj#jj#zzzzzz#',
      '#iiiiii#jjj#jjj#jj#zzzzzz#',
      '#iiiiii##D###D###D#zzzzzz#',
      '#iiiiii#dddddddddd#zzzzzz#',
      '#i>>>>i#ddddddddddSzzzzzz#',
      '#iiiiii#dddddddddd#zzzzzz#',
      '#iiiiii#dddddddddd########',
      '#iiiiiiDdddddddddd#aaaaaa#',
      '#iiiiii#dddddddddd#aaaaaa#',
      '#iiiiii#dddddddddd#aaaaaa#',
      '#iiiiii#ddddddddddDaaaaaa#',
      '#iiiiii##D###D###D#aaaaaa#',
      '#iiiiii#jjj#jjj#jj#aaaaaa#',
      '#iiiiii#jjj#jjj#jj#aaaaaa#',
      '#iiiiii#jjj#jjj#jj#aaaaaa#',
      '##########################',
    ],
    0: [
      '##WW##WW####WW####WW##WW##',
      '#pppppp#ssssssssss#rrrrrr#',
      '#pppppp#ssssssssss#rrrrrr#',
      '#pppppp#ss>>>>ssss#rrrrrr#',
      '#ppppppDssssssssssDrrrrrr#',
      '#pppppp#ssssssssss#rrrrrr#',
      '#poooop#ssssssssss#rrrrrr#',
      '###D########DD########D###',
      '#kkkkkk#gggggggggg#tttttt#',
      '#kkkkkk#gggggggggg#tttttt#',
      'Wkkkkkk#gggggggggg#ttttttW',
      '#kkkkkk#gggggggggg#tttttt#',
      '#kkkkkkDggggggggggDtttttt#',
      '#kkkkkk#gggggggggg#tttttt#',
      'Dkkkkkk#gggggggggg#ttttttW',
      '#kkkkkk#gggggggggg#tttttt#',
      '#kkkkkk#gggggggggg#tttttt#',
      '##WW##WW####DD####WW##WW##',
    ],
    1: [
      '##WW##WW####WW####WW##WW##',
      '#mmmmmm#ssssssssss#qqqqqq#',
      '#mmmmmm#ssssssssss#qqqqqq#',
      '#mmmmmm#ssoooossss#qqqqqq#',
      '#mmmmmmDss<<<<ssssDqqqqqq#',
      '#mmmmmm#ssssssssss#qqqqqq#',
      '#mmmmmm#ssssssssss#qqqqqq#',
      '##S#########DD########D###',
      '#llllll#hhhhhhhhhh#cccccc#',
      '#llllll#hhhhhhhhhh#cccccc#',
      'Wllllll#hhhhhhhhhh#ccccccW',
      '#llllll#hhhhhhhhhh#cccccc#',
      '#llllllDhhhhhhhhhhDcccccc#',
      '#llllll#hhhhhhhhhh#cccccc#',
      'Wllllll#hhhhhhhhhh#ccccccW',
      '#llllll#hhhhhhhhhh#cccccc#',
      '#llllll#hhhhhhhhhh#cccccc#',
      '##WW##WW####WW####WW##WW##',
    ],
    2: [
      '##WW##WW####WW####WW##WW##',
      '#wwwwww#ssssssssss#uuuuuu#',
      '#wwwwww#ssssssssss#uuuuuu#',
      '#wwwwww#ss>>>>ssss#uuuuuu#',
      '#wwwwwwDssoooossssDuuuuuu#',
      '#wwwwww#ssssssssss#uuuuuu#',
      '#wwwwww#ssssssssss#uuuuuu#',
      '###D########DD########D###',
      '#yyyyyy#nnnnnnnnnn#bbbbbb#',
      '#yyyyyy#nnnnnnnnnn#bbbbbb#',
      'Wyooooy#nnnnnnnnnn#bbbbbbW',
      '#yooooy#nnnnnnnnnn#bbbbbb#',
      '#yooooyDnnnnnnnnnnDbbbbbb#',
      '#yooooy#nnnnnnnnnn#bbbbbb#',
      'Wyooooy#nnnnnnnnnn#bbbbbbW',
      '#yyyyyy#nnnnnnnnnn#bbbbbb#',
      '#yyyyyy#nnnnnnnnnn#bbbbbb#',
      '##WW##WW####WW####WW##WW##',
    ],
    3: [
      '==========================',
      '=________________________=',
      '=________________________=',
      '=_________oooo___________=',
      ...Array(13).fill('=________________________='),
      '==========================',
    ],
  },
};

// Drawn as the north-west tower; the other three are mirror images.
const TOWER_LEVELS = {
  0: [
    '########',
    '#aaaaaa#',
    '#^aaaaa#',
    '#^aaaaa#',
    '#^aaaaa#',
    '#^aaaaaD',
    '#aaaaaa#',
    '########',
  ],
  1: [
    '###WW###',
    '#bbbbbb#',
    '#obbbbv#',
    'Wobbbbv#',
    'Wobbbbv#',
    '#obbbbv#',
    '#bbbbbb#',
    '########',
  ],
  2: [
    '###WW###',
    '#ccccccD',
    '#^cccco#',
    'W^cccco#',
    'W^cccco#',
    '#^cccco#',
    '#cccccc#',
    '#D######',
  ],
  3: [
    '========',
    '=______=',
    '=o_____=',
    '=o_____=',
    '=o_____=',
    '=o_____=',
    '=______=',
    '========',
  ],
};

const TOWERS = [
  { building: 'The Watch Tower', at: [0, 0], levels: TOWER_LEVELS,
    legend: { a: 'The Armory', b: 'The Fletcher’s Loft', c: 'The Watch Room', _: 'The Watch Tower Roof' } },
  { building: 'The Alchemist’s Tower', at: [56, 0], flipX: true, levels: TOWER_LEVELS,
    legend: { a: 'The Herb Store', b: 'The Alchemist’s Workshop', c: 'The Alchemist’s Study', _: 'The Alchemist’s Tower Roof' } },
  { building: 'The Bell Tower', at: [0, 40], flipZ: true, levels: TOWER_LEVELS,
    legend: { a: 'The Storeroom', b: 'The Guards’ Bunks', c: 'The Bell Chamber', _: 'The Bell Tower Roof' } },
  { building: 'The Star Tower', at: [56, 40], flipX: true, flipZ: true, levels: TOWER_LEVELS,
    legend: { a: 'The Old Storeroom', b: 'The Astronomer’s Room', c: 'The Stargazer’s Loft', _: 'The Star Tower Roof' } },
];

const GATEHOUSE = {
  building: 'The Gatehouse',
  at: [25, 40],
  legend: { g: 'The West Guardroom', h: 'The East Guardroom', '.': 'The Gate Passage', m: 'The Winch Room', _: 'The Gatehouse Roof' },
  levels: {
    0: [
      '#####DDDD#####',
      '#ggg#....#hhh#',
      '#^gg#....#hh^#',
      '#^ggD....Dhh^#',
      '#^gg#....#hh^#',
      '#ggg#....#hhh#',
      '#ggg#....#hhh#',
      '#####DDDD#####',
    ],
    1: [
      '##############',
      '#mmmmmmmmmmmm#',
      '#o^mmmmmmmm^o#',
      '#o^mmmmmmmm^o#',
      '#o^mmmmmmmm^o#',
      '#mmmmmmmmmmmm#',
      '#mmmmmmmmmmmm#',
      '##WW##WW##WW##',
    ],
    2: [
      '==============',
      '=____________=',
      '=_o________o_=',
      '=_o________o_=',
      '=_o________o_=',
      '=____________=',
      '______________',
      '==============',
    ],
  },
};

const COURTYARD_BUILDINGS = [
  { building: 'The Stables', at: [2, 12], roof: 'pitched', legend: { s: 'The Stables' }, levels: { 0: [
    '########',
    '#ssssss#',
    '#ssssssD',
    '#ssssssD',
    '#ssssss#',
    '#ssssss#',
    '#ssssssD',
    '#ssssssD',
    '#ssssss#',
    '#ssssss#',
    '#ssssss#',
    '########',
  ] } },
  { building: 'The Barracks', at: [2, 27], roof: 'pitched', legend: { b: 'The Barracks' }, levels: { 0: [
    '########',
    '#bbbbbb#',
    '#bbbbbb#',
    '#bbbbbbW',
    '#bbbbbbD',
    '#bbbbbbD',
    '#bbbbbbW',
    '#bbbbbb#',
    '#bbbbbb#',
    '########',
  ] } },
  { building: 'The Smithy', at: [54, 12], roof: 'pitched', legend: { f: 'The Smithy' }, levels: { 0: [
    '########',
    '#ffffff#',
    'Dffffff#',
    'Dffffff#',
    'Dffffff#',
    'Dffffff#',
    '#ffffff#',
    '########',
  ] } },
  { building: 'The Chapel', at: [52, 26], roof: 'pitched', legend: { c: 'The Chapel' }, levels: { 0: [
    '##########',
    '#cccccccc#',
    'Wcccccccc#',
    '#cccccccc#',
    'Wcccccccc#',
    'Dcccccccc#',
    'Dcccccccc#',
    'Wcccccccc#',
    '#cccccccc#',
    'Wcccccccc#',
    '#cccccccc#',
    '##########',
  ] } },
];

// ----- Composing the site plan -----

const ARROW_RISE = { '>': [1, 0], '<': [-1, 0], v: [0, 1], '^': [0, -1] };
const isArrow = (char) => char in ARROW_RISE;
const isRoomFloor = (char) => /[a-z._DS]/.test(char);

function createEmptyPlan() {
  const levels = new Map();
  for (const level of CASTLE_LEVELS) {
    levels.set(level, {
      chars: Array.from({ length: CASTLE.depth }, () => new Array(CASTLE.width).fill(' ')),
      places: Array.from({ length: CASTLE.depth }, () => new Array(CASTLE.width).fill(null)),
    });
  }
  const charAt = (level, x, z) => levels.get(level)?.chars[z]?.[x] ?? ' ';
  return { levels, charAt, ramps: [], buildings: [] };
}

function paintCell(plan, level, x, z, char, place = null) {
  const grid = plan.levels.get(level);
  grid.chars[z][x] = char;
  grid.places[z][x] = place;
}

function flipChar(char, building) {
  if (building.flipX && (char === '<' || char === '>')) return char === '<' ? '>' : '<';
  if (building.flipZ && (char === '^' || char === 'v')) return char === '^' ? 'v' : '^';
  return char;
}

function stampBuilding(plan, building) {
  const [originX, originZ] = building.at;
  for (const [levelKey, rows] of Object.entries(building.levels)) {
    const level = Number(levelKey);
    const width = rows[0].length;
    rows.forEach((row, rowIndex) => {
      if (row.length !== width) {
        throw new Error(`${building.building}, level ${level}, row ${rowIndex} is ${row.length} tiles wide; expected ${width}`);
      }
      [...row].forEach((char, columnIndex) => {
        if (char === ' ') return;
        const x = originX + (building.flipX ? width - 1 - columnIndex : columnIndex);
        const z = originZ + (building.flipZ ? rows.length - 1 - rowIndex : rowIndex);
        const title = building.legend[char];
        const place = title ? { title, subtitle: `${building.building}, ${LEVEL_NAMES[level]}`, indoor: char !== '_' } : null;
        paintCell(plan, level, x, z, flipChar(char, building), place);
      });
    });
  }
  plan.buildings.push(building);
}

function paintCurtainWalls(plan) {
  for (let z = 0; z < CASTLE.depth; z++) {
    for (let x = 0; x < CASTLE.width; x++) {
      const ring = Math.min(x, z, CASTLE.width - 1 - x, CASTLE.depth - 1 - z);
      if (ring > 1) continue;
      paintCell(plan, 0, x, z, '#');
      paintCell(plan, 1, x, z, '#');
      paintCell(plan, 2, x, z, ring === 0 ? '=' : '_', ring === 0 ? null : WALL_WALK);
    }
  }
}

// Every staircase needs an opening above it and somewhere to step on and off; a typo in a plan fails loudly here.
function findAndCheckRamps(plan) {
  for (const level of CASTLE_LEVELS) {
    const seen = new Set();
    for (let z = 0; z < CASTLE.depth; z++) {
      for (let x = 0; x < CASTLE.width; x++) {
        const char = plan.charAt(level, x, z);
        if (!isArrow(char) || seen.has(`${x},${z}`)) continue;
        const cells = [];
        const queue = [[x, z]];
        seen.add(`${x},${z}`);
        while (queue.length) {
          const [cx, cz] = queue.pop();
          cells.push([cx, cz]);
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const key = `${cx + dx},${cz + dz}`;
            if (!seen.has(key) && plan.charAt(level, cx + dx, cz + dz) === char) {
              seen.add(key);
              queue.push([cx + dx, cz + dz]);
            }
          }
        }
        const xs = cells.map((cell) => cell[0]);
        const zs = cells.map((cell) => cell[1]);
        const ramp = { level, char, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
        const [riseX, riseZ] = ARROW_RISE[char];
        const where = `stairs at level ${level}, tiles ${ramp.minX}–${ramp.maxX} × ${ramp.minZ}–${ramp.maxZ}`;
        for (const [cx, cz] of cells) {
          if (plan.charAt(level + 1, cx, cz) !== 'o') throw new Error(`${where} need an opening (o) above them`);
          const arrival = plan.charAt(level + 1, riseX > 0 ? ramp.maxX + 1 : riseX < 0 ? ramp.minX - 1 : cx, riseZ > 0 ? ramp.maxZ + 1 : riseZ < 0 ? ramp.minZ - 1 : cz);
          const entry = plan.charAt(level, riseX > 0 ? ramp.minX - 1 : riseX < 0 ? ramp.maxX + 1 : cx, riseZ > 0 ? ramp.minZ - 1 : riseZ < 0 ? ramp.maxZ + 1 : cz);
          if (!isRoomFloor(arrival)) throw new Error(`${where} arrive at "${arrival}", which isn't floor`);
          if (!isRoomFloor(entry)) throw new Error(`${where} start from "${entry}", which isn't floor`);
        }
        plan.ramps.push(ramp);
      }
    }
  }
}

function composeCastlePlan() {
  const plan = createEmptyPlan();
  paintCurtainWalls(plan);
  for (const tower of TOWERS) stampBuilding(plan, tower);
  stampBuilding(plan, GATEHOUSE);
  stampBuilding(plan, KEEP);
  for (const building of COURTYARD_BUILDINGS) stampBuilding(plan, building);
  findAndCheckRamps(plan);
  return plan;
}

// ----- The hill, the moat, and where terrain steps aside -----

function castleRectDistance(x, z) {
  const dx = Math.abs(x - CASTLE.center.x) - (CASTLE.width * TILE) / 2;
  const dz = Math.abs(z - CASTLE.center.z) - (CASTLE.depth * TILE) / 2;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
}

function shapeCastleGround(x, z, natural) {
  if (CASTLE.plateau === null) return natural;
  const distance = castleRectDistance(x, z);
  if (distance >= MOAT.outerBank) return natural;
  if (distance < MOAT.apron) return CASTLE.plateau;
  if (distance < MOAT.innerBank) return mix(CASTLE.plateau, MOAT.floor, smoothstep(MOAT.apron, MOAT.innerBank, distance));
  if (distance < MOAT.outerFloor) return MOAT.floor;
  return mix(MOAT.floor, natural, smoothstep(MOAT.outerFloor, MOAT.outerBank, distance));
}

function prepareCastleSite() {
  CASTLE.plateau = Math.round(Math.max(14, shapedHeightAt(CASTLE.center.x, CASTLE.center.z) + 8) * 2) / 2;
  CASTLE.plan = composeCastlePlan();
  const [keepX, keepZ] = KEEP.at;
  addTerrainCutout({
    minX: tileToWorldX(keepX) + 0.1, maxX: tileToWorldX(keepX + KEEP.levels[0][0].length) - 0.1,
    minZ: tileToWorldZ(keepZ) + 0.1, maxZ: tileToWorldZ(keepZ + KEEP.levels[0].length) - 0.1,
  });
}

// ----- Turning plans into stone -----

const CASTLE_SURFACE_COLORS = {
  stone: PALETTE.castleStone, stoneDark: PALETTE.castleStoneDark, flagstone: PALETTE.castleFlagstone,
  wood: PALETTE.castleWood, woodDark: PALETTE.timberDark, roof: PALETTE.castleRoof, iron: PALETTE.iron,
  bronze: PALETTE.bronze, clothRed: PALETTE.bannerRed, clothBlue: PALETTE.bannerBlue, clothGreen: PALETTE.bannerGreen,
  carpet: PALETTE.carpetRed, bedding: PALETTE.bedding, parchment: PALETTE.parchment, hay: PALETTE.hay, soil: PALETTE.soil,
  bookRed: PALETTE.bookRed, bookGreen: PALETTE.bookGreen, bookBlue: PALETTE.bookBlue, bookBrown: PALETTE.bookBrown,
  wax: PALETTE.candleWax, water: PALETTE.wellWater, leaf: PALETTE.leafOak, skinTone: PALETTE.skin,
  sandstone: PALETTE.mesaLight, sandstoneDark: PALETTE.mesaDark, sandstoneShaft: PALETTE.caveRock,
  rope: PALETTE.rope, deepLedge: PALETTE.deepLedge, deepRim: PALETTE.deepRim, lakeWater: PALETTE.lakeWater,
  mushroomStemPale: PALETTE.mushroomStemPale,
  labSteel: PALETTE.labSteel, labFloor: PALETTE.labFloor, labPanel: PALETTE.labPanel, submarine: PALETTE.submarine,
  coralPink: PALETTE.coralPink, coralOrange: PALETTE.coralOrange, coralPurple: PALETTE.coralPurple, coralYellow: PALETTE.coralYellow,
  flowerRed: PALETTE.flowerRed, flowerYellow: PALETTE.flowerYellow, flowerPurple: PALETTE.flowerPurple,
};
const CASTLE_GLOW_COLORS = {
  flame: PALETTE.flame, coals: PALETTE.lavaGlow, potionGreen: PALETTE.potionGreen,
  potionPurple: PALETTE.potionPurple, potionBlue: PALETTE.potionBlue, gold: PALETTE.gold,
  crystalBlue: PALETTE.crystalBlue, crystalViolet: PALETTE.crystalViolet, glowtide: PALETTE.glowtide,
  capMagenta: PALETTE.capMagenta, capCyan: PALETTE.capCyan,
  screen: PALETTE.screenGlow, screenAmber: PALETTE.screenAmber, jellyPink: PALETTE.jellyPink, jellyCyan: PALETTE.jellyCyan,
  growLight: PALETTE.growLight,
};

// Surfaces that are lit but never fall fully into shadow, like a cloud's underside.
const CASTLE_SOFT_GLOW = {};

const castleMaterialCache = new Map();

function castleMaterial(key) {
  if (castleMaterialCache.has(key)) return castleMaterialCache.get(key);
  let material;
  if (key === 'glass') {
    material = new THREE.MeshPhongMaterial({
      color: PALETTE.glassTint, specular: PALETTE.gemSpecular, shininess: 120, transparent: true, opacity: 0.16,
      depthWrite: false, side: THREE.DoubleSide,
    });
  } else if (key in CASTLE_GLOW_COLORS) {
    // Gold isn't a light source, but treasure that faintly glows in a dark vault is the whole point of a vault.
    material = key === 'gold'
      ? new THREE.MeshPhongMaterial({ color: PALETTE.gold, emissive: PALETTE.goldGlint, shininess: 80, flatShading: true })
      : new THREE.MeshBasicMaterial({ color: CASTLE_GLOW_COLORS[key] });
  } else {
    material = new THREE.MeshPhongMaterial({
      color: CASTLE_SURFACE_COLORS[key], specular: PALETTE.castleSpecular, shininess: 8, flatShading: true,
      side: key === 'roof' || key === 'sandstoneShaft' ? THREE.DoubleSide : THREE.FrontSide,
      ...(key in CASTLE_SOFT_GLOW ? { emissive: CASTLE_SOFT_GLOW[key] } : {}),
    });
  }
  castleMaterialCache.set(key, material);
  return material;
}

class MaterialBins {
  constructor() {
    this.bins = new Map();
  }

  add(key, geometry) {
    if (!this.bins.has(key)) this.bins.set(key, []);
    this.bins.get(key).push(geometry);
  }

  toGroup() {
    const group = new THREE.Group();
    for (const [key, geometries] of this.bins) {
      const mesh = new THREE.Mesh(mergeGeometries(geometries), castleMaterial(key));
      const isLightSource = key in CASTLE_GLOW_COLORS && key !== 'gold';
      const seeThrough = key === 'glass';
      mesh.castShadow = !isLightSource && !seeThrough;
      mesh.receiveShadow = !isLightSource && !seeThrough;
      if (seeThrough) mesh.renderOrder = 3;
      group.add(mesh);
    }
    return group;
  }
}

function worldBox(minX, maxX, minY, maxY, minZ, maxZ) {
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

function boxGeometry(b) {
  return box(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ, {
    x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, z: (b.minZ + b.maxZ) / 2,
  });
}

function solidWall(bins, material, b, options) {
  bins.add(material, boxGeometry(b));
  addWall(b, options);
}

function slabMaterialFor(char, level) {
  if (char === ' ' || char === 'o' || char === '#') return null;
  if (char === '_' || char === '=') return 'stoneDark';
  return level <= 0 ? 'flagstone' : 'wood';
}

function buildLevel(plan, level, bins) {
  const elevation = levelElevation(level);
  const wallTop = elevation + STOREY - SLAB;
  const wallBottom = elevation - SLAB - (level === 0 ? 1.2 : 0);
  const cellBox = (x0, x1, z, minY, maxY) => worldBox(tileToWorldX(x0), tileToWorldX(x1), minY, maxY, tileToWorldZ(z), tileToWorldZ(z + 1));

  for (let z = 0; z < CASTLE.depth; z++) {
    let wallRun = -1;
    let slabRun = null;
    for (let x = 0; x <= CASTLE.width; x++) {
      const char = x < CASTLE.width ? plan.charAt(level, x, z) : ' ';

      if (char === '#' && wallRun < 0) wallRun = x;
      if (char !== '#' && wallRun >= 0) {
        solidWall(bins, 'stone', cellBox(wallRun, x, z, wallBottom, wallTop));
        wallRun = -1;
      }

      const slabMaterial = slabMaterialFor(char, level);
      if (slabRun && slabRun.material !== slabMaterial) {
        const slab = cellBox(slabRun.start, x, z, elevation - SLAB, elevation);
        bins.add(slabRun.material, boxGeometry(slab));
        addSlab(slab);
        slabRun = null;
      }
      if (slabMaterial && !slabRun) slabRun = { start: x, material: slabMaterial };

      if (char === 'D' || char === 'S') solidWall(bins, 'stone', cellBox(x, x + 1, z, elevation + 3.2, wallTop));
      if (char === 'W') {
        solidWall(bins, 'stone', cellBox(x, x + 1, z, wallBottom, elevation + 1.1));
        solidWall(bins, 'stone', cellBox(x, x + 1, z, elevation + 3.0, wallTop));
      }
      if (char === '=') {
        solidWall(bins, 'stoneDark', cellBox(x, x + 1, z, elevation, elevation + 1.1));
        if ((x + z) % 2 === 0) solidWall(bins, 'stoneDark', cellBox(x, x + 1, z, elevation + 1.1, elevation + 2.0));
      }
      if (char === 'S') buildSecretBookcase(plan, level, x, z, bins);
    }
  }
}

// A bookcase on each face of the wall gap. It has no collision: lean on it and you're through.
function buildSecretBookcase(plan, level, x, z, bins) {
  const wallRunsAlongX = plan.charAt(level, x - 1, z) === '#' || plan.charAt(level, x + 1, z) === '#';
  const centerX = tileToWorldX(x + 0.5);
  const centerZ = tileToWorldZ(z + 0.5);
  const elevation = levelElevation(level);
  for (const side of [-1, 1]) {
    const facing = wallRunsAlongX ? (side < 0 ? 'n' : 's') : (side < 0 ? 'w' : 'e');
    const offset = TILE / 2 - 0.25;
    placeProp(bins, 'bookshelf', centerX + (wallRunsAlongX ? 0 : side * offset), elevation, centerZ + (wallRunsAlongX ? side * offset : 0),
      facing, { length: TILE, height: 3.2, solid: false });
  }
}

function buildRamps(plan, bins) {
  const steps = 14;
  for (const ramp of plan.ramps) {
    const low = levelElevation(ramp.level);
    const [riseX, riseZ] = ARROW_RISE[ramp.char];
    const minX = tileToWorldX(ramp.minX);
    const maxX = tileToWorldX(ramp.maxX + 1);
    const minZ = tileToWorldZ(ramp.minZ);
    const maxZ = tileToWorldZ(ramp.maxZ + 1);
    const alongX = riseX !== 0;
    const start = alongX ? (riseX > 0 ? minX : maxX) : (riseZ > 0 ? minZ : maxZ);
    const end = alongX ? (riseX > 0 ? maxX : minX) : (riseZ > 0 ? maxZ : minZ);
    const halfStep = STOREY / steps / 2;
    addRamp({
      minX, maxX, minZ, maxZ,
      heightAt: (x, z) => low + STOREY * clamp(((alongX ? x : z) - start) / (end - start), 0, 1) + halfStep,
    });
    for (let k = 0; k < steps; k++) {
      const from = mix(start, end, k / steps);
      const to = mix(start, end, (k + 1) / steps);
      const top = low + (STOREY * (k + 1)) / steps;
      const stepBox = alongX
        ? worldBox(Math.min(from, to), Math.max(from, to), low, top, minZ, maxZ)
        : worldBox(minX, maxX, low, top, Math.min(from, to), Math.max(from, to));
      bins.add('stoneDark', boxGeometry(stepBox));
    }
  }
}

function buildZones(plan) {
  for (const level of CASTLE_LEVELS) {
    const grid = plan.levels.get(level);
    const seen = new Set();
    const elevation = levelElevation(level);
    for (let z = 0; z < CASTLE.depth; z++) {
      for (let x = 0; x < CASTLE.width; x++) {
        const place = grid.places[z][x];
        if (!place || seen.has(`${x},${z}`)) continue;
        let minX = x, maxX = x, minZ = z, maxZ = z;
        const queue = [[x, z]];
        seen.add(`${x},${z}`);
        while (queue.length) {
          const [cx, cz] = queue.pop();
          minX = Math.min(minX, cx); maxX = Math.max(maxX, cx);
          minZ = Math.min(minZ, cz); maxZ = Math.max(maxZ, cz);
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx;
            const nz = cz + dz;
            if (seen.has(`${nx},${nz}`) || grid.places[nz]?.[nx] !== place) continue;
            seen.add(`${nx},${nz}`);
            queue.push([nx, nz]);
          }
        }
        addZone({
          ...place,
          minX: tileToWorldX(minX), maxX: tileToWorldX(maxX + 1), minZ: tileToWorldZ(minZ), maxZ: tileToWorldZ(maxZ + 1),
          minY: elevation - 0.6, maxY: elevation + STOREY - 0.6 + (place.indoor ? 0 : 4),
        });
      }
    }
  }
  addZone({
    ...COURTYARD,
    minX: tileToWorldX(2), maxX: tileToWorldX(CASTLE.width - 2), minZ: tileToWorldZ(2), maxZ: tileToWorldZ(CASTLE.depth - 2),
    minY: CASTLE.plateau - 2, maxY: CASTLE.plateau + 4.4,
  });
}

function isInsideProp(x, y, z) {
  for (const solid of structureWalls.at(x, z)) {
    if (solid.isProp && x > solid.minX - 0.2 && x < solid.maxX + 0.2 && z > solid.minZ - 0.2 && z < solid.maxZ + 0.2
      && y > solid.minY && y < solid.maxY + 0.5) return true;
  }
  return false;
}

// Torches go on room walls at a deterministic but irregular spacing, skipping spots furniture already claims.
function buildTorches(plan, bins) {
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const level of CASTLE_LEVELS) {
    const grid = plan.levels.get(level);
    const elevation = levelElevation(level);
    for (let z = 0; z < CASTLE.depth; z++) {
      for (let x = 0; x < CASTLE.width; x++) {
        const place = grid.places[z][x];
        if (!place?.indoor) continue;
        directions.forEach(([dx, dz], directionIndex) => {
          if (plan.charAt(level, x + dx, z + dz) !== '#') return;
          const hash = Math.imul(x * 73856093 ^ z * 19349663 ^ (level + 2) * 83492791 ^ (directionIndex + 1) * 2654435761, 1) >>> 0;
          if (hash % 6 !== 0) return;
          const faceX = tileToWorldX(x + 0.5) + dx * (TILE / 2 - 0.05);
          const faceZ = tileToWorldZ(z + 0.5) + dz * (TILE / 2 - 0.05);
          if (isInsideProp(faceX - dx * 0.3, elevation + 2.4, faceZ - dz * 0.3)) return;
          const rotation = Math.atan2(-dx, -dz);
          bins.add('iron', box(0.1, 0.1, 0.45, { x: faceX - dx * 0.2, y: elevation + 2.45, z: faceZ - dz * 0.2, ry: rotation, rx: -0.5 }));
          bins.add('flame', ico(0.15, { x: faceX - dx * 0.38, y: elevation + 2.78, z: faceZ - dz * 0.38, sy: 1.5 }));
          TORCH_SPOTS.push({ x: faceX - dx * 0.6, y: elevation + 2.9, z: faceZ - dz * 0.6 });
        });
      }
    }
  }
}

function prismGeometry(width, height, length) {
  const w = width / 2;
  const l = length / 2;
  const corner = {
    a: [-w, 0, -l], b: [-w, 0, l], c: [0, height, l], d: [0, height, -l], e: [w, 0, -l], f: [w, 0, l],
  };
  const faces = ['abc', 'acd', 'efc', 'ecd', 'bfc', 'aed', 'abf', 'afe'];
  const positions = faces.flatMap((face) => [...face].flatMap((name) => corner[name]));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function buildPitchedRoofs(bins) {
  const roofHeight = 3.6;
  const overhang = 0.6;
  for (const building of COURTYARD_BUILDINGS) {
    const rows = building.levels[0];
    const minX = tileToWorldX(building.at[0]);
    const maxX = tileToWorldX(building.at[0] + rows[0].length);
    const minZ = tileToWorldZ(building.at[1]);
    const maxZ = tileToWorldZ(building.at[1] + rows.length);
    const base = levelElevation(0) + STOREY - SLAB;
    const ridgeAlongZ = maxZ - minZ >= maxX - minX;
    const geometry = ridgeAlongZ
      ? prismGeometry(maxX - minX + overhang * 2, roofHeight, maxZ - minZ + overhang * 2)
      : prismGeometry(maxZ - minZ + overhang * 2, roofHeight, maxX - minX + overhang * 2);
    if (!ridgeAlongZ) geometry.rotateY(Math.PI / 2);
    geometry.translate((minX + maxX) / 2, base, (minZ + maxZ) / 2);
    bins.add('roof', geometry);
    addCameraBlocker(worldBox(minX, maxX, base, base + roofHeight, minZ, maxZ));
  }
}

function buildBridge(bins) {
  const halfWidth = 4.2;
  const minX = CASTLE.center.x - halfWidth;
  const maxX = CASTLE.center.x + halfWidth;
  const start = CASTLE_ORIGIN.z + CASTLE.depth * TILE;
  const end = start + MOAT.outerBank + 2;
  const high = levelElevation(0);
  const low = groundHeight(CASTLE.center.x, end);
  const deckAt = (z) => mix(high, low, clamp((z - start) / (end - start), 0, 1));
  addRamp({ minX, maxX, minZ: start, maxZ: end, heightAt: (x, z) => deckAt(z) });
  addZone({ title: 'The Drawbridge', subtitle: CASTLE.name, indoor: false, minX, maxX, minZ: start, maxZ: end, minY: Math.min(high, low) - 3, maxY: Math.max(high, low) + 4 });

  const slope = Math.atan2(high - low, end - start);
  for (let z = start + 0.5; z < end; z += 1.0) {
    bins.add('wood', box(halfWidth * 2, 0.22, 0.92, { x: CASTLE.center.x, y: deckAt(z) - 0.11, z, rx: slope }));
  }
  for (const side of [-1, 1]) {
    const x = CASTLE.center.x + side * (halfWidth - 0.15);
    for (let z = start + 1; z < end; z += 3) {
      bins.add('woodDark', box(0.25, 1.2, 0.25, { x, y: deckAt(z) + 0.6, z }));
      const segmentEnd = Math.min(z + 3, end);
      const midZ = (z + segmentEnd) / 2;
      bins.add('wood', box(0.16, 0.16, segmentEnd - z, { x, y: deckAt(midZ) + 1.1, z: midZ, rx: slope }));
      addWall(worldBox(x - 0.15, x + 0.15, Math.min(deckAt(z), deckAt(segmentEnd)), Math.max(deckAt(z), deckAt(segmentEnd)) + 1.2, z, segmentEnd), { blocksCamera: false });
    }
  }
  for (const z of [start + MOAT.innerBank + 1, start + MOAT.outerFloor - 1]) {
    for (const side of [-1, 1]) {
      const top = deckAt(z) - 0.2;
      bins.add('stoneDark', box(1.4, top - MOAT.floor + 1, 1.4, { x: CASTLE.center.x + side * (halfWidth - 0.8), y: (top + MOAT.floor - 1) / 2, z }));
    }
  }
  for (const side of [-1, 1]) {
    const from = new THREE.Vector3(CASTLE.center.x + side * 3.6, high + 7, start + 0.3);
    const to = new THREE.Vector3(CASTLE.center.x + side * 3.6, deckAt(start + 9) + 0.3, start + 9);
    const length = from.distanceTo(to);
    const chain = cylinder(0.07, 0.07, length, 4);
    chain.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2 - Math.atan2(from.y - to.y, to.z - from.z)));
    chain.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    bins.add('iron', chain);
  }
  // The portcullis, raised.
  for (let x = CASTLE.center.x - 3.8; x <= CASTLE.center.x + 3.8; x += 0.55) {
    bins.add('iron', box(0.09, 1.5, 0.09, { x, y: high + 3.65, z: start + 0.15 }));
    bins.add('iron', cone(0.08, 0.3, 4, { x, y: high + 2.75, z: start + 0.15, rx: Math.PI }));
  }
  bins.add('iron', box(7.8, 0.1, 0.1, { x: CASTLE.center.x, y: high + 3.4, z: start + 0.15 }));
}

function buildCastle(site, groundY) {
  const plan = CASTLE.plan;
  const bins = new MaterialBins();
  for (const level of CASTLE_LEVELS) buildLevel(plan, level, bins);
  buildRamps(plan, bins);
  buildCastleProps(bins);
  buildTorches(plan, bins);
  buildZones(plan);
  buildPitchedRoofs(bins);
  buildBridge(bins);
  reserve(CASTLE.center, 122);
  return { object: bins.toGroup() };
}

// Map overlay: the highest thing at each tile, drawn as rooftops and wall lines.
function paintCastleOnMap(context, canvasSize) {
  const scale = canvasSize / WORLD.size;
  const tilePixels = TILE * scale;
  const wallColor = paletteCss(PALETTE.castleStoneDark);
  const roofColor = paletteCss(PALETTE.castleStone);
  for (let z = 0; z < CASTLE.depth; z++) {
    for (let x = 0; x < CASTLE.width; x++) {
      let top = ' ';
      for (const level of CASTLE_LEVELS) {
        const char = CASTLE.plan.charAt(level, x, z);
        if (char !== ' ' && char !== 'o') top = char;
      }
      if (top === ' ') continue;
      context.fillStyle = top === '#' || top === '=' || top === 'W' ? wallColor : roofColor;
      context.fillRect((tileToWorldX(x) + HALF) * scale, (tileToWorldZ(z) + HALF) * scale, tilePixels + 0.4, tilePixels + 0.4);
    }
  }
  context.fillStyle = paletteCss(PALETTE.castleWood);
  context.fillRect((CASTLE.center.x - 4.2 + HALF) * scale, (CASTLE_ORIGIN.z + CASTLE.depth * TILE + HALF) * scale, 8.4 * scale, (MOAT.outerBank + 2) * scale);
}

const paletteCss = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
