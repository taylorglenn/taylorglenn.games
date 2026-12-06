// ===== Structures: places you can walk inside, under and on top of =====
// Outdoors the ground is just the terrain. Inside buildings several floors can stack over one spot,
// so the explorer stands on the highest floor they can step onto from where their feet already are.

const STEP_UP = 0.7;
const HEADROOM = 1.85;
const WALL_BAND_FLOOR = 0.35;   // walls only block from shin height up, so floor seams never snag

class SpatialHash {
  constructor(cellSize) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.visitStamp = 0;
  }

  insert(item, minX, maxX, minZ, maxZ) {
    const size = this.cellSize;
    for (let cx = Math.floor(minX / size); cx <= Math.floor(maxX / size); cx++) {
      for (let cz = Math.floor(minZ / size); cz <= Math.floor(maxZ / size); cz++) {
        const key = cx * 100003 + cz;
        let bucket = this.cells.get(key);
        if (!bucket) this.cells.set(key, (bucket = []));
        bucket.push(item);
      }
    }
  }

  at(x, z) {
    return this.cells.get(Math.floor(x / this.cellSize) * 100003 + Math.floor(z / this.cellSize)) || SpatialHash.EMPTY;
  }

  forEachInRect(minX, maxX, minZ, maxZ, visit) {
    const stamp = ++this.visitStamp;
    const size = this.cellSize;
    for (let cx = Math.floor(minX / size); cx <= Math.floor(maxX / size); cx++) {
      for (let cz = Math.floor(minZ / size); cz <= Math.floor(maxZ / size); cz++) {
        for (const item of this.cells.get(cx * 100003 + cz) || SpatialHash.EMPTY) {
          if (item.visitStamp === stamp) continue;
          item.visitStamp = stamp;
          visit(item);
        }
      }
    }
  }
}
SpatialHash.EMPTY = [];

const structureFloors = new SpatialHash(16);
const structureWalls = new SpatialHash(16);
const cameraBlockers = new SpatialHash(16);
const placeZones = new SpatialHash(32);
const TERRAIN_CUTOUTS = [];
const TORCH_SPOTS = [];
const WATER_BODIES = [];   // lakes and pools with their own surface: { level, contains(x, z) }
const CAVE_VOLUMES = [];   // open space underground: { contains(x, y, z, margin), constrain(position) }
const DRY_VOLUMES = [];    // air below sea level, like the inside of a glass dome: { contains(x, y, z) }
const CAMERA_ENCLOSURES = [];   // while you're inside one of these, the camera stays inside it too
const WALKWAYS = [];       // surfaces that carry you along as you walk: { carry(position, move) → { x, z } or null }
const GUARD_RAILS = [];    // edges you can't walk or jump off: { constrain(position) }

function walkwayCarry(position, move) {
  for (const walkway of WALKWAYS) {
    const carry = walkway.carry(position, move);
    if (carry) return carry;
  }
  return null;
}

function keepBehindGuardRails(position) {
  for (const rail of GUARD_RAILS) rail.constrain(position);
}

function waterLevelAt(x, y, z) {
  for (const body of WATER_BODIES) {
    if (y > body.level - 25 && y < body.level + 10 && body.contains(x, z)) return body.level;
  }
  if (DRY_VOLUMES.some((volume) => volume.contains(x, y, z))) return -Infinity;
  return groundHeight(x, z) < WORLD.waterLevel + 1.5 ? WORLD.waterLevel : -Infinity;
}

const insideAnyCave = (x, y, z, margin) => CAVE_VOLUMES.some((volume) => volume.contains(x, y, z, margin));

function constrainToCaves(position) {
  for (const volume of CAVE_VOLUMES) volume.constrain(position);
}

const insideRect = (rect, x, z) => x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;

function addSlab(box) {
  structureFloors.insert(box, box.minX, box.maxX, box.minZ, box.maxZ);
  cameraBlockers.insert(box, box.minX, box.maxX, box.minZ, box.maxZ);
}

function addRamp(ramp) {
  structureFloors.insert(ramp, ramp.minX, ramp.maxX, ramp.minZ, ramp.maxZ);
}

function addWall(box, { blocksCamera = true } = {}) {
  const reach = PLAYER.radius + 0.1;
  structureWalls.insert(box, box.minX - reach, box.maxX + reach, box.minZ - reach, box.maxZ + reach);
  if (blocksCamera) cameraBlockers.insert(box, box.minX, box.maxX, box.minZ, box.maxZ);
}

function addCameraBlocker(box) {
  cameraBlockers.insert(box, box.minX, box.maxX, box.minZ, box.maxZ);
}

function addZone(zone) {
  zone.area = (zone.maxX - zone.minX) * (zone.maxZ - zone.minZ);
  placeZones.insert(zone, zone.minX, zone.maxX, zone.minZ, zone.maxZ);
}

function addTerrainCutout(rect) {
  TERRAIN_CUTOUTS.push(rect);
}

const cutoutContains = (cutout, x, z) => (cutout.contains ? cutout.contains(x, z) : insideRect(cutout, x, z));

function inTerrainCutout(x, z) {
  for (const cutout of TERRAIN_CUTOUTS) if (cutoutContains(cutout, x, z)) return true;
  return false;
}

// Building footprints remove only faces wholly inside them; cave openings remove any face they touch.
function terrainFaceIsCut(ax, az, bx, bz, cx, cz) {
  for (const cutout of TERRAIN_CUTOUTS) {
    const inside = [cutoutContains(cutout, ax, az), cutoutContains(cutout, bx, bz), cutoutContains(cutout, cx, cz)];
    if (cutout.anyVertex ? inside.some(Boolean) : inside.every(Boolean)) return true;
  }
  return false;
}

// ----- Standing, bumping and ducking -----

function supportHeightAt(x, z, feetY) {
  let best = -Infinity;
  let nearestAbove = Infinity;
  let isStructured = false;
  const consider = (height) => {
    if (height <= feetY + STEP_UP) {
      if (height > best) best = height;
    } else if (height < nearestAbove) {
      nearestAbove = height;
    }
  };
  for (const floor of structureFloors.at(x, z)) {
    if (!insideRect(floor, x, z)) continue;
    const height = floor.heightAt ? floor.heightAt(x, z) : floor.maxY;
    if (!Number.isFinite(height)) continue;
    isStructured = true;
    consider(height);
  }
  const terrainCutAway = inTerrainCutout(x, z);
  if (!isStructured) return walkableHeight(x, z);
  if (!terrainCutAway) consider(walkableHeight(x, z));
  return best > -Infinity ? best : nearestAbove;
}

function ceilingAbove(x, z, feetY) {
  let ceiling = Infinity;
  for (const floor of structureFloors.at(x, z)) {
    if (floor.heightAt || !insideRect(floor, x, z)) continue;
    if (floor.minY > feetY + 0.5 && floor.minY < ceiling) ceiling = floor.minY;
  }
  return ceiling;
}

function resolveWallCollisions(position, radius = PLAYER.radius) {
  const bandBottom = position.y + WALL_BAND_FLOOR;
  const bandTop = position.y + HEADROOM;
  for (const wall of structureWalls.at(position.x, position.z)) {
    if (wall.maxY <= bandBottom || wall.minY >= bandTop) continue;
    const nearestX = clamp(position.x, wall.minX, wall.maxX);
    const nearestZ = clamp(position.z, wall.minZ, wall.maxZ);
    const dx = position.x - nearestX;
    const dz = position.z - nearestZ;
    const distanceSquared = dx * dx + dz * dz;
    if (distanceSquared >= radius * radius) continue;
    if (distanceSquared > 1e-8) {
      const distance = Math.sqrt(distanceSquared);
      position.x = nearestX + (dx / distance) * radius;
      position.z = nearestZ + (dz / distance) * radius;
      continue;
    }
    // Somehow inside the wall: leave by the nearest face.
    const exits = [
      [position.x - wall.minX, () => { position.x = wall.minX - radius; }],
      [wall.maxX - position.x, () => { position.x = wall.maxX + radius; }],
      [position.z - wall.minZ, () => { position.z = wall.minZ - radius; }],
      [wall.maxZ - position.z, () => { position.z = wall.maxZ + radius; }],
    ];
    exits.sort((a, b) => a[0] - b[0])[0][1]();
  }
}

// ----- Camera -----

function rayBoxFraction(origin, direction, box) {
  let near = 0;
  let far = 1;
  for (const axis of ['x', 'y', 'z']) {
    const start = origin[axis];
    const step = direction[axis];
    const low = box['min' + axis.toUpperCase()];
    const high = box['max' + axis.toUpperCase()];
    if (Math.abs(step) < 1e-9) {
      if (start < low || start > high) return Infinity;
      continue;
    }
    let enter = (low - start) / step;
    let exit = (high - start) / step;
    if (enter > exit) [enter, exit] = [exit, enter];
    near = Math.max(near, enter);
    far = Math.min(far, exit);
    if (near > far) return Infinity;
  }
  return near;
}

const rayDirection = new THREE.Vector3();

// Fraction of the way from `from` to `to` the camera can travel before meeting a wall, floor or roof.
function structureClearFraction(from, to) {
  rayDirection.subVectors(to, from);
  let nearest = 1;
  cameraBlockers.forEachInRect(
    Math.min(from.x, to.x), Math.max(from.x, to.x), Math.min(from.z, to.z), Math.max(from.z, to.z),
    (box) => {
      const startsInside = from.x > box.minX && from.x < box.maxX && from.y > box.minY && from.y < box.maxY
        && from.z > box.minZ && from.z < box.maxZ;
      if (startsInside) return;
      const hit = rayBoxFraction(from, rayDirection, box);
      if (hit < nearest) nearest = hit;
    },
  );
  if (nearest >= 1) return 1;
  const margin = 0.35 / Math.max(rayDirection.length(), 0.001);
  return Math.max(0, nearest - margin);
}

// ----- Named places -----

function zoneAt(x, y, z) {
  let best = null;
  for (const zone of placeZones.at(x, z)) {
    if (!insideRect(zone, x, z) || y < zone.minY || y >= zone.maxY) continue;
    if (zone.contains && !zone.contains(x, y, z)) continue;
    const priority = zone.priority ?? 0;
    const bestPriority = best?.priority ?? 0;
    if (!best || priority > bestPriority || (priority === bestPriority && zone.area < best.area)) best = zone;
  }
  return best;
}

// ----- Light -----

const TORCH_LIGHT_COUNT = 5;
const TORCH_LIGHT_RANGE = 16;

// Real lights are expensive, so a small pool hops between whichever torches are closest to you.
function createTorchLights(scene) {
  const lights = [];
  for (let i = 0; i < TORCH_LIGHT_COUNT; i++) {
    const light = new THREE.PointLight(PALETTE.torchLight, 0, TORCH_LIGHT_RANGE, 1.6);
    scene.add(light);
    lights.push(light);
  }
  const nearest = [];

  return function update(center, time, brightness = 1) {
    nearest.length = 0;
    for (const spot of TORCH_SPOTS) {
      const distanceSquared = (spot.x - center.x) ** 2 + (spot.y - center.y) ** 2 + (spot.z - center.z) ** 2;
      if (distanceSquared < 900) nearest.push({ spot, distanceSquared });
    }
    nearest.sort((a, b) => a.distanceSquared - b.distanceSquared);
    lights.forEach((light, i) => {
      const entry = nearest[i];
      if (!entry) {
        light.intensity = 0;
        return;
      }
      light.position.set(entry.spot.x, entry.spot.y, entry.spot.z);
      light.color.set(entry.spot.color ?? PALETTE.torchLight);
      const fade = 1 - smoothstep(18, 30, Math.sqrt(entry.distanceSquared));
      const flicker = 0.88 + 0.12 * Math.sin(time * 9 + i * 2.1) * Math.sin(time * 5.3 + i);
      light.intensity = (entry.spot.strength || 1) * 0.95 * fade * flicker * brightness;
    });
  };
}

function createLantern(explorer) {
  const holder = new THREE.Group();
  explorer.lanternMount.add(holder);
  addPart(holder, box(0.05, 0.12, 0.05, { y: 0.06 }), PALETTE.iron, { castShadow: false });
  const glassMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.flame });
  const glass = new THREE.Mesh(box(0.16, 0.2, 0.16, { y: -0.1 }), glassMaterial);
  holder.add(glass);
  addPart(holder, cone(0.13, 0.08, 4, { y: 0.04, ry: Math.PI / 4 }), PALETTE.iron, { castShadow: false });
  const light = new THREE.PointLight(PALETTE.torchLight, 0, 11, 1.6);
  light.position.y = 0.2;
  holder.add(light);
  const unlit = new THREE.Color(PALETTE.lanternUnlit);
  const lit = new THREE.Color(PALETTE.flame);

  return function update(amount, time) {
    light.intensity = amount * (0.95 + 0.05 * Math.sin(time * 11));
    glassMaterial.color.copy(unlit).lerp(lit, amount);
  };
}
