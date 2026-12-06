// ===== Sunscald Coves =====
// Four sandy bays under sandstone cliffs on the south coast, joined by sea caves.
// Positions are written in coast coordinates: `s` runs along the shore (meters, eastward positive)
// and `d` runs out to sea from the island's natural coastline (negative is inland).

const COVES = {
  bearing: 160 * Math.PI / 180,
  arcRadius: 600,
  halfSpan: 170,
  plateau: 22,
  beachTop: 1.8,
  cliffDepth: 7,
  headlandEdge: -25,
  bayDepth: 45,
  bayHalfWidth: 30,
  floor: 1.6,
};

const COVE_BAYS = [
  { s: -120, title: 'Wreck Cove' },
  { s: -40, title: 'Gull Cove' },
  { s: 40, title: 'Skylight Cove' },
  { s: 120, title: 'Far Cove' },
];

const CAVE_TUNNELS = [
  { from: [-100, -52], to: [-80, -78], radius: 4.5, height: 6, title: 'The Sea Tunnel' },
  { from: [-80, -78], to: [-60, -52], radius: 4.5, height: 6, title: 'The Sea Tunnel' },
  { from: [-20, -52], to: [0, -80], radius: 4.2, height: 5.5, title: 'The Smugglers’ Run' },
  { from: [0, -80], to: [20, -52], radius: 4.2, height: 5.5, title: 'The Smugglers’ Run' },
  { from: [40, -64], to: [40, -100], radius: 5, height: 7, title: 'The Skylight Passage' },
  { from: [60, -52], to: [80, -78], radius: 4.5, height: 6, title: 'The Echo Tunnel' },
  { from: [80, -78], to: [100, -52], radius: 4.5, height: 6, title: 'The Echo Tunnel' },
  { from: [80, -78], to: [96, -108], radius: 3.6, height: 4.8, title: 'The Narrow Way' },
];

const CAVE_CHAMBERS = [
  { id: 'glowtide', title: 'The Glowtide Grotto', at: [-80, -80], radius: 12, height: 9, pool: 5 },
  { id: 'smugglers', title: 'Smugglers’ Hollow', at: [0, -82], radius: 11, height: 7 },
  { id: 'skylight', title: 'The Skylight Cavern', at: [40, -104], radius: 15, height: 11, skylight: 5 },
  { id: 'crystal', title: 'The Crystal Cave', at: [96, -112], radius: 10, height: 8 },
];

const SEA_STACKS = [
  { at: [-75, 15], radius: 4, height: 22 },
  { at: [10, 12], radius: 3, height: 15 },
  { at: [75, 25], radius: 5, height: 25 },
  { at: [130, 8], radius: 3, height: 12 },
];
const SEA_ARCH = { from: [-50, 6], to: [-30, 6], radius: 3.2, height: 17 };

const CAVE = { primitives: [], bounds: null, chambers: [] };

// ----- Coast coordinates -----

const coastRadiusAtBearing = (bearing) => coastRadius(Math.sin(bearing), -Math.cos(bearing));

function coveFrame(x, z) {
  let turn = Math.atan2(x, -z) - COVES.bearing;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  return { s: turn * COVES.arcRadius, d: Math.hypot(x, z) - coastRadiusAtBearing(Math.atan2(x, -z)) };
}

function coveToWorld(s, d) {
  const bearing = COVES.bearing + s / COVES.arcRadius;
  const radius = coastRadiusAtBearing(bearing) + d;
  return { x: Math.sin(bearing) * radius, z: -Math.cos(bearing) * radius };
}

function cliffEdge(s) {
  let edge = COVES.headlandEdge;
  for (const bay of COVE_BAYS) {
    const across = (s - bay.s) / COVES.bayHalfWidth;
    if (Math.abs(across) < 1) edge = Math.min(edge, COVES.headlandEdge - COVES.bayDepth * Math.sqrt(1 - across * across));
  }
  return edge;
}

function shapeCoves(x, z, natural) {
  const { s, d } = coveFrame(x, z);
  const weight = smoothstep(COVES.halfSpan + 30, COVES.halfSpan, Math.abs(s)) * smoothstep(-165, -130, d) * smoothstep(150, 120, d);
  if (weight <= 0) return natural;
  const edge = cliffEdge(s);
  const plateau = COVES.plateau + noiseDetail(x * 0.05, z * 0.05) * 1.2;
  let shaped;
  if (d < edge - COVES.cliffDepth) {
    shaped = plateau;
  } else if (d < edge) {
    shaped = mix(plateau, COVES.beachTop, smoothstep(edge - COVES.cliffDepth, edge, d));
  } else {
    const outward = d - edge;
    shaped = Math.max(-9, COVES.beachTop - outward * 0.075 - Math.max(0, outward - 24) * 0.22);
  }
  return mix(natural, shaped, weight);
}

// ----- The cave volume: a union of rounded tunnels and domed chambers -----

function segmentDistance(x, z, a, b) {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const t = clamp(((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz), 0, 1);
  return { distance: Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)), nearX: a.x + abx * t, nearZ: a.z + abz * t };
}

const caveScratch = { clearance: -Infinity, rise: 0, nearX: 0, nearZ: 0, radius: 0, floor: COVES.floor };

function sampleCave(x, z, out = caveScratch) {
  out.clearance = -Infinity;
  out.rise = 0;
  out.floor = COVES.floor;
  const bounds = CAVE.bounds;
  if (!bounds || x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return out;
  for (const primitive of CAVE.primitives) {
    const near = primitive.b
      ? segmentDistance(x, z, primitive.a, primitive.b)
      : { distance: Math.hypot(x - primitive.a.x, z - primitive.a.z), nearX: primitive.a.x, nearZ: primitive.a.z };
    const clearance = primitive.radius - near.distance;
    if (clearance > out.clearance) {
      out.clearance = clearance;
      out.nearX = near.nearX;
      out.nearZ = near.nearZ;
      out.radius = primitive.radius;
    }
    if (clearance > 0) {
      const across = near.distance / primitive.radius;
      out.rise = Math.max(out.rise, primitive.height * Math.sqrt(1 - across * across));
    }
    if (primitive.pool && clearance > 0) {
      out.floor = Math.min(out.floor, COVES.floor - 0.9 * smoothstep(primitive.pool, primitive.pool - 1.5, near.distance));
    }
  }
  return out;
}

function insideCaveVolume(x, y, z, margin) {
  const sample = sampleCave(x, z);
  return sample.clearance > margin && y > sample.floor + 0.15 && y < sample.floor + sample.rise - margin;
}

function isUnderground(x, y, z) {
  return groundHeight(x, z) > y + 2.5;
}

// Underground, the cave walls are the edge of the walkable world.
function resolveCoveBounds(position) {
  if (!CAVE.bounds || !isUnderground(position.x, position.y, position.z)) return;
  const sample = sampleCave(position.x, position.z);
  if (sample.clearance === -Infinity || sample.clearance >= PLAYER.radius) return;
  const dx = position.x - sample.nearX;
  const dz = position.z - sample.nearZ;
  const distance = Math.hypot(dx, dz) || 1;
  const allowed = sample.radius - PLAYER.radius;
  position.x = sample.nearX + (dx / distance) * allowed;
  position.z = sample.nearZ + (dz / distance) * allowed;
}

function prepareCoves() {
  const toWorld = ([s, d]) => coveToWorld(s, d);
  for (const tunnel of CAVE_TUNNELS) {
    CAVE.primitives.push({ ...tunnel, a: toWorld(tunnel.from), b: toWorld(tunnel.to) });
  }
  for (const chamber of CAVE_CHAMBERS) {
    const center = toWorld(chamber.at);
    CAVE.primitives.push({ ...chamber, a: center });
    CAVE.chambers.push({ ...chamber, center });
    SITES[chamber.id] = center;
  }
  const xs = CAVE.primitives.flatMap((p) => (p.b ? [p.a.x, p.b.x] : [p.a.x]));
  const zs = CAVE.primitives.flatMap((p) => (p.b ? [p.a.z, p.b.z] : [p.a.z]));
  const margin = 18;
  CAVE.bounds = { minX: Math.min(...xs) - margin, maxX: Math.max(...xs) + margin, minZ: Math.min(...zs) - margin, maxZ: Math.max(...zs) + margin };

  CAVE_VOLUMES.push({ contains: insideCaveVolume, constrain: resolveCoveBounds });
  SITES.coves = coveToWorld(0, -40);
  const wreckSpot = coveToWorld(-128, -50);
  SITES.wreck = { ...wreckSpot, bearing: COVES.bearing + -128 / COVES.arcRadius };

  // Cave mouths punch through the cliff face, and the skylight through the clifftop.
  addTerrainCutout({
    anyVertex: true,
    contains(x, z) {
      const sample = sampleCave(x, z);
      if (sample.clearance < -1.5) return false;
      const height = groundHeight(x, z);
      const skylit = CAVE.chambers.some((c) => c.skylight && Math.hypot(x - c.center.x, z - c.center.z) < c.skylight + 0.5);
      return skylit || (height > COVES.floor + 1.0 && height < COVES.floor + sample.rise + 5 && height < COVES.plateau - 4);
    },
  });
}

// ----- Building the rock -----

const CAVE_GRID = 1.25;

// Builds rock for a cave made of rounded tunnels and domed chambers: a floor, and a ceiling that curves
// down to meet it at the edges, so no separate walls are needed. Also registers the floor for walking.
function buildCaveShell(group, { bounds, sample, isOpenAir = () => false, skipCell = () => false, skipCeiling = () => false, rockShade, floorNear, floorFar, ceiling }) {
  const columns = Math.ceil((bounds.maxX - bounds.minX) / CAVE_GRID) + 1;
  const rows = Math.ceil((bounds.maxZ - bounds.minZ) / CAVE_GRID) + 1;
  const floors = new Float32Array(columns * rows);
  const ceilings = new Float32Array(columns * rows);
  const clearances = new Float32Array(columns * rows);
  const scratch = { clearance: 0, rise: 0, nearX: 0, nearZ: 0, radius: 0, floor: 0 };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const x = bounds.minX + i * CAVE_GRID;
      const z = bounds.minZ + j * CAVE_GRID;
      sample(x, z, scratch);
      const index = j * columns + i;
      floors[index] = scratch.floor;
      ceilings[index] = scratch.floor + Math.max(0, scratch.rise + caveRoughness(x, z, scratch.clearance));
      clearances[index] = scratch.clearance;
    }
  }

  const floorPositions = [];
  const floorColors = [];
  const ceilingPositions = [];
  const ceilingColors = [];
  const near = rgb(floorNear);
  const far = rgb(floorFar);
  const rock = rgb(ceiling);
  const color = [0, 0, 0];
  const pushColor = (list, base, jitter) => list.push(base[0] * jitter, base[1] * jitter, base[2] * jitter);

  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < columns - 1; i++) {
      const corners = [j * columns + i, j * columns + i + 1, (j + 1) * columns + i + 1, (j + 1) * columns + i];
      if (corners.every((corner) => clearances[corner] <= 0)) continue;
      const centerX = bounds.minX + (i + 0.5) * CAVE_GRID;
      const centerZ = bounds.minZ + (j + 0.5) * CAVE_GRID;
      if (isOpenAir(centerX, centerZ) || skipCell(centerX, centerZ)) continue;
      const roofless = skipCeiling(centerX, centerZ);
      const point = (corner, heights) => [bounds.minX + (corner % columns) * CAVE_GRID, heights[corner], bounds.minZ + Math.floor(corner / columns) * CAVE_GRID];
      const shade = rockShade(centerX, centerZ);
      mixRgb(near, far, shade, color);
      const jitter = 0.9 + 0.2 * Math.abs(Math.sin(i * 12.9898 + j * 78.233));
      for (const triangle of [[0, 3, 2], [0, 2, 1]]) {
        for (const k of triangle) {
          floorPositions.push(...point(corners[k], floors));
          pushColor(floorColors, color, jitter);
        }
        if (roofless) continue;
        for (const k of [triangle[0], triangle[2], triangle[1]]) {
          ceilingPositions.push(...point(corners[k], ceilings));
          pushColor(ceilingColors, rock, jitter * (0.75 + 0.25 * (1 - shade)));
        }
      }
    }
  }

  const makeMesh = (positions, colors, side) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const material = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 4, specular: PALETTE.castleSpecular, side });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  makeMesh(floorPositions, floorColors, THREE.FrontSide);
  makeMesh(ceilingPositions, ceilingColors, THREE.DoubleSide);

  const probe = { clearance: 0, rise: 0, nearX: 0, nearZ: 0, radius: 0, floor: 0 };
  addRamp({
    ...bounds,
    heightAt(x, z) {
      if (skipCell(x, z)) return -Infinity;
      sample(x, z, probe);
      return probe.clearance > 0 ? probe.floor : -Infinity;
    },
  });
}

const caveRoughness = (x, z, clearance) => noiseDetail(x * 0.35, z * 0.35) * 0.7 * smoothstep(0, 2, clearance);

function jaggedRock(bins, material, x, y, z, size, squash = 1, turn = 0) {
  const geometry = rockGeometry();
  geometry.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(turn * 0.3, turn, turn * 0.2)),
    new THREE.Vector3(size, size * squash, size),
  ));
  bins.add(material, geometry);
}

// Boulders frame each cave mouth and hide where the cliff face was cut away.
function buildCaveMouths(bins) {
  for (const tunnel of CAVE.primitives.filter((p) => p.b)) {
    for (const [open, inside] of [[tunnel.a, tunnel.b], [tunnel.b, tunnel.a]]) {
      if (groundHeight(open.x, open.z) > COVES.floor + 1.5) continue;
      const length = Math.hypot(inside.x - open.x, inside.z - open.z);
      const along = { x: (inside.x - open.x) / length, z: (inside.z - open.z) / length };
      let portal = null;
      for (let t = 0; t < length; t += 0.5) {
        const x = open.x + along.x * t;
        const z = open.z + along.z * t;
        if (groundHeight(x, z) > COVES.floor + tunnel.height + 1) {
          portal = { x, z };
          break;
        }
      }
      if (!portal) continue;
      const side = { x: -along.z, z: along.x };
      for (const direction of [-1, 1]) {
        const offset = tunnel.radius + 1.6;
        jaggedRock(bins, 'sandstone', portal.x + side.x * offset * direction, COVES.floor + 1.5, portal.z + side.z * offset * direction, 3.2, 1.3, direction);
        jaggedRock(bins, 'sandstoneDark', portal.x + side.x * offset * direction - along.x * 1.5, COVES.floor + 5.5, portal.z + side.z * offset * direction - along.z * 1.5, 3.0, 1.0, direction * 2);
        jaggedRock(bins, 'sandstone', portal.x + side.x * (offset + 3) * direction, COVES.floor + 9, portal.z + side.z * (offset + 3) * direction, 4.0, 1.1, direction * 3);
      }
      // The terrain grid is too coarse to hold a neat hole, so rock fills the cliff face above the opening.
      const roof = COVES.floor + tunnel.height;
      for (let y = roof + 1.2, row = 0; y < COVES.plateau + 2; y += 3.4, row++) {
        const inset = ((y - roof) / (COVES.plateau - roof)) * 6 - 1.2;
        for (let column = -2; column <= 2; column++) {
          const across = column * (tunnel.radius + 4) / 2 + (row % 2) * 1.1;
          jaggedRock(bins, (row + column) % 2 ? 'sandstone' : 'sandstoneDark',
            portal.x + along.x * inset + side.x * across, y, portal.z + along.z * inset + side.z * across,
            3.6 + ((row * 5 + column * 3) % 3) * 0.5, 0.85, row * 1.3 + column);
        }
      }
      reserve(portal, 9);
    }
  }
}

function buildSeaRocks(bins) {
  const pillar = (point, radius, height, seed) => {
    const random = mulberry32(SEED + seed);
    const world = coveToWorld(...point);
    for (let y = -6; y < height; y += radius * 1.3) {
      const shrink = 1 - (y / height) * 0.25;
      jaggedRock(bins, random() > 0.5 ? 'sandstone' : 'sandstoneDark', world.x + (random() - 0.5), y, world.z + (random() - 0.5), radius * shrink * 1.15, 0.9, random() * 3);
    }
    addCollider(world.x, world.z, radius * 0.9);
    return world;
  };
  SEA_STACKS.forEach((stack, index) => pillar(stack.at, stack.radius, stack.height, 70 + index));
  const left = pillar(SEA_ARCH.from, SEA_ARCH.radius, SEA_ARCH.height, 80);
  const right = pillar(SEA_ARCH.to, SEA_ARCH.radius, SEA_ARCH.height, 81);
  const span = Math.hypot(right.x - left.x, right.z - left.z);
  for (let k = 0; k <= 6; k++) {
    const t = k / 6;
    jaggedRock(bins, k % 2 ? 'sandstone' : 'sandstoneDark', mix(left.x, right.x, t), SEA_ARCH.height + Math.sin(t * Math.PI) * 2.5, mix(left.z, right.z, t), span / 7 + 1.2, 0.7, k);
  }
}

function buildSkylight(group, bins, chamber) {
  const floorY = COVES.floor;
  const ceilingY = floorY + chamber.height;
  const top = groundHeight(chamber.center.x, chamber.center.z) + 1;
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(chamber.skylight + 0.3, chamber.skylight, top - ceilingY + 2, 14, 1, true),
    castleMaterial('sandstoneShaft'),
  );
  shaft.position.set(chamber.center.x, (top + ceilingY - 2) / 2, chamber.center.z);
  shaft.receiveShadow = true;
  group.add(shaft);
  for (let k = 0; k < 10; k++) {
    const angle = (k / 10) * Math.PI * 2;
    const rim = chamber.skylight + 1.6;
    jaggedRock(bins, k % 2 ? 'sandstone' : 'sandstoneDark', chamber.center.x + Math.cos(angle) * rim, top - 0.6, chamber.center.z + Math.sin(angle) * rim, 2.4, 0.6, k);
  }
  for (let k = 0; k < 7; k++) {
    const angle = (k / 7) * Math.PI * 2 + 0.3;
    placeProp(bins, 'ferns', chamber.center.x + Math.cos(angle) * 4.2, floorY, chamber.center.z + Math.sin(angle) * 4.2);
  }
  const beamGeometry = new THREE.CylinderGeometry(chamber.skylight * 0.9, chamber.skylight * 1.4, top - floorY, 18, 1, true);
  const beamMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.sunShaft, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(beamGeometry, beamMaterial);
  beam.position.set(chamber.center.x, (top + floorY) / 2, chamber.center.z);
  group.add(beam);
  reserve(chamber.center, chamber.skylight + 5);
  return (time, night) => { beamMaterial.opacity = 0.13 * (1 - night); };
}

function buildGlowPool(group, bins, chamber) {
  const surface = new THREE.Mesh(
    shaped(new THREE.CircleGeometry(chamber.pool + 0.3, 24), { rx: -Math.PI / 2 }),
    new THREE.MeshBasicMaterial({ color: PALETTE.glowtide, transparent: true, opacity: 0.82 }),
  );
  surface.position.set(chamber.center.x, COVES.floor - 0.35, chamber.center.z);
  group.add(surface);
  for (let k = 0; k < 14; k++) {
    const angle = k * 2.399;
    const distance = 1.5 + (k % 5) * 0.75;
    bins.add('glowtide', ico(0.18 + (k % 3) * 0.06, {
      x: chamber.center.x + Math.cos(angle) * distance, y: COVES.floor - 0.6, z: chamber.center.z + Math.sin(angle) * distance,
    }));
  }
  TORCH_SPOTS.push({ x: chamber.center.x, y: COVES.floor + 1.2, z: chamber.center.z, strength: 1.6, color: PALETTE.glowtide });
  return (time) => { surface.material.opacity = 0.75 + 0.08 * Math.sin(time * 1.4); };
}

PROP_BUILDERS.ferns = (p) => {
  const fronds = [];
  for (let k = 0; k < 7; k++) fronds.push(blade(0.28, 1.6, { angle: (k / 7) * Math.PI * 2, droop: -0.35, flatten: 0.25 }));
  p.add('leaf', mergeGeometries(fronds));
};

PROP_BUILDERS.crystals = (p, { tint = 'crystalViolet' }) => {
  const random = mulberry32(SEED + 90 + Math.round(tint.length));
  for (let k = 0; k < 7; k++) {
    const height = 1.2 + random() * 2.6;
    p.add(k % 3 === 0 ? 'crystalBlue' : tint, cone(0.25 + random() * 0.25, height, 5, {
      x: (random() - 0.5) * 1.6, y: height / 2 - 0.1, z: (random() - 0.5) * 1.6, rx: (random() - 0.5) * 0.6, rz: (random() - 0.5) * 0.6,
    }));
  }
  p.light(0, 1.6, 0, 0.9, PALETTE.crystalViolet);
  p.solid(1.8, 2.5, 1.8);
};

function placeInChamber(bins, chamber, angle, distance, kind, facing = 's', options = {}) {
  placeProp(bins, kind, chamber.center.x + Math.cos(angle) * distance, COVES.floor, chamber.center.z + Math.sin(angle) * distance, facing, options);
}

function furnishCaves(bins) {
  const chamber = Object.fromEntries(CAVE.chambers.map((c) => [c.id, c]));
  const hollow = chamber.smugglers;
  placeInChamber(bins, hollow, 0.4, 6.5, 'crates');
  placeInChamber(bins, hollow, 1.3, 7, 'barrels');
  placeInChamber(bins, hollow, 2.3, 6.8, 'sacks');
  placeInChamber(bins, hollow, -0.6, 3.5, 'table');
  placeInChamber(bins, hollow, -0.6, 3.5, 'candles', 's', { lift: 0.9 });
  placeInChamber(bins, hollow, 3.3, 6.5, 'chest', 'e', { treasure: true });
  placeInChamber(bins, hollow, -1.6, 7, 'barrels');
  placeInChamber(bins, hollow, 4.3, 5.5, 'brazier');
  for (const [angle, distance, tint] of [[0.3, 6, 'crystalViolet'], [1.6, 7, 'crystalBlue'], [2.8, 6.5, 'crystalViolet'], [4.1, 6.8, 'crystalViolet'], [5.3, 5.5, 'crystalBlue'], [0, 0, 'crystalViolet']]) {
    placeInChamber(bins, chamber.crystal, angle, distance, 'crystals', 's', { tint });
  }
}

function buildCoveZones() {
  for (const bay of COVE_BAYS) {
    const corners = [[bay.s - COVES.bayHalfWidth, -72], [bay.s + COVES.bayHalfWidth, -72], [bay.s - COVES.bayHalfWidth, -25], [bay.s + COVES.bayHalfWidth, -25]].map(([s, d]) => coveToWorld(s, d));
    addZone({
      title: bay.title, subtitle: 'Sunscald Coves', indoor: false, priority: 0,
      minX: Math.min(...corners.map((c) => c.x)), maxX: Math.max(...corners.map((c) => c.x)),
      minZ: Math.min(...corners.map((c) => c.z)), maxZ: Math.max(...corners.map((c) => c.z)),
      minY: -3, maxY: 8,
    });
  }
  for (const primitive of CAVE.primitives) {
    const reach = primitive.radius;
    const points = primitive.b ? [primitive.a, primitive.b] : [primitive.a];
    addZone({
      title: primitive.title, subtitle: 'Sunscald Coves', indoor: true, priority: primitive.b ? 1 : 2,
      minX: Math.min(...points.map((p) => p.x)) - reach, maxX: Math.max(...points.map((p) => p.x)) + reach,
      minZ: Math.min(...points.map((p) => p.z)) - reach, maxZ: Math.max(...points.map((p) => p.z)) + reach,
      minY: COVES.floor - 2, maxY: COVES.floor + primitive.height + 1,
      contains: primitive.b
        ? (x, y, z) => segmentDistance(x, z, primitive.a, primitive.b).distance < reach && isUnderground(x, y, z)
        : (x, y, z) => Math.hypot(x - primitive.a.x, z - primitive.a.z) < reach,
    });
  }
}

function buildCoves() {
  const group = new THREE.Group();
  const bins = new MaterialBins();
  buildCaveShell(group, {
    bounds: CAVE.bounds,
    sample: sampleCave,
    isOpenAir: (x, z) => groundHeight(x, z) < COVES.floor + 1.0,
    skipCeiling: (x, z) => CAVE.chambers.some((c) => c.skylight && Math.hypot(x - c.center.x, z - c.center.z) < c.skylight),
    rockShade: (x, z) => smoothstep(COVES.floor + 1, COVES.plateau - 6, groundHeight(x, z)),
    floorNear: PALETTE.caveSand, floorFar: PALETTE.caveDeep, ceiling: PALETTE.caveRock,
  });
  buildCaveMouths(bins);
  buildSeaRocks(bins);
  const updaters = [];
  for (const chamber of CAVE.chambers) {
    if (chamber.skylight) updaters.push(buildSkylight(group, bins, chamber));
    if (chamber.pool) updaters.push(buildGlowPool(group, bins, chamber));
  }
  furnishCaves(bins);
  buildCoveZones();
  group.add(bins.toGroup());
  return {
    object: group,
    update: (time, delta, night) => {
      for (const update of updaters) update(time, night);
    },
  };
}
