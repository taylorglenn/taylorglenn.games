// ===== Ashcrest Lodge =====
// A giant log mansion on a clifftop above a cove in Emberleaf Woods. The great hall is an A-frame with a
// cathedral ceiling, a stone fireplace that climbs into the rafters and a wall of glass facing the sea.
// Everything is laid out in lodge meters: x runs west to east (the sea is east), z runs north to south.

const LODGE = { name: 'Ashcrest Lodge', bearing: (45 * Math.PI) / 180, inland: 70, center: null, pad: null };
const LODGE_FLOORS = { lower: -4.2, main: 0.6, upper: 5.2 };    // floor tops, relative to the clifftop pad
const HALL = { minX: -2, maxX: 20, halfWidth: 11, eave: 6, ridge: 16 };    // eave and ridge above the main floor
const WING = { minX: -20, maxX: -2, halfWidth: 15, eave: 3.2, ridge: 7.5 };  // eave and ridge above the upper floor
const LODGE_SHORE = { terraceEnd: 34, cliffFoot: 38, beachEnd: 48 };
const LOG = { radius: 0.21, spacing: 0.36 };
const LODGE_SUBTITLE = 'Ashcrest Lodge';

Object.assign(CASTLE_SURFACE_COLORS, {
  logWood: PALETTE.lodgeLog, logEnd: PALETTE.lodgeLogEnd, lodgeStone: PALETTE.lodgeStone, lodgeStoneDark: PALETTE.lodgeStoneDark,
  shingle: PALETTE.lodgeShingle, ceilingWood: PALETTE.lodgeCeiling, leather: PALETTE.leather, granite: PALETTE.granite,
  poolFelt: PALETTE.poolFelt, gravel: PALETTE.gravel, antler: PALETTE.antler, porcelain: PALETTE.porcelain,
});
Object.assign(CASTLE_GLOW_COLORS, { lampGlow: PALETTE.lampGlow });

const lodgeY = (floor) => LODGE.pad + LODGE_FLOORS[floor];
const wx = (lx) => LODGE.center.x + lx;
const wz = (lz) => LODGE.center.z + lz;
const lodgeBox = (minX, maxX, minY, maxY, minZ, maxZ) => worldBox(wx(minX), wx(maxX), minY, maxY, wz(minZ), wz(maxZ));

// ----- The site: a level lawn, a terrace one storey down, a cliff, and a cove -----

// Right behind the house the terrace starts at the wall itself, so the lower floor's glass doors open onto it.
function lodgeShorelineHeight(lx, lz = Infinity) {
  const terrace = lodgeY('lower');
  if (lx < HALL.maxX || (lx <= HALL.maxX && Math.abs(lz) > 15)) return LODGE.pad;
  if (lx <= LODGE_SHORE.terraceEnd) return terrace;
  if (lx <= LODGE_SHORE.cliffFoot) return mix(terrace, 1.6, smoothstep(LODGE_SHORE.terraceEnd, LODGE_SHORE.cliffFoot, lx));
  if (lx <= LODGE_SHORE.beachEnd) return mix(1.6, -0.4, (lx - LODGE_SHORE.cliffFoot) / (LODGE_SHORE.beachEnd - LODGE_SHORE.cliffFoot));
  return mix(-0.4, -9, smoothstep(LODGE_SHORE.beachEnd, 90, lx));
}

function shapeLodgeGround(x, z, natural) {
  if (LODGE.center === null) return natural;
  const lx = x - LODGE.center.x;
  const lz = z - LODGE.center.z;
  const fade = Math.max(smoothstep(45, 75, Math.abs(lz)), lx < 0 ? smoothstep(-35, -60, lx) : smoothstep(95, 130, lx));
  return fade >= 1 ? natural : mix(lodgeShorelineHeight(lx, lz), natural, fade);
}

function prepareLodge() {
  const along = { x: Math.sin(LODGE.bearing), z: -Math.cos(LODGE.bearing) };
  const radius = coastRadiusAtBearing(LODGE.bearing) - LODGE.inland;
  // Snapped to the terrain grid so the house walls line up with the ground's facets.
  LODGE.center = { x: Math.round((along.x * radius) / CELL) * CELL, z: Math.round((along.z * radius) / CELL) * CELL };
  LODGE.pad = Math.round(Math.max(18, shapedHeightAt(LODGE.center.x, LODGE.center.z) + 3));
  SITES.lodge = { ...LODGE.center };
  SITES.lodgeCellar = { x: wx(-15), z: wz(-10) };
  SITES.lodgeTerrace = { x: wx(28), z: wz(-8) };
  addTerrainCutout({ minX: wx(-20) + 0.1, maxX: wx(20) - 0.1, minZ: wz(-15) + 0.1, maxZ: wz(15) - 0.1 });
}

// ----- Building pieces -----

function roundBeam(a, b, radius) {
  const from = new THREE.Vector3(a.x, a.y, a.z);
  const to = new THREE.Vector3(b.x, b.y, b.z);
  const direction = to.clone().sub(from);
  const geometry = new THREE.CylinderGeometry(radius, radius, direction.length(), 6).toNonIndexed();
  geometry.applyMatrix4(new THREE.Matrix4().compose(
    from.clone().add(to).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()),
    new THREE.Vector3(1, 1, 1),
  ));
  geometry.computeVertexNormals();
  return geometry;
}

// A log between two points given in lodge meters.
const lodgeLog = (bins, a, b, radius = LOG.radius, material = 'logWood') =>
  bins.add(material, roundBeam({ x: wx(a.x), y: a.y, z: wz(a.z) }, { x: wx(b.x), y: b.y, z: wz(b.z) }, radius));

function lodgeSlab(bins, material, [minX, maxX, minZ, maxZ], top, thickness = 0.4) {
  const slab = lodgeBox(minX, maxX, top - thickness, top, minZ, maxZ);
  bins.add(material, boxGeometry(slab));
  addSlab(slab);
}

// Splits a rectangle around a hole into the up-to-four rectangles that remain.
function rectAroundHole([minX, maxX, minZ, maxZ], [holeMinX, holeMaxX, holeMinZ, holeMaxZ]) {
  return [
    [minX, maxX, minZ, holeMinZ], [minX, maxX, holeMaxZ, maxZ],
    [minX, holeMinX, holeMinZ, holeMaxZ], [holeMaxX, maxX, holeMinZ, holeMaxZ],
  ].filter(([a, b, c, d]) => b - a > 0.01 && d - c > 0.01);
}

const subtractIntervals = (from, to, gaps) => {
  let pieces = [[from, to]];
  for (const [gapFrom, gapTo] of gaps) {
    pieces = pieces.flatMap(([a, b]) => (gapTo <= a || gapFrom >= b ? [[a, b]] : [[a, gapFrom], [gapTo, b]].filter(([c, d]) => d - c > 0.05)));
  }
  return pieces;
};

// Stacked round logs along one axis, with gaps for doors and windows. Alternate rows run past the corners and
// cross the logs of the wall they meet, the way a real notched log corner does.
// axis 'x': the wall runs along x at lodge z = at. axis 'z': along z at lodge x = at.
// openings: { from, to, bottom, top, door } in wall distance and absolute heights. gable: { eave, ridge } absolute.
function logWall(bins, { axis, at, from, to, bottom, top, gable = null, openings = [], crossCorners = true }) {
  const place = (s, y) => (axis === 'x' ? { x: s, y, z: at } : { x: at, y, z: s });
  const highest = gable ? gable.ridge : top;
  for (let row = 0, y = bottom + LOG.radius; y < highest - LOG.radius * 0.5; row++, y += LOG.spacing) {
    let start = from;
    let end = to;
    const runsPast = crossCorners && (row % 2 === 0) === (axis === 'x');
    if (gable && y > gable.eave) {
      const half = ((to - from) / 2) * ((gable.ridge - y) / (gable.ridge - gable.eave));
      start = (from + to) / 2 - half;
      end = (from + to) / 2 + half;
    } else if (runsPast) {
      start -= 0.45;
      end += 0.45;
    }
    const gaps = openings.filter((o) => o.bottom < y + LOG.radius && o.top > y - LOG.radius).map((o) => [o.from, o.to]);
    for (const [a, b] of subtractIntervals(start, end, gaps)) lodgeLog(bins, place(a, y), place(b, y));
    if (runsPast && !(gable && y > gable.eave)) {
      for (const s of [start, end]) {
        const tip = place(s + (s === start ? -0.02 : 0.02), y);
        lodgeLog(bins, place(s, y), tip, LOG.radius * 0.8, 'logEnd');
      }
    }
  }
  for (const o of openings) {
    const frame = (a, b) => lodgeLog(bins, a, b, 0.07, 'woodDark');
    frame(place(o.from, o.bottom), place(o.from, o.top));
    frame(place(o.to, o.bottom), place(o.to, o.top));
    frame(place(o.from, o.top), place(o.to, o.top));
    if (o.door) continue;
    frame(place(o.from, o.bottom), place(o.to, o.bottom));
    const middle = place((o.from + o.to) / 2, (o.bottom + o.top) / 2);
    const length = o.to - o.from;
    bins.add('glass', box(axis === 'x' ? length : 0.04, o.top - o.bottom, axis === 'x' ? 0.04 : length, { x: wx(middle.x), y: middle.y, z: wz(middle.z) }));
  }
  // Collision: the whole wall, less its doorways.
  const doors = openings.filter((o) => o.door).map((o) => [o.from, o.to]);
  const solidTop = gable ? gable.eave : top;
  for (const [a, b] of subtractIntervals(from, to, doors)) {
    const half = LOG.radius;
    if (axis === 'x') addWall(lodgeBox(a, b, bottom, solidTop, at - half, at + half));
    else addWall(lodgeBox(at - half, at + half, bottom, solidTop, a, b));
  }
}

function stoneWall(bins, [minX, maxX, minZ, maxZ], bottom, top, material = 'lodgeStone') {
  const wall = lodgeBox(minX, maxX, bottom, top, minZ, maxZ);
  bins.add(material, boxGeometry(wall));
  addWall(wall);
}

// A gable roof: shingles outside, tongue-and-groove planks inside. axis is the direction the ridge runs.
function gableRoof(bins, { axis, ridgeAt, ridgeY, eaveY, halfSpan, from, to, overhang = 1.2, sides = [-1, 1] }) {
  const angle = Math.atan2(ridgeY - eaveY, halfSpan);
  const reach = halfSpan + overhang;
  const slope = reach / Math.cos(angle);
  const run = to - from;
  for (const side of sides) {
    const across = ridgeAt + (side * reach) / 2;
    const y = ridgeY - (reach / 2) * Math.tan(angle);
    for (const [material, thickness, inset] of [['shingle', 0.35, 0], ['ceilingWood', 0.1, 0.3]]) {
      const drop = inset * Math.cos(angle);
      const shift = inset * Math.sin(angle) * side;
      bins.add(material, axis === 'x'
        ? box(run, thickness, slope, { x: wx((from + to) / 2), y: y - drop, z: wz(across - shift), rx: side * angle })
        : box(slope, thickness, run, { x: wx(across - shift), y: y - drop, z: wz((from + to) / 2), rz: -side * angle }));
    }
  }
  bins.add('woodDark', axis === 'x'
    ? box(run, 0.3, 0.5, { x: wx((from + to) / 2), y: ridgeY + 0.2, z: wz(ridgeAt) })
    : box(0.5, 0.3, run, { x: wx(ridgeAt), y: ridgeY + 0.2, z: wz((from + to) / 2) }));
}

// A straight flight of stairs along one axis, from (start, startY) to (end, endY), across [a0, a1].
function stairFlight(bins, { axis, start, end, startY, endY, across: [a0, a1], rails = [], posts = false }) {
  const along = (x, z) => (axis === 'x' ? x : z);
  const [minAlong, maxAlong] = [Math.min(start, end), Math.max(start, end)];
  const rect = axis === 'x' ? [minAlong, maxAlong, a0, a1] : [a0, a1, minAlong, maxAlong];
  const steps = Math.max(2, Math.ceil(Math.abs(endY - startY) / 0.3));
  const heightAt = (s) => mix(startY, endY, clamp((s - start) / (end - start), 0, 1));
  addRamp({
    minX: wx(rect[0]), maxX: wx(rect[1]), minZ: wz(rect[2]), maxZ: wz(rect[3]),
    heightAt: (x, z) => heightAt(along(x - LODGE.center.x, z - LODGE.center.z)) + Math.abs(endY - startY) / steps / 2,
  });
  for (let k = 0; k < steps; k++) {
    const s0 = mix(start, end, k / steps);
    const s1 = mix(start, end, (k + 1) / steps);
    const top = mix(startY, endY, (endY > startY ? k + 1 : k) / steps);
    const tread = axis === 'x'
      ? lodgeBox(Math.min(s0, s1), Math.max(s0, s1), top - 0.12, top, a0, a1)
      : lodgeBox(a0, a1, top - 0.12, top, Math.min(s0, s1), Math.max(s0, s1));
    bins.add('wood', boxGeometry(tread));
  }
  const point = (s, y, a) => (axis === 'x' ? { x: s, y, z: a } : { x: a, y, z: s });
  for (const a of [a0 + 0.1, a1 - 0.1]) lodgeLog(bins, point(start, startY - 0.2, a), point(end, endY - 0.2, a), 0.14);
  for (const side of rails) {
    const a = side === 'min' ? a0 + 0.08 : a1 - 0.08;
    lodgeLog(bins, point(start, startY + 1.05, a), point(end, endY + 1.05, a), 0.07);
    for (let k = 0; k <= 4; k++) {
      const s = mix(start, end, k / 4);
      const y = heightAt(s);
      lodgeLog(bins, point(s, y, a), point(s, y + 1.05, a), 0.06);
    }
    const low = Math.min(startY, endY);
    const high = Math.max(startY, endY);
    addWall(axis === 'x' ? lodgeBox(minAlong, maxAlong, low, high + 1.1, a - 0.08, a + 0.08) : lodgeBox(a - 0.08, a + 0.08, low, high + 1.1, minAlong, maxAlong), { blocksCamera: false });
  }
  if (posts) {
    for (let k = 0; k <= 3; k++) {
      const s = mix(start, end, k / 3);
      for (const a of [a0 + 0.15, a1 - 0.15]) {
        const ground = lodgeShorelineHeight(axis === 'x' ? s : a);
        lodgeLog(bins, point(s, ground - 0.5, a), point(s, heightAt(s) - 0.15, a), 0.12, 'woodDark');
      }
    }
  }
}

// Log railing with posts every couple of meters; collides so nobody strolls off a deck.
function logRail(bins, ax, az, bx, bz, floorY) {
  const length = Math.hypot(bx - ax, bz - az);
  const posts = Math.max(1, Math.round(length / 2));
  for (let k = 0; k <= posts; k++) {
    const x = mix(ax, bx, k / posts);
    const z = mix(az, bz, k / posts);
    lodgeLog(bins, { x, y: floorY, z }, { x, y: floorY + 1.1, z }, 0.09);
  }
  lodgeLog(bins, { x: ax, y: floorY + 1.05, z: az }, { x: bx, y: floorY + 1.05, z: bz }, 0.08);
  lodgeLog(bins, { x: ax, y: floorY + 0.55, z: az }, { x: bx, y: floorY + 0.55, z: bz }, 0.06);
  addWall(lodgeBox(Math.min(ax, bx) - 0.08, Math.max(ax, bx) + 0.08, floorY, floorY + 1.15, Math.min(az, bz) - 0.08, Math.max(az, bz) + 0.08), { blocksCamera: false });
}

function lodgeZone(title, [minX, maxX, minZ, maxZ], minY, maxY, indoor = true, priority = 0) {
  addZone({ title, subtitle: LODGE_SUBTITLE, indoor, priority, minX: wx(minX), maxX: wx(maxX), minZ: wz(minZ), maxZ: wz(maxZ), minY, maxY });
}

// ----- Furniture the castle never needed -----

Object.assign(PROP_BUILDERS, {
  sofa(p, { length = 3 }) {
    p.add('leather', box(length, 0.45, 1.0, { y: 0.25 }));
    p.add('leather', box(length, 0.75, 0.3, { y: 0.75, z: -0.4 }));
    for (const x of [-length / 2 + 0.15, length / 2 - 0.15]) p.add('leather', box(0.3, 0.7, 1.0, { x, y: 0.4 }));
    for (let k = 0; k < Math.round(length / 1); k++) p.add('clothRed', box(0.5, 0.12, 0.12, { x: -length / 2 + 0.6 + k, y: 0.65, z: -0.15, rx: -0.3 }));
    p.solid(length, 0.9, 1.0);
  },
  coffeeTable(p) {
    p.add('logWood', box(2.2, 0.12, 1.1, { y: 0.45 }));
    for (const [x, z] of [[-0.9, -0.4], [0.9, -0.4], [-0.9, 0.4], [0.9, 0.4]]) p.add('logWood', cylinder(0.08, 0.08, 0.4, 6, { x, y: 0.2, z }));
    p.solid(2.2, 0.5, 1.1);
  },
  kitchenIsland(p, { length = 4 }) {
    p.add('woodDark', box(length, 0.9, 1.2, { y: 0.45 }));
    p.add('granite', box(length + 0.2, 0.08, 1.5, { y: 0.94 }));
    p.solid(length + 0.2, 1, 1.5);
  },
  counterRun(p, { length = 8 }) {
    p.add('woodDark', box(length, 0.9, 0.7, { y: 0.45 }));
    p.add('granite', box(length, 0.08, 0.75, { y: 0.94 }));
    p.add('woodDark', box(length, 0.8, 0.4, { y: 2.2, z: -0.15 }));
    p.add('iron', box(1.0, 0.06, 0.6, { y: 0.99, x: -length / 4 }));
    p.add('iron', box(1.0, 0.5, 0.45, { y: 1.85, x: -length / 4, z: -0.1 }));
    p.add('iron', box(1.0, 2.1, 0.75, { x: length / 2 + 0.55, y: 1.05 }));
    p.solid(length + 1.1, 1, 0.75, { offsetX: 0.55 });
  },
  stool(p) {
    p.add('iron', cylinder(0.04, 0.04, 0.72, 5, { y: 0.36 }));
    p.add('leather', cylinder(0.2, 0.2, 0.08, 7, { y: 0.76 }));
  },
  barCounter(p, { length = 5 }) {
    p.add('logWood', box(length, 1.05, 0.6, { y: 0.52 }));
    p.add('woodDark', box(length + 0.2, 0.08, 0.8, { y: 1.08 }));
    p.add('woodDark', box(length, 2.2, 0.35, { y: 1.1, z: -1.9 }));
    const bottles = ['potionGreen', 'gold', 'potionPurple', 'bookRed'];
    for (let k = 0; k < Math.floor(length / 0.4); k++) {
      p.add(bottles[k % 4], cylinder(0.05, 0.05, 0.3, 5, { x: -length / 2 + 0.3 + k * 0.4, y: 1.55 + (k % 2) * 0.55, z: -1.65 }));
    }
    p.solid(length + 0.2, 1.1, 0.8);
    p.light(0, 2.4, 0, 0.7, PALETTE.lampGlow);
  },
  antlerChandelier(p, { hang = 8 }) {
    p.add('iron', cylinder(0.03, 0.03, 4, 4, { y: hang + 2 }));
    p.add('iron', shaped(new THREE.TorusGeometry(1.1, 0.06, 4, 12), { y: hang, rx: Math.PI / 2 }));
    for (let k = 0; k < 8; k++) {
      const angle = (k / 8) * Math.PI * 2;
      const x = Math.sin(angle) * 1.1;
      const z = Math.cos(angle) * 1.1;
      p.add('antler', cone(0.07, 0.8, 4, { x: x * 1.15, y: hang + 0.25, z: z * 1.15, rx: z * 0.5, rz: -x * 0.5 }));
      p.add('antler', cone(0.05, 0.5, 4, { x: x * 0.95, y: hang + 0.35, z: z * 0.95, rx: -z * 0.4, rz: x * 0.4 }));
      p.add('wax', cylinder(0.05, 0.05, 0.2, 5, { x, y: hang + 0.12, z }));
      p.add('flame', ico(0.06, { x, y: hang + 0.28, z, sy: 1.5 }));
    }
    p.light(0, hang - 0.5, 0, 1.4, PALETTE.lampGlow);
  },
  poolTable(p) {
    p.add('logWood', box(2.8, 0.2, 1.6, { y: 0.8 }));
    p.add('poolFelt', box(2.5, 0.05, 1.3, { y: 0.92 }));
    for (const [x, z] of [[-1.2, -0.65], [1.2, -0.65], [-1.2, 0.65], [1.2, 0.65]]) p.add('logWood', box(0.2, 0.75, 0.2, { x, y: 0.37, z }));
    for (const [x, z, m] of [[0.5, 0.1, 'bookRed'], [0.6, -0.2, 'flowerYellow'], [-0.7, 0, 'porcelain']]) p.add(m, ico(0.05, { x, y: 0.99, z }, 1));
    p.solid(2.8, 0.95, 1.6);
  },
  movieScreen(p, { width = 9 }) {
    p.add('woodDark', box(width + 0.4, 3.6, 0.15, { y: 2.4 }));
    p.add('screen', box(width, 3.2, 0.05, { y: 2.4, z: 0.1 }));
    p.light(0, 2.4, 1.5, 0.8, PALETTE.screenGlow);
  },
  clawfootTub(p) {
    p.add('porcelain', box(1.7, 0.6, 0.8, { y: 0.5 }));
    p.add('water', box(1.5, 0.05, 0.6, { y: 0.75 }));
    for (const [x, z] of [[-0.7, -0.3], [0.7, -0.3], [-0.7, 0.3], [0.7, 0.3]]) p.add('gold', ico(0.08, { x, y: 0.1, z }));
    p.solid(1.7, 0.8, 0.8);
  },
  vanity(p) {
    p.add('woodDark', box(1.8, 0.85, 0.6, { y: 0.42 }));
    p.add('granite', box(1.9, 0.06, 0.65, { y: 0.88 }));
    p.add('glass', box(1.4, 1.0, 0.04, { y: 1.8, z: -0.28 }));
    p.solid(1.9, 0.9, 0.65);
  },
  lamp(p) {
    p.add('woodDark', box(0.5, 0.6, 0.5, { y: 0.3 }));
    p.add('bronze', cylinder(0.03, 0.03, 0.4, 4, { y: 0.8 }));
    p.add('lampGlow', cylinder(0.12, 0.2, 0.25, 6, { y: 1.05 }));
    p.light(0, 1.1, 0, 0.6, PALETTE.lampGlow);
  },
  adirondack(p) {
    for (let k = 0; k < 4; k++) p.add('clothRed', box(0.65, 0.05, 0.14, { y: 0.4, z: 0.3 - k * 0.16 }));
    for (let k = 0; k < 4; k++) p.add('clothRed', box(0.14, 0.85, 0.05, { x: -0.24 + k * 0.16, y: 0.75, z: -0.35, rx: -0.35 }));
    for (const x of [-0.38, 0.38]) p.add('clothRed', box(0.12, 0.05, 0.8, { x, y: 0.65 }));
  },
  firepit(p) {
    for (let k = 0; k < 10; k++) {
      const angle = (k / 10) * Math.PI * 2;
      p.add('lodgeStoneDark', box(0.5, 0.45, 0.35, { x: Math.sin(angle) * 1.1, y: 0.22, z: Math.cos(angle) * 1.1, ry: angle }));
    }
    p.add('coals', cylinder(0.8, 0.8, 0.1, 8, { y: 0.15 }));
    for (const [x, s] of [[-0.25, 0.25], [0.2, 0.32], [0, 0.22]]) p.add('flame', ico(s, { x, y: 0.5, sy: 1.8 }));
    p.light(0, 1, 0, 1.4);
    p.solid(2.6, 0.5, 2.6);
  },
  hotTub(p) {
    p.add('logWood', cylinder(1.4, 1.4, 0.9, 10, { y: 0.45 }));
    p.add('water', cylinder(1.25, 1.25, 0.05, 10, { y: 0.85 }));
    p.solid(2.8, 0.9, 2.8);
  },
  rowboat(p) {
    p.add('woodDark', box(1.3, 0.4, 3.6, { y: 0.2 }));
    p.add('woodDark', cone(0.65, 0.9, 4, { y: 0.2, z: 2.2, rx: Math.PI / 2, ry: Math.PI / 4, sz: 0.6 }));
    p.add('wood', box(1.2, 0.08, 0.3, { y: 0.35, z: 0.3 }));
    p.add('wood', box(0.08, 0.08, 2.4, { x: 0.5, y: 0.45, z: 0.3, rx: 0.2, ry: 0.3 }));
  },
});

// ----- The house -----

function buildLodgeFloors(bins) {
  const house = [-20, 20, -15, 15];
  lodgeSlab(bins, 'flagstone', house, lodgeY('lower'));
  for (const rect of rectAroundHole(house, [-16, -6, 11, 13.5])) lodgeSlab(bins, 'wood', rect, lodgeY('main'));
  for (const rect of rectAroundHole([-20, -2, -15, 15], [-17, -5, 7.5, 14])) lodgeSlab(bins, 'wood', rect, lodgeY('upper'));
  lodgeSlab(bins, 'wood', [-2, 1, -4, 5], lodgeY('upper'), 0.3);                    // the loft balcony
  lodgeSlab(bins, 'wood', [20, 26, -15, 15], lodgeY('main'), 0.3);                 // the sea deck
  lodgeSlab(bins, 'wood', [-24, -20, -4, 4], lodgeY('main'), 0.3);                 // the front porch
  stairFlight(bins, { axis: 'x', start: -24, end: -26.5, startY: lodgeY('main'), endY: LODGE.pad, across: [-2, 2] });
  // The grand staircase: up to the bedrooms on one side, down to the game room on the other.
  stairFlight(bins, { axis: 'x', start: -16, end: -5, startY: lodgeY('main'), endY: lodgeY('upper'), across: [8, 10.5], rails: ['max'] });
  stairFlight(bins, { axis: 'x', start: -6, end: -16, startY: lodgeY('main'), endY: lodgeY('lower'), across: [11, 13.5], rails: ['min'] });
  logRail(bins, -17, 7.5, -5, 7.5, lodgeY('upper'));
  logRail(bins, -17, 7.5, -17, 14, lodgeY('upper'));
  logRail(bins, -17, 14, -5, 14, lodgeY('upper'));
  logRail(bins, -5, 10.6, -5, 14, lodgeY('upper'));
}

function buildLodgeWalls(bins) {
  const lower = lodgeY('lower');
  const main = lodgeY('main');
  const upper = lodgeY('upper');
  const wingTop = upper + WING.eave;
  const hallEave = main + HALL.eave;
  const hallRidge = main + HALL.ridge;
  const window = (from, to, bottom, top) => ({ from, to, bottom, top });
  const door = (from, to, bottom) => ({ from, to, bottom, top: bottom + 2.6, door: true });

  // The stone storey below: dug into the hill on three sides, glass toward the terrace.
  stoneWall(bins, [-20.4, -19.6, -15.4, 15.4], lower - 0.4, main);
  stoneWall(bins, [-20.4, 20.4, -15.4, -14.6], lower - 0.4, main);
  stoneWall(bins, [-20.4, 20.4, 14.6, 15.4], lower - 0.4, main);
  stoneWall(bins, [-10.2, -9.8, -15, -5], lower, main - 0.4, 'lodgeStoneDark');
  stoneWall(bins, [-20, -14, -5.2, -4.8], lower, main - 0.4, 'lodgeStoneDark');
  stoneWall(bins, [-12.5, -9.8, -5.2, -4.8], lower, main - 0.4, 'lodgeStoneDark');
  logWall(bins, { axis: 'z', at: 20, from: -15, to: 15, bottom: lower, top: main - 0.4, crossCorners: false,
    openings: [window(-14, -2, lower + 0.3, main - 0.7), door(-1.5, 1.5, lower), window(2, 14, lower + 0.3, main - 0.7)] });

  // The wing: two storeys of logs with a gable roof running north to south.
  const wingGable = { eave: wingTop, ridge: upper + WING.ridge };
  logWall(bins, { axis: 'z', at: -20, from: -15, to: 15, bottom: main, top: wingTop,
    openings: [window(-11, -7, main + 1, main + 3.2), door(-1.2, 1.2, main), window(7, 11, main + 1, main + 3.2),
      window(-12, -8, upper + 0.9, upper + 2.7), window(-2, 2, upper + 0.9, upper + 2.7), window(8, 12, upper + 0.9, upper + 2.7)] });
  logWall(bins, { axis: 'x', at: -15, from: -20, to: -2, bottom: main, top: wingTop, gable: wingGable,
    openings: [window(-18, -14, main + 1, main + 3.2), window(-11, -4, main + 1.2, main + 3), window(-18, -12, upper + 0.9, upper + 2.7),
      window(-7.5, -3.5, upper + 0.9, upper + 2.7), window(-12, -10, upper + 4, upper + 5.8)] });
  logWall(bins, { axis: 'x', at: 15, from: -20, to: -2, bottom: main, top: wingTop, gable: wingGable,
    openings: [window(-18, -14, main + 1, main + 3.2), window(-18, -13, upper + 0.9, upper + 2.7), window(-12, -10, upper + 4, upper + 5.8)] });
  logWall(bins, { axis: 'z', at: -2, from: -15, to: -11, bottom: main, top: wingTop, openings: [door(-13.8, -12.2, main)] });
  logWall(bins, { axis: 'z', at: -2, from: 11, to: 15, bottom: main, top: wingTop, openings: [door(12.2, 13.8, main)] });

  // The great hall: a cathedral A-frame. Big windows down both sides, and the whole sea end is glass.
  logWall(bins, { axis: 'x', at: -11, from: -2, to: 20, bottom: main, top: hallEave,
    openings: [window(0.5, 6.5, main + 1, main + 5.2), window(13.5, 19, main + 1, main + 5.2)] });
  logWall(bins, { axis: 'x', at: 11, from: -2, to: 20, bottom: main, top: hallEave,
    openings: [window(0.5, 8, main + 1, main + 5.2), door(9, 11, main), window(12, 19, main + 1, main + 5.2)] });
  // The west gable rises over the wing roof; the loft looks out through it.
  logWall(bins, { axis: 'z', at: -2, from: -11, to: 11, bottom: upper, top: hallEave, gable: { eave: hallEave, ridge: hallRidge }, crossCorners: false,
    openings: [{ from: -4, to: 5, bottom: upper, top: upper + 3.2, door: true }] });
  for (const lz of [-11, -5.5, 5.5, 11]) lodgeLog(bins, { x: -2, y: main, z: lz }, { x: -2, y: upper, z: lz }, 0.28);
  buildGlassGable(bins, main, hallEave, hallRidge);

  // Plank partitions upstairs and a few posts holding up the floor over the open-plan kitchen.
  const partition = (rect) => stoneWall(bins, rect, upper, upper + 3, 'woodDark');
  partition([-20, -11.5, -3.1, -2.9]); partition([-10, -9, -3.1, -2.9]);
  partition([-9.1, -8.9, -15, -3]);
  partition([-9, -6, -8.1, -7.9]); partition([-4.5, -2, -8.1, -7.9]);
  partition([-9, -4.5, -3.1, -2.9]);
  partition([-20, -15, 4.9, 5.1]); partition([-13.5, -12, 4.9, 5.1]);
  partition([-12.1, -11.9, -3, 5]);
  for (const [lx, lz] of [[-12, -4], [-12, 4], [-6, -4], [-6, 4]]) lodgeLog(bins, { x: lx, y: main, z: lz }, { x: lx, y: upper - 0.4, z: lz }, 0.22);

  // Roofs: the wing's, and the hall's soaring A-frame over it.
  gableRoof(bins, { axis: 'z', ridgeAt: -11, ridgeY: upper + WING.ridge, eaveY: wingTop, halfSpan: 9, from: -16.2, to: 16.2, overhang: 1.2, sides: [-1] });
  gableRoof(bins, { axis: 'z', ridgeAt: -11, ridgeY: upper + WING.ridge, eaveY: wingTop, halfSpan: 9, from: -16.2, to: 16.2, overhang: 0, sides: [1] });
  gableRoof(bins, { axis: 'x', ridgeAt: 0, ridgeY: hallRidge, eaveY: hallEave, halfSpan: HALL.halfWidth, from: -2, to: 22, overhang: 1.4 });

  // Exposed log trusses and a ridge beam under the cathedral ceiling.
  for (const lx of [2, 6.5, 13.5, 18]) {
    const tie = hallEave;
    lodgeLog(bins, { x: lx, y: tie, z: -11 }, { x: lx, y: tie, z: 11 }, 0.24);
    lodgeLog(bins, { x: lx, y: tie, z: 0 }, { x: lx, y: hallRidge - 0.5, z: 0 }, 0.2);
    for (const side of [-1, 1]) {
      lodgeLog(bins, { x: lx, y: tie, z: side * 11 }, { x: lx, y: hallRidge - 0.5, z: 0 }, 0.22);
      lodgeLog(bins, { x: lx, y: tie + 0.3, z: 0 }, { x: lx, y: tie + 4.6, z: side * 5.5 }, 0.15);
    }
  }
  lodgeLog(bins, { x: -2, y: hallRidge - 0.55, z: 0 }, { x: 21, y: hallRidge - 0.55, z: 0 }, 0.28);
}

function buildGlassGable(bins, main, eave, ridge) {
  const half = HALL.halfWidth;
  const shape = new THREE.Shape();
  shape.moveTo(-half, main);
  shape.lineTo(half, main);
  shape.lineTo(half, eave);
  shape.lineTo(0, ridge);
  shape.lineTo(-half, eave);
  shape.closePath();
  const doorway = new THREE.Path();
  doorway.moveTo(-1.5, main);
  doorway.lineTo(-1.5, main + 2.8);
  doorway.lineTo(1.5, main + 2.8);
  doorway.lineTo(1.5, main);
  doorway.closePath();
  shape.holes.push(doorway);
  const pane = new THREE.ShapeGeometry(shape).toNonIndexed();
  pane.rotateY(-Math.PI / 2);
  pane.translate(wx(HALL.maxX), 0, wz(0));
  pane.computeVertexNormals();
  bins.add('glass', pane);
  const roofLine = (lz) => (Math.abs(lz) >= half ? eave : eave + ((ridge - eave) * (half - Math.abs(lz))) / half);
  for (const lz of [-11, -8, -4.6, -1.6, 1.6, 4.6, 8, 11]) {
    lodgeLog(bins, { x: HALL.maxX, y: main, z: lz }, { x: HALL.maxX, y: roofLine(lz), z: lz }, 0.16);
  }
  lodgeLog(bins, { x: HALL.maxX, y: eave, z: -half }, { x: HALL.maxX, y: eave, z: half }, 0.16);
  for (const [a, b] of [[-half, -1.6], [1.6, half]]) lodgeLog(bins, { x: HALL.maxX, y: main + 2.8, z: a }, { x: HALL.maxX, y: main + 2.8, z: b }, 0.12);
  addWall(lodgeBox(HALL.maxX - 0.2, HALL.maxX + 0.2, main, eave, -half, -1.5));
  addWall(lodgeBox(HALL.maxX - 0.2, HALL.maxX + 0.2, main, eave, 1.5, half));
}

// The centrepiece: river stone from the floor up into the rafters, with a chimney stack outside.
function buildFireplace(bins) {
  const main = lodgeY('main');
  const ceilingAtBreast = main + HALL.eave + ((HALL.ridge - HALL.eave) * 1.6) / HALL.halfWidth;
  stoneWall(bins, [7.5, 12.5, -11, -9.4], main, ceilingAtBreast);
  bins.add('lodgeStoneDark', boxGeometry(lodgeBox(8.6, 11.4, main, main + 1.9, -9.45, -9.3)));
  bins.add('coals', boxGeometry(lodgeBox(9, 11, main + 0.45, main + 0.6, -9.3, -9.0)));
  for (const [lx, size] of [[9.6, 0.3], [10.3, 0.4], [10.8, 0.28]]) bins.add('flame', ico(size, { x: wx(lx), y: main + 0.95, z: wz(-9.15), sy: 1.8 }));
  bins.add('logWood', boxGeometry(lodgeBox(7.3, 12.7, main + 2.3, main + 2.6, -9.6, -9.05)));
  lodgeSlab(bins, 'lodgeStoneDark', [7, 13, -9.4, -7.9], main + 0.45, 0.45);
  for (let k = 0; k < 16; k++) {
    const lx = 7.6 + (k % 4) * 1.25 + ((Math.floor(k / 4) % 2) * 0.6);
    const y = main + 2.9 + Math.floor(k / 4) * 1.0;
    bins.add('lodgeStoneDark', box(0.8, 0.45, 0.12, { x: wx(lx), y, z: wz(-9.35) }));
  }
  stoneWall(bins, [8.4, 11.6, -13, -11.2], LODGE.pad - 0.5, main + HALL.ridge - 2);
  bins.add('lodgeStoneDark', boxGeometry(lodgeBox(8.2, 11.8, main + HALL.ridge - 2, main + HALL.ridge - 1.6, -13.2, -11)));
  TORCH_SPOTS.push({ x: wx(10), y: main + 1.4, z: wz(-8.2), strength: 2.2, color: PALETTE.torchLight });
}

function furnishLodge(bins) {
  const at = (kind, lx, lz, y, facing = 's', options = {}) => placeProp(bins, kind, wx(lx), y, wz(lz), facing, options);
  const lower = lodgeY('lower');
  const main = lodgeY('main');
  const upper = lodgeY('upper');

  // Great hall: sofas round the fire, armchairs at the glass, the dining table near the kitchen.
  at('rug', 10, -4.5, main, 's', { width: 7, length: 6, color: 'clothRed' });
  at('sofa', 10, -1.6, main, 'n', { length: 4 });
  at('sofa', 6.2, -5, main, 'e', { length: 3 });
  at('sofa', 13.8, -5, main, 'w', { length: 3 });
  at('coffeeTable', 10, -5, main);
  at('armchair', 17.5, 4, main, 'e');
  at('armchair', 17.5, 7, main, 'e');
  at('table', 4, 6, main, 'e', { width: 4.5, depth: 1.6 });
  for (const lx of [2.6, 4, 5.4]) {
    at('chair', lx, 4.8, main, 'n');
    at('chair', lx, 7.2, main, 's');
  }
  at('antlerChandelier', 4.5, 0, main, 's', { hang: 8.5 });
  at('antlerChandelier', 15, 0, main, 's', { hang: 8.5 });
  at('bookshelf', 0.2, -10.4, main, 's', { length: 3 });

  // The wing's main floor: kitchen, bar and front hall, all open plan.
  at('counterRun', -8, -14.3, main, 's', { length: 7 });
  at('kitchenIsland', -7, -9, main, 's', { length: 4 });
  for (const lx of [-8.4, -7, -5.6]) at('stool', lx, -7.6, main);
  at('barCounter', -16, -10, main, 'e', { length: 5 });
  for (const lz of [-11.5, -10, -8.5]) at('stool', -14.9, lz, main);
  at('rug', -16, 0, main, 's', { width: 3, length: 5, color: 'clothGreen' });
  at('bench', -19.3, -3, main, 'e', { length: 2 });
  at('lamp', -19.3, 3, main);

  // Upstairs: the master suite, a bath with a clawfoot tub, two guest rooms and the loft.
  at('bed', -15, -13, upper, 's', { cover: 'clothRed' });
  at('rug', -15, -9, upper, 's', { width: 3.4, length: 3, color: 'clothBlue' });
  at('wardrobe', -19.3, -6, upper, 'e');
  at('armchair', -11, -13.5, upper, 's');
  at('lamp', -17.6, -14.4, upper);
  at('lamp', -12.4, -14.4, upper);
  at('clawfootTub', -5.5, -12.8, upper, 's');
  at('vanity', -3, -10, upper, 'w');
  at('bed', -5.5, -5.5, upper, 'w', { cover: 'clothGreen' });
  at('bed', -16, 1, upper, 'e', { cover: 'clothBlue' });
  at('lamp', -19.3, -1.8, upper);
  at('sofa', -6.5, 1, upper, 'e', { length: 3 });
  at('bookshelf', -11.6, 1, upper, 'e', { length: 3 });
  at('lamp', -3.5, -2, upper);
  logRail(bins, -2, -4, 1, -4, upper);
  logRail(bins, 1, -4, 1, 5, upper);
  logRail(bins, 1, 5, -2, 5, upper);

  // Downstairs: pool, a little cinema, and the wine cellar behind its own door.
  at('poolTable', 8, -8, lower, 'e');
  at('rug', 8, -8, lower, 's', { width: 5, length: 6, color: 'clothGreen' });
  at('armchair', 15.5, -12, lower, 'w');
  at('lamp', 17.5, -13.8, lower);
  at('movieScreen', 9, 14.6, lower, 'n', { width: 9 });
  for (const lz of [5.5, 8.5]) for (const lx of [5.5, 8, 10.5, 13]) at('armchair', lx, lz, lower, 's');
  at('barrelRack', -19.3, -10, lower, 'e', { length: 9 });
  at('barrelRack', -15, -14.3, lower, 's', { length: 9 });
  at('table', -14, -9, lower, 's', { width: 1.6, depth: 1.2 });
  at('candles', -14, -9, lower + 0.8);
  at('lamp', -4, 0, lower);

  // Outside: the hot tub on the sea deck and a firepit circle on the clifftop terrace.
  at('hotTub', 23.4, 10.8, main);
  at('firepit', 28, -8, lower);
  for (const [lx, lz, facing] of [[28, -11, 's'], [25, -8, 'e'], [31, -8, 'w'], [28, -5, 'n']]) at('adirondack', lx, lz, lower, facing);
}

function buildLodgeOutdoors(bins) {
  const lower = lodgeY('lower');
  const main = lodgeY('main');
  // The sea deck: posts down to the terrace, railings on the open sides, and a stair down at the north end.
  for (const lz of [-15, -9, -3, 3, 9, 15]) lodgeLog(bins, { x: 26, y: lower - 0.3, z: lz }, { x: 26, y: main - 0.3, z: lz }, 0.22);
  logRail(bins, 26, -15, 26, 15, main);
  logRail(bins, 24.6, -15, 26, -15, main);
  logRail(bins, -2, -15, 21.9, -15, main);
  logRail(bins, -2, 15, 26, 15, main);
  stairFlight(bins, { axis: 'z', start: -15, end: -26, startY: main, endY: lower, across: [22, 24.5], rails: ['min', 'max'], posts: true });

  // A stone retaining wall where the lawn drops to the terrace, and a railing at the cliff edge.
  stoneWall(bins, [19.6, 20.6, -44, -15.4], lower - 0.5, LODGE.pad + 0.6);
  stoneWall(bins, [19.6, 20.6, 15.4, 44], lower - 0.5, LODGE.pad + 0.6);
  logRail(bins, 34, -44, 34, 17.8, lower);
  logRail(bins, 34, 20.7, 34, 44, lower);

  // The cliff stair: three flights zigzagging down to the cove, standing out from the rock on posts.
  const beach = Math.max(0.4, lodgeShorelineHeight(45.75) + 0.3);
  const drop = (lower - beach) / 3;
  lodgeSlab(bins, 'wood', [33, 41, 18, 20.6], lower, 0.3);
  // Railings round the open sides of every landing.
  logRail(bins, 33, 20.6, 41, 20.6, lower); logRail(bins, 41, 18, 41, 20.6, lower); logRail(bins, 34.2, 18, 38.5, 18, lower);
  logRail(bins, 38.5, 1.4, 44, 1.4, lower - drop); logRail(bins, 38.5, 1.4, 38.5, 4, lower - drop); logRail(bins, 44, 1.4, 44, 4, lower - drop);
  logRail(bins, 41.5, 20.6, 47, 20.6, lower - 2 * drop); logRail(bins, 41.5, 18, 41.5, 20.6, lower - 2 * drop); logRail(bins, 47, 18, 47, 20.6, lower - 2 * drop);
  stairFlight(bins, { axis: 'z', start: 18, end: 4, startY: lower, endY: lower - drop, across: [38.5, 41], rails: ['min', 'max'], posts: true });
  lodgeSlab(bins, 'wood', [38.5, 44, 1.4, 4], lower - drop, 0.3);
  stairFlight(bins, { axis: 'z', start: 4, end: 18, startY: lower - drop, endY: lower - 2 * drop, across: [41.5, 44], rails: ['min', 'max'], posts: true });
  lodgeSlab(bins, 'wood', [41.5, 47, 18, 20.6], lower - 2 * drop, 0.3);
  stairFlight(bins, { axis: 'z', start: 18, end: 4, startY: lower - 2 * drop, endY: beach, across: [44.5, 47], rails: ['min', 'max'], posts: true });
  for (const [lx, lz, y] of [[33.3, 18.3, lower], [40.7, 20.3, lower], [38.8, 1.7, lower - drop], [43.7, 1.7, lower - drop], [41.8, 20.3, lower - 2 * drop], [46.7, 20.3, lower - 2 * drop]]) {
    lodgeLog(bins, { x: lx, y: lodgeShorelineHeight(lx) - 0.5, z: lz }, { x: lx, y: y - 0.3, z: lz }, 0.14, 'woodDark');
  }

  // The dock, a rowboat tied alongside, and a boathouse on the sand.
  lodgeSlab(bins, 'wood', [44, 70, -8, -5], 1.0, 0.25);
  for (let lx = 46; lx <= 70; lx += 4) for (const lz of [-7.8, -5.2]) lodgeLog(bins, { x: lx, y: -3, z: lz }, { x: lx, y: 1.3, z: lz }, 0.15, 'woodDark');
  placeProp(bins, 'rowboat', wx(62), 0.05, wz(-10), 'n', { solid: false });
  lodgeSlab(bins, 'wood', [38.5, 45, -17, -10], 1.3, 0.3);
  logWall(bins, { axis: 'x', at: -17, from: 38.5, to: 45, bottom: 1.3, top: 4 });
  logWall(bins, { axis: 'z', at: 38.5, from: -17, to: -10, bottom: 1.3, top: 4 });
  logWall(bins, { axis: 'x', at: -10, from: 38.5, to: 45, bottom: 1.3, top: 4, openings: [{ from: 39.5, to: 41.5, bottom: 1.3, top: 3.5, door: true }] });
  gableRoof(bins, { axis: 'x', ridgeAt: -13.5, ridgeY: 6, eaveY: 4, halfSpan: 3.5, from: 38, to: 46, overhang: 0.6 });
  placeProp(bins, 'barrels', wx(40.2), 1.3, wz(-15.3));

  // A gravel drive in from the woods, following the ground.
  for (let lx = -26.5; lx > -80; lx -= 2.5) {
    const ground = Math.max(groundHeight(wx(lx), wz(0)), groundHeight(wx(lx - 2.5), wz(0)));
    bins.add('gravel', box(2.6, 0.1, 4.5, { x: wx(lx - 1.25), y: ground + 0.04, z: wz(0) }));
  }
}

function buildLodgeZones() {
  const lower = lodgeY('lower');
  const main = lodgeY('main');
  const upper = lodgeY('upper');
  lodgeZone('The Great Hall', [-2, 20, -11, 11], main - 0.5, main + HALL.ridge);
  lodgeZone('The Kitchen', [-12, -2, -15, -3], main - 0.5, upper - 0.4);
  lodgeZone('The Bar', [-20, -12, -15, -4], main - 0.5, upper - 0.4);
  lodgeZone('The Front Hall', [-20, -12, -4, 4], main - 0.5, upper - 0.4);
  lodgeZone('The Grand Staircase', [-20, -2, 4, 15], lower - 0.5, upper + 3);
  lodgeZone('The Master Suite', [-20, -9, -15, -3], upper - 0.4, upper + WING.ridge, true, 1);
  lodgeZone('The Bath', [-9, -2, -15, -8], upper - 0.4, upper + WING.ridge, true, 1);
  lodgeZone('The Guest Room', [-9, -2, -8, -3], upper - 0.4, upper + WING.ridge, true, 1);
  lodgeZone('The Guest Room', [-20, -12, -3, 5], upper - 0.4, upper + WING.ridge, true, 1);
  lodgeZone('The Loft', [-12, 1, -4, 7.5], upper - 0.4, upper + WING.ridge, true, 1);
  lodgeZone('The Game Room', [-10, 20, -15, 0], lower - 0.5, main - 0.4);
  lodgeZone('The Cinema', [-10, 20, 0, 15], lower - 0.5, main - 0.4);
  lodgeZone('The Lower Hall', [-20, -10, -5, 15], lower - 0.5, main - 0.4);
  lodgeZone('The Wine Cellar', [-20, -10, -15, -5], lower - 0.5, main - 0.4, true, 1);
  lodgeZone('The Sea Deck', [20, 26, -15, 15], main - 0.5, main + 4, false);
  lodgeZone('The Clifftop Terrace', [20, 34, -44, 44], lower - 0.5, lower + 4, false);
  lodgeZone('The Cliff Stair', [33, 47.5, 1, 21], 0, lower + 3, false, 1);
  lodgeZone('The Cove', [36, 75, -40, 40], -5, 4, false);
}

function buildLodge() {
  const bins = new MaterialBins();
  buildLodgeFloors(bins);
  buildLodgeWalls(bins);
  buildFireplace(bins);
  furnishLodge(bins);
  buildLodgeOutdoors(bins);
  buildLodgeZones();
  reserve(LODGE.center, 32);
  reserve({ x: wx(30), z: wz(0) }, 26);
  for (const lz of [-30, 30]) reserve({ x: wx(28), z: wz(lz) }, 16);
  reserve({ x: wx(-28), z: wz(0) }, 10);
  return { object: bins.toGroup() };
}

function paintLodgeOnMap(context, canvasSize) {
  const scale = canvasSize / WORLD.size;
  const rect = ([minX, maxX, minZ, maxZ], color) => {
    context.fillStyle = paletteCss(color);
    context.fillRect((wx(minX) + HALF) * scale, (wz(minZ) + HALF) * scale, (maxX - minX) * scale + 0.4, (maxZ - minZ) * scale + 0.4);
  };
  rect([20, 26, -15, 15], PALETTE.castleWood);
  rect([-20, -2, -15, 15], PALETTE.lodgeShingle);
  rect([-2, 22, -12.4, 12.4], PALETTE.lodgeShingle);
  rect([44, 70, -8, -5], PALETTE.castleWood);
}
