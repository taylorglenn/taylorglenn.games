// ===== The Blossom Falls =====
// A waterfall spilling off a mossy bluff behind the pagoda, and a stream that winds past it. The secret: a ledge
// behind the falling water leads to a hidden grotto where a cherry tree grows in a beam of light.
// Laid out in falls meters: a runs away from the pagoda and into the bluff, b runs across.

const FALLS = { center: null, base: 0, height: 18, behindPagoda: 70, out: null, across: null };
const FALLS_POOL = { a: -9, radius: 8.5 };
const GROTTO = {
  mouth: 1.2, mouthHalf: 2.1, tunnelEnd: 15, tunnelRadius: 2.4, tunnelHeight: 3.6,
  chamber: { a: 23, radius: 9.5, height: 8 },
  koi: { a: 27, b: -3.5, radius: 2.3 },
  tree: { a: 20.5, b: 2.5 },
};
// From the foot of the pool, past the pagoda, to a lily pond.
const FALLS_STREAM = [[-16, 4], [-26, 9], [-38, 15], [-55, 20], [-75, 23], [-95, 21], [-104, 18]];
const FALLS_PATH = [[-62, 3], [-50, 7.6], [-39.4, 11.3]];
const FALLS_PATH_BEYOND = [[-36.6, 18.7], [-26, 16], [-15, 13.5], [-4, 11]];
const FALLS_BRIDGE = { at: [-38, 15], halfSpan: 4, halfWidth: 1.1, rise: 1.4 };
const FALLS_POND = { at: [-104, 18], radius: 6 };
// The dry strip along the cliff foot that leads behind the water to the grotto mouth.
const FALLS_LEDGE = { minA: -0.9, maxA: GROTTO.mouth + 0.1, minB: -1, maxB: 11, height: 0.45 };

Object.assign(CASTLE_SURFACE_COLORS, {
  fallsRock: PALETTE.fallsRock, fallsRockDark: PALETTE.fallsRockDark, fallsMoss: PALETTE.fallsMoss, streamWater: PALETTE.streamWater,
  grottoBlossom: PALETTE.grottoBlossom, grottoBlossomLight: PALETTE.grottoBlossomLight, koiOrange: PALETTE.koiOrange, koiWhite: PALETTE.koiWhite,
  stepStone: PALETTE.stepStone, lilyPad: PALETTE.lilyPad, bridgeRed: PALETTE.pagodaRed, petalCarpet: PALETTE.petalCarpet,
});
Object.assign(CASTLE_GLOW_COLORS, { sunShaft: PALETTE.sunShaft });

const fallsPoint = (a, b) => ({
  x: FALLS.center.x + FALLS.out.x * a + FALLS.across.x * b,
  z: FALLS.center.z + FALLS.out.z * a + FALLS.across.z * b,
});

function fallsLocal(x, z) {
  const dx = x - FALLS.center.x;
  const dz = z - FALLS.center.z;
  return { a: dx * FALLS.out.x + dz * FALLS.out.z, b: dx * FALLS.across.x + dz * FALLS.across.z };
}

// Turns falls-frame geometry (x across, z into the bluff) to face the right way and moves it into place.
const fallsYaw = () => Math.atan2(FALLS.out.x, FALLS.out.z);
function inFallsFrame(geometry, a, b, y, extraYaw = 0) {
  const { x, z } = fallsPoint(a, b);
  geometry.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, fallsYaw() + extraYaw, 0)),
    new THREE.Vector3(1, 1, 1),
  ));
  return geometry;
}

function distanceToPolyline(a, b, points) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [a0, b0] = points[i];
    const [a1, b1] = points[i + 1];
    best = Math.min(best, segmentDistance(a, b, { x: a0, z: b0 }, { x: a1, z: b1 }).distance);
  }
  return best;
}

// ----- The ground: a garden basin, the bluff behind it, the plunge pool, and the stream bed -----

function shapeFalls(x, z, natural) {
  if (FALLS.center === null) return natural;
  const { a, b } = fallsLocal(x, z);
  if (a < -130 || a > 100 || Math.abs(b) > 80) return natural;
  const base = FALLS.base;
  let height = mix(base, natural, smoothstep(22, 40, Math.hypot(a - FALLS_POOL.a, b)));
  const bluff = smoothstep(2, 6.5, a) * (1 - smoothstep(45, 80, a)) * (1 - smoothstep(28, 52, Math.abs(b)));
  height = Math.max(height, base + FALLS.height * bluff);
  const fromPool = Math.hypot(a - FALLS_POOL.a, b);
  if (fromPool < FALLS_POOL.radius + 2) {
    height = Math.min(height, mix(base - 2.4, base + 0.35, smoothstep(FALLS_POOL.radius - 3, FALLS_POOL.radius + 1.5, fromPool)));
  }
  const fromStream = distanceToPolyline(a, b, FALLS_STREAM);
  if (fromStream < 7) height -= 0.9 * (1 - smoothstep(1.5, 7, fromStream));
  return height;
}

function prepareFalls() {
  const pagoda = SITES.pagoda;
  const length = Math.hypot(pagoda.x, pagoda.z);
  FALLS.out = { x: pagoda.x / length, z: pagoda.z / length };
  FALLS.across = { x: FALLS.out.z, z: -FALLS.out.x };
  const center = { x: pagoda.x + FALLS.out.x * FALLS.behindPagoda, z: pagoda.z + FALLS.out.z * FALLS.behindPagoda };
  FALLS.base = Math.round(shapedHeightAt(center.x, center.z) + 0.5);
  FALLS.center = center;
  SITES.falls = fallsPoint(FALLS_POOL.a, 0);
  SITES.grotto = fallsPoint(GROTTO.chamber.a, 0);
  WATER_BODIES.push({
    level: FALLS.base,
    contains(x, z) {
      const { a, b } = fallsLocal(x, z);
      return a < FALLS_LEDGE.minA && Math.hypot(a - FALLS_POOL.a, b) < FALLS_POOL.radius;
    },
  });
  CAVE_VOLUMES.push({ contains: insideGrotto, constrain: constrainGrotto });
  // The cliff face is cut away round the mouth; a carved rock facade stands in for it.
  addTerrainCutout({
    anyVertex: true,
    contains(x, z) {
      const { a, b } = fallsLocal(x, z);
      return a > -0.5 && a < 10 && Math.abs(b) < 3.4;
    },
  });
}

// ----- The grotto's shape: a tunnel into the bluff opening into a domed chamber -----

const grottoProbe = { clearance: 0, rise: 0, nearX: 0, nearZ: 0, radius: 0, floor: 0 };

function sampleGrotto(x, z, out = grottoProbe) {
  const { a, b } = fallsLocal(x, z);
  out.clearance = -Infinity;
  out.rise = 0;
  out.floor = FALLS.base + 0.6;
  const shapes = [
    { nearA: clamp(a, GROTTO.mouth - 0.6, GROTTO.tunnelEnd), radius: GROTTO.tunnelRadius, height: GROTTO.tunnelHeight },
    { nearA: GROTTO.chamber.a, radius: GROTTO.chamber.radius, height: GROTTO.chamber.height },
  ];
  for (const shape of shapes) {
    const distance = Math.hypot(a - shape.nearA, b);
    const clearance = shape.radius - distance;
    if (clearance > out.clearance) {
      const near = fallsPoint(shape.nearA, 0);
      out.clearance = clearance;
      out.nearX = near.x;
      out.nearZ = near.z;
      out.radius = shape.radius;
    }
    if (clearance > 0) out.rise = Math.max(out.rise, shape.height * Math.sqrt(1 - (distance / shape.radius) ** 2));
  }
  out.floor -= 0.7 * smoothstep(GROTTO.koi.radius, GROTTO.koi.radius - 0.8, Math.hypot(a - GROTTO.koi.a, b - GROTTO.koi.b));
  return out;
}

function insideGrotto(x, y, z, margin) {
  if (FALLS.center === null || fallsLocal(x, z).a < GROTTO.mouth) return false;
  const sample = sampleGrotto(x, z);
  return sample.clearance > margin && y > sample.floor + 0.15 && y < sample.floor + sample.rise - margin;
}

// Inside the hill the grotto walls are the edge of the world; either side of the mouth is solid rock.
function constrainGrotto(position) {
  if (FALLS.center === null) return;
  const { a, b } = fallsLocal(position.x, position.z);
  if (position.y > FALLS.base + 6 || position.y < FALLS.base - 3 || a < 0.5 || a > 35 || Math.abs(b) > 14) return;
  if (a < GROTTO.mouth + 0.4 && Math.abs(b) > GROTTO.mouthHalf) {
    const outside = fallsPoint(0.5, b);
    position.x = outside.x;
    position.z = outside.z;
    return;
  }
  const sample = sampleGrotto(position.x, position.z);
  if (sample.clearance === -Infinity || sample.clearance >= PLAYER.radius) return;
  const dx = position.x - sample.nearX;
  const dz = position.z - sample.nearZ;
  const distance = Math.hypot(dx, dz) || 1;
  const allowed = sample.radius - PLAYER.radius;
  position.x = sample.nearX + (dx / distance) * allowed;
  position.z = sample.nearZ + (dz / distance) * allowed;
}

// ----- Rock -----

// Steep ground round the falls is painted as mossy rock, so the carved rock face reads as part of the bluff.
function fallsCliffTint(x, z, steepness, out) {
  if (FALLS.center === null) return 0;
  const { a, b } = fallsLocal(x, z);
  const nearFalls = (1 - smoothstep(25, 45, Math.abs(b))) * smoothstep(-6, 0, a) * (1 - smoothstep(14, 26, a));
  if (nearFalls <= 0) return 0;
  mixRgb(rgb(PALETTE.fallsRock), rgb(PALETTE.fallsMoss), clamp(noiseColor(x * 0.15, z * 0.15) * 0.6 + 0.5, 0, 1), out);
  return nearFalls * smoothstep(0.12, 0.35, steepness);
}

// Each facet gets its own shade, mossier toward the top and the edges where the rock meets the hillside.
function facetColor(random, mossiness) {
  const roll = random();
  const base = roll < mossiness ? PALETTE.fallsMoss : roll < mossiness + (1 - mossiness) * 0.35 ? PALETTE.fallsRockDark : PALETTE.fallsRock;
  const shade = 0.88 + random() * 0.24;
  return rgb(base).map((channel) => channel * shade);
}

function vertexColoredMesh(group, positions, colors) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}

// A jagged sheet of rock across the cliff face with the mouth left open. Its outline is ragged, narrowing
// unevenly toward the top, so it fades into the painted cliff instead of ending in straight seams.
function buildFacade(group, bins) {
  const random = mulberry32(SEED + 500);
  const step = 1.5;
  const maxHalfWidth = 10;
  const top = FALLS.base + FALLS.height + 1.5;
  const bottom = FALLS.base - 0.5;
  const columns = Math.round((maxHalfWidth * 2) / step);
  const rows = Math.ceil((top - bottom) / step);
  const depth = Array.from({ length: (columns + 1) * (rows + 1) }, () => random() * 0.7);
  const rowHalfWidth = Array.from({ length: rows }, (_, j) => maxHalfWidth - 3.5 * smoothstep(0.55, 1, j / rows) + (random() - 0.5) * 2.4);
  const columnTop = Array.from({ length: columns }, (_, i) => {
    const b = -maxHalfWidth + (i + 0.5) * step;
    return top - 4 * smoothstep(3, maxHalfWidth, Math.abs(b)) + (random() - 0.5) * 1.5;
  });
  const archTop = (b) => FALLS.base + 0.6 + GROTTO.tunnelHeight * Math.sqrt(Math.max(0, 1 - (b / GROTTO.tunnelRadius) ** 2));
  const vertex = (i, j) => {
    const { x, z } = fallsPoint(GROTTO.mouth + depth[j * (columns + 1) + i], -maxHalfWidth + i * step);
    return new THREE.Vector3(x, bottom + j * step, z);
  };
  const facing = new THREE.Vector3(-FALLS.out.x, 0, -FALLS.out.z);
  const positions = [];
  const colors = [];
  const pushTriangle = (p, q, r, toward, color) => {
    const normal = new THREE.Vector3().subVectors(q, p).cross(new THREE.Vector3().subVectors(r, p));
    if (normal.dot(toward) < 0) [q, r] = [r, q];
    positions.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
    for (let k = 0; k < 3; k++) colors.push(...color);
  };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const b = -maxHalfWidth + (i + 0.5) * step;
      const y = bottom + (j + 0.5) * step;
      if (Math.abs(b) > rowHalfWidth[j] || y > columnTop[i]) continue;
      if (Math.abs(b) < GROTTO.mouthHalf + 0.3 && y < archTop(b) + 0.3) continue;
      const mossiness = 0.12 + 0.35 * smoothstep(0.5, 1, j / rows) + 0.3 * smoothstep(rowHalfWidth[j] - 3, rowHalfWidth[j], Math.abs(b));
      const [p, q, r, s] = [vertex(i, j), vertex(i + 1, j), vertex(i + 1, j + 1), vertex(i, j + 1)];
      pushTriangle(p, q, r, facing, facetColor(random, mossiness));
      pushTriangle(p, r, s, facing, facetColor(random, mossiness));
    }
  }
  // A lid over the cut-away clifftop, mostly moss.
  const up = new THREE.Vector3(0, 1, 0);
  for (let a = GROTTO.mouth; a < 14; a += step) {
    for (let b = -9; b < 9; b += step) {
      const corner = (da, db) => {
        const { x, z } = fallsPoint(a + da, b + db);
        return new THREE.Vector3(x, FALLS.base + FALLS.height + random() * 0.4, z);
      };
      const [p, q, r, s] = [corner(0, 0), corner(step, 0), corner(step, step), corner(0, step)];
      pushTriangle(p, q, r, up, facetColor(random, 0.75));
      pushTriangle(p, r, s, up, facetColor(random, 0.75));
    }
  }
  vertexColoredMesh(group, positions, colors);

  // Boulders and moss along the ragged seams, and more moss scattered over the face.
  for (let j = 0; j < rows; j += 2) {
    for (const side of [-1, 1]) {
      const { x, z } = fallsPoint(GROTTO.mouth + 0.4 + random() * 0.6, side * rowHalfWidth[j]);
      const y = bottom + (j + 0.5) * step;
      if (j % 4 === 0) jaggedRock(bins, j % 8 ? 'fallsRock' : 'fallsRockDark', x, y, z, 1.4 + random() * 0.8, 0.8, j + side);
      else bins.add('fallsMoss', ico(0.7 + random() * 0.4, { x, y, z, sy: 0.5 }));
    }
  }
  for (let k = 0; k < 18; k++) {
    const { x, z } = fallsPoint(GROTTO.mouth - 0.2, (random() - 0.5) * 17);
    const y = FALLS.base + 4.5 + random() * (FALLS.height - 4);
    bins.add('fallsMoss', ico(0.5 + random() * 0.5, { x, y, z, sy: 0.45 }));
  }
}

// The clifftop beside the lip: ferns, moss and a pair of cherry trees, so the top edge reads as hillside.
function buildClifftop(bins) {
  const random = mulberry32(SEED + 540);
  for (let k = 0; k < 14; k++) {
    const side = k % 2 ? 1 : -1;
    const { x, z } = fallsPoint(7 + random() * 7, side * (3.5 + random() * 8));
    placeProp(bins, 'ferns', x, groundHeight(x, z), z);
    bins.add('fallsMoss', ico(0.5 + random() * 0.4, { x: x + 0.8, y: groundHeight(x, z) + 0.1, z, sy: 0.4 }));
  }
  for (const [a, b] of [[9, -8], [10.5, 8.5]]) {
    const { x, z } = fallsPoint(a, b);
    const ground = groundHeight(x, z);
    const crown = { x, y: ground + 3.2, z };
    bins.add('woodDark', roundBeam({ x, y: ground - 0.3, z }, crown, 0.28));
    for (let c = 0; c < 6; c++) {
      const angle = (c / 6) * Math.PI * 2;
      bins.add(c % 2 ? 'grottoBlossom' : 'grottoBlossomLight', ico(1.1 + random() * 0.4, {
        x: x + Math.cos(angle) * 1.4, y: crown.y + 0.6 + random() * 0.8, z: z + Math.sin(angle) * 1.4,
      }, 1));
    }
  }
}

// ----- Water -----

function buildWaterfallCurtain(group, bins) {
  const top = FALLS.base + FALLS.height + 0.3;
  const bottom = FALLS.base;
  const texture = waterfallTexture();
  texture.repeat.set(2, (top - bottom) / 10);
  const material = new THREE.MeshBasicMaterial({ color: PALETTE.waterfall, map: texture, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(7, top - bottom), material);
  const spot = fallsPoint(-0.8, 0);
  sheet.position.set(spot.x, (top + bottom) / 2, spot.z);
  sheet.rotation.y = fallsYaw();
  group.add(sheet);
  // The stream on the clifftop that feeds it, and boulders at the lip.
  const lip = fallsPoint(-0.8, 0);
  const upstream = fallsPoint(16, 0);
  bins.add('lakeWater', beam(upstream.x, top - 0.1, upstream.z, lip.x, top, lip.z, 3.4));
  for (const b of [-4.6, 4.6]) {
    const rock = fallsPoint(0, b);
    jaggedRock(bins, 'fallsRockDark', rock.x, top - 0.8, rock.z, 2.2, 0.7, b);
  }

  const pool = fallsPoint(FALLS_POOL.a, 0);
  const surface = new THREE.Mesh(shaped(new THREE.CircleGeometry(FALLS_POOL.radius, 24), { rx: -Math.PI / 2 }), castleMaterial('lakeWater'));
  surface.position.set(pool.x, FALLS.base, pool.z);
  group.add(surface);
  const foam = new THREE.Mesh(
    shaped(new THREE.CircleGeometry(3.4, 16), { rx: -Math.PI / 2 }),
    new THREE.MeshBasicMaterial({ color: PALETTE.waterfall, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  const splash = fallsPoint(-2.2, 0);
  foam.position.set(splash.x, FALLS.base + 0.05, splash.z);
  group.add(foam);

  // Mist drifting up from where the water lands.
  const mistTexture = softDotTexture();
  const mist = Array.from({ length: 9 }, (_, k) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTexture, color: PALETTE.waterfall, transparent: true, opacity: 0, depthWrite: false }));
    group.add(sprite);
    return { sprite, phase: k / 9, b: (k % 3 - 1) * 2.2 };
  });

  return (time, delta) => {
    texture.offset.y += delta * 1.6;
    foam.scale.setScalar(1 + Math.sin(time * 3) * 0.07);
    for (const puff of mist) {
      const t = (time * 0.18 + puff.phase) % 1;
      const spot = fallsPoint(-2.5 - t * 2, puff.b + Math.sin(time + puff.phase * 9) * 0.6);
      puff.sprite.position.set(spot.x, FALLS.base + 0.4 + t * 4, spot.z);
      puff.sprite.scale.setScalar(2.5 + t * 3.5);
      puff.sprite.material.opacity = 0.35 * Math.sin(Math.PI * t);
    }
  };
}

function softDotTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, paletteCss(PALETTE.waterfall));
  gradient.addColorStop(1, paletteCssAlpha(PALETTE.waterfall, 0));
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

const paletteCssAlpha = (color, alpha) => `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`;

// A faint rainbow in the spray, there on sunny days and gone at night.
function buildRainbow(group) {
  const inner = 6;
  const outer = 7.6;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  const bands = [PALETTE.rainbowViolet, PALETTE.rainbowBlue, PALETTE.rainbowGreen, PALETTE.rainbowYellow, PALETTE.rainbowOrange, PALETTE.rainbowRed];
  const width = (outer - inner) / bands.length;
  bands.forEach((color, k) => {
    context.strokeStyle = paletteCss(color);
    context.lineWidth = (width / outer) * 128 + 1;
    context.beginPath();
    context.arc(128, 128, ((inner + width * (k + 0.5)) / outer) * 128, 0, Math.PI * 2);
    context.stroke();
  });
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const arc = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40, 1, 0, Math.PI), material);
  const spot = fallsPoint(-7, 0);
  arc.position.set(spot.x, FALLS.base + 0.5, spot.z);
  arc.rotation.y = fallsYaw();
  group.add(arc);
  return (time, delta, night) => { material.opacity = 0.28 * (1 - night); };
}

// The stream as a ribbon of water following its bed, ending in a lily pond.
function buildStream(bins) {
  const positions = [];
  const halfWidth = 1.8;
  const samples = [];
  for (let i = 0; i < FALLS_STREAM.length - 1; i++) {
    const [a0, b0] = FALLS_STREAM[i];
    const [a1, b1] = FALLS_STREAM[i + 1];
    const steps = Math.ceil(Math.hypot(a1 - a0, b1 - b0) / 1.5);
    for (let k = 0; k < steps; k++) samples.push([mix(a0, a1, k / steps), mix(b0, b1, k / steps)]);
  }
  samples.push(FALLS_STREAM[FALLS_STREAM.length - 1]);
  const edge = samples.map(([a, b], k) => {
    const [na, nb] = samples[Math.min(k + 1, samples.length - 1)];
    const [pa, pb] = samples[Math.max(k - 1, 0)];
    const length = Math.hypot(na - pa, nb - pb) || 1;
    const across = [-(nb - pb) / length, (na - pa) / length];
    const center = fallsPoint(a, b);
    const y = groundHeight(center.x, center.z) + 0.25;
    const left = fallsPoint(a + across[0] * halfWidth, b + across[1] * halfWidth);
    const right = fallsPoint(a - across[0] * halfWidth, b - across[1] * halfWidth);
    return [new THREE.Vector3(left.x, y, left.z), new THREE.Vector3(right.x, y, right.z)];
  });
  for (let k = 0; k < edge.length - 1; k++) {
    const [l0, r0] = edge[k];
    const [l1, r1] = edge[k + 1];
    for (const [p, q, r] of [[l0, r0, r1], [l0, r1, l1]]) {
      const normal = new THREE.Vector3().subVectors(q, p).cross(new THREE.Vector3().subVectors(r, p));
      const [second, third] = normal.y < 0 ? [r, q] : [q, r];
      positions.push(p.x, p.y, p.z, second.x, second.y, second.z, third.x, third.y, third.z);
    }
  }
  const ribbon = new THREE.BufferGeometry();
  ribbon.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ribbon.computeVertexNormals();
  bins.add('streamWater', ribbon);

  const [pondA, pondB] = FALLS_POND.at;
  const pond = fallsPoint(pondA, pondB);
  const pondY = groundHeight(pond.x, pond.z) + 0.2;
  bins.add('streamWater', cylinder(FALLS_POND.radius, FALLS_POND.radius, 0.1, 18, { x: pond.x, y: pondY, z: pond.z }));
  const random = mulberry32(SEED + 510);
  for (let k = 0; k < 9; k++) {
    const angle = random() * Math.PI * 2;
    const distance = 1 + random() * (FALLS_POND.radius - 2);
    const x = pond.x + Math.cos(angle) * distance;
    const z = pond.z + Math.sin(angle) * distance;
    bins.add('lilyPad', cylinder(0.45 + random() * 0.25, 0.45, 0.04, 7, { x, y: pondY + 0.07, z }));
    if (k % 3 === 0) bins.add('grottoBlossom', ico(0.14, { x, y: pondY + 0.18, z }));
  }
}

// A red arched bridge where the garden path crosses the stream.
function buildBridge(bins) {
  const { halfSpan, halfWidth, rise } = FALLS_BRIDGE;
  const [atA, atB] = FALLS_BRIDGE.at;
  const [beforeA, beforeB] = FALLS_STREAM[1];
  const [afterA, afterB] = FALLS_STREAM[3];
  const streamYaw = Math.atan2(afterB - beforeB, afterA - beforeA);
  const center = fallsPoint(atA, atB);
  const baseY = Math.max(...[-halfSpan, halfSpan].map((along) => {
    const end = fallsPoint(atA + Math.cos(streamYaw + Math.PI / 2) * along, atB + Math.sin(streamYaw + Math.PI / 2) * along);
    return groundHeight(end.x, end.z);
  }));
  const archAt = (along) => rise * (1 - (along / halfSpan) ** 2);
  // In the bridge's own frame, x runs across the deck and z along the span; then the whole thing is turned to straddle the stream.
  const yaw = -streamYaw;
  const pieces = [];
  const planks = 14;
  for (let k = 0; k < planks; k++) {
    const along = -halfSpan + ((k + 0.5) / planks) * halfSpan * 2;
    const slope = Math.atan((-2 * rise * along) / (halfSpan * halfSpan));
    pieces.push(['wood', box(halfWidth * 2, 0.12, (halfSpan * 2) / planks + 0.05, { y: archAt(along), z: along, rx: -slope })]);
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k <= 6; k++) {
      const along = -halfSpan + (k / 6) * halfSpan * 2;
      pieces.push(['bridgeRed', box(0.14, 0.95, 0.14, { x: side * halfWidth, y: archAt(along) + 0.45, z: along })]);
      if (k < 6) {
        const next = along + (halfSpan * 2) / 6;
        const middle = (along + next) / 2;
        const slope = Math.atan((archAt(next) - archAt(along)) / (next - along));
        pieces.push(['bridgeRed', box(0.12, 0.12, (halfSpan * 2) / 6 + 0.1, { x: side * halfWidth, y: archAt(middle) + 0.95, z: middle, rx: -slope })]);
      }
    }
  }
  for (const [material, geometry] of pieces) {
    geometry.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(center.x, baseY, center.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, fallsYaw() + yaw, 0)),
      new THREE.Vector3(1, 1, 1),
    ));
    bins.add(material, geometry);
  }
  const spanDirection = { a: Math.cos(streamYaw + Math.PI / 2), b: Math.sin(streamYaw + Math.PI / 2) };
  addRamp({
    minX: center.x - halfSpan - 1, maxX: center.x + halfSpan + 1, minZ: center.z - halfSpan - 1, maxZ: center.z + halfSpan + 1,
    heightAt(x, z) {
      const { a, b } = fallsLocal(x, z);
      const along = (a - atA) * spanDirection.a + (b - atB) * spanDirection.b;
      const lateral = (a - atA) * -spanDirection.b + (b - atB) * spanDirection.a;
      return Math.abs(along) < halfSpan && Math.abs(lateral) < halfWidth ? baseY + archAt(along) + 0.06 : -Infinity;
    },
  });
}

function buildStepStones(bins) {
  const random = mulberry32(SEED + 520);
  for (const path of [FALLS_PATH, FALLS_PATH_BEYOND]) {
    for (let i = 0; i < path.length - 1; i++) {
      const [a0, b0] = path[i];
      const [a1, b1] = path[i + 1];
      const steps = Math.ceil(Math.hypot(a1 - a0, b1 - b0) / 1.8);
      for (let k = 0; k < steps; k++) {
        const spot = fallsPoint(mix(a0, a1, k / steps), mix(b0, b1, k / steps));
        bins.add('stepStone', cylinder(0.55 + random() * 0.2, 0.6, 0.18, 6, { x: spot.x, y: groundHeight(spot.x, spot.z) + 0.04, z: spot.z, ry: random() * 3 }));
      }
    }
  }
  // Flat stones along the cliff foot lead behind the water to the mouth.
  const corners = [[FALLS_LEDGE.minA, FALLS_LEDGE.minB], [FALLS_LEDGE.minA, FALLS_LEDGE.maxB], [FALLS_LEDGE.maxA, FALLS_LEDGE.minB], [FALLS_LEDGE.maxA, FALLS_LEDGE.maxB]].map(([a, b]) => fallsPoint(a, b));
  addRamp({
    minX: Math.min(...corners.map((c) => c.x)), maxX: Math.max(...corners.map((c) => c.x)),
    minZ: Math.min(...corners.map((c) => c.z)), maxZ: Math.max(...corners.map((c) => c.z)),
    heightAt(x, z) {
      const { a, b } = fallsLocal(x, z);
      const onLedge = a > FALLS_LEDGE.minA && a < FALLS_LEDGE.maxA && b > FALLS_LEDGE.minB && b < FALLS_LEDGE.maxB;
      return onLedge ? FALLS.base + FALLS_LEDGE.height : -Infinity;
    },
  });
  for (let b = 10; b >= -1; b -= 1.4) {
    const spot = fallsPoint(0.2, b);
    bins.add('stepStone', cylinder(0.6, 0.65, 0.2, 6, { x: spot.x, y: FALLS.base + 0.4, z: spot.z, ry: b }));
  }
}

// ----- The hidden grotto -----

function stoneLantern(bins, x, y, z) {
  bins.add('fallsRockDark', box(0.7, 0.25, 0.7, { x, y: y + 0.12, z }));
  bins.add('fallsRockDark', cylinder(0.14, 0.18, 0.9, 6, { x, y: y + 0.7, z }));
  bins.add('lampGlow', box(0.42, 0.38, 0.42, { x, y: y + 1.33, z }));
  bins.add('fallsRockDark', cone(0.55, 0.45, 4, { x, y: y + 1.75, z, ry: Math.PI / 4 }));
  bins.add('fallsRockDark', ico(0.1, { x, y: y + 2.05, z }));
  TORCH_SPOTS.push({ x, y: y + 1.4, z, strength: 1.1, color: PALETTE.lampGlow });
}

function buildGrotto(group, bins) {
  const corners = [[GROTTO.mouth - 1, -11], [GROTTO.mouth - 1, 11], [34, -11], [34, 11]].map(([a, b]) => fallsPoint(a, b));
  const bounds = {
    minX: Math.min(...corners.map((c) => c.x)), maxX: Math.max(...corners.map((c) => c.x)),
    minZ: Math.min(...corners.map((c) => c.z)), maxZ: Math.max(...corners.map((c) => c.z)),
  };
  const chamber = fallsPoint(GROTTO.chamber.a, 0);
  buildCaveShell(group, {
    bounds,
    sample: sampleGrotto,
    isOpenAir: (x, z) => fallsLocal(x, z).a < GROTTO.mouth,
    rockShade: (x, z) => clamp(Math.hypot(x - chamber.x, z - chamber.z) / GROTTO.chamber.radius, 0, 1),
    floorNear: PALETTE.fallsMoss,
    floorFar: PALETTE.fallsRockDark,
    ceiling: PALETTE.fallsRock,
  });
  const floor = FALLS.base + 0.6;

  // The cherry tree, growing out of the rock in the light from a crack overhead.
  const tree = fallsPoint(GROTTO.tree.a, GROTTO.tree.b);
  const random = mulberry32(SEED + 530);
  const trunkTop = { x: tree.x + 0.4, y: floor + 2.6, z: tree.z };
  bins.add('woodDark', roundBeam({ x: tree.x, y: floor - 0.2, z: tree.z }, trunkTop, 0.32));
  for (let k = 0; k < 5; k++) {
    const angle = (k / 5) * Math.PI * 2 + 0.4;
    const tip = { x: trunkTop.x + Math.cos(angle) * 2.2, y: trunkTop.y + 1 + random() * 1.2, z: trunkTop.z + Math.sin(angle) * 2.2 };
    bins.add('woodDark', roundBeam(trunkTop, tip, 0.14));
    for (let c = 0; c < 4; c++) {
      bins.add(c % 2 ? 'grottoBlossom' : 'grottoBlossomLight', ico(0.7 + random() * 0.4, {
        x: tip.x + (random() - 0.5) * 1.4, y: tip.y + (random() - 0.2) * 0.9, z: tip.z + (random() - 0.5) * 1.4,
      }, 1));
    }
  }
  for (let k = 0; k < 40; k++) {
    const angle = random() * Math.PI * 2;
    const distance = random() * 3.6;
    bins.add('petalCarpet', box(0.16, 0.02, 0.12, { x: tree.x + Math.cos(angle) * distance, y: floor + 0.02, z: tree.z + Math.sin(angle) * distance, ry: angle }));
  }
  const ceilingY = floor + GROTTO.chamber.height;
  const beamMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.sunShaft, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const sunBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 2.6, ceilingY - floor, 14, 1, true), beamMaterial);
  sunBeam.position.set(tree.x, (ceilingY + floor) / 2, tree.z);
  group.add(sunBeam);
  bins.add('sunShaft', ico(0.5, { x: tree.x, y: ceilingY - 0.2, z: tree.z, sy: 0.4 }));
  TORCH_SPOTS.push({ x: tree.x, y: floor + 3, z: tree.z, strength: 1.4, color: PALETTE.sunShaft });

  // Stone lanterns, ferns, and a little koi pool.
  for (const [a, b] of [[17.5, -2.5], [27, 4.5], [14, 1.6]]) {
    const spot = fallsPoint(a, b);
    stoneLantern(bins, spot.x, floor, spot.z);
  }
  for (let k = 0; k < 8; k++) {
    const angle = (k / 8) * Math.PI * 2 + 0.2;
    const spot = fallsPoint(GROTTO.chamber.a + Math.cos(angle) * 7.6, Math.sin(angle) * 7.6);
    placeProp(bins, 'ferns', spot.x, floor, spot.z);
  }
  const koiCenter = fallsPoint(GROTTO.koi.a, GROTTO.koi.b);
  const water = new THREE.Mesh(shaped(new THREE.CircleGeometry(GROTTO.koi.radius - 0.2, 18), { rx: -Math.PI / 2 }), castleMaterial('lakeWater'));
  water.position.set(koiCenter.x, floor - 0.25, koiCenter.z);
  group.add(water);
  for (let k = 0; k < 9; k++) {
    const angle = (k / 9) * Math.PI * 2;
    jaggedRock(bins, 'fallsRock', koiCenter.x + Math.cos(angle) * GROTTO.koi.radius, floor - 0.1, koiCenter.z + Math.sin(angle) * GROTTO.koi.radius, 0.45, 0.6, k);
  }
  const koi = Array.from({ length: 5 }, (_, k) => {
    const fish = new THREE.Group();
    addPart(fish, box(0.13, 0.07, 0.38), k % 2 ? PALETTE.koiWhite : PALETTE.koiOrange);
    addPart(fish, cone(0.09, 0.16, 3, { z: -0.24, rx: -Math.PI / 2 }), PALETTE.koiOrange);
    if (k % 2) addPart(fish, box(0.1, 0.03, 0.12, { y: 0.04, z: 0.05 }), PALETTE.koiOrange);
    group.add(fish);
    return { fish, radius: 0.6 + (k % 3) * 0.45, speed: 0.35 + k * 0.08, phase: k * 1.3, direction: k % 2 ? 1 : -1 };
  });

  return (time, delta, night) => {
    beamMaterial.opacity = 0.16 * (1 - night) + 0.03;
    for (const swimmer of koi) {
      const angle = swimmer.phase + time * swimmer.speed * swimmer.direction;
      swimmer.fish.position.set(koiCenter.x + Math.cos(angle) * swimmer.radius, floor - 0.32, koiCenter.z + Math.sin(angle) * swimmer.radius);
      swimmer.fish.rotation.y = -angle + (swimmer.direction > 0 ? Math.PI : 0);
    }
  };
}

function buildFallsZones() {
  const zoneAround = (title, aMin, aMax, bMin, bMax, minY, maxY, indoor, priority) => {
    const corners = [[aMin, bMin], [aMin, bMax], [aMax, bMin], [aMax, bMax]].map(([a, b]) => fallsPoint(a, b));
    addZone({
      title, subtitle: 'Blossom Vale', indoor, priority, minY, maxY,
      minX: Math.min(...corners.map((c) => c.x)), maxX: Math.max(...corners.map((c) => c.x)),
      minZ: Math.min(...corners.map((c) => c.z)), maxZ: Math.max(...corners.map((c) => c.z)),
    });
  };
  zoneAround('The Blossom Falls', -22, 1, -14, 14, FALLS.base - 4, FALLS.base + 8, false, 0);
  zoneAround('Behind the Falls', GROTTO.mouth, GROTTO.tunnelEnd, -2.4, 2.4, FALLS.base - 1, FALLS.base + 5, true, 1);
  zoneAround('The Hidden Grotto', GROTTO.chamber.a - 8, GROTTO.chamber.a + 8, -8, 8, FALLS.base - 1, FALLS.base + 9, true, 2);
}

function buildBlossomFalls() {
  const group = new THREE.Group();
  const bins = new MaterialBins();
  buildFacade(group, bins);
  buildClifftop(bins);
  const updaters = [buildWaterfallCurtain(group, bins), buildRainbow(group), buildGrotto(group, bins)];
  buildStream(bins);
  buildBridge(bins);
  buildStepStones(bins);
  buildFallsZones();
  reserve(SITES.falls, 20);
  reserve(fallsPoint(4, 0), 14);
  for (const [a, b] of [...FALLS_STREAM, ...FALLS_PATH, ...FALLS_PATH_BEYOND]) reserve(fallsPoint(a, b), 5);
  reserve(fallsPoint(...FALLS_POND.at), FALLS_POND.radius + 2);
  group.add(bins.toGroup());
  return {
    object: group,
    update: (time, delta, night) => {
      for (const update of updaters) update(time, delta, night);
    },
  };
}

function paintFallsOnMap(context, canvasSize) {
  const scale = canvasSize / WORLD.size;
  const toCanvas = ([a, b]) => {
    const { x, z } = fallsPoint(a, b);
    return [(x + HALF) * scale, (z + HALF) * scale];
  };
  context.strokeStyle = paletteCss(PALETTE.streamWater);
  context.lineWidth = Math.max(1, 3 * scale);
  context.beginPath();
  FALLS_STREAM.forEach((point, k) => (k === 0 ? context.moveTo(...toCanvas(point)) : context.lineTo(...toCanvas(point))));
  context.stroke();
  context.fillStyle = paletteCss(PALETTE.streamWater);
  for (const [point, radius] of [[[FALLS_POOL.a, 0], FALLS_POOL.radius], [FALLS_POND.at, FALLS_POND.radius]]) {
    const [cx, cz] = toCanvas(point);
    context.beginPath();
    context.arc(cx, cz, Math.max(1.5, radius * scale), 0, Math.PI * 2);
    context.fill();
  }
}
