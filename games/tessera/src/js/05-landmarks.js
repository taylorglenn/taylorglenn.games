// ===== Landmarks =====

// Walkable surfaces that aren't terrain (pyramid faces, the swamp boardwalk).
const PLATFORMS = [];

function walkableHeight(x, z) {
  let height = groundHeight(x, z);
  for (const platform of PLATFORMS) {
    const platformHeight = platform.heightAt(x, z);
    if (platformHeight > height) height = platformHeight;
  }
  return height;
}

function addPart(group, geometry, color, { castShadow = true, ...materialOptions } = {}) {
  const material = color instanceof THREE.Material ? color : makeMaterial(color, materialOptions);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

const glowing = (color, dayLevel = 0.05) => ({ glow: { color, dayLevel } });
const facingCenter = (point) => Math.atan2(-point.x, -point.z);

function toWorld(origin, rotationY, localX, localZ) {
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  return { x: origin.x + localX * cos + localZ * sin, z: origin.z - localX * sin + localZ * cos };
}

function toLocal(origin, rotationY, x, z) {
  const dx = x - origin.x;
  const dz = z - origin.z;
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}

function reserve(point, radius) {
  SCATTER_EXCLUSIONS.push({ x: point.x, z: point.z, radius });
}

function landmarkGroup(site, y, rotationY = 0) {
  const group = new THREE.Group();
  group.position.set(site.x, y, site.z);
  group.rotation.y = rotationY;
  return group;
}

// A sub-group sitting on the real ground at a local offset, for pieces outside the flattened pad.
function groundedOffset(parent, site, rotationY, localX, localZ) {
  const world = toWorld(site, rotationY, localX, localZ);
  const group = new THREE.Group();
  group.position.set(localX, groundHeight(world.x, world.z) - parent.position.y, localZ);
  parent.add(group);
  return { group, world };
}

// ----- Builders -----

function buildStoneCircle(site, y) {
  const group = landmarkGroup(site, y);
  const random = mulberry32(SEED + 31);
  const count = 12;
  const radius = 12;
  const lintelPairs = [[0, 1], [3, 4], [8, 9]];
  const lintelStones = new Set(lintelPairs.flat());

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const tangentRotation = Math.atan2(-Math.cos(angle), -Math.sin(angle));
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (i === 6) {
      addPart(group, box(1.7, 1.0, 4.8, { x: x * 1.1, y: 0.3, z: z * 1.1, ry: tangentRotation + 0.7 }), PALETTE.stoneDark);
      continue;
    }
    const height = lintelStones.has(i) ? 5.2 : 4.2 + random() * 1.4;
    addPart(group, box(1.7, height, 1.0, { x, y: height / 2 - 0.5, z, ry: tangentRotation, rz: (random() - 0.5) * 0.08 }), PALETTE.stone);
    const world = toWorld(site, 0, x, z);
    addCollider(world.x, world.z, 1.1);
  }
  for (const [a, b] of lintelPairs) {
    const angle = ((a + b) / 2 / count) * Math.PI * 2;
    const chordRadius = radius * Math.cos(Math.PI / count);
    addPart(group, box(7.0, 0.8, 1.1, {
      x: Math.cos(angle) * chordRadius, y: 5.1, z: Math.sin(angle) * chordRadius,
      ry: Math.atan2(-Math.cos(angle), -Math.sin(angle)),
    }), PALETTE.stoneDark);
  }
  addPart(group, box(3.2, 1.0, 1.8, { y: 0.3 }), PALETTE.stoneLight);
  addCollider(site.x, site.z, 1.6);
  reserve(site, 18);
  return { object: group };
}

function buildElderOak(site, y) {
  const group = landmarkGroup(site, y);
  const random = mulberry32(SEED + 32);
  const bark = PALETTE.bark;
  addPart(group, cylinder(2.2, 3.4, 18, 9, { y: 8.5 }), bark);
  for (let k = 0; k < 3; k++) {
    const angle = (k / 3) * Math.PI * 2 + 0.4;
    addPart(group, cylinder(0.8, 1.4, 11, 7, {
      x: Math.cos(angle) * 3, y: 20, z: Math.sin(angle) * 3, rz: -0.6 * Math.cos(angle), rx: 0.6 * Math.sin(angle),
    }), bark);
  }
  for (let k = 0; k < 6; k++) {
    const angle = (k / 6) * Math.PI * 2;
    addPart(group, cylinder(0.6, 1.3, 7, 6, {
      x: Math.cos(angle) * 3.6, y: 0.9, z: Math.sin(angle) * 3.6, rz: 1.15 * Math.cos(angle), rx: -1.15 * Math.sin(angle),
    }), bark);
  }
  const canopy = [ico(8.5, { y: 30, ry: 0.4 })];
  for (let k = 0; k < 9; k++) {
    const angle = (k / 9) * Math.PI * 2;
    const spread = 7 + random() * 4;
    canopy.push(ico(5.5 + random() * 3, { x: Math.cos(angle) * spread, y: 23 + random() * 5, z: Math.sin(angle) * spread, ry: random() * 3 }));
  }
  addPart(group, mergeGeometries(canopy), PALETTE.leafOak, { sway: 0.002 });

  // A swing, because an old tree deserves one.
  addPart(group, cylinder(0.5, 0.8, 9, 7, { x: 6.5, y: 16, rz: Math.PI / 2 - 0.12 }), bark);
  addPart(group, cylinder(0.04, 0.04, 14.6, 4, { x: 7.6, y: 8.6, z: -0.6 }), PALETTE.thatch, { castShadow: false });
  addPart(group, cylinder(0.04, 0.04, 14.6, 4, { x: 7.6, y: 8.6, z: 0.6 }), PALETTE.thatch, { castShadow: false });
  addPart(group, box(0.5, 0.12, 1.6, { x: 7.6, y: 1.3 }), PALETTE.timber);

  addCollider(site.x, site.z, 3.8);
  reserve(site, 22);
  return { object: group };
}

function buildObservatory(site, y) {
  const group = landmarkGroup(site, y);
  addPart(group, cylinder(6, 6.6, 7, 16, { y: 3 }), PALETTE.stoneLight);
  addPart(group, cylinder(6.25, 6.25, 0.5, 16, { y: 6.6 }), PALETTE.stoneDark);
  addPart(group, shaped(new THREE.SphereGeometry(6.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), { y: 6.8 }), PALETTE.copper);
  addPart(group, cylinder(0.55, 0.8, 7.5, 10, { y: 10.5, z: -3.2, rx: -0.75 }), PALETTE.stoneDark);
  addPart(group, box(1.8, 3, 0.5, { y: 1.5, z: 6.35 }), PALETTE.timberDark);
  for (let k = 0; k < 4; k++) {
    const angle = Math.PI / 4 + (k / 4) * Math.PI * 2;
    addPart(group, box(0.9, 1.3, 0.3, { x: Math.sin(angle) * 6.3, y: 4, z: Math.cos(angle) * 6.3, ry: angle }),
      PALETTE.lampGlow, glowing(PALETTE.lampGlow));
  }
  addPart(group, cylinder(0.06, 0.06, 3, 4, { y: 14.2 }), PALETTE.timberDark);
  addPart(group, box(1.2, 0.7, 0.05, { x: 0.6, y: 15.3 }), PALETTE.roofRed, { sway: 0.05 });
  addCollider(site.x, site.z, 7);
  reserve(site, 14);
  return { object: group };
}

function buildWindmill(site, y) {
  const rotationY = facingCenter(site);
  const group = landmarkGroup(site, y, rotationY);
  addPart(group, cylinder(4.5, 4.7, 1.2, 8, { y: 0.3 }), PALETTE.stone);
  addPart(group, cylinder(2.6, 4.2, 13, 8, { y: 6.2 }), PALETTE.plaster);
  addPart(group, cone(3.3, 4.2, 8, { y: 14.8 }), PALETTE.roofRed);
  addPart(group, box(1.6, 2.6, 0.5, { y: 1.3, z: 4.05 }), PALETTE.timberDark);
  addPart(group, box(0.9, 1.2, 0.4, { y: 8, z: 3.3 }), PALETTE.lampGlow, glowing(PALETTE.lampGlow));
  addPart(group, box(0.9, 1.2, 0.4, { y: 6, z: -3.5 }), PALETTE.lampGlow, glowing(PALETTE.lampGlow));

  const sails = new THREE.Group();
  sails.position.set(0, 12, 4.3);
  addPart(sails, cylinder(0.5, 0.5, 1.2, 8, { rx: Math.PI / 2 }), PALETTE.timberDark);
  for (let k = 0; k < 4; k++) {
    const arm = new THREE.Group();
    arm.rotation.z = (k / 4) * Math.PI * 2;
    addPart(arm, box(0.35, 9, 0.25, { y: 4.5, z: 0.3 }), PALETTE.timber);
    addPart(arm, box(2.0, 6.5, 0.12, { x: 1.2, y: 5.4, z: 0.4 }), PALETTE.plaster);
    sails.add(arm);
  }
  group.add(sails);
  addCollider(site.x, site.z, 4.6);
  reserve(site, 14);
  return { object: group, update: (time, delta) => { sails.rotation.z -= delta * 0.5; } };
}

function buildPagoda(site, y) {
  const rotationY = facingCenter(site);
  const group = landmarkGroup(site, y, rotationY);
  addPart(group, box(13, 1.2, 13, { y: 0.1 }), PALETTE.stoneLight);
  addPart(group, box(4, 0.6, 2, { y: -0.1, z: 7.3 }), PALETTE.stoneLight);
  const tierHeight = 3.3;
  for (let i = 0; i < 5; i++) {
    const width = 8.6 - i * 1.3;
    const base = 0.7 + i * tierHeight;
    addPart(group, box(width, 2.6, width, { y: base + 1.3 }), PALETTE.pagodaRed);
    addPart(group, cone((width / 2 + 1.7) * Math.SQRT2, 1.3, 4, { y: base + 3.15, ry: Math.PI / 4 }), PALETTE.roofTeal);
    if (i % 2 === 0) {
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const offset = width / 2 + 1.25;
        addPart(group, box(0.35, 0.5, 0.35, { x: sx * offset, y: base + 2.25, z: sz * offset }),
          PALETTE.lampGlow, { castShadow: false, ...glowing(PALETTE.lampGlow, 0.1) });
      }
    }
  }
  const spireBase = 0.7 + 5 * tierHeight;
  addPart(group, cylinder(0.12, 0.25, 4.5, 6, { y: spireBase + 2.0 }), PALETTE.gold);
  for (let k = 0; k < 3; k++) addPart(group, cylinder(0.45 - k * 0.08, 0.45 - k * 0.08, 0.15, 8, { y: spireBase + 0.8 + k * 0.9 }), PALETTE.gold);
  addPart(group, box(1.8, 2.2, 0.3, { y: 1.8, z: 4.35 }), PALETTE.pagodaWood);

  const torii = groundedOffset(group, site, rotationY, 0, 26);
  for (const side of [-1, 1]) {
    addPart(torii.group, cylinder(0.45, 0.52, 7.7, 8, { x: side * 3.4, y: 3.35 }), PALETTE.pagodaRed);
    addPart(torii.group, box(1.6, 0.5, 1.0, { x: side * 5.6, y: 7.6, rz: side * 0.22 }), PALETTE.pagodaWood);
    const pillar = toWorld(site, rotationY, side * 3.4, 26);
    addCollider(pillar.x, pillar.z, 0.6);
  }
  addPart(torii.group, box(9.6, 0.7, 1.0, { y: 7.4 }), PALETTE.pagodaWood);
  addPart(torii.group, box(8.6, 0.5, 0.6, { y: 6.0 }), PALETTE.pagodaRed);
  addPart(torii.group, box(0.5, 1.0, 0.4, { y: 6.7 }), PALETTE.pagodaRed);

  addCollider(site.x, site.z, 7.2);
  reserve(site, 16);
  reserve(torii.world, 7);
  return { object: group };
}

function buildLighthouse(site, y) {
  const rotationY = facingCenter(site);
  const group = landmarkGroup(site, y, rotationY);
  addPart(group, cylinder(4.6, 5.2, 2, 12, { y: 0.5 }), PALETTE.stone);
  const stripes = 6;
  const towerHeight = 22;
  const stripeHeight = towerHeight / stripes;
  for (let i = 0; i < stripes; i++) {
    const bottomRadius = 3.3 - (i / stripes) * 1.0;
    const topRadius = 3.3 - ((i + 1) / stripes) * 1.0;
    addPart(group, cylinder(topRadius, bottomRadius, stripeHeight, 14, { y: 1.5 + i * stripeHeight + stripeHeight / 2 }),
      i % 2 === 0 ? PALETTE.lighthouseWhite : PALETTE.lighthouseRed);
  }
  addPart(group, cylinder(3.1, 3.1, 0.45, 14, { y: 23.7 }), PALETTE.stoneDark);
  addPart(group, shaped(new THREE.TorusGeometry(3.0, 0.07, 4, 20), { y: 24.7, rx: Math.PI / 2 }), PALETTE.timberDark, { castShadow: false });
  for (let k = 0; k < 8; k++) {
    const angle = (k / 8) * Math.PI * 2;
    addPart(group, cylinder(0.05, 0.05, 1.0, 4, { x: Math.cos(angle) * 3.0, y: 24.2, z: Math.sin(angle) * 3.0 }), PALETTE.timberDark, { castShadow: false });
  }
  addPart(group, cylinder(1.6, 1.6, 2.6, 10, { y: 25.3 }), PALETTE.lampGlow, glowing(PALETTE.lampGlow, 0.25));
  addPart(group, cone(2.1, 1.8, 10, { y: 27.5 }), PALETTE.lighthouseRed);
  addPart(group, ico(0.25, { y: 28.5 }), PALETTE.gold);
  addPart(group, box(1.4, 2.4, 0.4, { y: 1.9, z: 3.3 }), PALETTE.timberDark);

  const beamMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.beam, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const beamShapes = [-1, 1].map((direction) => {
    const geometry = new THREE.ConeGeometry(6, 80, 16, 1, true);
    geometry.translate(0, -40, 0);
    geometry.rotateZ(direction * Math.PI / 2);
    return shaped(geometry);
  });
  const beam = new THREE.Mesh(mergeGeometries(beamShapes), beamMaterial);
  beam.position.y = 25.3;
  beam.renderOrder = 2;
  group.add(beam);

  const cottage = groundedOffset(group, site, rotationY, 9, 2);
  addPart(cottage.group, box(5, 3.2, 4.2, { y: 1.4 }), PALETTE.plaster);
  addPart(cottage.group, cone(3.9, 2.0, 4, { y: 4.0, ry: Math.PI / 4, sz: 0.85 }), PALETTE.roofRed);
  addPart(cottage.group, box(1.0, 0.9, 0.2, { x: 1.2, y: 1.8, z: 2.12 }), PALETTE.lampGlow, glowing(PALETTE.lampGlow));
  addPart(cottage.group, box(1.0, 2.0, 0.2, { x: -0.9, y: 1.0, z: 2.12 }), PALETTE.timberDark);

  addCollider(site.x, site.z, 5.0);
  addCollider(cottage.world.x, cottage.world.z, 3.4);
  reserve(site, 16);
  return {
    object: group,
    update: (time, delta, night) => {
      beam.rotation.y += delta * 0.6;
      beamMaterial.opacity = night * 0.22;
      beam.visible = night > 0.02;
    },
  };
}

function buildPyramid(site, y) {
  const group = landmarkGroup(site, y);
  const half = 40;
  const height = 38;
  const capBase = 34.2;
  addPart(group, cone(half * Math.SQRT2, height, 4, { y: height / 2, ry: Math.PI / 4 }), PALETTE.sandstone);
  addPart(group, cone(4.15 * Math.SQRT2, 3.95, 4, { y: capBase + 1.975, ry: Math.PI / 4 }), PALETTE.gold, glowing(PALETTE.gold, 0));
  addPart(group, box(6, 5, 5, { y: 2.0, z: -half + 1.5 }), PALETTE.sandstoneDark);
  addPart(group, box(2.4, 3.4, 0.2, { y: 1.7, z: -half - 1.05 }), PALETTE.basalt);

  for (const side of [-1, 1]) {
    const obelisk = groundedOffset(group, site, 0, side * 14, -half - 18);
    addPart(obelisk.group, cylinder(0.9, 1.4, 14, 4, { y: 6.6, ry: Math.PI / 4 }), PALETTE.sandstoneDark);
    addPart(obelisk.group, cone(0.95, 1.6, 4, { y: 14.4, ry: Math.PI / 4 }), PALETTE.gold);
    addCollider(obelisk.world.x, obelisk.world.z, 1.6);
  }
  addCollider(site.x, site.z - half + 1.5, 2.6);

  PLATFORMS.push({
    heightAt(x, z) {
      const reach = Math.max(Math.abs(x - site.x), Math.abs(z - site.z));
      return reach >= half ? -Infinity : y + height * (1 - reach / half);
    },
  });
  reserve(site, 62);
  return { object: group };
}

function buildCrater(site) {
  const floorY = groundHeight(site.x, site.z);
  const group = landmarkGroup(site, floorY);
  const lavaRadius = VOLCANO.rimRadius - VOLCANO.craterDepth / VOLCANO.innerSlope + 3;
  const lavaColor = new THREE.Color(PALETTE.lavaSurface);
  const lavaMaterial = new THREE.MeshBasicMaterial({ color: lavaColor.clone() });
  const lava = new THREE.Mesh(shaped(new THREE.CircleGeometry(lavaRadius, 40), { rx: -Math.PI / 2 }), lavaMaterial);
  lava.position.y = 2.0;
  group.add(lava);

  const random = mulberry32(SEED + 33);
  for (let k = 0; k < 7; k++) {
    const angle = random() * Math.PI * 2;
    const distance = random() * lavaRadius * 0.75;
    addPart(group, ico(1.5 + random() * 2.5, { x: Math.cos(angle) * distance, y: 2.0, z: Math.sin(angle) * distance, sy: 0.3, ry: random() * 3 }),
      PALETTE.basalt, { castShadow: false });
  }

  const puffCount = 16;
  const puffs = new THREE.InstancedMesh(ico(1), makeMaterial(PALETTE.smoke), puffCount);
  puffs.frustumCulled = false;
  group.add(puffs);
  const puffMatrix = new THREE.Matrix4();
  const puffPosition = new THREE.Vector3();
  const puffScale = new THREE.Vector3();
  const puffRotation = new THREE.Quaternion();

  // Lava is lovely to look at, less lovely to stand in: keep walkers on the crater wall.
  addCollider(site.x, site.z, lavaRadius - 1);
  reserve(site, VOLCANO.rimRadius + 6);

  return {
    object: group,
    update: (time) => {
      lavaMaterial.color.copy(lavaColor).multiplyScalar(0.9 + 0.1 * Math.sin(time * 1.5));
      for (let i = 0; i < puffCount; i++) {
        const progress = (time * 0.035 + i / puffCount) % 1;
        const size = (3 + progress * 18) * smoothstep(1, 0.8, progress) * smoothstep(0, 0.08, progress);
        puffPosition.set(progress * 30 + Math.sin(i * 1.7) * 4, 4 + progress * 95, Math.cos(i * 2.3) * 4);
        puffRotation.setFromAxisAngle(THREE.Object3D.DefaultUp, i + progress);
        puffMatrix.compose(puffPosition, puffRotation, puffScale.set(size, size * 0.8, size));
        puffs.setMatrixAt(i, puffMatrix);
      }
      puffs.instanceMatrix.needsUpdate = true;
    },
  };
}

function buildStiltHouse(site) {
  const rotationY = facingCenter(site);
  const deckHeight = 2.0;
  const group = landmarkGroup(site, WORLD.waterLevel, rotationY);
  addPart(group, box(8.5, 0.35, 8.5, { y: deckHeight }), PALETTE.timber);
  for (const sx of [-1, 0, 1]) {
    for (const sz of [-1, 0, 1]) {
      addPart(group, cylinder(0.16, 0.2, 4.5, 5, { x: sx * 3.8, y: -0.25, z: sz * 3.8 }), PALETTE.timberDark);
    }
  }
  addPart(group, box(5.6, 3.2, 5.0, { y: deckHeight + 1.75 }), PALETTE.timberDark);
  addPart(group, cone(5.2, 2.8, 4, { y: deckHeight + 4.75, ry: Math.PI / 4 }), PALETTE.thatch);
  addPart(group, box(1.2, 2.2, 0.2, { y: deckHeight + 1.3, z: 2.55 }), PALETTE.timber);
  addPart(group, box(1.0, 0.8, 0.2, { x: 1.6, y: deckHeight + 2.1, z: 2.55 }), PALETTE.lampGlow, glowing(PALETTE.lampGlow));
  addPart(group, box(0.2, 0.8, 1.0, { x: 2.85, y: deckHeight + 2.1 }), PALETTE.lampGlow, glowing(PALETTE.lampGlow));
  addPart(group, cylinder(0.07, 0.07, 2.4, 4, { x: 3.6, y: deckHeight + 1.4, z: 3.6 }), PALETTE.timberDark);
  addPart(group, box(0.4, 0.5, 0.4, { x: 3.6, y: deckHeight + 2.5, z: 3.6 }), PALETTE.lampGlow, { castShadow: false, ...glowing(PALETTE.lampGlow, 0.15) });

  const walkStart = 4.6;
  const walkEnd = 36;
  const plankHeight = (localZ) => mix(deckHeight, 0.9, (localZ - walkStart) / (walkEnd - walkStart));
  const planks = [];
  const posts = [];
  for (let localZ = walkStart; localZ <= walkEnd; localZ += 1.1) {
    planks.push(box(2.4, 0.14, 0.95, { y: plankHeight(localZ), z: localZ, ry: Math.sin(localZ * 3.1) * 0.04 }));
  }
  for (let localZ = walkStart + 2; localZ <= walkEnd; localZ += 4.4) {
    for (const side of [-1, 1]) {
      posts.push(cylinder(0.1, 0.12, plankHeight(localZ) + 2, 5, { x: side * 1.15, y: plankHeight(localZ) / 2 - 0.9, z: localZ }));
    }
    reserve(toWorld(site, rotationY, 0, localZ), 3);
  }
  addPart(group, mergeGeometries(planks), PALETTE.timber);
  addPart(group, mergeGeometries(posts), PALETTE.timberDark);

  PLATFORMS.push({
    heightAt(x, z) {
      const local = toLocal(site, rotationY, x, z);
      if (Math.abs(local.x) < 4.25 && Math.abs(local.z) < 4.25) return WORLD.waterLevel + deckHeight + 0.18;
      if (Math.abs(local.x) < 1.3 && local.z >= 4.25 && local.z <= walkEnd + 0.5) {
        return WORLD.waterLevel + plankHeight(clamp(local.z, walkStart, walkEnd)) + 0.07;
      }
      return -Infinity;
    },
  });
  addCollider(site.x, site.z, 3.0);
  reserve(site, 12);
  return { object: group };
}

function buildWreck(site, y) {
  const rotationY = Math.atan2(Math.cos(site.bearing), Math.sin(site.bearing)) + 0.3;
  const group = landmarkGroup(site, y, rotationY);
  const hull = new THREE.Group();
  hull.position.y = 0.6;
  hull.rotation.z = 0.38;
  group.add(hull);
  addPart(hull, shaped(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), { sx: 3.4, sy: 2.6, sz: 10 }),
    PALETTE.hull, { doubleSided: true });
  addPart(hull, box(5.0, 0.18, 9, { y: -0.2, z: -2.5 }), PALETTE.hullDark);
  for (let k = 0; k < 4; k++) {
    addPart(hull, box(0.25, 2.2, 0.6, { x: -1.6 + k * 1.0, y: 0.4, z: 7.6 + (k % 2) * 0.8, rx: 0.3 + k * 0.1, rz: (k - 1.5) * 0.2 }), PALETTE.hullDark);
  }
  addPart(group, cylinder(0.25, 0.32, 10, 6, { x: 2.5, y: 3.0, z: -1, rz: -1.0 }), PALETTE.timberDark);
  const random = mulberry32(SEED + 34);
  for (let k = 0; k < 3; k++) {
    const crate = groundedOffset(group, site, rotationY, -6 - k * 1.8, -4 + k * 3.5);
    addPart(crate.group, box(1.2, 1.2, 1.2, { y: 0.4, ry: random() * 2, rx: (random() - 0.5) * 0.3 }), PALETTE.timber);
  }
  for (const localZ of [-6, 0, 6]) {
    const point = toWorld(site, rotationY, 0, localZ);
    addCollider(point.x, point.z, 3.2);
  }
  reserve(site, 14);
  return { object: group };
}

const LANDMARK_DEFS = [
  { id: 'castle', name: 'Thornwall Castle', site: 'castle', discoverRadius: 95, build: buildCastle,
    blurb: 'Towers, battlements and dozens of rooms, from the dungeon to the keep roof.' },
  { id: 'stones', name: 'The Old Stones', site: 'stones', discoverRadius: 32, build: buildStoneCircle,
    blurb: 'Twelve stones on the meadow’s highest hill. One has given up.' },
  { id: 'elderOak', name: 'The Elder Oak', site: 'elderOak', discoverRadius: 40, build: buildElderOak,
    blurb: 'The oldest tree on the island, with a swing on its lowest limb.' },
  { id: 'observatory', name: 'Summit Observatory', site: 'observatory', discoverRadius: 40, build: buildObservatory,
    blurb: 'A copper dome on the highest peak. The telescope points north.' },
  { id: 'windmill', name: 'Emberleaf Mill', site: 'windmill', discoverRadius: 35, build: buildWindmill,
    blurb: 'Grinding nothing in particular, forever.' },
  { id: 'pagoda', name: 'Blossom Pagoda', site: 'pagoda', discoverRadius: 45, build: buildPagoda,
    blurb: 'Five tiers and a red gate, facing the middle of the island.' },
  { id: 'lighthouse', name: 'Coral Strand Lighthouse', site: 'lighthouse', discoverRadius: 40, build: buildLighthouse,
    blurb: 'Its beam sweeps the shallows after sunset.' },
  { id: 'pyramid', name: 'The Sunscald Pyramid', site: 'pyramid', discoverRadius: 75, build: buildPyramid,
    blurb: 'Climbable, if you have the legs for it. The capstone glows at night.' },
  { id: 'crater', name: 'Mount Cinder', site: 'crater', discoverRadius: 70, build: buildCrater,
    blurb: 'Walk the rim and look down into the lava lake.' },
  { id: 'stiltHouse', name: 'Mirefen Stilt House', site: 'stiltHouse', discoverRadius: 40, build: buildStiltHouse,
    blurb: 'Someone lives here. The lamp is always lit.' },
  { id: 'coves', name: 'Sunscald Coves', site: 'coves', discoverRadius: 80, build: buildCoves,
    blurb: 'Four sandy bays under sandstone cliffs, joined by sea caves.' },
  { id: 'glowtide', name: 'The Glowtide Grotto', site: 'glowtide', discoverRadius: 13, discoverBelow: 10, build: hiddenLandmark,
    blurb: 'A tide pool that glows blue, deep under the cliffs.' },
  { id: 'smugglers', name: 'Smugglers’ Hollow', site: 'smugglers', discoverRadius: 12, discoverBelow: 10, build: hiddenLandmark,
    blurb: 'Someone has been storing things here. Someone is not coming back for them.' },
  { id: 'skylight', name: 'The Skylight Cavern', site: 'skylight', discoverRadius: 16, discoverBelow: 10, build: hiddenLandmark,
    blurb: 'A cave with a hole in its roof and ferns growing in the sunbeam.' },
  { id: 'crystal', name: 'The Crystal Cave', site: 'crystal', discoverRadius: 11, discoverBelow: 10, build: hiddenLandmark,
    blurb: 'The deepest chamber. The walls are growing.' },
  { id: 'hollowDeep', name: 'The Hollow Deep', site: 'hollowDeep', discoverRadius: 32, build: buildHollowDeep,
    blurb: 'A sinkhole a hundred meters deep. The walls glitter more the further down you go.' },
  { id: 'glowworms', name: 'The Glowworm Gallery', site: 'glowworms', discoverRadius: 12, discoverBelow: () => DEEP.surface - 15, build: hiddenLandmark,
    blurb: 'A side cave whose ceiling is a field of tiny green stars.' },
  { id: 'mushrooms', name: 'The Mushroom Grotto', site: 'mushrooms', discoverRadius: 13, discoverBelow: () => DEEP.surface - 35, build: hiddenLandmark,
    blurb: 'Mushrooms the size of trees, glowing pink and blue.' },
  { id: 'shrine', name: 'The Drowned Shrine', site: 'shrine', discoverRadius: 8, discoverBelow: () => DEEP.surface - 90, build: hiddenLandmark,
    blurb: 'An island at the bottom of the world, and the stone that lights it.' },
  { id: 'cloudMeadow', name: 'The Cloud Meadow', site: 'cloudMeadow', discoverRadius: 35, discoverAbove: () => CLOUD_MEADOW.height - 6,
    isRevealed: () => RAINBOW.open, build: buildRainbowBridge,
    blurb: 'At the top of the rainbow bridge: warm sun, soft beds, and every toy a dog could want.' },
  { id: 'falls', name: 'The Blossom Falls', site: 'falls', discoverRadius: 40, build: buildBlossomFalls,
    blurb: 'A waterfall pouring off a mossy bluff into a pool, its stream winding down past the pagoda.' },
  { id: 'grotto', name: 'The Hidden Grotto', site: 'grotto', discoverRadius: 7, discoverBelow: () => FALLS.base + 5, build: hiddenLandmark,
    blurb: 'Behind the falling water, a cherry tree blooms in a single beam of light.' },
  { id: 'lodge', name: 'Ashcrest Lodge', site: 'lodge', discoverRadius: 45, build: buildLodge,
    blurb: 'A log mansion on the cliffs, with a great hall of glass and stone looking out to sea.' },
  { id: 'wineCellar', name: 'The Wine Cellar', site: 'lodgeCellar', discoverRadius: 5, discoverBelow: () => lodgeY('lower') + 2, build: hiddenLandmark,
    blurb: 'Down past the cinema, behind a heavy door: rack after rack of very old bottles.' },
  { id: 'station', name: 'Tidewater Station', site: 'stationHut', discoverRadius: 10, build: buildStation,
    blurb: 'A hut on the beach, a glass tunnel, and a research station twenty meters down.' },
  { id: 'observationDome', name: 'The Observation Dome', site: 'station-observation', discoverRadius: 9, discoverBelow: -10, build: hiddenLandmark,
    blurb: 'A glass dome looking out over the reef. Bring a sandwich.' },
  { id: 'moonPool', name: 'The Moon Pool', site: 'station-moonpool', discoverRadius: 6, discoverBelow: -10, build: hiddenLandmark,
    blurb: 'An open hatch in the floor down to the sea, with a little yellow submarine waiting in it.' },
  { id: 'wreck', name: 'Wreck of the Margery', site: 'wreck', discoverRadius: 30, build: buildWreck,
    blurb: 'Beached long ago and still waiting for the tide.' },
];

// Caves are built as one system by buildCoves; each chamber is still its own discovery.
function hiddenLandmark() {
  return { object: new THREE.Group() };
}

function buildLandmarks(scene) {
  const weights = new Float32Array(REGION_COUNT);
  return LANDMARK_DEFS.map((definition) => {
    const site = SITES[definition.site];
    const y = groundHeight(site.x, site.z);
    const built = definition.build(site, y);
    scene.add(built.object);
    return {
      ...definition,
      x: site.x,
      z: site.z,
      y,
      regionIndex: dominantRegion(weightsAt(site.x, site.z, weights)),
      update: built.update || null,
    };
  });
}
