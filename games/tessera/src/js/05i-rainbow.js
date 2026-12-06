// ===== Scout's Rainbow Bridge =====
// Finding Scout raises a rainbow bridge from the north-west coast, arcing out over the sea to the Cloud Meadow:
// a floating island in warm golden light with everything a dog could want.
// Bridge meters: s runs from the bridge's foot out to sea, c runs across it.
// Meadow meters: f runs away from the island, r runs across, both from the meadow's centre.

const RAINBOW = {
  bearing: (300 * Math.PI) / 180,
  inland: 45,
  maxLength: 170,
  halfWidth: 3,
  arch: 0.62,           // the fraction of a half sine wave the deck follows: past a half, it crests before settling onto the clouds
  carrySpeed: 6,
  riseSeconds: 7,
  segmentLength: 1.5,
  foot: null, along: null, across: null, length: 0, footY: 0,
  open: false, reveal: 0,
};
const CLOUD_MEADOW = { height: 80, radius: 38, arrivalInset: 3, center: null, arrivalRim: 0 };
const MEADOW_POND = { f: 14, r: 5, radius: 5, depth: 1.4 };
const TENNIS_BALL_HILL = { f: 6, r: -21, radius: 3.6, height: 2.2, ballRadius: 0.3 };
const MEADOW_SUNBEAMS = [
  { f: -14, r: -12, bed: 'dogBedRed' },
  { f: 6, r: 16, bed: 'dogBedBlue' },
  { f: 20, r: -8, bed: 'dogBedRed' },
  { f: -3, r: 4, bed: null },
];
const RAINBOW_BANDS = ['rainbowRed', 'rainbowOrange', 'rainbowYellow', 'rainbowGreen', 'rainbowBlue', 'rainbowViolet'];
const PLAQUE_WORDS = {
  quote: 'Until I feared I would lose it, I never loved to read. One does not love breathing.',
  signature: '— Scout',
};

Object.assign(CASTLE_SURFACE_COLORS, {
  cloudPuff: PALETTE.cloudPuff, cloudPuffShade: PALETTE.cloudPuffShade, cloudGrass: PALETTE.cloudGrass,
  dogBedRed: PALETTE.dogBedRed, dogBedBlue: PALETTE.dogBedBlue, bedPlush: PALETTE.bedPlush,
  blanketCream: PALETTE.blanketCream, blanketRed: PALETTE.blanketRed, tennisBall: PALETTE.tennisBall, boneIvory: PALETTE.boneIvory,
  toyPink: PALETTE.toyPink, toyBlue: PALETTE.toyBlue, toyYellow: PALETTE.toyYellow, toyGreen: PALETTE.toyGreen,
  frisbeeOrange: PALETTE.frisbeeOrange, frisbeeTeal: PALETTE.frisbeeTeal, biscuit: PALETTE.biscuit, hydrantRed: PALETTE.hydrantRed,
  digHole: PALETTE.digHole,
});
Object.assign(CASTLE_SOFT_GLOW, { cloudPuff: PALETTE.cloudGlow, cloudPuffShade: PALETTE.cloudGlowShade });

// ----- Where everything is -----

const bridgePoint = (s, c) => ({
  x: RAINBOW.foot.x + RAINBOW.along.x * s + RAINBOW.across.x * c,
  z: RAINBOW.foot.z + RAINBOW.along.z * s + RAINBOW.across.z * c,
});

function bridgeLocal(x, z) {
  const dx = x - RAINBOW.foot.x;
  const dz = z - RAINBOW.foot.z;
  return { s: dx * RAINBOW.along.x + dz * RAINBOW.along.z, c: dx * RAINBOW.across.x + dz * RAINBOW.across.z };
}

const meadowPoint = (f, r) => ({
  x: CLOUD_MEADOW.center.x + RAINBOW.along.x * f + RAINBOW.across.x * r,
  z: CLOUD_MEADOW.center.z + RAINBOW.along.z * f + RAINBOW.across.z * r,
});

function meadowLocal(x, z) {
  const dx = x - CLOUD_MEADOW.center.x;
  const dz = z - CLOUD_MEADOW.center.z;
  return { f: dx * RAINBOW.along.x + dz * RAINBOW.along.z, r: dx * RAINBOW.across.x + dz * RAINBOW.across.z };
}

// The meadow's edge wobbles so it reads as a cloud rather than a disc. theta is measured from +f toward +r.
const meadowRimAt = (theta) => CLOUD_MEADOW.radius + 3.5 * Math.sin(3 * theta + 0.7) + 2 * Math.sin(5 * theta + 2.1);
const MEADOW_WIDEST_RIM = CLOUD_MEADOW.radius + 5.5;

function deckHeightAt(s) {
  const t = clamp(s / RAINBOW.length, 0, 1);
  const curve = Math.sin(RAINBOW.arch * Math.PI * t) / Math.sin(RAINBOW.arch * Math.PI);
  return RAINBOW.footY + (CLOUD_MEADOW.height - RAINBOW.footY) * curve;
}

const revealedLength = () => RAINBOW.reveal * (RAINBOW.length + CLOUD_MEADOW.arrivalInset);

function meadowGroundAt(f, r) {
  const fromArrival = Math.hypot(f + CLOUD_MEADOW.arrivalRim - CLOUD_MEADOW.arrivalInset, r);
  const fromPond = Math.hypot(f - MEADOW_POND.f, r - MEADOW_POND.r);
  const fromBeams = Math.min(...MEADOW_SUNBEAMS.map((beam) => Math.hypot(f - beam.f, r - beam.r)));
  // The ground lies flat where the bridge lands, round the pond and under the beds, so nothing floats or sinks.
  const settled = smoothstep(5, 15, fromArrival) * smoothstep(MEADOW_POND.radius + 0.5, MEADOW_POND.radius + 5, fromPond) * smoothstep(2, 5, fromBeams);
  const rolling = (0.45 * Math.sin(f * 0.14 + 1.1) * Math.cos(r * 0.12) + 0.3 * Math.sin(r * 0.23 + f * 0.08)) * settled;
  const pond = MEADOW_POND.depth * (1 - smoothstep(MEADOW_POND.radius - 2.2, MEADOW_POND.radius, fromPond));
  return CLOUD_MEADOW.height + rolling - pond;
}

function onMeadow(f, r) {
  const { x, z } = meadowPoint(f, r);
  return { x, y: meadowGroundAt(f, r), z };
}

const isOnMeadow = (f, r, margin = 0) => Math.hypot(f, r) < meadowRimAt(Math.atan2(r, f)) - margin;

// ----- Walking: the deck, the carry, and the edges -----

function bridgeCarry(position, move) {
  if (RAINBOW.reveal <= 0) return null;
  const { s, c } = bridgeLocal(position.x, position.z);
  if (s < 0 || s > RAINBOW.length || Math.abs(c) > RAINBOW.halfWidth || Math.abs(position.y - deckHeightAt(s)) > 0.4) return null;
  const along = (move.x * RAINBOW.along.x + move.z * RAINBOW.along.z) * move.length;
  if (Math.abs(along) < 0.25) return null;
  const speed = RAINBOW.carrySpeed * Math.sign(along);
  return { x: RAINBOW.along.x * speed, z: RAINBOW.along.z * speed };
}

function keepOnBridge(position) {
  if (RAINBOW.reveal <= 0) return;
  const { s, c } = bridgeLocal(position.x, position.z);
  if (s < 3 || s > RAINBOW.length - 2 || Math.abs(c) > RAINBOW.halfWidth + 0.9) return;
  const deck = deckHeightAt(s);
  if (position.y < deck - 0.6 || position.y > deck + 3) return;
  // Near the foot, stepping off the side is only a short hop down to the grass.
  if (deck - groundHeight(position.x, position.z) < 1.2) return;
  const limit = RAINBOW.halfWidth - 0.35;
  if (Math.abs(c) <= limit) return;
  const kept = bridgePoint(s, Math.sign(c) * limit);
  position.x = kept.x;
  position.z = kept.z;
}

function keepOnMeadow(position) {
  if (!RAINBOW.open || Math.abs(position.y - CLOUD_MEADOW.height) > 8) return;
  const { s, c } = bridgeLocal(position.x, position.z);
  if (s < RAINBOW.length + 2 && Math.abs(c) < RAINBOW.halfWidth + 0.3) return;
  const { f, r } = meadowLocal(position.x, position.z);
  const limit = meadowRimAt(Math.atan2(r, f)) - 1.4;
  const distance = Math.hypot(f, r);
  if (distance <= limit) return;
  const kept = meadowPoint((f / distance) * limit, (r / distance) * limit);
  position.x = kept.x;
  position.z = kept.z;
}

function prepareRainbow() {
  const { bearing } = RAINBOW;
  RAINBOW.along = { x: Math.sin(bearing), z: -Math.cos(bearing) };
  RAINBOW.across = { x: Math.cos(bearing), z: Math.sin(bearing) };
  const footRadius = coastRadiusAtBearing(bearing) - RAINBOW.inland;
  RAINBOW.foot = { x: RAINBOW.along.x * footRadius, z: RAINBOW.along.z * footRadius };
  RAINBOW.footY = addFlatSite(RAINBOW.foot, 9, 22, 5).target;
  CLOUD_MEADOW.arrivalRim = meadowRimAt(Math.PI);
  // The far side of the meadow has to stay inside the edge of the world.
  const roomBeforeEdge = WORLD.boundary - 12 - MEADOW_WIDEST_RIM - footRadius - CLOUD_MEADOW.arrivalRim + CLOUD_MEADOW.arrivalInset;
  RAINBOW.length = Math.min(RAINBOW.maxLength, roomBeforeEdge);
  const centerRadius = footRadius + RAINBOW.length + CLOUD_MEADOW.arrivalRim - CLOUD_MEADOW.arrivalInset;
  CLOUD_MEADOW.center = { x: RAINBOW.along.x * centerRadius, z: RAINBOW.along.z * centerRadius };
  SITES.rainbowFoot = { ...RAINBOW.foot };
  SITES.cloudMeadow = { ...CLOUD_MEADOW.center };

  WALKWAYS.push({ carry: bridgeCarry });
  GUARD_RAILS.push({ constrain: keepOnBridge }, { constrain: keepOnMeadow });
  WATER_BODIES.push({
    level: CLOUD_MEADOW.height - 0.25,
    contains(x, z) {
      if (!RAINBOW.open) return false;
      const { f, r } = meadowLocal(x, z);
      return Math.hypot(f - MEADOW_POND.f, r - MEADOW_POND.r) < MEADOW_POND.radius - 0.4;
    },
  });
}

// ----- The bridge -----

// One mesh per strand, each built segment by segment from the foot, so revealing the first n segments raises it.
function buildBridgeDeck() {
  const segments = Math.ceil((RAINBOW.length + CLOUD_MEADOW.arrivalInset) / RAINBOW.segmentLength);
  const bandWidth = (RAINBOW.halfWidth * 2) / RAINBOW_BANDS.length;
  const bandColors = RAINBOW_BANDS.map((band) => rgb(PALETTE[band]));
  const deck = { positions: [], colors: [] };
  const rails = { positions: [], colors: [] };
  const point = (s, c, lift = 0) => {
    const { x, z } = bridgePoint(s, c);
    return [x, deckHeightAt(s) + lift, z];
  };
  const quad = (target, a, b, c, d, color) => {
    for (const corner of [a, b, c, a, c, d]) {
      target.positions.push(...corner);
      if (color) target.colors.push(...color);
    }
  };
  for (let k = 0; k < segments; k++) {
    const s0 = k * RAINBOW.segmentLength;
    const s1 = (k + 1) * RAINBOW.segmentLength;
    bandColors.forEach((color, band) => {
      const c0 = -RAINBOW.halfWidth + band * bandWidth;
      const c1 = c0 + bandWidth;
      quad(deck, point(s0, c0), point(s1, c0), point(s1, c1), point(s0, c1), color);
    });
    for (const [edge, color] of [[-RAINBOW.halfWidth, bandColors[0]], [RAINBOW.halfWidth, bandColors[bandColors.length - 1]]]) {
      quad(deck, point(s0, edge), point(s1, edge), point(s1, edge, -0.35), point(s0, edge, -0.35), color);
      quad(rails, point(s0, edge * 0.97, 0.95), point(s1, edge * 0.97, 0.95), point(s1, edge * 0.97, 0.75), point(s0, edge * 0.97, 0.75));
    }
  }
  const toMesh = (target, material) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(target.positions, 3));
    if (target.colors.length) geometry.setAttribute('color', new THREE.Float32BufferAttribute(target.colors, 3));
    geometry.setDrawRange(0, 0);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  };
  const deckMesh = toMesh(deck, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const railMesh = toMesh(rails, new THREE.MeshBasicMaterial({ color: PALETTE.bridgeRail, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
  const verticesPerSegment = { deck: deck.positions.length / 3 / segments, rails: rails.positions.length / 3 / segments };
  return {
    meshes: [deckMesh, railMesh],
    reveal(fraction) {
      const shown = Math.floor(fraction * segments);
      deckMesh.geometry.setDrawRange(0, shown * verticesPerSegment.deck);
      railMesh.geometry.setDrawRange(0, shown * verticesPerSegment.rails);
    },
  };
}

function registerBridgeFloor() {
  const ends = [bridgePoint(0, -RAINBOW.halfWidth), bridgePoint(0, RAINBOW.halfWidth), bridgePoint(RAINBOW.length + 3, -RAINBOW.halfWidth), bridgePoint(RAINBOW.length + 3, RAINBOW.halfWidth)];
  addRamp({
    minX: Math.min(...ends.map((e) => e.x)), maxX: Math.max(...ends.map((e) => e.x)),
    minZ: Math.min(...ends.map((e) => e.z)), maxZ: Math.max(...ends.map((e) => e.z)),
    heightAt(x, z) {
      const { s, c } = bridgeLocal(x, z);
      if (Math.abs(c) > RAINBOW.halfWidth + 0.05 || s < -0.5 || s > revealedLength()) return -Infinity;
      return deckHeightAt(s) + 0.02;
    },
  });
  addZone({
    title: 'The Rainbow Bridge', subtitle: 'Scout’s Rainbow Bridge', indoor: false, priority: 2, golden: 0.4,
    minX: Math.min(...ends.map((e) => e.x)), maxX: Math.max(...ends.map((e) => e.x)),
    minZ: Math.min(...ends.map((e) => e.z)), maxZ: Math.max(...ends.map((e) => e.z)),
    minY: RAINBOW.footY - 1, maxY: CLOUD_MEADOW.height + 5,
    contains(x, y, z) {
      const { s, c } = bridgeLocal(x, z);
      return RAINBOW.reveal > 0 && s > 0 && s < RAINBOW.length && Math.abs(c) < RAINBOW.halfWidth + 0.5 && Math.abs(y - deckHeightAt(s)) < 3;
    },
  });
}

// ----- The Cloud Meadow: ground and clouds -----

function buildMeadowGround(group) {
  const spokes = 64;
  const rings = 24;
  const grass = rgb(PALETTE.cloudMeadow);
  const gold = rgb(PALETTE.cloudMeadowGold);
  const puff = rgb(PALETTE.cloudPuff);
  const random = mulberry32(SEED + 600);
  const vertex = (ring, spoke) => {
    const theta = (spoke / spokes) * Math.PI * 2;
    const reach = (ring / rings) * (meadowRimAt(theta) - 0.2);
    const f = Math.cos(theta) * reach;
    const r = Math.sin(theta) * reach;
    const { x, y, z } = onMeadow(f, r);
    return { position: [x, y, z], edge: ring / rings };
  };
  const grid = Array.from({ length: rings + 1 }, (_, ring) => Array.from({ length: spokes }, (_, spoke) => vertex(ring, spoke)));
  const positions = [];
  const colors = [];
  const color = [0, 0, 0];
  const pushTriangle = (corners) => {
    const edge = Math.max(...corners.map((corner) => corner.edge));
    mixRgb(grass, gold, random() * 0.6, color);
    mixRgb(color, puff, smoothstep(0.9, 1, edge), color);
    const shade = 0.92 + random() * 0.16;
    const [a, b, c] = corners.map((corner) => new THREE.Vector3(...corner.position));
    const facesUp = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).y > 0;
    for (const corner of facesUp ? corners : [corners[0], corners[2], corners[1]]) {
      positions.push(...corner.position);
      colors.push(color[0] * shade, color[1] * shade, color[2] * shade);
    }
  };
  for (let ring = 0; ring < rings; ring++) {
    for (let spoke = 0; spoke < spokes; spoke++) {
      const next = (spoke + 1) % spokes;
      const [a, b, c, d] = [grid[ring][spoke], grid[ring][next], grid[ring + 1][next], grid[ring + 1][spoke]];
      if (ring > 0) pushTriangle([a, b, c]);
      pushTriangle([a, c, d]);
    }
  }
  vertexColoredMesh(group, positions, colors);
}

// Puffs round the rim, a thick billow underneath, and a few strays drifting nearby.
function buildClouds(bins) {
  const random = mulberry32(SEED + 610);
  const puff = (f, r, y, size, squash = 0.65) => {
    const { x, z } = meadowPoint(f, r);
    bins.add(random() < 0.3 ? 'cloudPuffShade' : 'cloudPuff', ico(size, { x, y, z, sy: squash, ry: random() * 3 }, 1));
  };
  for (let k = 0; k < 90; k++) {
    const theta = (k / 90) * Math.PI * 2;
    const nearArrival = Math.abs(Math.atan2(Math.sin(theta - Math.PI), Math.cos(theta - Math.PI))) < 0.2;
    if (nearArrival) continue;
    const reach = meadowRimAt(theta) + random() * 1.5;
    puff(Math.cos(theta) * reach, Math.sin(theta) * reach, CLOUD_MEADOW.height - 0.6 + random() * 1.2, 2.4 + random() * 1.8);
  }
  for (let k = 0; k < 70; k++) {
    const theta = random() * Math.PI * 2;
    const reach = Math.sqrt(random()) * (meadowRimAt(theta) + 1);
    const size = 5 + random() * 5;
    // Kept wholly below the grass, which can dip as low as the bottom of the pond.
    const top = CLOUD_MEADOW.height - MEADOW_POND.depth - 0.8 - random() * 5;
    puff(Math.cos(theta) * reach, Math.sin(theta) * reach, top - size * 0.55, size, 0.55);
  }
  for (let k = 0; k < 8; k++) {
    const theta = random() * Math.PI * 2;
    const reach = MEADOW_WIDEST_RIM + 10 + random() * 30;
    for (let p = 0; p < 4; p++) puff(Math.cos(theta) * reach + p * 2.5, Math.sin(theta) * reach + random() * 3, CLOUD_MEADOW.height - 10 + random() * 25, 2 + random() * 2.5);
  }
}

function buildGrassAndFlowers(bins) {
  const random = mulberry32(SEED + 620);
  const flowerColors = ['flowerRed', 'flowerYellow', 'flowerPurple', 'bedPlush'];
  for (let k = 0; k < 220; k++) {
    const theta = random() * Math.PI * 2;
    const reach = Math.sqrt(random()) * (meadowRimAt(theta) - 3);
    const f = Math.cos(theta) * reach;
    const r = Math.sin(theta) * reach;
    if (Math.hypot(f - MEADOW_POND.f, r - MEADOW_POND.r) < MEADOW_POND.radius + 0.5) continue;
    const { x, y, z } = onMeadow(f, r);
    if (k % 3 === 0) {
      bins.add('cloudGrass', cylinder(0.015, 0.015, 0.35, 3, { x, y: y + 0.17, z }));
      bins.add(flowerColors[k % flowerColors.length], ico(0.09, { x, y: y + 0.38, z }));
    } else {
      for (let blade = 0; blade < 3; blade++) {
        bins.add('cloudGrass', cone(0.06, 0.35 + random() * 0.25, 3, { x: x + (blade - 1) * 0.08, y: y + 0.18, z, rz: (blade - 1) * 0.3 }));
      }
    }
  }
}

// ----- Everything a dog could want -----

Object.assign(PROP_BUILDERS, {
  dogBed(p, { color = 'dogBedRed' }) {
    p.add(color, shaped(new THREE.TorusGeometry(0.75, 0.28, 6, 12), { y: 0.26, rx: Math.PI / 2 }));
    p.add('bedPlush', cylinder(0.78, 0.82, 0.2, 12, { y: 0.1 }));
    p.platform(1.4, 0.22, 1.4);
  },
  blanket(p) {
    p.add('blanketCream', box(2.2, 0.06, 1.6, { y: 0.03 }));
    for (let k = 0; k < 4; k++) p.add('blanketRed', box(2.22, 0.065, 0.12, { y: 0.033, z: -0.6 + k * 0.4 }));
    for (let k = 0; k < 5; k++) p.add('blanketRed', box(0.12, 0.066, 1.62, { y: 0.034, x: -0.88 + k * 0.44 }));
  },
  giantBone(p, { length = 2.6 }) {
    p.add('boneIvory', cylinder(0.22, 0.22, length, 8, { y: 0.35, rz: Math.PI / 2 }));
    for (const end of [-1, 1]) for (const side of [-1, 1]) p.add('boneIvory', ico(0.32, { x: (end * length) / 2, y: 0.35, z: side * 0.24 }, 1));
    p.solid(length + 0.6, 0.7, 1.1);
  },
  frisbee(p, { color = 'frisbeeOrange' }) {
    p.add(color, cylinder(0.32, 0.3, 0.05, 12, { y: 0.03 }));
    p.add(color, shaped(new THREE.TorusGeometry(0.31, 0.03, 4, 12), { y: 0.05, rx: Math.PI / 2 }));
  },
  squeakyToys(p) {
    const random = mulberry32(SEED + 630);
    const spot = () => ({ x: (random() - 0.5) * 2.2, z: (random() - 0.5) * 2.2 });
    for (let k = 0; k < 3; k++) p.add('toyPink', ico(0.22, { ...spot(), y: 0.2 }, 1));
    for (let k = 0; k < 2; k++) p.add('toyBlue', shaped(new THREE.TorusGeometry(0.22, 0.08, 5, 10), { ...spot(), y: 0.08, rx: Math.PI / 2 }));
    for (let k = 0; k < 2; k++) {
      const { x, z } = spot();
      p.add('toyYellow', cone(0.2, 0.25, 5, { x, y: 0.12, z }));
      p.add('toyYellow', cone(0.2, 0.25, 5, { x, y: 0.12, z, rx: Math.PI }));
    }
    for (let k = 0; k < 2; k++) {
      const { x, z } = spot();
      p.add('toyGreen', cylinder(0.06, 0.06, 0.45, 6, { x, y: 0.08, z, rz: Math.PI / 2 }));
      for (const end of [-1, 1]) p.add('toyGreen', ico(0.09, { x: x + end * 0.24, y: 0.08, z }));
    }
    const rope = spot();
    p.add('rope', cylinder(0.05, 0.05, 0.8, 5, { ...rope, y: 0.06, rz: Math.PI / 2, ry: 0.6 }));
    p.add('rope', ico(0.11, { x: rope.x + 0.33, y: 0.08, z: rope.z - 0.23 }));
    p.add('rope', ico(0.11, { x: rope.x - 0.33, y: 0.08, z: rope.z + 0.23 }));
  },
  fireHydrant(p) {
    p.add('hydrantRed', cylinder(0.26, 0.26, 0.1, 8, { y: 0.05 }));
    p.add('hydrantRed', cylinder(0.2, 0.22, 0.7, 8, { y: 0.45 }));
    p.add('hydrantRed', cylinder(0.12, 0.22, 0.18, 8, { y: 0.89 }));
    p.add('gold', cylinder(0.05, 0.05, 0.08, 6, { y: 1.02 }));
    for (const side of [-1, 1]) p.add('gold', cylinder(0.08, 0.08, 0.16, 6, { x: side * 0.26, y: 0.55, rz: Math.PI / 2 }));
    p.add('gold', cylinder(0.1, 0.1, 0.14, 6, { y: 0.5, z: 0.25, rx: Math.PI / 2 }));
    p.solid(0.6, 1.05, 0.6);
  },
  digSpot(p) {
    for (let k = 0; k < 6; k++) {
      const angle = (k / 6) * Math.PI * 2;
      p.add('soil', ico(0.35, { x: Math.cos(angle) * 0.55, y: 0.05, z: Math.sin(angle) * 0.55, sy: 0.45 }));
    }
    p.add('digHole', cylinder(0.4, 0.4, 0.04, 8, { y: 0.02 }));
    p.add('boneIvory', cylinder(0.05, 0.05, 0.4, 6, { x: 0.75, y: 0.15, z: 0.2, rz: 0.9 }));
    p.add('boneIvory', ico(0.07, { x: 0.9, y: 0.27, z: 0.2 }));
  },
  treatTree(p) {
    p.add('woodDark', cylinder(0.28, 0.4, 3.2, 7, { y: 1.6 }));
    const random = mulberry32(SEED + 640);
    for (let k = 0; k < 6; k++) {
      const angle = (k / 6) * Math.PI * 2;
      p.add('leaf', ico(1.3 + random() * 0.4, { x: Math.cos(angle) * 1.1, y: 3.7 + random() * 0.6, z: Math.sin(angle) * 1.1 }, 1));
    }
    p.add('leaf', ico(1.5, { y: 4.6 }, 1));
    for (let k = 0; k < 12; k++) {
      const angle = k * 2.399;
      const reach = 1.2 + (k % 3) * 0.6;
      const x = Math.cos(angle) * reach;
      const z = Math.sin(angle) * reach;
      const drop = 2.3 + random() * 0.5;
      p.add('rope', box(0.02, 3.2 - drop, 0.02, { x, y: (3.2 + drop) / 2, z }));
      p.add('biscuit', box(0.3, 0.09, 0.08, { x, y: drop, z, ry: angle }));
      for (const end of [-1, 1]) {
        for (const side of [-1, 1]) {
          p.add('biscuit', ico(0.06, { x: x + Math.cos(angle) * end * 0.15 - Math.sin(angle) * side * 0.04, y: drop + side * 0.04, z: z - Math.sin(angle) * end * 0.15 - Math.cos(angle) * side * 0.04 }));
        }
      }
    }
    p.solid(0.9, 3.2, 0.9);
  },
});

function placeOnMeadow(bins, kind, f, r, turn = 0, options = {}) {
  const { x, y, z } = onMeadow(f, r);
  placeProp(bins, kind, x, y, z, RAINBOW.bearing + turn, options);
  return { x, y, z };
}

// A heap of tennis balls you can climb, bigger than any dog has ever dreamed of.
function buildTennisBallHill(bins) {
  const { radius, height, ballRadius } = TENNIS_BALL_HILL;
  const center = onMeadow(TENNIS_BALL_HILL.f, TENNIS_BALL_HILL.r);
  const surfaceAt = (distance) => center.y + height * (1 - Math.pow(Math.min(1, distance / radius), 1.4));
  const random = mulberry32(SEED + 650);
  for (let k = 0; k < 240; k++) {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * radius;
    const x = center.x + Math.cos(angle) * distance;
    const z = center.z + Math.sin(angle) * distance;
    bins.add('tennisBall', ico(ballRadius, { x, y: surfaceAt(distance) - ballRadius * (0.3 + random() * 0.6), z, ry: random() * 3 }, 1));
  }
  for (let k = 0; k < 14; k++) {
    const angle = random() * Math.PI * 2;
    const reach = radius + 1 + random() * 8;
    const { x, y, z } = onMeadow(TENNIS_BALL_HILL.f + Math.cos(angle) * reach, TENNIS_BALL_HILL.r + Math.sin(angle) * reach);
    bins.add('tennisBall', ico(ballRadius, { x, y: y + ballRadius * 0.8, z }, 1));
  }
  addRamp({
    minX: center.x - radius, maxX: center.x + radius, minZ: center.z - radius, maxZ: center.z + radius,
    heightAt(x, z) {
      const distance = Math.hypot(x - center.x, z - center.z);
      return RAINBOW.open && distance < radius ? surfaceAt(distance) : -Infinity;
    },
  });
  return center;
}

function buildPond(group) {
  const { x, z } = meadowPoint(MEADOW_POND.f, MEADOW_POND.r);
  const water = new THREE.Mesh(shaped(new THREE.CircleGeometry(MEADOW_POND.radius - 0.3, 20), { rx: -Math.PI / 2 }), castleMaterial('streamWater'));
  water.position.set(x, CLOUD_MEADOW.height - 0.25, z);
  group.add(water);
}

// Shafts of warm light, each with a glowing patch on the grass beneath it.
function buildSunbeams(group, bins) {
  const shaftMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.sunShaft, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const patchMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.sunShaft, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const beam of MEADOW_SUNBEAMS) {
    const ground = onMeadow(beam.f, beam.r);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 3.2, 30, 16, 1, true), shaftMaterial);
    shaft.position.set(ground.x, ground.y + 15, ground.z);
    group.add(shaft);
    const patch = new THREE.Mesh(shaped(new THREE.CircleGeometry(3.2, 20), { rx: -Math.PI / 2 }), patchMaterial);
    patch.position.set(ground.x, ground.y + 0.04, ground.z);
    group.add(patch);
    if (beam.bed) placeOnMeadow(bins, 'dogBed', beam.f, beam.r, 0, { color: beam.bed });
    else placeOnMeadow(bins, 'blanket', beam.f, beam.r, 0.4);
    SCOUT_FAVOURITE_SPOTS.sunny.push({ x: ground.x, y: ground.y + (beam.bed ? 0.22 : 0), z: ground.z });
  }
}

function buildToys(bins) {
  const sniffable = (spot) => SCOUT_FAVOURITE_SPOTS.sniffable.push(spot);
  const hill = buildTennisBallHill(bins);
  sniffable(onMeadow(TENNIS_BALL_HILL.f + TENNIS_BALL_HILL.radius + 1.2, TENNIS_BALL_HILL.r));
  for (const [f, r] of [[-18, 14], [22, 10]]) sniffable(placeOnMeadow(bins, 'squeakyToys', f, r));
  for (const [f, r, turn] of [[2, -10, 0.4], [-20, -20, 1.3], [26, -18, 2.2]]) {
    placeOnMeadow(bins, 'giantBone', f, r, turn);
    sniffable(onMeadow(f + 1.3, r + 1.3));
  }
  for (const [f, r, color] of [[-8, 10, 'frisbeeOrange'], [12, -14, 'frisbeeTeal'], [-24, 4, 'frisbeeTeal'], [24, 18, 'frisbeeOrange'], [-12, -24, 'frisbeeOrange']]) {
    placeOnMeadow(bins, 'frisbee', f, r, 0, { color });
  }
  for (const [f, r] of [[-25, -6], [28, 2], [4, 26]]) sniffable(placeOnMeadow(bins, 'digSpot', f, r));
  placeOnMeadow(bins, 'treatTree', -4, 22);
  sniffable(onMeadow(-4, 19.5));
  placeOnMeadow(bins, 'fireHydrant', -10, -27);
  sniffable(onMeadow(-10, -25.8));
  return hill;
}

// ----- The plaque where the bridge arrives -----

function plaqueTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const context = canvas.getContext('2d');
  const paint = () => {
    context.fillStyle = paletteCss(PALETTE.lodgeStoneDark);
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = paletteCss(PALETTE.gold);
    context.lineWidth = 4;
    context.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
    context.fillStyle = paletteCss(PALETTE.gold);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = 'italic 34px "IM Fell English", Georgia, serif';
    const lines = wrapText(context, PLAQUE_WORDS.quote, canvas.width - 90);
    const lineHeight = 44;
    const top = canvas.height / 2 - 26 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, k) => context.fillText(line, canvas.width / 2, top + k * lineHeight));
    context.font = '30px "IM Fell English", Georgia, serif';
    context.fillText(PLAQUE_WORDS.signature, canvas.width / 2, canvas.height - 56);
  };
  paint();
  const texture = new THREE.CanvasTexture(canvas);
  // The page's serif font may still be on its way; repaint once it has arrived.
  document.fonts?.ready.then(() => {
    paint();
    texture.needsUpdate = true;
  });
  return texture;
}

function wrapText(context, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  lines.push(line);
  return lines;
}

function buildPlaque(group) {
  const f = -(CLOUD_MEADOW.arrivalRim - 9);
  const r = RAINBOW.halfWidth + 2.2;
  const ground = onMeadow(f, r);
  const plaque = new THREE.Group();
  plaque.position.set(ground.x, ground.y, ground.z);
  // Turned to face whoever steps off the bridge.
  plaque.rotation.y = Math.atan2(-RAINBOW.along.x, -RAINBOW.along.z) - 0.35;
  addPart(plaque, box(0.6, 0.85, 0.45, { y: 0.42 }), PALETTE.lodgeStone);
  const tilt = 0.4;
  addPart(plaque, box(1.5, 0.98, 0.12, { y: 1.05, z: 0.06, rx: -tilt }), PALETTE.lodgeStone);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.85), new THREE.MeshLambertMaterial({ map: plaqueTexture() }));
  face.position.set(0, 1.05 + 0.065 * Math.sin(tilt), 0.06 + 0.065 * Math.cos(tilt));
  face.rotation.x = -tilt;
  plaque.add(face);
  group.add(plaque);
  addWall({ minX: ground.x - 0.55, maxX: ground.x + 0.55, minY: ground.y, maxY: ground.y + 1.5, minZ: ground.z - 0.55, maxZ: ground.z + 0.55 }, { blocksCamera: false });
}

// ----- Little lives up here -----

function buildButterflies(group) {
  const colors = [PALETTE.butterflyBlue, PALETTE.butterflyOrange, PALETTE.toyYellow, PALETTE.toyPink];
  const random = mulberry32(SEED + 660);
  return Array.from({ length: 10 }, (_, k) => {
    const butterfly = new THREE.Group();
    const material = new THREE.MeshBasicMaterial({ color: colors[k % colors.length], side: THREE.DoubleSide });
    const wings = [-1, 1].map((side) => {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.18).translate(side * 0.11, 0, 0).rotateX(-Math.PI / 2), material);
      butterfly.add(wing);
      return { wing, side };
    });
    addPart(butterfly, box(0.03, 0.03, 0.16), PALETTE.faceInk, { castShadow: false });
    group.add(butterfly);
    const theta = random() * Math.PI * 2;
    const reach = Math.sqrt(random()) * (CLOUD_MEADOW.radius - 8);
    return { butterfly, wings, home: { f: Math.cos(theta) * reach, r: Math.sin(theta) * reach }, phase: random() * 10 };
  });
}

function buildSquirrel() {
  const squirrel = new THREE.Group();
  const body = new THREE.Group();
  squirrel.add(body);
  addPart(body, ico(0.18, { y: 0.2, sy: 0.85, sz: 1.15 }, 1), PALETTE.squirrelWhite);
  addPart(body, ico(0.12, { y: 0.36, z: 0.16 }, 1), PALETTE.squirrelWhite);
  for (const side of [-1, 1]) {
    addPart(body, cone(0.04, 0.09, 4, { x: side * 0.06, y: 0.48, z: 0.14 }), PALETTE.squirrelShade);
    addPart(body, ico(0.02, { x: side * 0.06, y: 0.38, z: 0.26 }), PALETTE.dogEye, { castShadow: false });
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.2, -0.16);
  body.add(tail);
  [[0, 0.05, -0.08, 0.11], [0, 0.2, -0.16, 0.14], [0, 0.38, -0.14, 0.16], [0, 0.52, -0.04, 0.14]].forEach(([x, y, z, size]) => {
    addPart(tail, ico(size, { x, y, z }, 1), PALETTE.squirrelShade);
  });
  return { squirrel, body, tail };
}

function buildSquirrels(group) {
  const random = mulberry32(SEED + 670);
  return Array.from({ length: 3 }, () => {
    const parts = buildSquirrel();
    group.add(parts.squirrel);
    return { ...parts, f: (random() - 0.5) * 30, r: (random() - 0.5) * 30, target: null, pause: random() * 2, heading: 0, hop: 0 };
  });
}

function pickSquirrelTarget(random) {
  for (let tries = 0; tries < 10; tries++) {
    const theta = random() * Math.PI * 2;
    const reach = Math.sqrt(random()) * (CLOUD_MEADOW.radius - 6);
    const f = Math.cos(theta) * reach;
    const r = Math.sin(theta) * reach;
    const awayFromPond = Math.hypot(f - MEADOW_POND.f, r - MEADOW_POND.r) > MEADOW_POND.radius + 1.5;
    const awayFromHill = Math.hypot(f - TENNIS_BALL_HILL.f, r - TENNIS_BALL_HILL.r) > TENNIS_BALL_HILL.radius + 1;
    if (awayFromPond && awayFromHill) return { f, r };
  }
  return { f: 0, r: 0 };
}

function animateMeadowLife(butterflies, squirrels, time, delta) {
  for (const { butterfly, wings, home, phase } of butterflies) {
    const t = time + phase;
    const f = home.f + 3 * Math.sin(t * 0.5);
    const r = home.r + 2.5 * Math.sin(t * 0.8 + phase);
    const { x, y, z } = onMeadow(f, r);
    const ahead = meadowPoint(home.f + 3 * Math.sin(t * 0.5 + 0.05), home.r + 2.5 * Math.sin(t * 0.8 + phase + 0.08));
    butterfly.position.set(x, y + 1.2 + 0.6 * Math.sin(t * 1.7), z);
    butterfly.rotation.y = Math.atan2(ahead.x - x, ahead.z - z);
    const flap = Math.sin(t * 18) * 0.9;
    for (const { wing, side } of wings) wing.rotation.z = side * flap;
  }
  const random = Math.random;
  for (const critter of squirrels) {
    if (critter.pause > 0) {
      critter.pause -= delta;
      critter.body.rotation.x = damp(critter.body.rotation.x, -0.5, 6, delta);
      critter.tail.rotation.x = damp(critter.tail.rotation.x, 0.3, 6, delta);
    } else {
      critter.target ??= pickSquirrelTarget(random);
      const df = critter.target.f - critter.f;
      const dr = critter.target.r - critter.r;
      const distance = Math.hypot(df, dr);
      const step = Math.min(distance, 2.6 * delta);
      critter.f += (df / (distance || 1)) * step;
      critter.r += (dr / (distance || 1)) * step;
      critter.hop += delta * 9;
      critter.body.rotation.x = damp(critter.body.rotation.x, 0, 8, delta);
      critter.tail.rotation.x = Math.sin(critter.hop) * 0.25;
      if (distance < 0.1) {
        critter.target = null;
        critter.pause = 1.5 + random() * 3;
      }
      const ahead = meadowPoint(critter.f + df, critter.r + dr);
      const here = meadowPoint(critter.f, critter.r);
      critter.heading = Math.atan2(ahead.x - here.x, ahead.z - here.z);
    }
    const { x, y, z } = onMeadow(critter.f, critter.r);
    const bounce = critter.pause > 0 ? 0 : Math.abs(Math.sin(critter.hop)) * 0.2;
    critter.squirrel.position.set(x, y + bounce, z);
    critter.squirrel.rotation.y = critter.heading;
  }
}

function registerMeadow() {
  const reach = MEADOW_WIDEST_RIM + 2;
  const center = CLOUD_MEADOW.center;
  addRamp({
    minX: center.x - reach, maxX: center.x + reach, minZ: center.z - reach, maxZ: center.z + reach,
    heightAt(x, z) {
      if (!RAINBOW.open) return -Infinity;
      const { f, r } = meadowLocal(x, z);
      return isOnMeadow(f, r, 0.3) ? meadowGroundAt(f, r) : -Infinity;
    },
  });
  addZone({
    title: 'The Cloud Meadow', subtitle: 'Scout’s Rainbow Bridge', indoor: false, priority: 2, golden: 1,
    minX: center.x - reach - 6, maxX: center.x + reach + 6, minZ: center.z - reach - 6, maxZ: center.z + reach + 6,
    minY: CLOUD_MEADOW.height - 6, maxY: CLOUD_MEADOW.height + 40,
    contains: () => RAINBOW.open,
  });
}

// ----- Opening, and the golden light up top -----

function openRainbowBridge(hud) {
  if (RAINBOW.open) return;
  RAINBOW.open = true;
  const region = REGIONS[dominantRegion(weightsAt(RAINBOW.foot.x, RAINBOW.foot.z, new Float32Array(REGION_COUNT)))];
  hud.announce('Scout found the way', 'A rainbow bridge has appeared', `It rises from the ${region.name} coast, off to the north-west, up into the clouds.`);
}

const GOLDEN_LIGHT = {
  sun: new THREE.Color(PALETTE.cloudGoldLight),
  sky: new THREE.Color(PALETTE.cloudGoldSky),
  fog: new THREE.Color(PALETTE.cloudGoldFog),
  sunIntensity: 0.85,
  hemisphereIntensity: 0.7,
};

// It's always a warm late afternoon in the Cloud Meadow, whatever the time down below.
function bathInGoldenLight(amount, lights, sky) {
  lights.sun.color.lerp(GOLDEN_LIGHT.sun, amount * 0.7);
  lights.sun.intensity = mix(lights.sun.intensity, GOLDEN_LIGHT.sunIntensity, amount);
  lights.hemisphere.color.lerp(GOLDEN_LIGHT.sky, amount * 0.5);
  lights.hemisphere.intensity = mix(lights.hemisphere.intensity, GOLDEN_LIGHT.hemisphereIntensity, amount);
  sky.uniforms.uTop.value.lerp(GOLDEN_LIGHT.sky, amount * 0.6);
  sky.starMaterial.opacity *= 1 - amount;
}

function tintHorizonGolden(horizon, amount) {
  horizon.lerp(GOLDEN_LIGHT.fog, amount * 0.6);
}

function buildRainbowBridge() {
  const root = new THREE.Group();
  const bridge = buildBridgeDeck();
  for (const mesh of bridge.meshes) root.add(mesh);
  registerBridgeFloor();

  const meadow = new THREE.Group();
  const bins = new MaterialBins();
  buildMeadowGround(meadow);
  buildClouds(bins);
  buildGrassAndFlowers(bins);
  buildPond(meadow);
  buildSunbeams(meadow, bins);
  buildToys(bins);
  buildPlaque(meadow);
  const butterflies = buildButterflies(meadow);
  const squirrels = buildSquirrels(meadow);
  meadow.add(bins.toGroup());
  registerMeadow();
  // No trees growing up through the bridge where it leaves the headland.
  for (let s = 0; s <= 60; s += 10) reserve(bridgePoint(s, 0), s === 0 ? 24 : 9);
  root.add(meadow);
  meadow.visible = false;
  const settledHeight = 0;
  const riseFrom = -40;

  return {
    object: root,
    update(time, delta) {
      if (!RAINBOW.open) return;
      RAINBOW.reveal = Math.min(1, RAINBOW.reveal + delta / RAINBOW.riseSeconds);
      bridge.reveal(RAINBOW.reveal);
      // The meadow drifts up out of the haze as the bridge reaches for it.
      const climb = smoothstep(0, 0.85, RAINBOW.reveal);
      meadow.visible = true;
      meadow.position.y = mix(riseFrom, settledHeight, climb);
      animateMeadowLife(butterflies, squirrels, time, delta);
    },
  };
}
