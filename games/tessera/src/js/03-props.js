// ===== Props: low-poly flora, rocks and odds and ends =====

const SHARED_UNIFORMS = { uTime: { value: 0 } };
const WHITE = new THREE.Color(1, 1, 1);

// Materials whose emissive brightens after dark (windows, lanterns, glowcaps).
const NIGHT_GLOW = [];

const shapeMatrix = new THREE.Matrix4();
const shapeQuaternion = new THREE.Quaternion();
const shapeEuler = new THREE.Euler();
const shapePosition = new THREE.Vector3();
const shapeScale = new THREE.Vector3();

// Non-indexed geometry + recomputed normals = one normal per face, which is what gives the faceted look.
function shaped(geometry, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  shapeMatrix.compose(
    shapePosition.set(x, y, z),
    shapeQuaternion.setFromEuler(shapeEuler.set(rx, ry, rz)),
    shapeScale.set(sx, sy, sz),
  );
  flat.applyMatrix4(shapeMatrix);
  flat.computeVertexNormals();
  return flat;
}

const ico = (radius, options, detail = 0) => shaped(new THREE.IcosahedronGeometry(radius, detail), options);
const cylinder = (top, bottom, height, segments, options) =>
  shaped(new THREE.CylinderGeometry(top, bottom, height, segments), options);
const cone = (radius, height, segments, options) => shaped(new THREE.ConeGeometry(radius, height, segments), options);
const box = (width, height, depth, options) => shaped(new THREE.BoxGeometry(width, height, depth), options);

function mergeGeometries(geometries) {
  let vertexCount = 0;
  for (const geometry of geometries) vertexCount += geometry.attributes.position.count;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  let offset = 0;
  for (const geometry of geometries) {
    positions.set(geometry.attributes.position.array, offset * 3);
    normals.set(geometry.attributes.normal.array, offset * 3);
    offset += geometry.attributes.position.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

// A leaf-ish blade: a flattened cone lying along +z, then drooped and spun into place.
function blade(radius, length, { angle = 0, droop = 0, flatten = 0.18, x = 0, y = 0, z = 0 } = {}) {
  const geometry = new THREE.ConeGeometry(radius, length, 4, 1, true).toNonIndexed();
  geometry.rotateX(Math.PI / 2);
  geometry.scale(1, flatten, 1);
  geometry.translate(0, 0, length / 2);
  geometry.rotateX(droop);
  geometry.rotateY(angle);
  geometry.translate(x, y, z);
  geometry.computeVertexNormals();
  return geometry;
}

function rockGeometry() {
  const geometry = new THREE.DodecahedronGeometry(1, 0);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    // Hash the original corner so every face sharing it gets the same nudge (no cracks).
    const hash = Math.abs(Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453) % 1;
    const scale = 0.78 + hash * 0.4;
    position.setXYZ(i, x * scale, y * scale, z * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function grassGeometry() {
  const vertices = [];
  const bladeCount = 4;
  for (let i = 0; i < bladeCount; i++) {
    const angle = (i / bladeCount) * Math.PI + i * 0.4;
    const lean = 0.12 + (i % 2) * 0.1;
    const width = 0.09;
    const height = 0.7 + (i % 3) * 0.18;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tipX = Math.cos(angle + Math.PI / 2) * lean;
    const tipZ = Math.sin(angle + Math.PI / 2) * lean;
    vertices.push(-cos * width, 0, -sin * width, cos * width, 0, sin * width, tipX, height, tipZ);
    vertices.push(cos * width, 0, sin * width, -cos * width, 0, -sin * width, tipX, height, tipZ);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3));
  // Every blade is drawn both ways round with normals pointing up, so both faces light like the ground they grow from.
  const normals = new Float32Array(vertices.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geometry;
}

// ----- Materials -----

function addSway(material, strength) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = SHARED_UNIFORMS.uTime;
    shader.uniforms.uSway = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uSway;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 swayOrigin = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          vec2 swayOrigin = vec2(modelMatrix[3][0], modelMatrix[3][2]);
        #endif
        float swayPhase = uTime * 1.6 + swayOrigin.x * 0.09 + swayOrigin.y * 0.07;
        float swayAmount = uSway * max(transformed.y, 0.0);
        transformed.x += sin(swayPhase) * swayAmount;
        transformed.z += cos(swayPhase * 0.8) * swayAmount * 0.6;`);
  };
  material.customProgramCacheKey = () => 'sway';
}

const materialCache = new Map();

// `color: null` means "white, let instance colors decide".
function makeMaterial(color, { sway = 0, doubleSided = false, glow = null, emissive = null } = {}) {
  const key = JSON.stringify([color, sway, doubleSided, glow, emissive]);
  if (materialCache.has(key)) return materialCache.get(key);
  const material = new THREE.MeshLambertMaterial({
    color: color === null ? WHITE : new THREE.Color(color),
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (emissive !== null) material.emissive = new THREE.Color(emissive);
  if (sway) addSway(material, sway);
  if (glow) NIGHT_GLOW.push({ material, color: new THREE.Color(glow.color), dayLevel: glow.dayLevel });
  materialCache.set(key, material);
  return material;
}

// ----- Prop kinds -----

function createPropKinds() {
  const leaves = (sway = 0.012) => makeMaterial(null, { sway });
  const tinted = makeMaterial(null);

  const oakTrunk = cylinder(0.3, 0.48, 3.6, 6, { y: 1.8 });
  const oakCrown = mergeGeometries([
    ico(2.3, { y: 4.6, ry: 0.3 }),
    ico(1.7, { x: 1.15, y: 3.9, z: 0.5, rx: 0.5 }),
    ico(1.8, { x: -0.95, y: 4.1, z: -0.6, ry: 1.1 }),
    ico(1.5, { x: 0.2, y: 5.8, z: -0.3, rz: 0.7 }),
  ]);
  const mapleCrown = mergeGeometries([
    ico(2.5, { y: 4.7 }),
    ico(1.9, { x: 1.3, y: 4.1, z: 0.3, ry: 0.8 }),
    ico(1.8, { x: -1.2, y: 4.3, z: -0.4, rx: 0.6 }),
    ico(1.6, { x: 0.3, y: 6.0, z: 0.5, rz: 0.4 }),
  ]);
  const pineTrunk = cylinder(0.24, 0.34, 2.4, 5, { y: 1.2 });
  const pineCrown = mergeGeometries([
    cone(2.4, 3.0, 7, { y: 3.0 }),
    cone(1.9, 2.6, 7, { y: 4.6, ry: 0.4 }),
    cone(1.3, 2.2, 7, { y: 6.0, ry: 0.8 }),
  ]);
  const mushroomCaps = mergeGeometries([
    shaped(new THREE.SphereGeometry(0.24, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), { y: 0.34 }),
    shaped(new THREE.SphereGeometry(0.16, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), { x: 0.3, y: 0.22, z: 0.12 }),
  ]);
  const mushroomStems = mergeGeometries([
    cylinder(0.07, 0.09, 0.36, 5, { y: 0.18 }),
    cylinder(0.05, 0.06, 0.24, 5, { x: 0.3, y: 0.12, z: 0.12 }),
  ]);
  const spikes = mergeGeometries([
    cone(0.45, 2.6, 4, { y: 1.3 }),
    cone(0.28, 1.5, 4, { x: 0.45, y: 0.7, z: 0.2, rz: -0.3 }),
    cone(0.22, 1.1, 4, { x: -0.35, y: 0.5, z: -0.2, rz: 0.35 }),
  ]);

  const palmSegments = [];
  for (let i = 0; i < 6; i++) {
    palmSegments.push(cylinder(0.26 - 0.012 * i, 0.3 - 0.012 * i, 1.32, 6, { x: 0.05 * i * i, y: 0.65 + i * 1.25, rz: -0.07 * i }));
  }
  const crown = { x: 1.35, y: 7.6, z: 0 };
  const palmFronds = [];
  for (let i = 0; i < 8; i++) {
    palmFronds.push(blade(0.55, 3.9, { angle: (i / 8) * Math.PI * 2, droop: 0.35 + (i % 3) * 0.12, ...crown }));
  }

  const swampCanopy = [
    ico(2.4, { y: 4.8, sy: 0.55 }),
    ico(1.9, { x: 1.3, y: 4.4, z: 0.6, sy: 0.55 }),
    ico(1.7, { x: -1.2, y: 4.5, z: -0.7, sy: 0.5 }),
  ];
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const radius = 1.5 + (i % 3) * 0.35;
    swampCanopy.push(cone(0.14, 1.9, 4, { x: Math.cos(angle) * radius, y: 3.5, z: Math.sin(angle) * radius, rx: Math.PI }));
  }

  const fernFronds = [];
  for (let i = 0; i < 6; i++) fernFronds.push(blade(0.2, 1.25, { angle: (i / 6) * Math.PI * 2 + 0.3, droop: -0.45, flatten: 0.25, y: 0.05 }));

  const reedStalks = [];
  const reedHeads = [];
  const reedSpots = [[0, 0], [0.25, 0.1], [-0.2, 0.2], [0.1, -0.25], [-0.15, -0.1]];
  reedSpots.forEach(([x, z], i) => {
    const height = 1.5 + (i % 3) * 0.3;
    reedStalks.push(cone(0.04, height, 3, { x, z, y: height / 2, rz: (i - 2) * 0.05 }));
    if (i % 2 === 0) reedHeads.push(cylinder(0.07, 0.07, 0.34, 5, { x: x - (i - 2) * 0.05 * height * 0.7, y: height * 0.72, z }));
  });

  const flowerSpots = [[0, 0.66, 0], [0.25, 0.5, 0.15], [-0.2, 0.55, -0.2]];

  return {
    oak: {
      parts: [{ geometry: oakTrunk, material: makeMaterial(PALETTE.bark) }, { geometry: oakCrown, material: leaves(), tinted: true }],
      collider: 0.55, view: 'far', shadow: true,
    },
    birch: {
      parts: [
        { geometry: cylinder(0.17, 0.24, 6.2, 5, { y: 3.1 }), material: makeMaterial(PALETTE.birchBark) },
        { geometry: mergeGeometries([
          ico(1.4, { y: 5.9, sy: 1.5 }), ico(1.1, { x: 0.55, y: 4.6, z: 0.3, sy: 1.3 }), ico(0.9, { x: -0.5, y: 5.0, z: -0.35 }),
        ]), material: leaves(0.016), tinted: true },
      ],
      collider: 0.3, view: 'far', shadow: true,
    },
    pine: {
      parts: [{ geometry: pineTrunk, material: makeMaterial(PALETTE.barkDark) }, { geometry: pineCrown, material: leaves(0.006), tinted: true }],
      collider: 0.4, view: 'far', shadow: true,
    },
    snowpine: {
      parts: [
        { geometry: pineTrunk, material: makeMaterial(PALETTE.barkDark) },
        { geometry: pineCrown, material: leaves(0.006), tinted: true },
        { geometry: cone(0.75, 1.3, 7, { y: 6.55, ry: 0.8 }), material: makeMaterial(PALETTE.snow, { sway: 0.006 }) },
      ],
      collider: 0.4, view: 'far', shadow: true,
    },
    maple: {
      parts: [{ geometry: oakTrunk, material: makeMaterial(PALETTE.barkDark) }, { geometry: mapleCrown, material: leaves(), tinted: true }],
      collider: 0.55, view: 'far', shadow: true,
    },
    cherry: {
      parts: [
        { geometry: mergeGeometries([
          cylinder(0.24, 0.4, 2.8, 6, { x: 0.2, y: 1.4, rz: -0.15 }),
          cylinder(0.12, 0.2, 2.4, 5, { x: -0.5, y: 3.0, rz: 0.6 }),
          cylinder(0.12, 0.2, 2.4, 5, { x: 0.95, y: 3.1, rz: -0.7 }),
        ]), material: makeMaterial(PALETTE.barkCherry) },
        { geometry: mergeGeometries([
          ico(2.2, { y: 4.3, sy: 0.7 }), ico(1.7, { x: 1.7, y: 3.8, z: 0.6, sy: 0.7 }),
          ico(1.6, { x: -1.6, y: 3.9, z: -0.4, sy: 0.7 }), ico(1.4, { x: 0.3, y: 4.8, z: -1.3, sy: 0.7 }),
        ]), material: leaves(0.01), tinted: true },
      ],
      collider: 0.45, view: 'far', shadow: true,
    },
    palm: {
      parts: [
        { geometry: mergeGeometries(palmSegments), material: makeMaterial(PALETTE.palmTrunk) },
        { geometry: mergeGeometries(palmFronds), material: makeMaterial(null, { sway: 0.02, doubleSided: true }), tinted: true },
        { geometry: mergeGeometries([
          ico(0.24, { x: 1.55, y: 7.25, z: 0.2 }), ico(0.24, { x: 1.15, y: 7.2, z: -0.2 }), ico(0.22, { x: 1.4, y: 7.15, z: -0.35 }),
        ]), material: makeMaterial(PALETTE.coconut) },
      ],
      collider: 0.35, view: 'far', shadow: true,
    },
    cactus: {
      parts: [{ geometry: mergeGeometries([
        cylinder(0.42, 0.48, 4.6, 7, { y: 2.3 }), ico(0.43, { y: 4.6, sy: 0.6 }),
        cylinder(0.24, 0.24, 1.0, 6, { x: 0.85, y: 2.2, rz: Math.PI / 2 }), cylinder(0.24, 0.24, 1.6, 6, { x: 1.3, y: 2.9 }),
        ico(0.25, { x: 1.3, y: 3.7, sy: 0.6 }),
        cylinder(0.22, 0.22, 0.9, 6, { x: -0.8, y: 1.7, rz: Math.PI / 2 }), cylinder(0.22, 0.22, 1.2, 6, { x: -1.2, y: 2.2 }),
        ico(0.23, { x: -1.2, y: 2.8, sy: 0.6 }),
      ]), material: tinted, tinted: true }],
      collider: 0.55, view: 'far', shadow: true,
    },
    deadtree: {
      parts: [{ geometry: mergeGeometries([
        cylinder(0.2, 0.38, 4.6, 5, { y: 2.3 }),
        cylinder(0.07, 0.14, 2.2, 4, { x: 0.75, y: 3.6, rz: -0.95 }),
        cylinder(0.07, 0.13, 1.9, 4, { x: -0.7, y: 3.0, z: 0.2, rz: 0.95 }),
        cylinder(0.06, 0.12, 1.7, 4, { y: 4.1, z: 0.6, rx: 0.8 }),
        cylinder(0.05, 0.1, 1.4, 4, { x: 0.2, y: 5.0, rz: -0.4 }),
      ]), material: tinted, tinted: true }],
      collider: 0.35, view: 'far', shadow: true,
    },
    swamptree: {
      parts: [
        { geometry: mergeGeometries([
          cylinder(0.28, 0.55, 4.4, 6, { y: 2.2 }),
          cylinder(0.12, 0.22, 1.8, 5, { x: 0.6, y: 0.5, rz: 1.0 }),
          cylinder(0.12, 0.22, 1.8, 5, { x: -0.55, y: 0.5, z: 0.2, rz: -1.0 }),
          cylinder(0.12, 0.2, 1.6, 5, { z: -0.6, y: 0.45, rx: 1.0 }),
        ]), material: makeMaterial(PALETTE.barkDark) },
        { geometry: mergeGeometries(swampCanopy), material: leaves(0.008), tinted: true },
      ],
      collider: 0.6, view: 'far', shadow: true,
    },
    rock: { parts: [{ geometry: rockGeometry(), material: tinted, tinted: true }], collider: 0, view: 'far', shadow: true },
    bush: {
      parts: [{ geometry: mergeGeometries([
        ico(0.9, { y: 0.55, sy: 0.75 }), ico(0.65, { x: 0.6, y: 0.45, z: 0.25, sy: 0.8 }), ico(0.55, { x: -0.5, y: 0.4, z: -0.3 }),
      ]), material: leaves(0.03), tinted: true }],
      collider: 0, view: 'far', shadow: true,
    },
    shrub: {
      parts: [{ geometry: mergeGeometries([ico(0.7, { y: 0.35, sy: 0.55 }), ico(0.45, { x: 0.45, y: 0.3, z: 0.2, sy: 0.6 })]),
        material: tinted, tinted: true }],
      collider: 0, view: 'near', shadow: false,
    },
    flower: {
      parts: [
        { geometry: mergeGeometries(flowerSpots.map(([x, y, z]) => shaped(new THREE.CylinderGeometry(0.025, 0.03, y, 3, 1, true), { x, y: y / 2, z }))),
          material: makeMaterial(PALETTE.stem, { sway: 0.15 }) },
        { geometry: mergeGeometries(flowerSpots.map(([x, y, z]) => shaped(new THREE.OctahedronGeometry(0.15, 0), { x, y, z }))),
          material: makeMaterial(null, { sway: 0.15 }), tinted: true },
      ],
      collider: 0, view: 'near', shadow: false,
    },
    grass: {
      parts: [{ geometry: grassGeometry(), material: makeMaterial(null, { sway: 0.16 }), tinted: true }],
      collider: 0, view: 'near', shadow: false,
    },
    fern: {
      parts: [{ geometry: mergeGeometries(fernFronds), material: makeMaterial(null, { sway: 0.08, doubleSided: true }), tinted: true }],
      collider: 0, view: 'near', shadow: false,
    },
    mushroom: {
      parts: [{ geometry: mushroomStems, material: makeMaterial(PALETTE.mushroomStem) }, { geometry: mushroomCaps, material: tinted, tinted: true }],
      collider: 0, view: 'near', shadow: false,
    },
    glowcap: {
      parts: [
        { geometry: mushroomStems, material: makeMaterial(PALETTE.mushroomStem) },
        { geometry: mushroomCaps, material: makeMaterial(PALETTE.glowcap, { glow: { color: PALETTE.glowcap, dayLevel: 0.15 } }) },
      ],
      collider: 0, view: 'far', shadow: false,
    },
    reeds: {
      parts: [
        { geometry: mergeGeometries(reedStalks), material: makeMaterial(PALETTE.reed, { sway: 0.06 }) },
        { geometry: mergeGeometries(reedHeads), material: makeMaterial(PALETTE.cattail, { sway: 0.06 }) },
      ],
      collider: 0, view: 'near', shadow: false,
    },
    lilypad: {
      parts: [{ geometry: cylinder(0.75, 0.75, 0.05, 8), material: tinted, tinted: true }],
      collider: 0, view: 'near', shadow: false,
    },
    pumpkin: {
      parts: [
        { geometry: ico(0.5, { y: 0.32, sy: 0.68 }, 1), material: makeMaterial(PALETTE.pumpkin) },
        { geometry: cylinder(0.05, 0.07, 0.22, 4, { y: 0.7, rz: 0.2 }), material: makeMaterial(PALETTE.pumpkinStem) },
      ],
      collider: 0, view: 'near', shadow: false,
    },
    lantern: {
      parts: [
        { geometry: mergeGeometries([
          box(0.62, 0.16, 0.62, { y: 0.08 }), cylinder(0.12, 0.16, 0.9, 6, { y: 0.6 }), box(0.5, 0.08, 0.5, { y: 1.05 }),
          cone(0.5, 0.36, 4, { y: 1.57, ry: Math.PI / 4 }), ico(0.09, { y: 1.8 }),
        ]), material: makeMaterial(PALETTE.lanternStone) },
        { geometry: box(0.34, 0.3, 0.34, { y: 1.24 }),
          material: makeMaterial(PALETTE.lanternLight, { glow: { color: PALETTE.lanternLight, dayLevel: 0.1 } }) },
      ],
      collider: 0.35, view: 'far', shadow: true,
    },
    spike: { parts: [{ geometry: spikes, material: tinted, tinted: true }], collider: 0.45, view: 'far', shadow: true },
    crystal: {
      parts: [{ geometry: spikes, material: makeMaterial(PALETTE.ice, { glow: { color: PALETTE.ice, dayLevel: 0.12 } }) }],
      collider: 0.45, view: 'far', shadow: true,
    },
  };
}
