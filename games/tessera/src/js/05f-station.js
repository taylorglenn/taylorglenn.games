// ===== Tidewater Station =====
// A glass research station on the seabed off Coral Strand. A hut on the beach opens onto a glass tunnel
// that slopes down under the waves to a cluster of domes joined by tubes.
// Positions are written as [u, v] in station coordinates: u runs straight out to sea, v along the shore.

const STATION = {
  bearing: 128 * Math.PI / 180,
  offshore: 85,
  floor: -20,
  tubeRadius: 2.3,
  ready: false,
};

const STATION_MODULES = [
  { id: 'hub', title: 'The Control Room', at: [0, 0], radius: 9, height: 7 },
  { id: 'observation', title: 'The Observation Dome', at: [24, 0], radius: 11, height: 9 },
  { id: 'biolab', title: 'The Marine Biology Lab', at: [4, -24], radius: 8, height: 6 },
  { id: 'garden', title: 'The Hydroponic Garden', at: [4, 24], radius: 8, height: 6 },
  { id: 'quarters', title: 'The Crew Quarters', at: [-16, -20], radius: 7, height: 5.5 },
  { id: 'moonpool', title: 'The Moon Pool', at: [-16, 20], radius: 7, height: 6, pool: 3.2 },
  { id: 'tower', title: 'The Research Tower', at: [26, 26], radius: 8, height: 14, deck: 6.5 },
];

const STATION_TUBES = [
  ['hub', 'observation'], ['hub', 'biolab'], ['hub', 'garden'], ['hub', 'quarters'], ['hub', 'moonpool'], ['observation', 'tower'],
];

const FISH_SCHOOLS = [
  { center: [10, 0], radius: 31, height: 9.5, speed: 0.16, count: 44, color: PALETTE.fishOrange },
  { center: [52, 0], radius: 10, height: 5, speed: -0.32, count: 30, color: PALETTE.fishBlue },
  { center: [0, 0], radius: 52, height: 4, speed: 0.1, count: 36, color: PALETTE.fishYellow },
  { center: [-30, 0], radius: 18, height: 10, speed: -0.2, count: 30, color: PALETTE.fishSilver },
];

const stationModule = (id) => STATION_MODULES.find((module) => module.id === id);

function stationToWorld(u, v) {
  return {
    x: STATION.origin.x + STATION.along.x * u + STATION.across.x * v,
    z: STATION.origin.z + STATION.along.z * u + STATION.across.z * v,
  };
}

function prepareStation() {
  const bearing = STATION.bearing;
  STATION.along = { x: Math.sin(bearing), z: -Math.cos(bearing) };
  STATION.across = { x: Math.cos(bearing), z: Math.sin(bearing) };
  const radius = coastRadiusAtBearing(bearing) + STATION.offshore;
  STATION.origin = { x: STATION.along.x * radius, z: STATION.along.z * radius };
  for (const module of STATION_MODULES) {
    module.center = stationToWorld(...module.at);
    SITES[`station-${module.id}`] = module.center;
  }
  STATION.tubes = STATION_TUBES.map(([fromId, toId]) => {
    const from = stationModule(fromId);
    const to = stationModule(toId);
    const length = Math.hypot(to.center.x - from.center.x, to.center.z - from.center.z);
    const direction = { x: (to.center.x - from.center.x) / length, z: (to.center.z - from.center.z) / length };
    return {
      a: { x: from.center.x + direction.x * (from.radius - 0.8), z: from.center.z + direction.z * (from.radius - 0.8) },
      b: { x: to.center.x - direction.x * (to.radius - 0.8), z: to.center.z - direction.z * (to.radius - 0.8) },
    };
  });

  // Walk back toward land until the beach rises out of the water; the hut stands just above the tideline.
  let hutU = 0;
  for (let u = -9; u > -260; u -= 1) {
    const point = stationToWorld(u, 0);
    if (shapedHeightAt(point.x, point.z) > 2.2) {
      hutU = u - 3;
      break;
    }
  }
  STATION.hut = stationToWorld(hutU, 0);
  STATION.hutFloor = shapedHeightAt(STATION.hut.x, STATION.hut.z) + 0.3;
  STATION.entry = { a: STATION.hut, b: stationToWorld(-stationModule('hub').radius + 0.8, 0) };
  SITES.stationHut = STATION.hut;
  STATION.ready = true;

  const pool = stationModule('moonpool');
  WATER_BODIES.push({ level: STATION.floor - 0.3, contains: (x, z) => Math.hypot(x - pool.center.x, z - pool.center.z) < pool.pool + 0.8 });
  DRY_VOLUMES.push({ contains: (x, y, z) => insideStation(x, y, z, 0) });
  CAVE_VOLUMES.push({ contains: insideStation, constrain: constrainStation });
  CAMERA_ENCLOSURES.push({ contains: insideStation });
}

const entryFloorAt = (t) => mix(STATION.hutFloor, STATION.floor, t);

function entryProgress(x, z) {
  const { a, b } = STATION.entry;
  const near = segmentDistance(x, z, a, b);
  const t = Math.hypot(near.nearX - a.x, near.nearZ - a.z) / Math.hypot(b.x - a.x, b.z - a.z);
  return { distance: near.distance, t, nearX: near.nearX, nearZ: near.nearZ };
}

// The seabed is levelled under the station, dug out under the moon pool, and trenched for the tunnel.
function shapeStationSeabed(x, z, natural) {
  if (!STATION.ready) return natural;
  let h = natural;
  let padGap = Infinity;
  for (const module of STATION_MODULES) padGap = Math.min(padGap, Math.hypot(x - module.center.x, z - module.center.z) - module.radius);
  for (const tube of STATION.tubes) padGap = Math.min(padGap, segmentDistance(x, z, tube.a, tube.b).distance - STATION.tubeRadius);
  if (padGap < 8) h = mix(STATION.floor - 0.6, h, smoothstep(0, 8, padGap));
  const pool = stationModule('moonpool');
  const poolDistance = Math.hypot(x - pool.center.x, z - pool.center.z);
  if (poolDistance < pool.pool + 2) h = Math.min(h, mix(STATION.floor - 5, STATION.floor - 0.6, smoothstep(pool.pool - 0.5, pool.pool + 2, poolDistance)));
  const entry = entryProgress(x, z);
  if (entry.distance < 9) h = Math.min(h, mix(entryFloorAt(entry.t) - 0.4, h, smoothstep(3, 9, entry.distance)));
  return h;
}

// ----- Inside the glass -----

function stationClearance(x, y, z) {
  let best = { clearance: -Infinity, nearX: x, nearZ: z, radius: 0 };
  const consider = (clearance, nearX, nearZ, radius) => {
    if (clearance > best.clearance) best = { clearance, nearX, nearZ, radius };
  };
  for (const module of STATION_MODULES) {
    const distance = Math.hypot(x - module.center.x, z - module.center.z);
    if (module.pool && y < STATION.floor - 0.5) {
      consider(module.pool + 0.8 - distance, module.center.x, module.center.z, module.pool + 0.8);
      continue;
    }
    if (y < STATION.floor - 1 || y > STATION.floor + module.height) continue;
    consider(module.radius - distance, module.center.x, module.center.z, module.radius);
  }
  if (y < STATION.floor + STATION.tubeRadius + 0.5) {
    for (const tube of STATION.tubes) {
      const near = segmentDistance(x, z, tube.a, tube.b);
      consider(STATION.tubeRadius - near.distance, near.nearX, near.nearZ, STATION.tubeRadius);
    }
  }
  const entry = entryProgress(x, z);
  const entryFloor = entryFloorAt(entry.t);
  if (y > entryFloor - 1 && y < entryFloor + STATION.tubeRadius + 0.5) consider(STATION.tubeRadius - entry.distance, entry.nearX, entry.nearZ, STATION.tubeRadius);
  return best;
}

function insideStation(x, y, z, margin) {
  if (!STATION.ready) return false;
  for (const module of STATION_MODULES) {
    const distance = Math.hypot(x - module.center.x, z - module.center.z);
    if (distance > module.radius - margin) continue;
    const roof = STATION.floor + 1 + (module.height - 1) * Math.sqrt(Math.max(0, 1 - (distance / module.radius) ** 2));
    if (y > STATION.floor - 0.6 && y < roof - margin) return true;
  }
  const inTube = (distance, floor) => {
    if (distance > STATION.tubeRadius - margin) return false;
    const roof = floor + Math.sqrt(STATION.tubeRadius ** 2 - distance ** 2);
    return y > floor - 0.6 && y < roof + 0.4 - margin;
  };
  for (const tube of STATION.tubes) if (inTube(segmentDistance(x, z, tube.a, tube.b).distance, STATION.floor)) return true;
  const entry = entryProgress(x, z);
  return entry.t > 0.02 && inTube(entry.distance, entryFloorAt(entry.t));
}

function constrainStation(position) {
  if (!STATION.ready || Math.hypot(position.x - STATION.origin.x, position.z - STATION.origin.z) > 220) return;
  const entry = entryProgress(position.x, position.z);
  const inEntry = entry.t > 0.02 && entry.distance < STATION.tubeRadius + 1 && Math.abs(position.y - entryFloorAt(entry.t)) < 1.5;
  const nearStation = STATION_MODULES.some((m) => Math.hypot(position.x - m.center.x, position.z - m.center.z) < m.radius + 1);
  if ((position.y > -4 || !nearStation) && !inEntry && !STATION.tubes.some((t) => segmentDistance(position.x, position.z, t.a, t.b).distance < STATION.tubeRadius + 1)) return;
  const best = stationClearance(position.x, position.y, position.z);
  if (best.clearance === -Infinity || best.clearance >= PLAYER.radius) return;
  const dx = position.x - best.nearX;
  const dz = position.z - best.nearZ;
  const distance = Math.hypot(dx, dz) || 1;
  position.x = best.nearX + (dx / distance) * (best.radius - PLAYER.radius);
  position.z = best.nearZ + (dz / distance) * (best.radius - PLAYER.radius);
}

// ----- Glass and steel -----

function addHalfPipe(bins, from, to, fromFloor, toFloor) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const run = Math.hypot(dx, dz);
  const slope = Math.atan2(toFloor - fromFloor, run);
  const length = Math.hypot(run, toFloor - fromFloor);
  const orient = (geometry, lift = 0) => {
    geometry.rotateZ(slope);
    geometry.rotateY(Math.atan2(-dz, dx));
    geometry.translate((from.x + to.x) / 2, (fromFloor + toFloor) / 2 + lift, (from.z + to.z) / 2);
    return geometry;
  };
  const shell = new THREE.CylinderGeometry(STATION.tubeRadius, STATION.tubeRadius, length, 18, 1, true, 0, Math.PI).toNonIndexed();
  shell.rotateZ(Math.PI / 2);
  shell.computeVertexNormals();
  bins.add('glass', orient(shell));
  const floor = new THREE.BoxGeometry(length, 0.3, STATION.tubeRadius * 2 - 0.1).toNonIndexed();
  floor.computeVertexNormals();
  bins.add('labFloor', orient(floor, -0.15));
  for (let k = 0; k <= Math.floor(length / 3); k++) {
    const t = (k * 3) / length;
    const rib = new THREE.TorusGeometry(STATION.tubeRadius + 0.05, 0.07, 4, 14, Math.PI).toNonIndexed();
    rib.rotateY(Math.PI / 2);
    rib.computeVertexNormals();
    rib.translate(0, mix(fromFloor, toFloor, t), 0);
    rib.rotateY(Math.atan2(-dz, dx));
    rib.translate(mix(from.x, to.x, t), 0, mix(from.z, to.z, t));
    bins.add('labSteel', rib);
  }
}

function buildDome(bins, module) {
  const { x, z } = module.center;
  const F = STATION.floor;
  const glassHeight = module.height - 1;
  bins.add('labSteel', shaped(new THREE.CylinderGeometry(module.radius, module.radius, 1, 32, 1, true), { x, y: F + 0.5, z }));
  bins.add('glass', shaped(new THREE.SphereGeometry(module.radius, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), { x, y: F + 1, z, sy: glassHeight / module.radius }));
  for (let k = 0; k < 8; k++) {
    const angle = (k / 8) * Math.PI * 2;
    for (let s = 0; s < 8; s++) {
      const p0 = (s / 8) * Math.PI / 2;
      const p1 = ((s + 1) / 8) * Math.PI / 2;
      const at = (phi) => [x + Math.cos(angle) * Math.cos(phi) * module.radius, F + 1 + Math.sin(phi) * glassHeight, z + Math.sin(angle) * Math.cos(phi) * module.radius];
      bins.add('labSteel', beam(...at(p0), ...at(p1), 0.14));
    }
  }
  bins.add('labSteel', cylinder(1.2, 1.4, 0.4, 12, { x, y: F + module.height + 0.1, z }));
  const floor = module.pool
    ? shaped(new THREE.RingGeometry(module.pool, module.radius - 0.05, 32), { x, y: F, z, rx: -Math.PI / 2 })
    : shaped(new THREE.CircleGeometry(module.radius - 0.05, 32), { x, y: F, z, rx: -Math.PI / 2 });
  bins.add('labFloor', floor);
  bins.add('labSteel', shaped(new THREE.CylinderGeometry(module.radius, module.radius, 0.6, 32), { x, y: F - 0.32, z }));
  addRamp({
    minX: x - module.radius, maxX: x + module.radius, minZ: z - module.radius, maxZ: z + module.radius,
    heightAt: (px, pz) => {
      const distance = Math.hypot(px - x, pz - z);
      if (distance > module.radius - 0.2) return -Infinity;
      if (module.pool && distance < module.pool) return -Infinity;
      return F;
    },
  });
  addZone({
    title: module.title, subtitle: stationDepthLabel, indoor: true, priority: 2, cameraRoom: module.radius * 0.9,
    minX: x - module.radius, maxX: x + module.radius, minZ: z - module.radius, maxZ: z + module.radius,
    minY: F - 1.5, maxY: F + module.height,
    contains: (px, py, pz) => Math.hypot(px - x, pz - z) < module.radius,
  });
}

const stationDepthLabel = (y) => `Tidewater Station, ${Math.max(0, Math.round(-y))} m below the surface`;

function buildTower(bins) {
  const tower = stationModule('tower');
  const { x, z } = tower.center;
  const F = STATION.floor;
  const deckY = F + tower.deck;
  const hole = 3.4;
  const deckOuter = tower.radius * Math.sqrt(1 - ((tower.deck - 1) / (tower.height - 1)) ** 2) - 0.4;
  bins.add('labFloor', shaped(new THREE.RingGeometry(hole, deckOuter, 32), { x, y: deckY, z, rx: -Math.PI / 2 }));
  bins.add('labSteel', shaped(new THREE.RingGeometry(hole, deckOuter, 32), { x, y: deckY - 0.3, z, rx: Math.PI / 2 }));
  bins.add('labSteel', cylinder(0.8, 0.8, tower.height - 1, 10, { x, y: F + (tower.height - 1) / 2, z }));
  addCollider(x, z, 0.9);
  const turns = 1;
  const steps = 32;
  for (let k = 0; k < steps; k++) {
    const angle = (k / steps) * Math.PI * 2 * turns;
    const top = F + (tower.deck * (k + 1)) / steps;
    const mid = (1.0 + hole) / 2;
    bins.add('labPanel', box(hole - 1.0, 0.18, 0.75, {
      x: x + Math.cos(angle) * mid, y: top - 0.09, z: z + Math.sin(angle) * mid, ry: -angle,
    }));
  }
  addRamp({
    minX: x - hole, maxX: x + hole, minZ: z - hole, maxZ: z + hole,
    heightAt: (px, pz) => {
      const distance = Math.hypot(px - x, pz - z);
      if (distance < 0.85 || distance > hole + 0.1) return -Infinity;
      const turn = (Math.atan2(pz - z, px - x) / (Math.PI * 2) + 1) % 1;
      return F + tower.deck * turn;
    },
  });
  addRamp({
    minX: x - deckOuter, maxX: x + deckOuter, minZ: z - deckOuter, maxZ: z + deckOuter,
    heightAt: (px, pz) => {
      const distance = Math.hypot(px - x, pz - z);
      return distance >= hole - 0.1 && distance <= deckOuter ? deckY : -Infinity;
    },
  });
  // A railing round the stairwell, open where the stairs arrive.
  for (let k = 0; k < 24; k++) {
    const a0 = (k / 24) * Math.PI * 2;
    const a1 = ((k + 1) / 24) * Math.PI * 2;
    if (a0 > Math.PI * 1.65) continue;
    const p0 = { x: x + Math.cos(a0) * hole, z: z + Math.sin(a0) * hole };
    const p1 = { x: x + Math.cos(a1) * hole, z: z + Math.sin(a1) * hole };
    bins.add('labSteel', beam(p0.x, deckY + 1.0, p0.z, p1.x, deckY + 1.0, p1.z, 0.08));
    bins.add('labSteel', box(0.06, 1.0, 0.06, { x: p0.x, y: deckY + 0.5, z: p0.z }));
    addWall({ minX: Math.min(p0.x, p1.x) - 0.08, maxX: Math.max(p0.x, p1.x) + 0.08, minY: deckY, maxY: deckY + 1.1,
      minZ: Math.min(p0.z, p1.z) - 0.08, maxZ: Math.max(p0.z, p1.z) + 0.08, isProp: true }, { blocksCamera: false });
  }
  addZone({
    title: 'The Upper Deck', subtitle: stationDepthLabel, indoor: true, priority: 3, cameraRoom: 7,
    minX: x - tower.radius, maxX: x + tower.radius, minZ: z - tower.radius, maxZ: z + tower.radius,
    minY: deckY - 0.5, maxY: F + tower.height,
    contains: (px, py, pz) => Math.hypot(px - x, pz - z) > hole - 0.2,
  });
  return { deckY, deckOuter };
}

function buildEntrance(bins) {
  const { hut } = STATION;
  const floorY = STATION.hutFloor;
  addHalfPipe(bins, STATION.entry.a, STATION.entry.b, floorY, STATION.floor);
  addRamp({
    minX: Math.min(STATION.entry.a.x, STATION.entry.b.x) - 3, maxX: Math.max(STATION.entry.a.x, STATION.entry.b.x) + 3,
    minZ: Math.min(STATION.entry.a.z, STATION.entry.b.z) - 3, maxZ: Math.max(STATION.entry.a.z, STATION.entry.b.z) + 3,
    heightAt: (x, z) => {
      const entry = entryProgress(x, z);
      return entry.distance < STATION.tubeRadius - 0.1 && entry.t > 0.01 ? entryFloorAt(entry.t) : -Infinity;
    },
  });
  const { a, b } = STATION.entry;
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  addZone({
    title: 'The Glass Tunnel', subtitle: (y) => (y > 0 ? 'Tidewater Station' : stationDepthLabel(y)), indoor: true, priority: 1, cameraRoom: 5,
    minX: Math.min(a.x, b.x) - 3, maxX: Math.max(a.x, b.x) + 3, minZ: Math.min(a.z, b.z) - 3, maxZ: Math.max(a.z, b.z) + 3,
    minY: STATION.floor - 1, maxY: floorY + 4,
    contains: (x, y, z) => entryProgress(x, z).distance < STATION.tubeRadius && entryProgress(x, z).t > 0.03,
  });
  // Where the tunnel still runs over sand, posts stand in for the glass so nobody climbs in through the side.
  for (let distance = 4; distance < length; distance += 1.1) {
    const t = distance / length;
    if (entryFloorAt(t) < -1.5) break;
    const center = { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) };
    for (const side of [-1, 1]) addCollider(center.x + STATION.across.x * side * (STATION.tubeRadius + 0.2), center.z + STATION.across.z * side * (STATION.tubeRadius + 0.2), 0.35);
  }

  const doorAngle = Math.atan2(-STATION.along.z, -STATION.along.x);
  const tunnelAngle = Math.atan2(STATION.along.z, STATION.along.x);
  const hutRadius = 3.8;
  for (let k = 0; k < 20; k++) {
    const angle = (k / 20) * Math.PI * 2;
    const gapToDoor = Math.abs(Math.atan2(Math.sin(angle - doorAngle), Math.cos(angle - doorAngle)));
    const gapToTunnel = Math.abs(Math.atan2(Math.sin(angle - tunnelAngle), Math.cos(angle - tunnelAngle)));
    if (gapToDoor < 0.3 || gapToTunnel < 0.5) continue;
    const spot = { x: hut.x + Math.cos(angle) * hutRadius, z: hut.z + Math.sin(angle) * hutRadius };
    bins.add('wood', box(1.25, 3.2, 0.3, { x: spot.x, y: floorY + 1.6, z: spot.z, ry: -angle + Math.PI / 2 }));
    addCollider(spot.x, spot.z, 0.55);
  }
  bins.add('roof', cone(5.2, 2.6, 10, { x: hut.x, y: floorY + 4.5, z: hut.z }));
  bins.add('wood', shaped(new THREE.CylinderGeometry(hutRadius, hutRadius, 0.3, 20), { x: hut.x, y: floorY - 0.15, z: hut.z }));
  addRamp({
    minX: hut.x - hutRadius, maxX: hut.x + hutRadius, minZ: hut.z - hutRadius, maxZ: hut.z + hutRadius,
    heightAt: (x, z) => (Math.hypot(x - hut.x, z - hut.z) < hutRadius ? floorY : -Infinity),
  });
  addZone({
    title: 'The Station Hut', subtitle: 'Tidewater Station', indoor: true, priority: 2, cameraRoom: 5,
    minX: hut.x - hutRadius, maxX: hut.x + hutRadius, minZ: hut.z - hutRadius, maxZ: hut.z + hutRadius,
    minY: floorY - 1, maxY: floorY + 3.5, contains: (x, y, z) => Math.hypot(x - hut.x, z - hut.z) < hutRadius,
  });
  const signSpot = { x: hut.x - STATION.along.x * 6 + STATION.across.x * 2.5, z: hut.z - STATION.along.z * 6 + STATION.across.z * 2.5 };
  bins.add('woodDark', box(0.15, 2.2, 0.15, { x: signSpot.x, y: floorY + 0.8, z: signSpot.z }));
  TORCH_SPOTS.push({ x: hut.x, y: floorY + 2.6, z: hut.z, strength: 0.8, color: PALETTE.labLight });
  reserve(hut, 9);
  return { signSpot, doorAngle };
}

function buildSign(group, spot) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const context = canvas.getContext('2d');
  context.fillStyle = paletteCss(PALETTE.timber);
  context.fillRect(0, 0, 512, 160);
  context.fillStyle = paletteCss(PALETTE.parchment);
  context.font = 'italic 64px "IM Fell English", Georgia, serif';
  context.textAlign = 'center';
  context.fillText('Tidewater Station', 256, 82);
  context.font = '30px "Alegreya Sans", sans-serif';
  context.fillText('Visitors welcome. Mind the fish.', 256, 132);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.75), new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(canvas), side: THREE.DoubleSide }));
  sign.position.set(spot.x, STATION.hutFloor + 1.75, spot.z);
  sign.rotation.y = Math.atan2(-STATION.along.x, -STATION.along.z);
  group.add(sign);
}

// ----- Furnishing -----

PROP_BUILDERS.console = (p) => {
  p.add('labPanel', box(2.2, 0.9, 0.8, { y: 0.45 }));
  p.add('labSteel', box(2.2, 0.08, 0.85, { y: 0.92 }));
  p.add('labSteel', box(2.0, 0.9, 0.1, { y: 1.45, z: -0.3, rx: -0.25 }));
  p.add('screen', box(1.8, 0.7, 0.02, { y: 1.47, z: -0.24, rx: -0.25 }));
  for (let k = 0; k < 6; k++) p.add(k % 2 ? 'screenAmber' : 'screen', box(0.12, 0.03, 0.12, { x: -0.8 + k * 0.32, y: 0.97, z: 0.15 }));
  p.light(0, 1.6, 0.4, 0.55, PALETTE.screenGlow);
  p.solid(2.2, 1.2, 0.9);
};
PROP_BUILDERS.labBench = (p) => {
  PROP_BUILDERS.table(p, { width: 2.6, depth: 1.0 });
  for (const [x, glow] of [[-0.9, 'screen'], [-0.5, 'jellyPink'], [-0.15, 'growLight']]) {
    p.add('glass', cylinder(0.08, 0.1, 0.3, 8, { x, y: 1.05 }));
    p.add(glow, cylinder(0.07, 0.09, 0.14, 8, { x, y: 0.97 }));
  }
  p.add('labSteel', box(0.25, 0.08, 0.3, { x: 0.7, y: 0.94 }));
  p.add('labSteel', cylinder(0.04, 0.04, 0.45, 6, { x: 0.7, y: 1.18, rz: 0.3 }));
  p.add('labSteel', cylinder(0.07, 0.05, 0.18, 6, { x: 0.62, y: 1.38, rz: 0.3 }));
};
PROP_BUILDERS.jellyTank = (p, { glow = 'jellyPink' }) => {
  p.add('labSteel', cylinder(0.85, 0.95, 0.4, 16, { y: 0.2 }));
  p.add('glass', shaped(new THREE.CylinderGeometry(0.8, 0.8, 2.6, 16, 1, true), { y: 1.7 }));
  p.add('labSteel', cylinder(0.85, 0.85, 0.2, 16, { y: 3.1 }));
  for (let k = 0; k < 3; k++) {
    const x = Math.cos(k * 2.1) * 0.35;
    const z = Math.sin(k * 2.1) * 0.35;
    const y = 1.2 + k * 0.55;
    p.add(glow, shaped(new THREE.SphereGeometry(0.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), { x, y, z }));
    for (let t = 0; t < 4; t++) p.add(glow, cylinder(0.012, 0.012, 0.35, 3, { x: x + Math.cos(t * 1.6) * 0.1, y: y - 0.18, z: z + Math.sin(t * 1.6) * 0.1 }));
  }
  p.light(0, 1.8, 0, 0.7, glow === 'jellyPink' ? PALETTE.jellyPink : PALETTE.jellyCyan);
  p.solid(1.9, 3.2, 1.9);
};
PROP_BUILDERS.growBed = (p, { length = 4 }) => {
  p.add('labSteel', box(1.3, 0.7, length, { y: 0.35 }));
  p.add('soil', box(1.1, 0.08, length - 0.2, { y: 0.72 }));
  for (let z = -length / 2 + 0.35; z < length / 2 - 0.2; z += 0.5) {
    for (const x of [-0.28, 0.28]) p.add('leaf', ico(0.2, { x, y: 0.9, z, sy: 1.3 }));
  }
  for (const z of [-length / 2 + 0.1, length / 2 - 0.1]) p.add('labSteel', box(0.06, 1.6, 0.06, { y: 1.5, z }));
  p.add('growLight', box(0.3, 0.06, length - 0.1, { y: 2.3 }));
  p.light(0, 2.0, 0, 0.6, PALETTE.growLight);
  p.solid(1.3, 0.9, length);
};
PROP_BUILDERS.bunk = (p) => {
  for (const y of [0.45, 1.65]) {
    p.add('labSteel', box(1.0, 0.12, 2.1, { y }));
    p.add('bedding', box(0.9, 0.16, 2.0, { y: y + 0.14 }));
  }
  for (const x of [-0.48, 0.48]) for (const z of [-1.0, 1.0]) p.add('labSteel', box(0.06, 2.0, 0.06, { x, y: 1.0, z }));
  p.solid(1.0, 2.0, 2.1);
};
PROP_BUILDERS.galley = (p) => {
  p.add('labPanel', box(3.0, 0.9, 0.8, { y: 0.45 }));
  p.add('labSteel', box(3.0, 0.06, 0.85, { y: 0.93 }));
  p.add('iron', box(0.7, 0.05, 0.5, { x: -0.8, y: 0.97 }));
  p.add('coals', box(0.5, 0.01, 0.35, { x: -0.8, y: 1.0 }));
  p.add('iron', cylinder(0.18, 0.15, 0.2, 10, { x: -0.8, y: 1.1 }));
  p.add('labSteel', box(0.6, 0.15, 0.4, { x: 0.8, y: 0.88 }));
  p.solid(3.0, 1.0, 0.85);
};
PROP_BUILDERS.lockers = (p) => {
  for (let k = 0; k < 4; k++) {
    p.add('labSteel', box(0.55, 2.0, 0.5, { x: -0.84 + k * 0.56, y: 1.0 }));
    p.add('labPanel', box(0.05, 0.25, 0.02, { x: -0.84 + k * 0.56 + 0.15, y: 1.1, z: 0.26 }));
  }
  p.solid(2.3, 2.0, 0.5);
};
PROP_BUILDERS.submarine = (p) => {
  p.add('submarine', shaped(new THREE.SphereGeometry(1.0, 14, 10), { sz: 2.4 }));
  p.add('submarine', cylinder(0.45, 0.6, 0.7, 10, { y: 0.95, z: 0.3 }));
  p.add('glass', shaped(new THREE.SphereGeometry(0.62, 10, 8), { z: 1.95, sz: 0.7 }));
  p.add('labSteel', cone(0.35, 0.6, 6, { z: -2.6, rx: -Math.PI / 2 }));
  for (const [rx, rz] of [[0, 0], [0, Math.PI / 2]]) p.add('labSteel', box(0.06, 1.3, 0.35, { z: -2.85, rz, rx }));
  p.add('labSteel', box(2.6, 0.08, 0.6, { y: -0.1, z: -1.7 }));
  p.light(0, 0.6, 2.6, 0.5, PALETTE.labLight);
};

function furnishStation(bins) {
  const at = (id, u, v) => {
    const module = stationModule(id);
    return {
      x: module.center.x + STATION.along.x * u + STATION.across.x * v,
      z: module.center.z + STATION.along.z * u + STATION.across.z * v,
    };
  };
  // Station "north" (+u) points out to sea; facings are expressed relative to it.
  const seaward = Math.atan2(STATION.along.x, STATION.along.z);
  const facingToward = (fromX, fromZ, toX, toZ) => Math.atan2(toX - fromX, toZ - fromZ);
  const put = (id, u, v, kind, aim = null, options = {}) => {
    const spot = at(id, u, v);
    const center = stationModule(id).center;
    const turn = aim === 'center' ? facingToward(spot.x, spot.z, center.x, center.z) : aim === 'sea' ? seaward : aim ?? 0;
    placeProp(bins, kind, spot.x, STATION.floor + (options.lift ?? 0), spot.z, turn, options);
  };
  for (let k = 0; k < 5; k++) {
    const angle = (k / 5) * Math.PI * 2 + 0.3;
    put('hub', Math.cos(angle) * 6.3, Math.sin(angle) * 6.3, 'console', 'center');
  }
  put('hub', 0, 0, 'mapTable', 'sea');
  put('observation', 3, -3.2, 'armchair', 'sea');
  put('observation', 3, 3.2, 'armchair', 'sea');
  put('observation', 1, 0, 'table', 'sea', { width: 1.2, depth: 0.8 });
  put('observation', -3, 0, 'bench', 'sea', { length: 4 });
  put('biolab', 0, 0, 'jellyTank', 0, { glow: 'jellyPink' });
  put('biolab', 3.6, 2.5, 'jellyTank', 0, { glow: 'jellyCyan' });
  put('biolab', -3.5, -2.8, 'labBench', 'center');
  put('biolab', 3.5, -3.0, 'labBench', 'center');
  put('biolab', -4.2, 2.6, 'bookshelf', 'center', { length: 2.6, height: 2.4 });
  for (const v of [-3.2, 0, 3.2]) put('garden', -1.5, v, 'growBed', 'sea', { length: 4 });
  put('garden', 4.2, 0, 'table', 'sea', { width: 1.6, depth: 1 });
  put('quarters', -3.5, -2.2, 'bunk', 'center');
  put('quarters', -1.0, -4.6, 'bunk', 'center');
  put('quarters', 3.0, 3.2, 'galley', 'center');
  put('quarters', 0.5, 1.0, 'table', 'center', { width: 1.6, depth: 1.2 });
  put('quarters', 4.4, -1.8, 'lockers', 'center');
  put('moonpool', 0, 0, 'submarine', 'sea', { lift: -0.55 });
  put('moonpool', -4.6, 0, 'crates', 'center');
  put('moonpool', 3.6, 4.0, 'lockers', 'center');
  const tower = stationModule('tower');
  for (let k = 0; k < 3; k++) {
    const angle = (k / 3) * Math.PI * 2 + 0.6;
    put('tower', Math.cos(angle) * 5.6, Math.sin(angle) * 5.6, 'armchair', 'center', { lift: tower.deck });
  }
  put('tower', -5.4, 1.8, 'telescope', 'sea', { lift: tower.deck });

  // The moon pool's rim and a little ladder.
  const pool = stationModule('moonpool');
  for (let k = 0; k < 16; k++) {
    const a0 = (k / 16) * Math.PI * 2;
    const a1 = ((k + 1) / 16) * Math.PI * 2;
    bins.add('submarine', beam(pool.center.x + Math.cos(a0) * pool.pool, STATION.floor + 0.08, pool.center.z + Math.sin(a0) * pool.pool,
      pool.center.x + Math.cos(a1) * pool.pool, STATION.floor + 0.08, pool.center.z + Math.sin(a1) * pool.pool, 0.18));
  }
}

// ----- Life outside the glass -----

function buildReef(bins) {
  const random = mulberry32(SEED + 220);
  const colors = ['coralPink', 'coralOrange', 'coralPurple', 'coralYellow'];
  const blocked = (x, z) => STATION_MODULES.some((m) => Math.hypot(x - m.center.x, z - m.center.z) < m.radius + 2)
    || STATION.tubes.some((tube) => segmentDistance(x, z, tube.a, tube.b).distance < STATION.tubeRadius + 1.5)
    || entryProgress(x, z).distance < STATION.tubeRadius + 1.5;
  for (let k = 0; k < 220; k++) {
    const onReef = k < 150;
    const u = onReef ? 36 + random() * 40 : -40 + random() * 100;
    const v = onReef ? -34 + random() * 68 : -50 + random() * 100;
    const spot = stationToWorld(u, v);
    if (blocked(spot.x, spot.z)) continue;
    const y = groundHeight(spot.x, spot.z);
    if (y > -3) continue;
    const color = colors[Math.floor(random() * colors.length)];
    const kind = Math.floor(random() * 4);
    const size = 0.6 + random() * (onReef ? 1.4 : 0.8);
    if (kind === 0) {
      for (let b = 0; b < 5; b++) {
        bins.add(color, cylinder(0.07 * size, 0.12 * size, 1.4 * size, 5, {
          x: spot.x + (random() - 0.5) * 0.6 * size, y: y + 0.6 * size, z: spot.z + (random() - 0.5) * 0.6 * size,
          rx: (random() - 0.5) * 0.9, rz: (random() - 0.5) * 0.9,
        }));
      }
    } else if (kind === 1) {
      bins.add(color, ico(0.7 * size, { x: spot.x, y: y + 0.25 * size, z: spot.z, sy: 0.6 }, 1));
    } else if (kind === 2) {
      bins.add(color, cylinder(0.9 * size, 0.9 * size, 0.06, 10, { x: spot.x, y: y + 0.9 * size, z: spot.z, rx: Math.PI / 2, ry: random() * Math.PI }));
    } else {
      for (let b = 0; b < 3; b++) {
        bins.add(color, shaped(new THREE.CylinderGeometry(0.22 * size, 0.18 * size, (0.8 + b * 0.4) * size, 7, 1, true), {
          x: spot.x + (b - 1) * 0.35 * size, y: y + (0.4 + b * 0.2) * size, z: spot.z + (b % 2) * 0.3 * size,
        }));
      }
    }
  }
}

function buildKelp(group) {
  const random = mulberry32(SEED + 230);
  const blade = mergeGeometries([
    cone(0.3, 10, 4, { y: 5, sx: 1, sz: 0.25 }),
    cone(0.5, 2.4, 4, { x: 0.4, y: 6, sz: 0.2, rz: -0.6 }),
    cone(0.5, 2.4, 4, { x: -0.4, y: 3.5, sz: 0.2, rz: 0.6 }),
  ]);
  const material = makeMaterial(null, { sway: 0.05, doubleSided: true });
  const placements = [];
  for (let k = 0; k < 700 && placements.length < 260; k++) {
    const spot = stationToWorld(-50 + random() * 120, -60 + random() * 120);
    const nearStation = STATION_MODULES.some((m) => Math.hypot(spot.x - m.center.x, spot.z - m.center.z) < m.radius + 4)
      || STATION.tubes.some((tube) => segmentDistance(spot.x, spot.z, tube.a, tube.b).distance < STATION.tubeRadius + 3)
      || entryProgress(spot.x, spot.z).distance < STATION.tubeRadius + 3;
    const y = groundHeight(spot.x, spot.z);
    if (nearStation || y > -6 || noiseScatter(spot.x * 0.03, spot.z * 0.03) < 0) continue;
    placements.push({ ...spot, y, scale: Math.min(0.6 + random() * 0.9, (-y - 1) / 10) });
  }
  const mesh = new THREE.InstancedMesh(blade, material, placements.length);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const color = new THREE.Color();
  placements.forEach((placement, i) => {
    quaternion.setFromAxisAngle(THREE.Object3D.DefaultUp, random() * Math.PI * 2);
    matrix.compose(new THREE.Vector3(placement.x, placement.y, placement.z), quaternion, new THREE.Vector3().setScalar(placement.scale));
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color.set(PALETTE.kelp).multiplyScalar(0.8 + random() * 0.4));
  });
  mesh.frustumCulled = false;
  group.add(mesh);
}

function buildSchools(group) {
  const random = mulberry32(SEED + 240);
  const fishGeometry = mergeGeometries([
    ico(0.25, { sx: 0.45, sy: 0.7, sz: 1.2 }),
    cone(0.2, 0.3, 4, { z: -0.38, rx: -Math.PI / 2, sx: 0.25 }),
  ]);
  const fish = [];
  for (const school of FISH_SCHOOLS) {
    const center = stationToWorld(...school.center);
    for (let k = 0; k < school.count; k++) {
      fish.push({
        center, radius: school.radius + (random() - 0.5) * 6, height: STATION.floor + school.height + (random() - 0.5) * 3,
        speed: school.speed * (0.9 + random() * 0.2), phase: random() * 0.9 + (k % 3) * 0.02, wiggle: random() * 6,
        scale: 0.8 + random() * 0.5, color: new THREE.Color(school.color).multiplyScalar(0.85 + random() * 0.3),
      });
    }
  }
  const mesh = new THREE.InstancedMesh(fishGeometry, makeMaterial(null), fish.length);
  fish.forEach((one, i) => mesh.setColorAt(i, one.color));
  mesh.frustumCulled = false;
  group.add(mesh);

  const mantaGeometry = mergeGeometries([cone(2.2, 3.4, 4, { rx: Math.PI / 2, sy: 0.12, ry: Math.PI / 4 }), cylinder(0.05, 0.02, 3, 3, { z: -2.8, rx: Math.PI / 2 })]);
  const mantas = new THREE.InstancedMesh(mantaGeometry, makeMaterial(PALETTE.manta), 2);
  mantas.frustumCulled = false;
  group.add(mantas);
  const hub = stationModule('hub').center;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  return (time) => {
    fish.forEach((one, i) => {
      const angle = one.phase * Math.PI * 2 + time * one.speed;
      position.set(one.center.x + Math.cos(angle) * one.radius, one.height + Math.sin(time * 0.7 + one.wiggle) * 0.6, one.center.z + Math.sin(angle) * one.radius);
      const heading = Math.atan2(-Math.sin(angle) * Math.sign(one.speed), Math.cos(angle) * Math.sign(one.speed)) + Math.sin(time * 6 + one.wiggle) * 0.12;
      quaternion.setFromAxisAngle(THREE.Object3D.DefaultUp, heading);
      matrix.compose(position, quaternion, scale.setScalar(one.scale));
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    for (let k = 0; k < 2; k++) {
      const angle = time * 0.05 + k * Math.PI;
      position.set(hub.x + Math.cos(angle) * 40, STATION.floor + 14 + k * 2 + Math.sin(time * 0.3 + k) * 0.8, hub.z + Math.sin(angle) * 40);
      quaternion.setFromEuler(new THREE.Euler(0, Math.atan2(-Math.sin(angle), Math.cos(angle)), Math.sin(time * 0.8 + k) * 0.15));
      matrix.compose(position, quaternion, scale.setScalar(1));
      mantas.setMatrixAt(k, matrix);
    }
    mantas.instanceMatrix.needsUpdate = true;
  };
}

function buildLightRays(group) {
  const material = new THREE.MeshBasicMaterial({
    color: PALETTE.sunShaft, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const random = mulberry32(SEED + 250);
  for (let k = 0; k < 7; k++) {
    const spot = stationToWorld(-20 + random() * 70, -35 + random() * 70);
    const ray = new THREE.Mesh(new THREE.CylinderGeometry(1.5 + random() * 2, 0.6, 24, 8, 1, true), material);
    ray.position.set(spot.x, -11, spot.z);
    ray.rotation.set((random() - 0.5) * 0.3, 0, (random() - 0.5) * 0.3);
    group.add(ray);
  }
  return (time, night) => { material.opacity = 0.07 * (1 - night) * UNDERWATER.amount; };
}

function buildStation() {
  const group = new THREE.Group();
  const bins = new MaterialBins();
  for (const module of STATION_MODULES) buildDome(bins, module);
  for (const tube of STATION.tubes) {
    addHalfPipe(bins, tube.a, tube.b, STATION.floor, STATION.floor);
    addRamp({
      minX: Math.min(tube.a.x, tube.b.x) - 3, maxX: Math.max(tube.a.x, tube.b.x) + 3,
      minZ: Math.min(tube.a.z, tube.b.z) - 3, maxZ: Math.max(tube.a.z, tube.b.z) + 3,
      heightAt: (x, z) => (segmentDistance(x, z, tube.a, tube.b).distance < STATION.tubeRadius - 0.1 ? STATION.floor : -Infinity),
    });
    addZone({
      title: 'A Glass Corridor', subtitle: stationDepthLabel, indoor: true, priority: 1, cameraRoom: 5,
      minX: Math.min(tube.a.x, tube.b.x) - 3, maxX: Math.max(tube.a.x, tube.b.x) + 3,
      minZ: Math.min(tube.a.z, tube.b.z) - 3, maxZ: Math.max(tube.a.z, tube.b.z) + 3,
      minY: STATION.floor - 1, maxY: STATION.floor + 3,
      contains: (x, y, z) => segmentDistance(x, z, tube.a, tube.b).distance < STATION.tubeRadius,
    });
  }
  buildTower(bins);
  const { signSpot } = buildEntrance(bins);
  buildSign(group, signSpot);
  furnishStation(bins);
  for (const module of STATION_MODULES) TORCH_SPOTS.push({ x: module.center.x, y: STATION.floor + module.height - 1.5, z: module.center.z, strength: 0.9, color: PALETTE.labLight });
  buildReef(bins);
  buildKelp(group);
  const updaters = [buildSchools(group), buildLightRays(group)];
  group.add(bins.toGroup());
  return {
    object: group,
    update: (time, delta, night) => {
      for (const update of updaters) update(time, night);
    },
  };
}

function paintStationOnMap(context, canvasSize) {
  const scale = canvasSize / WORLD.size;
  const toMap = (point) => [(point.x + HALF) * scale, (point.z + HALF) * scale];
  context.fillStyle = paletteCss(PALETTE.stationMap);
  context.strokeStyle = paletteCss(PALETTE.stationMap);
  context.lineWidth = STATION.tubeRadius * 2 * scale;
  context.beginPath();
  for (const tube of [...STATION.tubes, STATION.entry]) {
    context.moveTo(...toMap(tube.a));
    context.lineTo(...toMap(tube.b));
  }
  context.stroke();
  for (const module of STATION_MODULES) {
    context.beginPath();
    context.arc(...toMap(module.center), module.radius * scale, 0, Math.PI * 2);
    context.fill();
  }
}
