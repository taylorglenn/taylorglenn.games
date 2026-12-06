// ===== Terrain =====

const REGION_COUNT = REGIONS.length;
const BLEND_SOFTNESS = 17;
const COLOR = Object.fromEntries(Object.entries(PALETTE).map(([name, hex]) => [name, rgb(hex)]));

const SITES = {
  stones: { x: -95, z: -78 },
  pond: { x: 78, z: 58 },
  elderOak: { x: REGIONS[REGION_INDEX.forest].x * 0.9, z: REGIONS[REGION_INDEX.forest].z * 0.9 },
  windmill: { x: REGIONS[REGION_INDEX.autumn].x * 0.9, z: REGIONS[REGION_INDEX.autumn].z * 0.9 },
  pagoda: { x: REGIONS[REGION_INDEX.blossom].x - 10, z: REGIONS[REGION_INDEX.blossom].z + 8 },
  pyramid: { x: REGIONS[REGION_INDEX.desert].x, z: REGIONS[REGION_INDEX.desert].z - 15 },
  crater: { x: REGIONS[REGION_INDEX.volcano].x, z: REGIONS[REGION_INDEX.volcano].z },
  stiltHouse: { x: REGIONS[REGION_INDEX.swamp].x + 25, z: REGIONS[REGION_INDEX.swamp].z + 30 },
  snowPeak: { x: REGIONS[REGION_INDEX.snow].x, z: REGIONS[REGION_INDEX.snow].z },
};

const VOLCANO = { coneHeight: 150, coneRadius: 270, rimRadius: 44, craterDepth: 24, innerSlope: 2.2 };

function volcanoBase(x, z) {
  return 12 + fbm(noiseTerrain, x * 0.01 + 5, z * 0.01 + 5, 4) * 7;
}

function volcanoCone(distance) {
  return VOLCANO.coneHeight * Math.pow(Math.max(0, 1 - distance / VOLCANO.coneRadius), 1.6);
}

function lavaChannel(x, z) {
  const crest = 1 - Math.abs(noiseDetail(x * 0.016 + 17, z * 0.016 - 31));
  return smoothstep(0.9, 0.975, crest);
}

function terrace(height, step) {
  const level = height / step;
  const floor = Math.floor(level);
  return (floor + smoothstep(0.4, 0.62, level - floor)) * step;
}

const REGION_HEIGHT = {
  meadow(x, z) {
    let h = 7 + fbm(noiseTerrain, x * 0.006, z * 0.006, 4) * 10 + noiseDetail(x * 0.03, z * 0.03) * 0.8;
    h += 13 * gaussian(x, z, SITES.stones, 55);
    return mix(h, -3.5, smoothstep(52, 22, distance2D(x, z, SITES.pond)));
  },
  forest(x, z) {
    return 10 + fbm(noiseTerrain, x * 0.005 + 40, z * 0.005, 5) * 18 + noiseDetail(x * 0.04, z * 0.04) * 1.0;
  },
  autumn(x, z) {
    return 14 + fbm(noiseTerrain, x * 0.007 - 80, z * 0.007 + 25, 5) * 24;
  },
  snow(x, z) {
    // Peaks build toward the heart of the range so the meadow side gets foothills rather than a wall.
    const rise = smoothstep(240, 50, distance2D(x, z, SITES.snowPeak));
    const peak = 75 * gaussian(x, z, SITES.snowPeak, 90);
    return mix(8, 26, rise) + ridged(noiseTerrain, x * 0.004 + 11, z * 0.004 - 7, 4) * mix(8, 105, Math.pow(rise, 1.5)) + peak
      + noiseDetail(x * 0.05, z * 0.05) * 1.5;
  },
  blossom(x, z) {
    return terrace(16 + fbm(noiseTerrain, x * 0.006 - 30, z * 0.006 + 12, 4) * 26, 5.5);
  },
  palm(x, z) {
    return 2.4 + fbm(noiseTerrain, x * 0.008 + 90, z * 0.008 - 50, 4) * 4.5 + noiseDetail(x * 0.05, z * 0.05) * 0.4;
  },
  desert(x, z) {
    const warp = fbm(noiseWarp, x * 0.004, z * 0.004, 2) * 2.5;
    const dune = Math.pow(1 - Math.abs(Math.sin((x * 0.6 + z * 0.8) * 0.045 + warp)), 1.5) * 7;
    const mesa = fbm(noiseTerrain, x * 0.009 + 300, z * 0.009 - 200, 3);
    return 9 + dune + fbm(noiseTerrain, x * 0.004 - 70, z * 0.004 + 33, 3) * 7 + 28 * smoothstep(0.22, 0.3, mesa);
  },
  volcano(x, z) {
    const distance = distance2D(x, z, SITES.crater);
    const base = volcanoBase(x, z);
    let h;
    if (distance < VOLCANO.rimRadius) {
      const rimHeight = base + volcanoCone(VOLCANO.rimRadius);
      const floor = rimHeight - VOLCANO.craterDepth;
      h = Math.max(floor, rimHeight - (VOLCANO.rimRadius - distance) * VOLCANO.innerSlope);
    } else {
      const flutes = fbm(noiseDetail, x * 0.03, z * 0.03, 2) * 3 * smoothstep(VOLCANO.rimRadius, VOLCANO.rimRadius + 30, distance);
      h = base + volcanoCone(distance) + flutes;
    }
    return h - lavaChannel(x, z) * 2.2;
  },
  swamp(x, z) {
    const h = 0.35 + fbm(noiseTerrain, x * 0.012 - 140, z * 0.012 + 60, 4) * 2.6
      + fbm(noiseTerrain, x * 0.003, z * 0.003, 2) * 1.2;
    return mix(h, -1.4, smoothstep(34, 14, distance2D(x, z, SITES.stiltHouse)));
  },
};

const heightByRegion = REGIONS.map((region) => REGION_HEIGHT[region.id]);
const regionDistanceScratch = new Float32Array(REGION_COUNT);

function regionWeights(x, z, out) {
  const warpX = x + noiseWarp(x * 0.0032, z * 0.0032) * 80 + noiseWarp(x * 0.013 + 9, z * 0.013) * 18;
  const warpZ = z + noiseWarp(x * 0.0032 + 71.3, z * 0.0032 - 19.7) * 80 + noiseWarp(x * 0.013, z * 0.013 - 9) * 18;
  let nearest = Infinity;
  for (let i = 0; i < REGION_COUNT; i++) {
    const region = REGIONS[i];
    const distance = Math.hypot(warpX - region.x, warpZ - region.z) - region.bias;
    regionDistanceScratch[i] = distance;
    if (distance < nearest) nearest = distance;
  }
  let total = 0;
  for (let i = 0; i < REGION_COUNT; i++) {
    const excess = regionDistanceScratch[i] - nearest;
    const weight = excess > 100 ? 0 : Math.exp(-excess / BLEND_SOFTNESS);
    out[i] = weight;
    total += weight;
  }
  for (let i = 0; i < REGION_COUNT; i++) out[i] /= total;
  return out;
}

function coastRadius(x, z) {
  const angle = Math.atan2(x, -z);
  const cx = Math.cos(angle);
  const cz = Math.sin(angle);
  return 640 + noiseWarp(cx * 1.4 + 5.1, cz * 1.4 - 3.3) * 70 + noiseWarp(cx * 4.2 - 8, cz * 4.2 + 2) * 24;
}

function shapedHeight(x, z, weights) {
  let land = 0;
  let weightSum = 0;
  for (let i = 0; i < REGION_COUNT; i++) {
    if (weights[i] > 0.003) {
      land += weights[i] * heightByRegion[i](x, z);
      weightSum += weights[i];
    }
  }
  land /= weightSum;
  const distance = Math.hypot(x, z);
  const coast = coastRadius(x, z);
  const landFactor = smoothstep(coast + 35, coast - 85, distance);
  const seabed = mix(-3, -32, smoothstep(coast - 30, coast + 170, distance)) + noiseDetail(x * 0.02, z * 0.02) * 1.5;
  return mix(seabed, land, landFactor);
}

// Landmarks get a level pad so buildings don't hover over a slope.
const FLAT_SITES = [];
const siteWeightScratch = new Float32Array(REGION_COUNT);

function shapedHeightAt(x, z) {
  return shapedHeight(x, z, regionWeights(x, z, siteWeightScratch));
}

function addFlatSite(point, inner, outer, minimumHeight = -Infinity) {
  const site = { x: point.x, z: point.z, inner, outer, target: Math.max(minimumHeight, shapedHeightAt(point.x, point.z)) };
  FLAT_SITES.push(site);
  return site;
}

function terrainHeightAt(x, z, weights) {
  let h = shapedHeight(x, z, weights);
  for (const site of FLAT_SITES) {
    const distance = distance2D(x, z, site);
    if (distance < site.outer) h = mix(site.target, h, smoothstep(site.inner, site.outer, distance));
  }
  return shapeFalls(x, z, shapeLodgeGround(x, z, shapeStationSeabed(x, z, shapeCoves(x, z, shapeCastleGround(x, z, h)))));
}

function findHighestPoint(center, radius, step) {
  let best = { x: center.x, z: center.z, height: -Infinity };
  for (let dx = -radius; dx <= radius; dx += step) {
    for (let dz = -radius; dz <= radius; dz += step) {
      if (dx * dx + dz * dz > radius * radius) continue;
      const height = shapedHeightAt(center.x + dx, center.z + dz);
      if (height > best.height) best = { x: center.x + dx, z: center.z + dz, height };
    }
  }
  return best;
}

// Walk outward along a compass bearing until we hit the waterline.
function findShore(bearingDegrees, startRadius, belowHeight) {
  const radians = bearingDegrees * Math.PI / 180;
  for (let r = startRadius; r < 800; r += 2) {
    const x = Math.sin(radians) * r;
    const z = -Math.cos(radians) * r;
    if (shapedHeightAt(x, z) < belowHeight) return { x, z, radius: r, bearing: radians };
  }
  return { x: Math.sin(radians) * 600, z: -Math.cos(radians) * 600, radius: 600, bearing: radians };
}

function prepareSites() {
  const peak = findHighestPoint(SITES.snowPeak, 150, 6);
  SITES.observatory = { x: peak.x, z: peak.z };

  const shore = findShore(135, 420, 2.2);
  SITES.lighthouse = { x: Math.sin(shore.bearing) * (shore.radius - 16), z: -Math.cos(shore.bearing) * (shore.radius - 16) };

  const wreckShore = findShore(166, 450, 0.5);
  SITES.wreck = { x: wreckShore.x, z: wreckShore.z, bearing: wreckShore.bearing };

  addFlatSite(SITES.stones, 18, 32);
  addFlatSite(SITES.elderOak, 14, 30);
  addFlatSite(SITES.windmill, 10, 22);
  addFlatSite(SITES.pagoda, 16, 30);
  addFlatSite(SITES.pyramid, 52, 80);
  addFlatSite(SITES.observatory, 9, 18);
  addFlatSite(SITES.lighthouse, 8, 18, 3.5);
  prepareCastleSite();
  prepareCoves();
  prepareDeep();
  prepareStation();
  prepareLodge();
  prepareFalls();
  prepareRainbow();
}

// ----- Height grid: the single source of truth for both rendering and walking -----

const GRID_N = WORLD.segments;
const GRID_VERTS = GRID_N + 1;
const CELL = WORLD.size / GRID_N;
const HALF = WORLD.size / 2;
const heightGrid = new Float32Array(GRID_VERTS * GRID_VERTS);
const weightGrid = new Float32Array(GRID_VERTS * GRID_VERTS * REGION_COUNT);

function computeHeightGrid() {
  const weights = new Float32Array(REGION_COUNT);
  for (let iz = 0; iz < GRID_VERTS; iz++) {
    const z = -HALF + iz * CELL;
    for (let ix = 0; ix < GRID_VERTS; ix++) {
      const x = -HALF + ix * CELL;
      const index = iz * GRID_VERTS + ix;
      regionWeights(x, z, weights);
      heightGrid[index] = terrainHeightAt(x, z, weights);
      weightGrid.set(weights, index * REGION_COUNT);
    }
  }
}

// Matches the mesh triangulation exactly, so feet land on the drawn surface, not an approximation of it.
const surfaceScratch = { height: 0, normalY: 1 };

function sampleSurface(x, z, out = surfaceScratch) {
  const gx = clamp((x + HALF) / CELL, 0, GRID_N - 1e-4);
  const gz = clamp((z + HALF) / CELL, 0, GRID_N - 1e-4);
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const u = gx - ix;
  const v = gz - iz;
  const a = heightGrid[iz * GRID_VERTS + ix];
  const b = heightGrid[(iz + 1) * GRID_VERTS + ix];
  const c = heightGrid[iz * GRID_VERTS + ix + 1];
  const d = heightGrid[(iz + 1) * GRID_VERTS + ix + 1];
  let slopeX;
  let slopeZ;
  if (u + v <= 1) {
    out.height = a + (c - a) * u + (b - a) * v;
    slopeX = (c - a) / CELL;
    slopeZ = (b - a) / CELL;
  } else {
    out.height = d + (b - d) * (1 - u) + (c - d) * (1 - v);
    slopeX = (d - b) / CELL;
    slopeZ = (d - c) / CELL;
  }
  out.normalY = 1 / Math.sqrt(1 + slopeX * slopeX + slopeZ * slopeZ);
  return out;
}

function groundHeight(x, z) {
  return sampleSurface(x, z).height;
}

function weightsAt(x, z, out) {
  const gx = clamp((x + HALF) / CELL, 0, GRID_N - 1e-4);
  const gz = clamp((z + HALF) / CELL, 0, GRID_N - 1e-4);
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const u = gx - ix;
  const v = gz - iz;
  const i00 = (iz * GRID_VERTS + ix) * REGION_COUNT;
  const i10 = i00 + REGION_COUNT;
  const i01 = i00 + GRID_VERTS * REGION_COUNT;
  const i11 = i01 + REGION_COUNT;
  for (let r = 0; r < REGION_COUNT; r++) {
    const top = weightGrid[i00 + r] + (weightGrid[i10 + r] - weightGrid[i00 + r]) * u;
    const bottom = weightGrid[i01 + r] + (weightGrid[i11 + r] - weightGrid[i01 + r]) * u;
    out[r] = top + (bottom - top) * v;
  }
  return out;
}

function dominantRegion(weights) {
  let best = 0;
  for (let i = 1; i < REGION_COUNT; i++) if (weights[i] > weights[best]) best = i;
  return best;
}

// ----- Surface colors -----

const groundScratch = [0, 0, 0];
const rockScratch = [0, 0, 0];
const cliffScratch = [0, 0, 0];
const bedScratch = [0, 0, 0];
const snowRockScratch = [0, 0, 0];

const REGION_GROUND = {
  meadow(x, z, h, out) {
    const n = noiseColor(x * 0.012, z * 0.012) * 0.5 + 0.5;
    return mixRgb(COLOR.meadowGrass, COLOR.meadowGold, smoothstep(0.5, 0.85, n), out);
  },
  forest(x, z, h, out) {
    const n = noiseColor(x * 0.015 + 40, z * 0.015) * 0.5 + 0.5;
    return mixRgb(COLOR.forestFloor, COLOR.forestMoss, smoothstep(0.35, 0.75, n), out);
  },
  autumn(x, z, h, out) {
    const n = noiseColor(x * 0.02 - 70, z * 0.02) * 0.5 + 0.5;
    return mixRgb(COLOR.autumnGrass, COLOR.autumnLitter, smoothstep(0.35, 0.7, n), out);
  },
  snow(x, z, h, out) {
    return mixRgb(COLOR.tundra, COLOR.rockSnowy, smoothstep(55, 120, h) * 0.5, out);
  },
  blossom(x, z, h, out) {
    const n = noiseColor(x * 0.03 + 11, z * 0.03 - 5) * 0.5 + 0.5;
    return mixRgb(COLOR.springGrass, COLOR.petalCarpet, smoothstep(0.62, 0.82, n) * 0.75, out);
  },
  palm(x, z, h, out) {
    const grassLine = 4.5 + noiseColor(x * 0.04, z * 0.04) * 1.5;
    return mixRgb(COLOR.beachSand, COLOR.tropicGrass, smoothstep(grassLine - 1, grassLine + 1, h), out);
  },
  desert(x, z, h, out) {
    const n = noiseColor(x * 0.02 + 90, z * 0.02 - 90) * 0.5 + 0.5;
    mixRgb(COLOR.duneSand, COLOR.duneCrest, smoothstep(0.4, 0.8, n), out);
    return mixRgb(out, COLOR.mesaLight, smoothstep(30, 36, h) * 0.45, out);
  },
  volcano(x, z, h, out) {
    const n = noiseColor(x * 0.025 - 3, z * 0.025 + 8) * 0.5 + 0.5;
    mixRgb(COLOR.ash, COLOR.basalt, smoothstep(0.3, 0.7, n), out);
    return mixRgb(out, COLOR.scorch, lavaChannel(x * 0.97, z * 0.97) * 0.8, out);
  },
  swamp(x, z, h, out) {
    const n = noiseColor(x * 0.03 + 200, z * 0.03) * 0.5 + 0.5;
    mixRgb(COLOR.swampMoss, COLOR.swampDark, smoothstep(0.3, 0.75, n), out);
    return mixRgb(out, COLOR.swampMud, smoothstep(1.2, 0.2, h), out);
  },
};

const REGION_ROCK = {
  meadow: () => COLOR.rock,
  forest: () => COLOR.rockDark,
  autumn: () => COLOR.rock,
  snow: (h) => mixRgb(COLOR.rockSnowy, COLOR.snowShade, smoothstep(70, 150, h) * 0.65, snowRockScratch),
  blossom: () => COLOR.terraceBank,
  palm: () => COLOR.rock,
  desert: (h) => (Math.sin(h * 0.9) > 0 ? COLOR.mesaLight : COLOR.mesaDark),
  volcano: () => COLOR.basalt,
  swamp: () => COLOR.rockDark,
};

const groundByRegion = REGIONS.map((region) => REGION_GROUND[region.id]);
const rockByRegion = REGIONS.map((region) => REGION_ROCK[region.id]);

function surfaceColor(x, z, h, steepness, weights, out) {
  out[0] = out[1] = out[2] = 0;
  rockScratch[0] = rockScratch[1] = rockScratch[2] = 0;
  let weightSum = 0;
  for (let i = 0; i < REGION_COUNT; i++) {
    const weight = weights[i];
    if (weight < 0.003) continue;
    groundByRegion[i](x, z, h, groundScratch);
    const rock = rockByRegion[i](h);
    for (let c = 0; c < 3; c++) {
      out[c] += groundScratch[c] * weight;
      rockScratch[c] += rock[c] * weight;
    }
    weightSum += weight;
  }
  for (let c = 0; c < 3; c++) {
    out[c] /= weightSum;
    rockScratch[c] /= weightSum;
  }

  const rockiness = smoothstep(0.2, 0.42, steepness + noiseColor(x * 0.05, z * 0.05) * 0.04);
  mixRgb(out, rockScratch, rockiness, out);
  const fallsCliff = fallsCliffTint(x, z, steepness, cliffScratch);
  if (fallsCliff > 0) mixRgb(out, cliffScratch, fallsCliff, out);

  const snowWeight = weights[REGION_INDEX.snow];
  const volcanoWeight = weights[REGION_INDEX.volcano];
  const swampWeight = weights[REGION_INDEX.swamp];
  const snowLine = 58 + noiseColor(x * 0.02, z * 0.02) * 10;
  let snowCover = Math.max(snowWeight * smoothstep(snowLine, snowLine + 10, h), smoothstep(165, 180, h) * (1 - volcanoWeight));
  const holdLimit = mix(0.32, 0.5, smoothstep(90, 150, h));
  snowCover *= 1 - smoothstep(holdLimit, holdLimit + 0.18, steepness);
  if (snowCover > 0) mixRgb(out, steepness > 0.15 ? COLOR.snowShade : COLOR.snow, snowCover, out);

  if (h < 2.6) {
    const sandiness = smoothstep(2.6, 0.9, h) * (1 - swampWeight) * (1 - volcanoWeight * 0.7);
    mixRgb(out, COLOR.beachSand, sandiness, out);
  }
  if (h < -0.1) {
    mixRgb(COLOR.wetSand, COLOR.seabedDeep, smoothstep(-0.1, -14, h), bedScratch);
    mixRgb(out, bedScratch, smoothstep(-0.1, -1.2, h) * (1 - swampWeight * 0.8), out);
  }
  return out;
}

function lavaGlowAt(x, z, h, weights) {
  const volcanoWeight = weights[REGION_INDEX.volcano];
  if (volcanoWeight < 0.5 || h < 0.5) return 0;
  if (distance2D(x, z, SITES.crater) < VOLCANO.rimRadius + 4) return 0;
  return smoothstep(0.55, 0.9, volcanoWeight) * lavaChannel(x, z);
}

// ----- Terrain mesh -----

function addLavaGlow(material, sharedUniforms) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uLavaColor = { value: new THREE.Color(PALETTE.lavaGlow) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;\nvarying float vGlowPhase;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;\nvGlowPhase = position.x * 0.05 + position.z * 0.04;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uLavaColor;\nvarying float vGlow;\nvarying float vGlowPhase;')
      .replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uLavaColor * vGlow * (0.8 + 0.2 * sin(uTime * 1.3 + vGlowPhase));');
  };
}

function buildTerrainMesh(sharedUniforms) {
  const faceCount = GRID_N * GRID_N * 2;
  const positions = new Float32Array(faceCount * 9);
  const normals = new Float32Array(faceCount * 9);
  const colors = new Float32Array(faceCount * 9);
  const glow = new Float32Array(faceCount * 3);
  const random = mulberry32(SEED + 11);
  const faceWeights = new Float32Array(REGION_COUNT);
  const color = [0, 0, 0];
  let face = 0;

  function emitFace(ia, ib, ic) {
    const ax = -HALF + (ia % GRID_VERTS) * CELL, az = -HALF + Math.floor(ia / GRID_VERTS) * CELL, ay = heightGrid[ia];
    const bx = -HALF + (ib % GRID_VERTS) * CELL, bz = -HALF + Math.floor(ib / GRID_VERTS) * CELL, by = heightGrid[ib];
    const cx = -HALF + (ic % GRID_VERTS) * CELL, cz = -HALF + Math.floor(ic / GRID_VERTS) * CELL, cy = heightGrid[ic];
    if (terrainFaceIsCut(ax, az, bx, bz, cx, cz)) return;
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const length = Math.hypot(nx, ny, nz);
    nx /= length; ny /= length; nz /= length;

    for (let r = 0; r < REGION_COUNT; r++) {
      faceWeights[r] = (weightGrid[ia * REGION_COUNT + r] + weightGrid[ib * REGION_COUNT + r] + weightGrid[ic * REGION_COUNT + r]) / 3;
    }
    const mx = (ax + bx + cx) / 3;
    const mz = (az + bz + cz) / 3;
    const my = (ay + by + cy) / 3;
    surfaceColor(mx, mz, my, 1 - ny, faceWeights, color);
    const faceGlow = lavaGlowAt(mx, mz, my, faceWeights);
    if (faceGlow > 0) mixRgb(color, COLOR.lavaGlow, faceGlow * 0.6, color);
    const jitter = 1 + (random() - 0.5) * 0.07;

    const base = face * 9;
    const corners = [ax, ay, az, bx, by, bz, cx, cy, cz];
    for (let k = 0; k < 3; k++) {
      positions[base + k * 3] = corners[k * 3];
      positions[base + k * 3 + 1] = corners[k * 3 + 1];
      positions[base + k * 3 + 2] = corners[k * 3 + 2];
      normals[base + k * 3] = nx;
      normals[base + k * 3 + 1] = ny;
      normals[base + k * 3 + 2] = nz;
      colors[base + k * 3] = color[0] * jitter;
      colors[base + k * 3 + 1] = color[1] * jitter;
      colors[base + k * 3 + 2] = color[2] * jitter;
      glow[face * 3 + k] = faceGlow;
    }
    face++;
  }

  for (let iz = 0; iz < GRID_N; iz++) {
    for (let ix = 0; ix < GRID_N; ix++) {
      const a = iz * GRID_VERTS + ix;
      const b = a + GRID_VERTS;
      const c = a + 1;
      const d = b + 1;
      emitFace(a, b, c);
      emitFace(b, d, c);
    }
  }

  // Faces under building footprints were skipped, so only the filled part of each buffer is used.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, face * 9), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals.subarray(0, face * 9), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors.subarray(0, face * 9), 3));
  geometry.setAttribute('aGlow', new THREE.BufferAttribute(glow.subarray(0, face * 3), 1));
  geometry.computeBoundingSphere();

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  addLavaGlow(material, sharedUniforms);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

// ----- Water -----

const WATER_MAP_HEIGHT_RANGE = 30;
const WATER_MAP_HEIGHT_FLOOR = -20;

function buildWaterMap() {
  const data = new Uint8Array(GRID_VERTS * GRID_VERTS * 4);
  const tint = [0, 0, 0];
  for (let index = 0; index < GRID_VERTS * GRID_VERTS; index++) {
    // Regional tints stay near shore; the open sea (and the map's clamped edges) are always deep blue.
    const floorHeight = heightGrid[index];
    const tropic = weightGrid[index * REGION_COUNT + REGION_INDEX.palm] * smoothstep(-28, -6, floorHeight);
    const murk = weightGrid[index * REGION_COUNT + REGION_INDEX.swamp] * smoothstep(-5, -1, floorHeight);
    mixRgb(COLOR.waterDeep, COLOR.waterTropic, smoothstep(0.1, 0.7, tropic), tint);
    mixRgb(tint, COLOR.waterMurk, smoothstep(0.2, 0.7, murk), tint);
    const height = clamp((heightGrid[index] - WATER_MAP_HEIGHT_FLOOR) / WATER_MAP_HEIGHT_RANGE, 0, 1);
    data[index * 4] = tint[0] * 255;
    data[index * 4 + 1] = tint[1] * 255;
    data[index * 4 + 2] = tint[2] * 255;
    data[index * 4 + 3] = height * 255;
  }
  const texture = new THREE.DataTexture(data, GRID_VERTS, GRID_VERTS, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function buildWater(sharedUniforms) {
  const geometry = new THREE.PlaneGeometry(3400, 3400, 220, 220);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshPhongMaterial({
    specular: new THREE.Color(PALETTE.waterSpecular),
    shininess: 70,
    flatShading: true,
    transparent: true,
  });
  const waterMap = buildWaterMap();
  const mapScale = GRID_N / (GRID_VERTS * WORLD.size);
  const decode = `(${WATER_MAP_HEIGHT_RANGE.toFixed(1)}) + (${WATER_MAP_HEIGHT_FLOOR.toFixed(1)})`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWaterMap = { value: waterMap };
    shader.uniforms.uMapScale = { value: mapScale };
    const declarations = 'uniform float uTime;\nuniform sampler2D uWaterMap;\nuniform float uMapScale;\nvarying vec2 vWorldXZ;\n';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + declarations)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 worldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;
        vWorldXZ = worldXZ;
        float floorHeight = texture2D(uWaterMap, worldXZ * uMapScale + 0.5).a * ${decode};
        float calm = mix(0.25, 1.0, smoothstep(0.0, 5.0, -floorHeight));
        float wave = sin(worldXZ.x * 0.05 + uTime * 0.9) * 0.2
                   + sin(worldXZ.y * 0.07 - uTime * 1.1) * 0.15
                   + sin((worldXZ.x + worldXZ.y) * 0.13 + uTime * 1.7) * 0.07;
        transformed.y += wave * calm;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + declarations)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 waterSample = texture2D(uWaterMap, vWorldXZ * uMapScale + 0.5);
        float floorHeight = waterSample.a * ${decode};
        if (floorHeight > 1.5) discard;
        float depth = max(0.0, -floorHeight);
        vec3 deepTint = waterSample.rgb;
        vec3 shallowTint = min(deepTint * 1.7 + 0.12, vec3(1.0));
        vec3 waterColor = mix(shallowTint, deepTint, smoothstep(0.0, 9.0, depth));
        // Swamp water is the only tint where green beats blue; it gets no surf.
        float surfAllowed = smoothstep(-0.1, 0.02, deepTint.b - deepTint.g);
        float surfPulse = 0.55 + 0.45 * sin(uTime * 2.2 + vWorldXZ.x * 0.35 + vWorldXZ.y * 0.27);
        float foam = (1.0 - smoothstep(0.0, 0.7, depth)) * surfPulse * surfAllowed;
        diffuseColor.rgb = mix(waterColor, vec3(1.0), foam * 0.75);
        diffuseColor.a = mix(0.5, 0.9, smoothstep(0.0, 6.0, depth)) + foam * 0.2;`);
  };

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = WORLD.waterLevel;
  mesh.renderOrder = 1;
  return mesh;
}
