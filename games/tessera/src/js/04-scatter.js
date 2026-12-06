// ===== Scattering flora and stones =====

// Sampling layers: each cell of each layer gets at most one prop.
const SCATTER_LAYERS = { tree: 7, small: 3.4, ground: 2.5 };

const FLOWERS_MEADOW = [PALETTE.flowerRed, PALETTE.flowerYellow, PALETTE.flowerPurple, PALETTE.flowerWhite];
const FLOWERS_BLOSSOM = [PALETTE.flowerPink, PALETTE.flowerWhite, PALETTE.flowerLilac];
const FLOWERS_TROPIC = [PALETTE.flowerHibiscus, PALETTE.flowerOrange, PALETTE.flowerYellow];
const MAPLE_LEAVES = [PALETTE.leafMapleRed, PALETTE.leafMapleOrange, PALETTE.leafMapleGold];
const CHERRY_LEAVES = [PALETTE.leafCherry, PALETTE.leafCherryPale, PALETTE.leafCherryDeep];

const rule = (kind, chance, options = {}) => ({ kind, chance, cluster: 0.6, minHeight: 0.5, maxHeight: 400, maxSteepness: 0.28, ...options });

const SCATTER_RULES = {
  meadow: {
    tree: [
      rule('oak', 0.03, { cluster: 1, tints: [PALETTE.leafOak] }),
      rule('bush', 0.05, { tints: [PALETTE.bush] }),
      rule('rock', 0.012, { scale: [0.5, 1.5], tints: [PALETTE.rock] }),
    ],
    small: [
      rule('flower', 0.2, { cluster: 1, tints: FLOWERS_MEADOW }),
      rule('bush', 0.012, { tints: [PALETTE.bush] }),
    ],
    ground: [rule('grass', 0.55, { tints: [PALETTE.grassMeadow] })],
  },
  forest: {
    tree: [
      rule('oak', 0.32, { tints: [PALETTE.leafOak] }),
      rule('birch', 0.14, { tints: [PALETTE.leafBirch] }),
      rule('pine', 0.06, { tints: [PALETTE.leafPine] }),
      rule('rock', 0.03, { scale: [0.6, 2.0], tints: [PALETTE.rockDark] }),
      rule('bush', 0.06, { tints: [PALETTE.bush] }),
    ],
    small: [
      rule('fern', 0.3, { tints: [PALETTE.fern] }),
      rule('mushroom', 0.04, { cluster: 1, tints: [PALETTE.mushroomCap] }),
      rule('flower', 0.03, { tints: [PALETTE.flowerWhite, PALETTE.flowerPurple] }),
    ],
    ground: [rule('grass', 0.3, { tints: [PALETTE.grassForest] })],
  },
  autumn: {
    tree: [
      rule('maple', 0.45, { tints: MAPLE_LEAVES }),
      rule('birch', 0.1, { tints: [PALETTE.leafMapleGold] }),
      rule('rock', 0.03, { scale: [0.6, 1.8], tints: [PALETTE.rock] }),
    ],
    small: [
      rule('pumpkin', 0.012, { cluster: 1.4 }),
      rule('mushroom', 0.03, { tints: [PALETTE.mushroomCap, PALETTE.autumnLitter] }),
      rule('fern', 0.1, { tints: [PALETTE.fernAutumn] }),
      rule('bush', 0.05, { tints: [PALETTE.leafMapleOrange, PALETTE.leafMapleRed] }),
    ],
    ground: [rule('grass', 0.3, { tints: [PALETTE.grassAutumn] })],
  },
  snow: {
    tree: [
      rule('snowpine', 0.3, { maxHeight: 120, maxSteepness: 0.3, frostAbove: 45 }),
      rule('rock', 0.05, { scale: [0.6, 2.4], maxSteepness: 0.6, tints: [PALETTE.rockSnowy] }),
      rule('crystal', 0.008, { minHeight: 60, maxSteepness: 0.5 }),
    ],
    small: [rule('rock', 0.03, { scale: [0.3, 0.8], maxSteepness: 0.6, tints: [PALETTE.rockSnowy] })],
    ground: [rule('grass', 0.15, { maxHeight: 50, tints: [PALETTE.grassTundra] })],
  },
  blossom: {
    tree: [
      rule('cherry', 0.22, { tints: CHERRY_LEAVES }),
      rule('bush', 0.05, { tints: [PALETTE.bush] }),
      rule('lantern', 0.006, { cluster: 1.5 }),
      rule('rock', 0.01, { tints: [PALETTE.rock] }),
    ],
    small: [
      rule('flower', 0.2, { tints: FLOWERS_BLOSSOM }),
      rule('bush', 0.03, { tints: [PALETTE.leafCherryPale, PALETTE.bush] }),
    ],
    ground: [rule('grass', 0.45, { tints: [PALETTE.grassSpring] })],
  },
  palm: {
    tree: [
      rule('palm', 0.12, { minHeight: 0.8, maxHeight: 9, tints: [PALETTE.palmLeaf] }),
      rule('bush', 0.05, { minHeight: 1.5, tints: [PALETTE.bushTropic] }),
      rule('rock', 0.02, { minHeight: -0.5, tints: [PALETTE.rock] }),
    ],
    small: [
      rule('bush', 0.05, { minHeight: 2, tints: [PALETTE.bushTropic] }),
      rule('flower', 0.04, { minHeight: 2, tints: FLOWERS_TROPIC }),
    ],
    ground: [rule('grass', 0.2, { minHeight: 3, tints: [PALETTE.grassTropic] })],
  },
  desert: {
    tree: [
      rule('cactus', 0.05, { maxHeight: 32, tints: [PALETTE.cactus] }),
      rule('rock', 0.03, { scale: [0.8, 2.6], maxSteepness: 0.6, tints: [PALETTE.mesaLight, PALETTE.sandstoneDark] }),
      rule('shrub', 0.03, { tints: [PALETTE.shrubDry] }),
    ],
    small: [
      rule('shrub', 0.04, { tints: [PALETTE.shrubDry] }),
      rule('rock', 0.03, { scale: [0.3, 0.7], tints: [PALETTE.mesaLight] }),
    ],
    ground: [],
  },
  volcano: {
    tree: [
      rule('spike', 0.05, { maxSteepness: 0.5, tints: [PALETTE.obsidian] }),
      rule('rock', 0.06, { scale: [0.6, 2.2], maxSteepness: 0.6, tints: [PALETTE.basalt, PALETTE.ash] }),
      rule('deadtree', 0.02, { tints: [PALETTE.charredWood] }),
    ],
    small: [
      rule('rock', 0.05, { scale: [0.3, 0.8], maxSteepness: 0.6, tints: [PALETTE.basalt] }),
      rule('spike', 0.02, { scale: [0.3, 0.6], tints: [PALETTE.obsidian] }),
    ],
    ground: [],
  },
  swamp: {
    tree: [
      rule('swamptree', 0.2, { minHeight: -0.3, tints: [PALETTE.leafSwamp] }),
      rule('deadtree', 0.07, { minHeight: -0.5, tints: [PALETTE.deadWood] }),
      rule('rock', 0.01, { tints: [PALETTE.swampMoss] }),
    ],
    small: [
      rule('reeds', 0.25, { minHeight: -0.7, maxHeight: 1.2 }),
      rule('lilypad', 0.3, { minHeight: -1.8, maxHeight: -0.25, floats: true, tints: [PALETTE.lilypad, PALETTE.leafSwamp] }),
      rule('glowcap', 0.05, { minHeight: 0.3, cluster: 1.2 }),
      rule('mushroom', 0.02, { minHeight: 0.3, tints: [PALETTE.autumnLitter] }),
    ],
    ground: [rule('grass', 0.25, { minHeight: 0.2, tints: [PALETTE.grassSwamp] })],
  },
};

const DEFAULT_SCALE = {
  oak: [0.8, 1.3], birch: [0.8, 1.25], pine: [0.8, 1.35], snowpine: [0.75, 1.45], maple: [0.8, 1.3],
  cherry: [0.8, 1.25], palm: [0.85, 1.25], cactus: [0.7, 1.3], deadtree: [0.8, 1.3], swamptree: [0.85, 1.3],
  rock: [0.5, 1.8], bush: [0.7, 1.3], shrub: [0.6, 1.2], flower: [0.8, 1.2], grass: [0.7, 1.4], fern: [0.7, 1.3],
  mushroom: [0.8, 1.4], glowcap: [1.0, 2.0], reeds: [0.8, 1.2], lilypad: [0.6, 1.3], pumpkin: [0.7, 1.4],
  lantern: [1, 1.15], spike: [0.7, 1.8], crystal: [0.8, 1.8],
};

// ----- Colliders: a spatial hash of circles -----

const COLLIDER_CELL = 16;
const colliderGrid = new Map();

function addCollider(x, z, radius) {
  const minX = Math.floor((x - radius) / COLLIDER_CELL);
  const maxX = Math.floor((x + radius) / COLLIDER_CELL);
  const minZ = Math.floor((z - radius) / COLLIDER_CELL);
  const maxZ = Math.floor((z + radius) / COLLIDER_CELL);
  const collider = { x, z, radius };
  for (let cx = minX; cx <= maxX; cx++) {
    for (let cz = minZ; cz <= maxZ; cz++) {
      const key = cx * 100000 + cz;
      if (!colliderGrid.has(key)) colliderGrid.set(key, []);
      colliderGrid.get(key).push(collider);
    }
  }
}

function collidersNear(x, z) {
  return colliderGrid.get(Math.floor(x / COLLIDER_CELL) * 100000 + Math.floor(z / COLLIDER_CELL)) || [];
}

// Landmarks reserve their footprint so trees don't grow through them.
const SCATTER_EXCLUSIONS = [];

function isExcluded(x, z) {
  for (const zone of SCATTER_EXCLUSIONS) {
    if ((x - zone.x) ** 2 + (z - zone.z) ** 2 < zone.radius * zone.radius) return true;
  }
  return false;
}

// ----- Placement -----

function pickRegion(weights, roll) {
  for (let i = 0; i < REGION_COUNT; i++) {
    roll -= weights[i];
    if (roll <= 0) return i;
  }
  return REGION_COUNT - 1;
}

function kindNoiseOffset(kind) {
  let hash = 0;
  for (let i = 0; i < kind.length; i++) hash = (hash * 31 + kind.charCodeAt(i)) % 997;
  return hash * 1.37;
}

function scatterProps() {
  const random = mulberry32(SEED + 21);
  const placements = [];
  const weights = new Float32Array(REGION_COUNT);
  const surface = { height: 0, normalY: 1 };
  const noiseOffsets = {};
  const islandLimit = 760;

  for (const [layer, cellSize] of Object.entries(SCATTER_LAYERS)) {
    const cells = Math.ceil(WORLD.size / cellSize);
    for (let gz = 0; gz < cells; gz++) {
      for (let gx = 0; gx < cells; gx++) {
        const x = -HALF + (gx + random()) * cellSize;
        const z = -HALF + (gz + random()) * cellSize;
        const pickRoll = random();
        const chanceRoll = random();
        if (x * x + z * z > islandLimit * islandLimit) continue;

        weightsAt(x, z, weights);
        const region = REGIONS[pickRegion(weights, pickRoll)];
        const rules = SCATTER_RULES[region.id][layer];
        if (!rules || rules.length === 0) continue;

        let roll = chanceRoll;
        let chosen = null;
        for (const candidate of rules) {
          noiseOffsets[candidate.kind] ??= kindNoiseOffset(candidate.kind);
          const clusterNoise = noiseScatter(x * 0.018 + noiseOffsets[candidate.kind], z * 0.018);
          const chance = candidate.chance * clamp(1 + candidate.cluster * clusterNoise * 1.8, 0, 3);
          if (roll < chance) {
            chosen = candidate;
            break;
          }
          roll -= chance;
        }
        if (!chosen) continue;

        sampleSurface(x, z, surface);
        if (surface.height < chosen.minHeight || surface.height > chosen.maxHeight) continue;
        if (1 - surface.normalY > chosen.maxSteepness) continue;
        if (isExcluded(x, z)) continue;

        const [minScale, maxScale] = chosen.scale || DEFAULT_SCALE[chosen.kind];
        const scale = mix(minScale, maxScale, random());
        let tint = null;
        if (chosen.tints) {
          tint = new THREE.Color(chosen.tints[Math.floor(random() * chosen.tints.length)]);
          tint.multiplyScalar(0.88 + random() * 0.24);
        } else if (chosen.frostAbove !== undefined) {
          // Pines frost over the higher they grow.
          const frost = smoothstep(chosen.frostAbove - 20, chosen.frostAbove + 40, surface.height) * 0.7;
          tint = new THREE.Color(PALETTE.leafPine).lerp(new THREE.Color(PALETTE.snowShade), frost);
          tint.multiplyScalar(0.9 + random() * 0.2);
        }

        const isRock = chosen.kind === 'rock';
        const lean = chosen.kind === 'palm' ? 0.12 : 0.05;
        placements.push({
          kind: chosen.kind,
          x,
          z,
          y: chosen.floats ? WORLD.waterLevel + 0.12 : surface.height - (isRock ? scale * 0.25 : 0.12),
          rotationY: random() * Math.PI * 2,
          tiltX: (random() - 0.5) * lean * 2,
          tiltZ: (random() - 0.5) * lean * 2,
          scaleX: scale,
          scaleY: isRock ? scale * mix(0.55, 1, random()) : scale,
          scaleZ: isRock ? scale * mix(0.8, 1.2, random()) : scale,
          tint,
        });
      }
    }
  }
  return placements;
}

// ----- Chunked instancing -----

const CHUNK_COUNT = Math.ceil(WORLD.size / WORLD.chunkSize);
const NEAR_VIEW_DISTANCE = 260;
// Beyond the fog's far edge everything is fog-colored anyway, so whole chunks can be skipped.
const FOG_VIEW_MARGIN = WORLD.chunkSize * 0.75;
// Instance geometry is shared across chunks, so its bounding sphere must cover a whole chunk.
const CHUNK_BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 110, 0), WORLD.chunkSize * 0.72 + 160);

function buildPropChunks(scene, placements, kinds) {
  const chunks = [];
  const chunkIndex = (x, z) => {
    const cx = clamp(Math.floor((x + HALF) / WORLD.chunkSize), 0, CHUNK_COUNT - 1);
    const cz = clamp(Math.floor((z + HALF) / WORLD.chunkSize), 0, CHUNK_COUNT - 1);
    return cz * CHUNK_COUNT + cx;
  };

  for (const kind of Object.values(kinds)) {
    for (const part of kind.parts) part.geometry.boundingSphere = CHUNK_BOUNDS;
  }

  const buckets = new Map();
  for (const placement of placements) {
    const index = chunkIndex(placement.x, placement.z);
    if (!buckets.has(index)) buckets.set(index, new Map());
    const byKind = buckets.get(index);
    if (!byKind.has(placement.kind)) byKind.set(placement.kind, []);
    byKind.get(placement.kind).push(placement);

    const kind = kinds[placement.kind];
    let colliderRadius = kind.collider * placement.scaleX;
    if (placement.kind === 'rock' && placement.scaleX > 1.1) colliderRadius = placement.scaleX * 0.85;
    if (colliderRadius > 0) addCollider(placement.x, placement.z, colliderRadius);
  }

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  let instanceTotal = 0;
  let meshTotal = 0;

  for (const [index, byKind] of buckets) {
    const cx = index % CHUNK_COUNT;
    const cz = Math.floor(index / CHUNK_COUNT);
    const center = { x: -HALF + (cx + 0.5) * WORLD.chunkSize, z: -HALF + (cz + 0.5) * WORLD.chunkSize };
    const groups = { far: new THREE.Group(), near: new THREE.Group() };
    for (const group of Object.values(groups)) {
      group.position.set(center.x, 0, center.z);
      scene.add(group);
    }

    for (const [kindName, list] of byKind) {
      const kind = kinds[kindName];
      for (const part of kind.parts) {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, list.length);
        list.forEach((placement, i) => {
          euler.set(placement.tiltX, placement.rotationY, placement.tiltZ);
          matrix.compose(
            position.set(placement.x - center.x, placement.y, placement.z - center.z),
            quaternion.setFromEuler(euler),
            scale.set(placement.scaleX, placement.scaleY, placement.scaleZ),
          );
          mesh.setMatrixAt(i, matrix);
          if (part.tinted) mesh.setColorAt(i, placement.tint || WHITE);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.castShadow = kind.shadow;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        groups[kind.view].add(mesh);
        meshTotal++;
      }
      instanceTotal += list.length;
    }
    chunks.push({ center, groups });
  }
  return { chunks, instanceTotal, meshTotal };
}

function updateChunkVisibility(chunks, cameraPosition, fogFar) {
  for (const chunk of chunks) {
    const distance = Math.hypot(chunk.center.x - cameraPosition.x, chunk.center.z - cameraPosition.z);
    chunk.groups.far.visible = distance < fogFar + FOG_VIEW_MARGIN;
    chunk.groups.near.visible = distance < NEAR_VIEW_DISTANCE;
  }
}
