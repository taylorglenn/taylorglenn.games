// ===== The Hollow Deep =====
// A sinkhole in the Greenwood that drops a hundred meters to an underground lake. A ledge spirals down
// the walls, and the deeper it goes the more the rock glitters: copper and silver near the top, gold
// and emerald further down, and diamonds, rubies and sapphires by the time you reach the water.

const DEEP = {
  center: { x: -322, z: -168 },
  depth: 100,
  shaftRadius: 20,
  ledgeInner: 15.5,
  ledgeOuter: 19.6,
  dropPerTurn: 28,
  cavernRadius: 46,
  cavernHeight: 30,
  lakeRadius: 16,
  lakeDepth: 3.6,
  islandRadius: 5.5,
  surface: null,
};

const DEEP_GALLERIES = [
  { id: 'glowworms', title: 'The Glowworm Gallery', depth: 22, tunnelTo: 40, chamberAt: 51, chamberRadius: 11, chamberHeight: 7 },
  { id: 'mushrooms', title: 'The Mushroom Grotto', depth: 42, tunnelTo: 37, chamberAt: 49, chamberRadius: 12, chamberHeight: 10 },
];

const GEM_TIERS = [
  { from: 0, colors: [PALETTE.oreCopper, PALETTE.oreSilver, PALETTE.oreCopper] },
  { from: 0.3, colors: [PALETTE.oreGold, PALETTE.oreSilver, PALETTE.gemEmerald, PALETTE.oreGold] },
  { from: 0.6, colors: [PALETTE.gemDiamond, PALETTE.gemRuby, PALETTE.gemSapphire, PALETTE.gemAmethyst, PALETTE.gemEmerald, PALETTE.oreGold] },
];

const deepFloorY = () => DEEP.surface - DEEP.depth;
const lakeLevel = () => deepFloorY() - 0.4;
const ledgeTurns = () => DEEP.depth / DEEP.dropPerTurn;
const ledgeHeight = (turn) => DEEP.surface - turn * DEEP.dropPerTurn;
const shaftBottomY = () => deepFloorY() + DEEP.cavernHeight * Math.sqrt(1 - (DEEP.shaftRadius / DEEP.cavernRadius) ** 2);
const depthFraction = (y) => clamp((DEEP.surface - y) / DEEP.depth, 0, 1);
const deepPoint = (angle, radius) => ({ x: DEEP.center.x + Math.cos(angle) * radius, z: DEEP.center.z + Math.sin(angle) * radius });
const deepRadius = (x, z) => Math.hypot(x - DEEP.center.x, z - DEEP.center.z);
const deepTurnFraction = (x, z) => (Math.atan2(z - DEEP.center.z, x - DEEP.center.x) / (Math.PI * 2) + 1) % 1;
// Copper is common; diamonds are not. Riches climb steeply with depth.
const gemRichness = (t) => 0.04 + 0.96 * Math.pow(t, 1.6);

function gemColorAt(t, random) {
  let tier = GEM_TIERS[0];
  for (const candidate of GEM_TIERS) if (t + (random() - 0.5) * 0.15 >= candidate.from) tier = candidate;
  return tier.colors[Math.floor(random() * tier.colors.length)];
}

function cavernFloorAt(radius) {
  const lakeBed = DEEP.lakeDepth * smoothstep(DEEP.lakeRadius, DEEP.lakeRadius - 2.5, radius);
  const island = (DEEP.lakeDepth + 0.4) * smoothstep(DEEP.islandRadius + 1.5, DEEP.islandRadius, radius);
  return deepFloorY() - lakeBed + island;
}

function shaftWallRadius(angle, y) {
  return DEEP.shaftRadius + noiseDetail(Math.cos(angle) * 3 + y * 0.12, Math.sin(angle) * 3 - y * 0.08) * 0.9;
}

// ----- Preparation (before the terrain is built) -----

function prepareDeep() {
  const site = addFlatSite(DEEP.center, 26, 42);
  DEEP.surface = site.target;
  SITES.hollowDeep = DEEP.center;
  SITES.shrine = DEEP.center;
  for (const gallery of DEEP_GALLERIES) {
    gallery.angle = ((gallery.depth / DEEP.dropPerTurn) % 1) * Math.PI * 2;
    gallery.floor = DEEP.surface - gallery.depth;
    gallery.primitives = [
      { a: deepPoint(gallery.angle, DEEP.shaftRadius - 3), b: deepPoint(gallery.angle, gallery.tunnelTo), radius: 3.4, height: 4.8 },
      { a: deepPoint(gallery.angle, gallery.chamberAt), radius: gallery.chamberRadius, height: gallery.chamberHeight },
    ];
    const far = deepPoint(gallery.angle, gallery.chamberAt);
    const nearPoint = gallery.primitives[0].a;
    const margin = gallery.chamberRadius + 3;
    gallery.bounds = {
      minX: Math.min(far.x, nearPoint.x) - margin, maxX: Math.max(far.x, nearPoint.x) + margin,
      minZ: Math.min(far.z, nearPoint.z) - margin, maxZ: Math.max(far.z, nearPoint.z) + margin,
    };
    SITES[gallery.id] = far;
  }
  addTerrainCutout({ anyVertex: true, contains: (x, z) => deepRadius(x, z) < DEEP.shaftRadius + 0.3 });
  WATER_BODIES.push({ level: lakeLevel(), contains: (x, z) => deepRadius(x, z) < DEEP.lakeRadius + 0.5 });
  CAVE_VOLUMES.push({ contains: insideDeep, constrain: constrainDeep });
}

function sampleGallery(gallery) {
  return (x, z, out) => {
    out.clearance = -Infinity;
    out.rise = 0;
    out.floor = gallery.floor;
    for (const primitive of gallery.primitives) {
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
      if (clearance > 0) out.rise = Math.max(out.rise, primitive.height * Math.sqrt(1 - (near.distance / primitive.radius) ** 2));
    }
    return out;
  };
}

function sampleCavern(x, z, out) {
  const radius = deepRadius(x, z);
  out.clearance = DEEP.cavernRadius - radius;
  out.nearX = DEEP.center.x;
  out.nearZ = DEEP.center.z;
  out.radius = DEEP.cavernRadius;
  out.rise = radius < DEEP.cavernRadius ? DEEP.cavernHeight * Math.sqrt(1 - (radius / DEEP.cavernRadius) ** 2) : 0;
  out.floor = cavernFloorAt(radius);
  return out;
}

// ----- Staying inside, and letting the camera in -----

const deepProbe = { clearance: 0, rise: 0, nearX: 0, nearZ: 0, radius: 0, floor: 0 };

function deepClearance(x, y, z) {
  const radius = deepRadius(x, z);
  let best = { clearance: -Infinity, nearX: DEEP.center.x, nearZ: DEEP.center.z, radius: DEEP.shaftRadius };
  if (y > shaftBottomY() - 2 && y < DEEP.surface + 3 && DEEP.shaftRadius - radius > best.clearance) {
    best = { clearance: DEEP.shaftRadius - radius, nearX: DEEP.center.x, nearZ: DEEP.center.z, radius: DEEP.shaftRadius };
  }
  if (y < shaftBottomY() + 3 && DEEP.cavernRadius - radius > best.clearance) {
    best = { clearance: DEEP.cavernRadius - radius, nearX: DEEP.center.x, nearZ: DEEP.center.z, radius: DEEP.cavernRadius };
  }
  for (const gallery of DEEP_GALLERIES) {
    if (Math.abs(y - gallery.floor) > 3.2) continue;
    sampleGallery(gallery)(x, z, deepProbe);
    if (deepProbe.clearance > best.clearance) best = { ...deepProbe };
  }
  return best;
}

function constrainDeep(position) {
  if (deepRadius(position.x, position.z) > 90 || !isUnderground(position.x, position.y, position.z)) return;
  const best = deepClearance(position.x, position.y, position.z);
  if (best.clearance === -Infinity || best.clearance >= PLAYER.radius) return;
  const dx = position.x - best.nearX;
  const dz = position.z - best.nearZ;
  const distance = Math.hypot(dx, dz) || 1;
  position.x = best.nearX + (dx / distance) * (best.radius - PLAYER.radius);
  position.z = best.nearZ + (dz / distance) * (best.radius - PLAYER.radius);
}

function insideDeep(x, y, z, margin) {
  const radius = deepRadius(x, z);
  if (radius > 90) return false;
  if (radius < DEEP.shaftRadius - margin && y > shaftBottomY() - 1 && y < DEEP.surface + 2) return true;
  if (radius < DEEP.cavernRadius - margin) {
    const rise = DEEP.cavernHeight * Math.sqrt(1 - (radius / DEEP.cavernRadius) ** 2);
    if (y > cavernFloorAt(radius) + 0.15 && y < deepFloorY() + rise - margin) return true;
  }
  for (const gallery of DEEP_GALLERIES) {
    sampleGallery(gallery)(x, z, deepProbe);
    if (deepProbe.clearance > margin && y > gallery.floor + 0.15 && y < gallery.floor + deepProbe.rise - margin) return true;
  }
  return false;
}

// ----- Rock -----

function buildShaftWall(group) {
  const segments = 72;
  const top = DEEP.surface + 0.3;
  const bottom = shaftBottomY() - 1.5;
  const rows = Math.ceil((top - bottom) / 2.5);
  const moss = rgb(PALETTE.deepMoss);
  const rock = rgb(PALETTE.deepRock);
  const dark = rgb(PALETTE.deepDark);
  const color = [0, 0, 0];
  const positions = [];
  const colors = [];
  const vertex = (i, j) => {
    const angle = (i / segments) * Math.PI * 2;
    const y = mix(top, bottom, j / rows);
    const radius = shaftWallRadius(angle, y);
    return [DEEP.center.x + Math.cos(angle) * radius, y, DEEP.center.z + Math.sin(angle) * radius];
  };
  const isGalleryMouth = (angle, y) => DEEP_GALLERIES.some((gallery) => {
    const turn = Math.atan2(Math.sin(angle - gallery.angle), Math.cos(angle - gallery.angle));
    return Math.abs(turn) < 0.12 && y > gallery.floor - 0.6 && y < gallery.floor + 3.0;
  });
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < segments; i++) {
      const midAngle = ((i + 0.5) / segments) * Math.PI * 2;
      const midY = mix(top, bottom, (j + 0.5) / rows);
      if (isGalleryMouth(midAngle, midY)) continue;
      const t = depthFraction(midY);
      if (t < 0.25) mixRgb(moss, rock, t / 0.25, color);
      else mixRgb(rock, dark, (t - 0.25) / 0.75, color);
      const jitter = 0.88 + 0.24 * Math.abs(Math.sin(i * 7.31 + j * 3.17));
      const corners = [vertex(i, j), vertex(i + 1, j), vertex(i + 1, j + 1), vertex(i, j + 1)];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        positions.push(...corners[k]);
        colors.push(color[0] * jitter, color[1] * jitter, color[2] * jitter);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const wall = new THREE.Mesh(geometry, new THREE.MeshPhongMaterial({
    vertexColors: true, flatShading: true, shininess: 4, specular: PALETTE.castleSpecular, side: THREE.DoubleSide,
  }));
  wall.castShadow = true;
  wall.receiveShadow = true;
  group.add(wall);
}

// A box stretched from point A to point B: ropes, beams, braces.
function beam(ax, ay, az, bx, by, bz, thickness) {
  const from = new THREE.Vector3(ax, ay, az);
  const to = new THREE.Vector3(bx, by, bz);
  const direction = to.clone().sub(from);
  const geometry = new THREE.BoxGeometry(thickness, thickness, direction.length()).toNonIndexed();
  geometry.applyMatrix4(new THREE.Matrix4().compose(
    from.clone().add(to).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.normalize()),
    new THREE.Vector3(1, 1, 1),
  ));
  geometry.computeVertexNormals();
  return geometry;
}

function buildLedge(bins) {
  const turns = ledgeTurns();
  const stepsPerTurn = 120;
  const steps = Math.ceil(turns * stepsPerTurn);
  const scaffoldFrom = (DEEP.surface - shaftBottomY()) / DEEP.dropPerTurn;
  const bridgeGaps = [1.25, 1.75];
  const strip = { stone: [], wood: [] };
  const corner = (turn, radius, drop = 0) => {
    const angle = turn * Math.PI * 2;
    return [DEEP.center.x + Math.cos(angle) * radius, ledgeHeight(turn) - drop, DEEP.center.z + Math.sin(angle) * radius];
  };
  for (let k = 0; k < steps; k++) {
    const u0 = k / stepsPerTurn;
    const u1 = Math.min(turns, (k + 1) / stepsPerTurn);
    const list = u0 < scaffoldFrom ? strip.stone : strip.wood;
    const thickness = u0 < scaffoldFrom ? 1.2 : 0.35;
    const i0 = corner(u0, DEEP.ledgeInner), o0 = corner(u0, DEEP.ledgeOuter), i1 = corner(u1, DEEP.ledgeInner), o1 = corner(u1, DEEP.ledgeOuter);
    const i0b = corner(u0, DEEP.ledgeInner, thickness), i1b = corner(u1, DEEP.ledgeInner, thickness);
    const o0b = corner(u0, DEEP.ledgeOuter, thickness), o1b = corner(u1, DEEP.ledgeOuter, thickness);
    list.push(i0, o0, o1, i0, o1, i1);          // walking surface
    list.push(i0, i1, i1b, i0, i1b, i0b);       // inner lip
    list.push(i0b, o1b, o0b, i0b, i1b, o1b);    // underside
    if (u0 >= scaffoldFrom) list.push(o0, o0b, o1b, o0, o1b, o1);

    if (k % 4 === 0) {
      const nearBridge = bridgeGaps.some((gap) => Math.abs(u0 - gap) < 0.025);
      const post = corner(u0, DEEP.ledgeInner + 0.15);
      const next = corner(Math.min(turns, u0 + 4 / stepsPerTurn), DEEP.ledgeInner + 0.15);
      bins.add('woodDark', box(0.14, 1.1, 0.14, { x: post[0], y: post[1] + 0.55, z: post[2] }));
      if (!nearBridge && u0 + 4 / stepsPerTurn <= turns) {
        bins.add('rope', beam(post[0], post[1] + 1.0, post[2], next[0], next[1] + 1.0, next[2], 0.07));
        addWall({
          minX: Math.min(post[0], next[0]) - 0.08, maxX: Math.max(post[0], next[0]) + 0.08,
          minY: Math.min(post[1], next[1]), maxY: Math.max(post[1], next[1]) + 1.1,
          minZ: Math.min(post[2], next[2]) - 0.08, maxZ: Math.max(post[2], next[2]) + 0.08, isProp: true,
        }, { blocksCamera: false });
      }
    }
    // Below the shaft the ledge hangs in open air on timber legs.
    if (u0 >= scaffoldFrom && k % 6 === 0) {
      for (const radius of [DEEP.ledgeInner + 0.4, DEEP.ledgeOuter - 0.4]) {
        const top = corner(u0, radius, thickness);
        const floor = cavernFloorAt(radius);
        bins.add('woodDark', box(0.3, top[1] - floor, 0.3, { x: top[0], y: (top[1] + floor) / 2, z: top[2] }));
      }
    }
  }
  for (const [key, positions] of Object.entries(strip)) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions.flat(), 3));
    geometry.computeVertexNormals();
    bins.add(key === 'stone' ? 'deepLedge' : 'wood', geometry);
  }

  for (let turn = 0; turn < Math.ceil(turns); turn++) {
    addRamp({
      minX: DEEP.center.x - DEEP.ledgeOuter - 0.3, maxX: DEEP.center.x + DEEP.ledgeOuter + 0.3,
      minZ: DEEP.center.z - DEEP.ledgeOuter - 0.3, maxZ: DEEP.center.z + DEEP.ledgeOuter + 0.3,
      heightAt(x, z) {
        const radius = deepRadius(x, z);
        if (radius < DEEP.ledgeInner - 0.1 || radius > DEEP.ledgeOuter + 0.3) return -Infinity;
        const u = turn + deepTurnFraction(x, z);
        return u > turns ? -Infinity : ledgeHeight(u);
      },
    });
  }
}

function buildRopeBridge(bins) {
  const start = { turn: 1.25, ...deepPoint(Math.PI / 2, DEEP.ledgeInner) };
  const end = { turn: 1.75, ...deepPoint(Math.PI * 1.5, DEEP.ledgeInner) };
  const high = ledgeHeight(start.turn);
  const low = ledgeHeight(end.turn);
  const halfWidth = 1.2;
  const deckAt = (t) => mix(high, low, t) - Math.sin(t * Math.PI) * 1.2;
  const along = (z) => clamp((z - start.z) / (end.z - start.z), 0, 1);
  addRamp({
    minX: DEEP.center.x - halfWidth, maxX: DEEP.center.x + halfWidth,
    minZ: Math.min(start.z, end.z), maxZ: Math.max(start.z, end.z),
    heightAt: (x, z) => deckAt(along(z)),
  });
  addZone({
    title: 'The Rope Bridge', subtitle: (y) => `The Hollow Deep, ${Math.round(DEEP.surface - y)} m down`,
    indoor: true, priority: 3, cameraRoom: 16, darkness: (y) => depthFraction(y) * 0.45,
    minX: DEEP.center.x - halfWidth - 0.5, maxX: DEEP.center.x + halfWidth + 0.5,
    minZ: Math.min(start.z, end.z), maxZ: Math.max(start.z, end.z), minY: low - 4, maxY: high + 4,
  });
  const length = Math.abs(end.z - start.z);
  for (let distance = 0.4; distance < length; distance += 0.62) {
    const t = distance / length;
    const z = mix(start.z, end.z, t);
    bins.add('wood', box(halfWidth * 2, 0.1, 0.5, { x: DEEP.center.x, y: deckAt(t) - 0.05, z, rx: Math.sin(t * 3) * 0.04 }));
  }
  for (const side of [-1, 1]) {
    const x = DEEP.center.x + side * halfWidth;
    for (let k = 0; k < 24; k++) {
      const t0 = k / 24;
      const t1 = (k + 1) / 24;
      const z0 = mix(start.z, end.z, t0);
      const z1 = mix(start.z, end.z, t1);
      bins.add('rope', beam(x, deckAt(t0) + 1.1, z0, x, deckAt(t1) + 1.1, z1, 0.06));
      if (k % 2 === 0) bins.add('rope', beam(x, deckAt(t0), z0, x, deckAt(t0) + 1.1, z0, 0.035));
      addWall({
        minX: x - 0.1, maxX: x + 0.1, minY: Math.min(deckAt(t0), deckAt(t1)), maxY: Math.max(deckAt(t0), deckAt(t1)) + 1.15,
        minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), isProp: true,
      }, { blocksCamera: false });
    }
  }
}

const WATERFALL_STREAK_RGB = '255, 255, 255';

function waterfallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const random = mulberry32(SEED + 140);
  for (let k = 0; k < 90; k++) {
    context.fillStyle = `rgba(${WATERFALL_STREAK_RGB}, ${0.15 + random() * 0.5})`;
    context.fillRect(random() * 64, random() * 256, 1 + random() * 3, 20 + random() * 60);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function buildWaterfall(group, bins) {
  const angle = 2.4;
  const spout = deepPoint(angle, 13);
  const top = DEEP.surface + 0.4;
  const bottom = lakeLevel();
  const texture = waterfallTexture();
  texture.repeat.set(1, (top - bottom) / 10);
  const material = new THREE.MeshBasicMaterial({ color: PALETTE.waterfall, map: texture, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2.6, top - bottom), material);
  sheet.position.set(spout.x, (top + bottom) / 2, spout.z);
  sheet.rotation.y = -angle + Math.PI / 2;
  group.add(sheet);
  const chute = deepPoint(angle, 21);
  bins.add('lakeWater', beam(chute.x, top + 0.1, chute.z, spout.x, top, spout.z, 1.2));
  jaggedRock(bins, 'deepLedge', chute.x, top - 1.2, chute.z, 2.6, 0.7, 1.3);
  const foam = new THREE.Mesh(
    shaped(new THREE.CircleGeometry(3.2, 16), { rx: -Math.PI / 2 }),
    new THREE.MeshBasicMaterial({ color: PALETTE.waterfall, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  foam.position.set(spout.x, bottom + 0.05, spout.z);
  group.add(foam);
  return (time, delta) => {
    texture.offset.y += delta * 1.4;
    foam.scale.setScalar(1 + Math.sin(time * 3) * 0.06);
  };
}

function buildRim(group, bins) {
  const positions = [];
  const segments = 64;
  const inner = DEEP.shaftRadius - 0.4;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const outer0 = 27 + noiseDetail(Math.cos(a0) * 4, Math.sin(a0) * 4) * 2;
    const outer1 = 27 + noiseDetail(Math.cos(a1) * 4, Math.sin(a1) * 4) * 2;
    const y = DEEP.surface + 0.08;
    const p = (angle, radius) => [DEEP.center.x + Math.cos(angle) * radius, y, DEEP.center.z + Math.sin(angle) * radius];
    positions.push(...p(a0, inner), ...p(a1, outer1), ...p(a0, outer0), ...p(a0, inner), ...p(a1, inner), ...p(a1, outer1));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  bins.add('deepRim', geometry);
  addRamp({
    minX: DEEP.center.x - 29, maxX: DEEP.center.x + 29, minZ: DEEP.center.z - 29, maxZ: DEEP.center.z + 29,
    heightAt: (x, z) => {
      const radius = deepRadius(x, z);
      return radius > inner && radius < 28 ? DEEP.surface : -Infinity;
    },
  });

  // A rope fence around the edge, open where the ledge begins.
  for (let i = 0; i < 48; i++) {
    const a0 = (i / 48) * Math.PI * 2;
    const a1 = ((i + 1) / 48) * Math.PI * 2;
    if (a0 < 0.35 || a0 > Math.PI * 2 - 0.25 || Math.abs(a0 - Math.PI) < 0.12) continue;
    const p0 = deepPoint(a0, DEEP.shaftRadius + 0.4);
    const p1 = deepPoint(a1, DEEP.shaftRadius + 0.4);
    bins.add('woodDark', box(0.16, 1.2, 0.16, { x: p0.x, y: DEEP.surface + 0.6, z: p0.z }));
    bins.add('rope', beam(p0.x, DEEP.surface + 1.05, p0.z, p1.x, DEEP.surface + 1.05, p1.z, 0.07));
    addWall({
      minX: Math.min(p0.x, p1.x) - 0.08, maxX: Math.max(p0.x, p1.x) + 0.08, minY: DEEP.surface, maxY: DEEP.surface + 1.15,
      minZ: Math.min(p0.z, p1.z) - 0.08, maxZ: Math.max(p0.z, p1.z) + 0.08, isProp: true,
    }, { blocksCamera: false });
  }

  // The lookout juts out over the drop on the west side.
  const deck = { minX: DEEP.center.x - 27, maxX: DEEP.center.x - 13, minZ: DEEP.center.z - 1.6, maxZ: DEEP.center.z + 1.6 };
  const deckTop = DEEP.surface + 0.3;
  addSlab({ ...deck, minY: deckTop - 0.3, maxY: deckTop });
  for (let x = deck.minX + 0.3; x < deck.maxX; x += 0.7) bins.add('wood', box(0.6, 0.3, 3.2, { x, y: deckTop - 0.15, z: DEEP.center.z }));
  for (const z of [deck.minZ + 0.1, deck.maxZ - 0.1]) {
    bins.add('woodDark', box(deck.maxX - deck.minX, 0.12, 0.12, { x: (deck.minX + deck.maxX) / 2, y: deckTop + 1.0, z }));
    addWall({ minX: deck.minX, maxX: deck.maxX, minY: deckTop, maxY: deckTop + 1.1, minZ: z - 0.1, maxZ: z + 0.1, isProp: true }, { blocksCamera: false });
  }
  bins.add('woodDark', box(0.12, 0.12, 3.2, { x: deck.maxX - 0.1, y: deckTop + 1.0, z: DEEP.center.z }));
  addWall({ minX: deck.maxX - 0.2, maxX: deck.maxX, minY: deckTop, maxY: deckTop + 1.1, minZ: deck.minZ, maxZ: deck.maxZ, isProp: true }, { blocksCamera: false });
  for (const x of [deck.maxX - 0.4, deck.maxX - 5]) {
    for (const z of [deck.minZ + 0.3, deck.maxZ - 0.3]) bins.add('woodDark', box(0.25, 6, 0.25, { x, y: deckTop - 3.2, z, rx: 0.15 }));
  }

  // Roots spill over the lip.
  const random = mulberry32(SEED + 150);
  for (let k = 0; k < 14; k++) {
    const angle = random() * Math.PI * 2;
    const from = deepPoint(angle, DEEP.shaftRadius + 1.5);
    const to = deepPoint(angle + (random() - 0.5) * 0.2, DEEP.shaftRadius - 0.6);
    bins.add('woodDark', beam(from.x, DEEP.surface + 0.2, from.z, to.x, DEEP.surface - 3 - random() * 6, to.z, 0.2 + random() * 0.25));
  }
  for (let k = 0; k < 12; k++) {
    const angle = (k / 12) * Math.PI * 2 + 0.2;
    const spot = deepPoint(angle, 25 + (k % 3));
    placeProp(bins, 'ferns', spot.x, DEEP.surface, spot.z);
  }
  reserve(DEEP.center, 31);
}

function buildLakeAndShrine(group, bins) {
  const water = new THREE.Mesh(
    shaped(new THREE.CircleGeometry(DEEP.lakeRadius + 0.6, 36), { rx: -Math.PI / 2 }),
    new THREE.MeshPhongMaterial({ color: PALETTE.lakeWater, specular: PALETTE.gemSpecular, shininess: 90, transparent: true, opacity: 0.86, flatShading: true }),
  );
  water.position.set(DEEP.center.x, lakeLevel(), DEEP.center.z);
  group.add(water);

  const stoneAngle = (ledgeTurns() % 1) * Math.PI * 2;
  for (const radius of [14.6, 12.2, 9.8, 7.4]) {
    const spot = deepPoint(stoneAngle, radius);
    const top = deepFloorY() - 0.1;
    bins.add('deepLedge', box(2.3, 4, 2.3, { x: spot.x, y: top - 2, z: spot.z, ry: radius }));
    addSlab({ minX: spot.x - 1.15, maxX: spot.x + 1.15, minY: top - 4, maxY: top, minZ: spot.z - 1.15, maxZ: spot.z + 1.15 });
  }

  const islandTop = cavernFloorAt(0);
  const random = mulberry32(SEED + 160);
  bins.add('stoneDark', cylinder(3.4, 3.8, 0.5, 10, { x: DEEP.center.x, y: islandTop + 0.25, z: DEEP.center.z }));
  addSlab({ minX: DEEP.center.x - 2.6, maxX: DEEP.center.x + 2.6, minY: islandTop, maxY: islandTop + 0.5, minZ: DEEP.center.z - 2.6, maxZ: DEEP.center.z + 2.6 });
  for (let k = 0; k < 6; k++) {
    const angle = (k / 6) * Math.PI * 2;
    const spot = deepPoint(angle, 4.4);
    const height = k === 2 ? 1.2 : 3 + random() * 2;
    if (k === 4) {
      bins.add('stone', cylinder(0.45, 0.5, 4.2, 8, { x: spot.x + 1.2, y: islandTop + 0.45, z: spot.z, rz: Math.PI / 2, ry: angle }));
      continue;
    }
    bins.add('stone', cylinder(0.45, 0.55, height, 8, { x: spot.x, y: islandTop + height / 2, z: spot.z }));
    addCollider(spot.x, spot.z, 0.6);
  }
  bins.add('stone', box(1.4, 1.0, 1.0, { x: DEEP.center.x, y: islandTop + 1.0, z: DEEP.center.z }));
  addCollider(DEEP.center.x, DEEP.center.z, 0.9);
  placeProp(bins, 'goldPile', DEEP.center.x + 2.0, islandTop + 0.5, DEEP.center.z + 1.2, 's', { size: 0.8 });
  placeProp(bins, 'goldPile', DEEP.center.x - 2.1, islandTop + 0.5, DEEP.center.z - 0.8, 's', { size: 0.7 });
  placeProp(bins, 'chest', DEEP.center.x + 0.4, islandTop + 0.5, DEEP.center.z - 2.0, 'n', { treasure: true });

  const heartstone = new THREE.Mesh(shaped(new THREE.OctahedronGeometry(0.9, 0), { sy: 1.5 }), new THREE.MeshBasicMaterial({ color: PALETTE.heartstone }));
  const halo = new THREE.Mesh(shaped(new THREE.OctahedronGeometry(1.4, 0), { sy: 1.5 }), new THREE.MeshBasicMaterial({
    color: PALETTE.heartstone, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const floatHeight = islandTop + 3.1;
  heartstone.position.set(DEEP.center.x, floatHeight, DEEP.center.z);
  halo.position.copy(heartstone.position);
  group.add(heartstone, halo);
  TORCH_SPOTS.push({ x: DEEP.center.x, y: floatHeight, z: DEEP.center.z, strength: 2.4, color: PALETTE.heartstone });
  return (time) => {
    heartstone.rotation.y = time * 0.6;
    halo.rotation.y = -time * 0.4;
    heartstone.position.y = halo.position.y = floatHeight + Math.sin(time * 1.2) * 0.25;
    halo.scale.setScalar(1 + Math.sin(time * 2.3) * 0.08);
  };
}

function buildMushrooms(bins, gallery) {
  const random = mulberry32(SEED + 170);
  const center = deepPoint(gallery.angle, gallery.chamberAt);
  for (let k = 0; k < 9; k++) {
    const angle = random() * Math.PI * 2;
    const distance = k === 0 ? 0 : 3 + random() * (gallery.chamberRadius - 6);
    const x = center.x + Math.cos(angle) * distance;
    const z = center.z + Math.sin(angle) * distance;
    const height = 2.5 + random() * 4.5;
    const capRadius = 1.4 + height * 0.35;
    const cap = k % 2 === 0 ? 'capMagenta' : 'capCyan';
    bins.add('mushroomStemPale', cylinder(0.35 + height * 0.06, 0.5 + height * 0.08, height, 8, { x, y: gallery.floor + height / 2, z, rz: (random() - 0.5) * 0.2 }));
    bins.add(cap, shaped(new THREE.SphereGeometry(capRadius, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), { x, y: gallery.floor + height - 0.2, z, sy: 0.55 }));
    bins.add('mushroomStemPale', cylinder(capRadius * 0.95, capRadius * 0.95, 0.12, 10, { x, y: gallery.floor + height - 0.22, z }));
    addCollider(x, z, 0.6 + height * 0.08);
    if (k % 2 === 0) TORCH_SPOTS.push({ x, y: gallery.floor + height - 0.8, z, strength: 1.1, color: k % 4 === 0 ? PALETTE.capMagenta : PALETTE.capCyan });
  }
  for (let k = 0; k < 40; k++) {
    const angle = random() * Math.PI * 2;
    const distance = random() * (gallery.chamberRadius - 1.5);
    const x = center.x + Math.cos(angle) * distance;
    const z = center.z + Math.sin(angle) * distance;
    const height = 0.3 + random() * 0.6;
    bins.add('mushroomStemPale', cylinder(0.06, 0.08, height, 5, { x, y: gallery.floor + height / 2, z }));
    bins.add(k % 3 ? 'capCyan' : 'capMagenta', shaped(new THREE.SphereGeometry(0.22, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), { x, y: gallery.floor + height, z }));
  }
}

// ----- Glitter -----

const sparkleMaterialCache = {};

// Points that flash briefly at random, shaped like little four-pointed stars.
function createSparklePoints(points, { twinkle = 1, baseBrightness = 0.35 } = {}) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap((p) => [p.x, p.y, p.z]), 3));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(points.flatMap((p) => p.color), 3));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(points.map((p) => p.phase), 1));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(points.map((p) => p.size), 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: SHARED_UNIFORMS.uTime, uTwinkle: { value: twinkle }, uBase: { value: baseBrightness } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      uniform float uTwinkle;
      uniform float uBase;
      attribute vec3 aColor;
      attribute float aPhase;
      attribute float aSize;
      varying vec3 vColor;
      varying float vFlash;
      void main() {
        float speed = 1.2 + fract(aPhase * 7.31) * 2.6;
        float flash = pow(0.5 + 0.5 * sin(uTime * speed + aPhase * 6.2831), 12.0) * uTwinkle;
        vFlash = flash;
        vColor = aColor * (uBase + 1.6 * flash);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (0.7 + 0.9 * flash) * (320.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vFlash;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float core = smoothstep(0.5, 0.0, length(p));
        float arms = max(smoothstep(0.06, 0.0, abs(p.x)) * smoothstep(0.5, 0.05, abs(p.y)),
                         smoothstep(0.06, 0.0, abs(p.y)) * smoothstep(0.5, 0.05, abs(p.x)));
        float glow = core * core + arms * vFlash;
        if (glow < 0.01) discard;
        gl_FragColor = vec4(vColor * glow, 1.0);
      }`,
  });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  return cloud;
}

function buildGlitter(group) {
  const random = mulberry32(SEED + 180);
  const glints = [];
  const addGlint = (x, y, z, t) => glints.push({ x, y, z, phase: random(), size: 0.25 + t * 0.55 + random() * 0.25, color: rgb(gemColorAt(t, random)) });

  for (let k = 0; k < 14000; k++) {
    const angle = random() * Math.PI * 2;
    const y = mix(DEEP.surface - 1, shaftBottomY() - 1, random());
    const t = depthFraction(y);
    if (random() > gemRichness(t)) continue;
    const point = deepPoint(angle, shaftWallRadius(angle, y) - 0.2);
    addGlint(point.x, y, point.z, t);
  }
  const probe = { clearance: 0, rise: 0, nearX: 0, nearZ: 0, radius: 0, floor: 0 };
  for (let k = 0; k < 9000; k++) {
    const angle = random() * Math.PI * 2;
    const radius = mix(DEEP.shaftRadius, DEEP.cavernRadius - 0.6, Math.sqrt(random()));
    const point = deepPoint(angle, radius);
    sampleCavern(point.x, point.z, probe);
    const onFloor = random() < 0.25 && radius > DEEP.lakeRadius + 1;
    const y = onFloor ? probe.floor + 0.08 : probe.floor + probe.rise + caveRoughness(point.x, point.z, probe.clearance) - 0.35;
    addGlint(point.x, y, point.z, 0.8 + random() * 0.2);
  }
  for (const gallery of DEEP_GALLERIES) {
    const sample = sampleGallery(gallery);
    const t = depthFraction(gallery.floor);
    for (let k = 0; k < 2500; k++) {
      const x = mix(gallery.bounds.minX, gallery.bounds.maxX, random());
      const z = mix(gallery.bounds.minZ, gallery.bounds.maxZ, random());
      sample(x, z, probe);
      if (probe.clearance <= 0.3 || deepRadius(x, z) < DEEP.shaftRadius || random() > gemRichness(t) * 1.4) continue;
      addGlint(x, gallery.floor + probe.rise + caveRoughness(x, z, probe.clearance) - 0.3, z, t);
    }
  }
  group.add(createSparklePoints(glints));

  const glowworms = [];
  const gallery = DEEP_GALLERIES[0];
  const sample = sampleGallery(gallery);
  const wormColor = rgb(PALETTE.glowworm);
  for (let k = 0; k < 3000; k++) {
    const x = mix(gallery.bounds.minX, gallery.bounds.maxX, random());
    const z = mix(gallery.bounds.minZ, gallery.bounds.maxZ, random());
    sample(x, z, probe);
    if (probe.clearance <= 0.5 || deepRadius(x, z) < DEEP.shaftRadius + 1) continue;
    glowworms.push({ x, y: gallery.floor + probe.rise + caveRoughness(x, z, probe.clearance) - 0.25, z, phase: random(), size: 0.18 + random() * 0.15, color: wormColor });
  }
  group.add(createSparklePoints(glowworms, { twinkle: 0.4, baseBrightness: 0.9 }));
}

function crystalClusterGeometry() {
  const random = mulberry32(SEED + 190);
  const shards = [];
  for (let k = 0; k < 5; k++) {
    const height = 0.6 + random() * 1.1;
    shards.push(cone(0.12 + random() * 0.12, height, 5, {
      x: (random() - 0.5) * 0.5, y: height / 2, z: (random() - 0.5) * 0.5, rx: (random() - 0.5) * 0.8, rz: (random() - 0.5) * 0.8,
    }));
  }
  return mergeGeometries(shards);
}

// Crystals glow in their own colour and flare now and then as if catching your lantern.
function createGemMaterial() {
  const material = new THREE.MeshPhongMaterial({ color: WHITE, specular: PALETTE.gemSpecular, shininess: 90, flatShading: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = SHARED_UNIFORMS.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vGemPhase;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vGemPhase = dot(instanceMatrix[3].xyz, vec3(0.37, 0.11, 0.53));
        #else
          vGemPhase = 0.0;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying float vGemPhase;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float gemFlash = pow(max(sin(uTime * 1.7 + vGemPhase * 6.2831), 0.0), 18.0);
        totalEmissiveRadiance += vColor * (0.4 + 1.4 * gemFlash);`);
  };
  return material;
}

function buildCrystals(group) {
  const random = mulberry32(SEED + 200);
  const placements = [];
  const up = new THREE.Vector3(0, 1, 0);
  const place = (x, y, z, inward, t, scale) => placements.push({ x, y, z, inward, scale, color: gemColorAt(t, random) });

  for (let k = 0; k < 2600; k++) {
    const angle = random() * Math.PI * 2;
    const y = mix(DEEP.surface - 3, shaftBottomY() - 1, random());
    const t = depthFraction(y);
    if (random() > gemRichness(t) * 0.45) continue;
    const point = deepPoint(angle, shaftWallRadius(angle, y) + 0.2);
    place(point.x, y, point.z, new THREE.Vector3(-Math.cos(angle), 0.35, -Math.sin(angle)).normalize(), t, 0.5 + t * 1.3);
  }
  const probe = { clearance: 0, rise: 0, nearX: 0, nearZ: 0, radius: 0, floor: 0 };
  for (let k = 0; k < 520; k++) {
    const angle = random() * Math.PI * 2;
    const radius = mix(DEEP.lakeRadius + 2, DEEP.cavernRadius - 1, Math.sqrt(random()));
    const point = deepPoint(angle, radius);
    sampleCavern(point.x, point.z, probe);
    if (random() < 0.45) {
      place(point.x, probe.floor - 0.1, point.z, up.clone(), 0.85 + random() * 0.15, 0.7 + random() * 1.2);
    } else {
      const ceiling = probe.floor + probe.rise + caveRoughness(point.x, point.z, probe.clearance);
      const inward = new THREE.Vector3(-Math.cos(angle) * (radius / DEEP.cavernRadius), -1, -Math.sin(angle) * (radius / DEEP.cavernRadius)).normalize();
      place(point.x, ceiling + 0.2, point.z, inward, 0.9 + random() * 0.1, 0.8 + random() * 1.2);
    }
  }
  for (const gallery of DEEP_GALLERIES) {
    const sample = sampleGallery(gallery);
    const t = depthFraction(gallery.floor);
    for (let k = 0; k < 160; k++) {
      const x = mix(gallery.bounds.minX, gallery.bounds.maxX, random());
      const z = mix(gallery.bounds.minZ, gallery.bounds.maxZ, random());
      sample(x, z, probe);
      if (probe.clearance < 0 || probe.clearance > 1.6 || deepRadius(x, z) < DEEP.shaftRadius) continue;
      place(x, gallery.floor - 0.1, z, up.clone(), t, 0.5 + t);
    }
  }

  const mesh = new THREE.InstancedMesh(crystalClusterGeometry(), createGemMaterial(), placements.length);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const color = new THREE.Color();
  placements.forEach((placement, i) => {
    quaternion.setFromUnitVectors(up, placement.inward);
    twist.setFromAxisAngle(up, random() * Math.PI * 2);
    quaternion.multiply(twist);
    matrix.compose(new THREE.Vector3(placement.x, placement.y, placement.z), quaternion, new THREE.Vector3().setScalar(placement.scale));
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color.set(placement.color));
  });
  mesh.frustumCulled = false;
  group.add(mesh);

  // The richest clusters in the cavern lend the pool of real lights their colour.
  for (let k = 0; k < 10; k++) {
    const angle = (k / 10) * Math.PI * 2 + 0.3;
    const point = deepPoint(angle, 34);
    TORCH_SPOTS.push({ x: point.x, y: deepFloorY() + 3, z: point.z, strength: 0.9, color: gemColorAt(0.95, random) });
  }
}

// ----- Names, depth and darkness -----

function buildDeepZones() {
  const depthLabel = (y) => `The Hollow Deep, ${Math.max(0, Math.round(DEEP.surface - y))} m down`;
  const darkness = (y) => depthFraction(y) * 0.45;
  addZone({
    title: 'The Hollow Deep', subtitle: depthLabel, indoor: true, priority: 1, cameraRoom: 18, darkness,
    minX: DEEP.center.x - DEEP.shaftRadius, maxX: DEEP.center.x + DEEP.shaftRadius,
    minZ: DEEP.center.z - DEEP.shaftRadius, maxZ: DEEP.center.z + DEEP.shaftRadius,
    minY: shaftBottomY() - 1, maxY: DEEP.surface - 2,
    contains: (x, y, z) => deepRadius(x, z) < DEEP.shaftRadius + 0.5,
  });
  addZone({
    title: 'The Sunless Lake', subtitle: depthLabel, indoor: true, priority: 1, cameraRoom: 22, darkness,
    minX: DEEP.center.x - DEEP.cavernRadius, maxX: DEEP.center.x + DEEP.cavernRadius,
    minZ: DEEP.center.z - DEEP.cavernRadius, maxZ: DEEP.center.z + DEEP.cavernRadius,
    minY: deepFloorY() - 6, maxY: shaftBottomY() - 1,
    contains: (x, y, z) => deepRadius(x, z) < DEEP.cavernRadius,
  });
  addZone({
    title: 'The Drowned Shrine', subtitle: depthLabel, indoor: true, priority: 3, cameraRoom: 14, darkness,
    minX: DEEP.center.x - 7, maxX: DEEP.center.x + 7, minZ: DEEP.center.z - 7, maxZ: DEEP.center.z + 7,
    minY: deepFloorY() - 2, maxY: deepFloorY() + 8,
  });
  for (const gallery of DEEP_GALLERIES) {
    const sample = sampleGallery(gallery);
    const probe = { clearance: 0, rise: 0, nearX: 0, nearZ: 0, radius: 0, floor: 0 };
    addZone({
      title: gallery.title, subtitle: depthLabel, indoor: true, priority: 2, darkness,
      ...gallery.bounds, minY: gallery.floor - 1, maxY: gallery.floor + gallery.chamberHeight + 1,
      contains: (x, y, z) => deepRadius(x, z) > DEEP.shaftRadius - 0.5 && sample(x, z, probe).clearance > 0,
    });
  }
}

function buildHollowDeep() {
  const group = new THREE.Group();
  const bins = new MaterialBins();
  buildShaftWall(group);
  buildCaveShell(group, {
    bounds: { minX: DEEP.center.x - DEEP.cavernRadius - 2, maxX: DEEP.center.x + DEEP.cavernRadius + 2, minZ: DEEP.center.z - DEEP.cavernRadius - 2, maxZ: DEEP.center.z + DEEP.cavernRadius + 2 },
    sample: sampleCavern,
    skipCeiling: (x, z) => deepRadius(x, z) < DEEP.shaftRadius,
    rockShade: () => 1,
    floorNear: PALETTE.deepRock, floorFar: PALETTE.deepFloor, ceiling: PALETTE.deepDark,
  });
  for (const gallery of DEEP_GALLERIES) {
    buildCaveShell(group, {
      bounds: gallery.bounds,
      sample: sampleGallery(gallery),
      skipCell: (x, z) => deepRadius(x, z) < DEEP.shaftRadius - 0.6,
      rockShade: () => depthFraction(gallery.floor),
      floorNear: PALETTE.deepRock, floorFar: PALETTE.deepFloor, ceiling: PALETTE.deepDark,
    });
  }
  buildLedge(bins);
  buildRopeBridge(bins);
  buildRim(group, bins);
  buildMushrooms(bins, DEEP_GALLERIES[1]);
  const updaters = [buildWaterfall(group, bins), buildLakeAndShrine(group, bins)];
  buildGlitter(group);
  buildCrystals(group);
  buildDeepZones();

  const beamMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.sunShaft, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const sunbeam = new THREE.Mesh(new THREE.CylinderGeometry(15, 17, DEEP.depth, 24, 1, true), beamMaterial);
  sunbeam.position.set(DEEP.center.x, DEEP.surface - DEEP.depth / 2, DEEP.center.z);
  group.add(sunbeam);
  group.add(bins.toGroup());

  return {
    object: group,
    update: (time, delta, night) => {
      beamMaterial.opacity = 0.07 * (1 - night);
      for (const update of updaters) update(time, delta);
    },
  };
}

function paintDeepOnMap(context, canvasSize) {
  const scale = canvasSize / WORLD.size;
  context.fillStyle = paletteCss(PALETTE.deepMapHole);
  context.beginPath();
  context.arc((DEEP.center.x + HALF) * scale, (DEEP.center.z + HALF) * scale, DEEP.shaftRadius * scale, 0, Math.PI * 2);
  context.fill();
}
