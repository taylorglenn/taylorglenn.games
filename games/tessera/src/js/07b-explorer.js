// ===== The explorer =====
// Built like an artist's mannequin with the facets left showing: a few tapered segments that nearly touch at
// their joints, an egg-shaped head with its face sliced flat for the expressions, and hand-posed walk and run
// cycles blended by speed.

const BODY_PIVOT = 0.95;          // pelvis height when standing
const SWIM_LEAN = 1.2;
const JUMP_WINDUP_SECONDS = 0.09;
const LEG = { thigh: 0.42, shin: 0.4, ankle: 0.09, hipWidth: 0.11, hipDrop: 0.05 };

// ----- Building blocks -----

// Wind every triangle to face away from the middle of the solid, whichever way it was assembled.
function solidFromLoops(loops, centers) {
  const triangles = [];
  const count = loops[0].length;
  for (let r = 0; r < loops.length - 1; r++) {
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      triangles.push([loops[r][i], loops[r][next], loops[r + 1][next]], [loops[r][i], loops[r + 1][next], loops[r + 1][i]]);
    }
  }
  for (const r of [0, loops.length - 1]) {
    const center = new THREE.Vector3(0, centers[r].y, centers[r].z);
    for (let i = 0; i < count; i++) triangles.push([center, loops[r][i], loops[r][(i + 1) % count]]);
  }
  const middleY = (centers[0].y + centers[centers.length - 1].y) / 2;
  const normal = new THREE.Vector3();
  const outward = new THREE.Vector3();
  const positions = [];
  for (let [a, b, c] of triangles) {
    normal.crossVectors(new THREE.Vector3().subVectors(b, a), new THREE.Vector3().subVectors(c, a));
    outward.set((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3 - middleY, (a.z + b.z + c.z) / 3);
    if (normal.dot(outward) < 0) [b, c] = [c, b];
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Octagonal rings: rectangles with their corners cut. Used for Scout and the bag.
function ringsGeometry(rings) {
  const loops = rings.map(({ y, w, d, z = 0, k = 0.3 }) => {
    const x = w / 2;
    const depth = d / 2;
    return [[x * (1 - k), depth], [x, depth * (1 - k)], [x, -depth * (1 - k)], [x * (1 - k), -depth],
      [-x * (1 - k), -depth], [-x, -depth * (1 - k)], [-x, depth * (1 - k)], [-x * (1 - k), depth]]
      .map(([px, pz]) => new THREE.Vector3(px, y, pz + z));
  });
  return solidFromLoops(loops, rings.map(({ y, z = 0 }) => ({ y, z })));
}

function slab(width, height, depth, { taper = 1, bevel = 0.18, k = 0.3, belly = 0 } = {}, placement = {}) {
  const half = height / 2;
  const edge = height * bevel;
  const ring = (y, scale, push = 0) => ({ y, w: width * scale, d: depth * scale + push, z: push / 2, k });
  return shaped(ringsGeometry([
    ring(-half, taper * 0.82), ring(-half + edge, taper, belly * 0.7), ring(half - edge, 1, belly), ring(half, 0.82),
  ]), placement);
}

// Low-poly solid stacked from elliptical rings. With flatFront, each ring is cut by a vertical plane at that
// depth, so the solid gets one flat face there: that's how the egg head gets its face.
function facetedSolid(rings, { facets = 8, flatFront = null } = {}) {
  const loops = rings.map((ring) => ringOutline(ring, facets, flatFront));
  return solidFromLoops(loops, rings.map(({ y, z = 0 }) => ({ y, z })));
}

function frontCutAngle({ rz, z = 0 }, facets, flatFront) {
  return flatFront !== null && z + rz > flatFront ? Math.acos(clamp((flatFront - z) / rz, -1, 1)) : Math.PI / facets;
}

function ringOutline(ring, facets, flatFront) {
  const { y, rx, rz, z = 0 } = ring;
  const start = frontCutAngle(ring, facets, flatFront);
  const step = (Math.PI * 2 - 2 * start) / (facets - 1);
  return Array.from({ length: facets }, (_, i) => {
    const angle = start + i * step;
    return new THREE.Vector3(rx * Math.sin(angle), y, z + rz * Math.cos(angle));
  });
}

// A limb segment hanging down from its joint, given as [distance below the joint, radius] pairs.
const limbPiece = (profile, depth = 1) => facetedSolid(profile.map(([drop, radius]) => ({ y: -drop, rx: radius, rz: radius * depth })));
const jointRing = (radius, placement = {}) => cylinder(radius, radius, 0.022, 8, placement);

function attach(group, pieces) {
  const byColor = new Map();
  for (const [color, geometry] of pieces) {
    if (!byColor.has(color)) byColor.set(color, []);
    byColor.get(color).push(geometry);
  }
  for (const [color, geometries] of byColor) addPart(group, mergeGeometries(geometries), color);
}

function joint(parent, x, y, z) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

// ----- The head: an egg with its face sliced flat -----

// Heights are from the chin up.
const HEAD_RINGS = [
  { y: 0, rx: 0.05, rz: 0.05, z: 0.04 },
  { y: 0.04, rx: 0.095, rz: 0.1, z: 0.025 },
  { y: 0.1, rx: 0.12, rz: 0.13, z: 0.01 },
  { y: 0.18, rx: 0.128, rz: 0.138 },
  { y: 0.26, rx: 0.122, rz: 0.135, z: -0.005 },
  { y: 0.31, rx: 0.1, rz: 0.115 },
  { y: 0.345, rx: 0.06, rz: 0.07 },
  { y: 0.362, rx: 0.015, rz: 0.015 },
];
const HEAD_FACETS = 14;
const FACE = { bottom: 0.04, top: 0.31, front: 0.1, width: 0.18 };

// ----- The face -----

const FACE_CANVAS = { width: 96, height: 128 };
const FACE_MIDDLE = 48;
const EYE_LEFT = 27;
const EYE_RIGHT = 69;
const EYE_LINE = 66;
const MOUTH_LINE = 109;

// Where a pixel of the face texture sits on the head, so glasses and nose line up with the painted eyes.
function facePoint(canvasX, canvasY) {
  return [
    (canvasX / FACE_CANVAS.width - 0.5) * FACE.width,
    FACE.top - (canvasY / FACE_CANVAS.height) * (FACE.top - FACE.bottom),
    FACE.front,
  ];
}

// Cheeks and beard are part of every face; expressions only change the eyes, brows and, over the beard, the mouth.
function paintFace(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = FACE_CANVAS.width;
  canvas.height = FACE_CANVAS.height;
  const context = canvas.getContext('2d');
  context.fillStyle = paletteCss(PALETTE.skin);
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  blush(context, 0.5);
  paintBeard(context);
  draw(context);
  const texture = new THREE.CanvasTexture(canvas);
  // Chunky, unfiltered pixels: the point is to look like a tiny texture on a 1998 console.
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

function paintBeard(context) {
  const { width, height } = FACE_CANVAS;
  context.fillStyle = paletteCss(PALETTE.beard);
  context.beginPath();
  context.moveTo(0, EYE_LINE - 5);
  context.quadraticCurveTo(6, EYE_LINE + 25, 25, EYE_LINE + 29);
  context.quadraticCurveTo(FACE_MIDDLE, EYE_LINE + 25, width - 25, EYE_LINE + 29);
  context.quadraticCurveTo(width - 6, EYE_LINE + 25, width, EYE_LINE - 5);
  context.lineTo(width, height);
  context.lineTo(0, height);
  context.closePath();
  context.fill();
  // A darker mustache line and some fuzz, so it reads as hair rather than a paint job.
  context.strokeStyle = paletteCss(PALETTE.beardDark);
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(FACE_MIDDLE - 18, MOUTH_LINE - 4);
  context.quadraticCurveTo(FACE_MIDDLE, MOUTH_LINE - 12, FACE_MIDDLE + 18, MOUTH_LINE - 4);
  context.stroke();
  context.fillStyle = paletteCss(PALETTE.beardDark);
  const random = mulberry32(SEED + 300);
  for (let k = 0; k < 70; k++) context.fillRect(Math.round(random() * (width - 2)), Math.round(EYE_LINE + 31 + random() * 30), 2, 2);
}

const ink = () => paletteCss(PALETTE.faceInk);

function ellipse(context, x, y, rx, ry, color) {
  context.fillStyle = color;
  context.beginPath();
  context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  context.fill();
}

function stroke(context, width, points, color = ink()) {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
  context.stroke();
}

function openEye(context, x, { wide = false, sparkle = false, narrowed = false } = {}) {
  const y = EYE_LINE;
  const rx = wide ? 12 : 10.5;
  const ry = wide ? 15 : 12.5;
  const isLeft = x < FACE_MIDDLE;
  ellipse(context, x, y, rx, ry, paletteCss(PALETTE.faceEyeWhite));
  if (wide) {
    ellipse(context, x, y + 1, 3.5, 4.5, ink());
  } else {
    ellipse(context, x, y + 2, rx * 0.8, ry * 0.8, paletteCss(PALETTE.faceIris));
    ellipse(context, x, y + 2.5, rx * 0.48, ry * 0.52, ink());
    ellipse(context, x - 3.5, y - 4, 3.2, 3.5, paletteCss(PALETTE.faceShine));
    ellipse(context, x + 3.5, y + 5, 1.9, 1.9, paletteCss(PALETTE.faceShine));
    if (sparkle) {
      stroke(context, 1.5, [[x + 5, y - 10], [x + 5, y - 3]], paletteCss(PALETTE.faceShine));
      stroke(context, 1.5, [[x + 1.5, y - 6.5], [x + 8.5, y - 6.5]], paletteCss(PALETTE.faceShine));
    }
  }
  if (narrowed) {
    context.fillStyle = paletteCss(PALETTE.skin);
    context.fillRect(x - rx - 2, y - ry - 2, rx * 2 + 4, ry * 0.75);
    stroke(context, 3, [[x - rx, y - ry * 0.3 + (isLeft ? -1 : 2)], [x + rx, y - ry * 0.3 + (isLeft ? 2 : -1)]]);
  } else {
    context.strokeStyle = ink();
    context.lineWidth = 3;
    context.beginPath();
    context.ellipse(x, y, rx + 1, ry + 1, 0, Math.PI * 1.08, Math.PI * 1.92);
    context.stroke();
  }
}

const closedEye = (context, x) => {
  context.strokeStyle = ink();
  context.lineWidth = 3;
  context.beginPath();
  context.ellipse(x, EYE_LINE - 3, 10, 5, 0, Math.PI * 0.12, Math.PI * 0.88);
  context.stroke();
};
const joyfulEye = (context, x) => stroke(context, 3.5, [[x - 10, EYE_LINE + 4], [x, EYE_LINE - 6], [x + 10, EYE_LINE + 4]]);
const squeezedEye = (context, x) => {
  const toward = x < FACE_MIDDLE ? 1 : -1;
  stroke(context, 3.5, [[x - 9 * toward, EYE_LINE - 8], [x + 7 * toward, EYE_LINE], [x - 9 * toward, EYE_LINE + 8]]);
};

function brows(context, mood) {
  const e = EYE_LINE;
  const shapes = {
    soft: [[[EYE_LEFT - 12, e - 20], [EYE_LEFT + 10, e - 21]], [[EYE_RIGHT - 10, e - 21], [EYE_RIGHT + 12, e - 20]]],
    raised: [[[EYE_LEFT - 13, e - 23], [EYE_LEFT, e - 27], [EYE_LEFT + 10, e - 24]], [[EYE_RIGHT - 10, e - 24], [EYE_RIGHT, e - 27], [EYE_RIGHT + 13, e - 23]]],
    fierce: [[[EYE_LEFT - 13, e - 22], [EYE_LEFT + 11, e - 14]], [[EYE_RIGHT - 11, e - 14], [EYE_RIGHT + 13, e - 22]]],
  };
  for (const brow of shapes[mood]) stroke(context, 5, brow, paletteCss(PALETTE.hairDark));
}

// At rest the beard hides the mouth entirely; expressions paint one over the top.
function mouth(context, shape) {
  const x = FACE_MIDDLE;
  const y = MOUTH_LINE;
  if (shape === 'grin') {
    context.fillStyle = paletteCss(PALETTE.faceMouth);
    context.beginPath();
    context.moveTo(x - 11, y - 3);
    context.lineTo(x + 11, y - 3);
    context.ellipse(x, y - 3, 11, 7, 0, 0, Math.PI);
    context.fill();
    context.fillStyle = paletteCss(PALETTE.faceEyeWhite);
    context.fillRect(x - 9, y - 3, 18, 3);
  }
  if (shape === 'grit') {
    context.fillStyle = paletteCss(PALETTE.faceEyeWhite);
    context.fillRect(x - 8, y - 3, 16, 6);
    context.strokeStyle = ink();
    context.lineWidth = 2;
    context.strokeRect(x - 8, y - 3, 16, 6);
    stroke(context, 1.5, [[x - 8, y], [x + 8, y]]);
  }
  if (shape === 'open') {
    context.fillStyle = paletteCss(PALETTE.faceMouth);
    context.beginPath();
    context.moveTo(x - 10, y - 4);
    context.lineTo(x + 10, y - 4);
    context.ellipse(x, y - 4, 10, 10, 0, 0, Math.PI);
    context.fill();
    ellipse(context, x, y + 2.5, 5.5, 3, paletteCss(PALETTE.faceTongue));
  }
  if (shape === 'yell') {
    ellipse(context, x, y, 7, 9.5, paletteCss(PALETTE.faceMouth));
    ellipse(context, x, y + 4, 4.5, 3, paletteCss(PALETTE.faceTongue));
  }
  if (shape === 'small') ellipse(context, x, y - 1, 3.2, 3.8, paletteCss(PALETTE.faceMouth));
}

function blush(context, strength) {
  context.globalAlpha = strength;
  ellipse(context, EYE_LEFT - 6, EYE_LINE + 17, 10, 5, paletteCss(PALETTE.faceBlush));
  ellipse(context, EYE_RIGHT + 6, EYE_LINE + 17, 10, 5, paletteCss(PALETTE.faceBlush));
  context.globalAlpha = 1;
}

const FACE_PAINTERS = {
  neutral: (c) => { brows(c, 'soft'); openEye(c, EYE_LEFT); openEye(c, EYE_RIGHT); },
  neutralBlink: (c) => { brows(c, 'soft'); closedEye(c, EYE_LEFT); closedEye(c, EYE_RIGHT); },
  smile: (c) => { brows(c, 'soft'); openEye(c, EYE_LEFT); openEye(c, EYE_RIGHT); mouth(c, 'grin'); },
  smileBlink: (c) => { brows(c, 'soft'); joyfulEye(c, EYE_LEFT); joyfulEye(c, EYE_RIGHT); mouth(c, 'grin'); },
  determined: (c) => { brows(c, 'fierce'); openEye(c, EYE_LEFT, { narrowed: true }); openEye(c, EYE_RIGHT, { narrowed: true }); mouth(c, 'grit'); },
  determinedBlink: (c) => { brows(c, 'fierce'); closedEye(c, EYE_LEFT); closedEye(c, EYE_RIGHT); mouth(c, 'grit'); },
  yelp: (c) => { brows(c, 'raised'); openEye(c, EYE_LEFT, { wide: true }); openEye(c, EYE_RIGHT, { wide: true }); mouth(c, 'yell'); },
  gasp: (c) => { brows(c, 'raised'); squeezedEye(c, EYE_LEFT); squeezedEye(c, EYE_RIGHT); mouth(c, 'small'); blush(c, 0.5); },
  wowTalking: (c) => { brows(c, 'raised'); openEye(c, EYE_LEFT, { sparkle: true }); openEye(c, EYE_RIGHT, { sparkle: true }); mouth(c, 'open'); },
  wowListening: (c) => { brows(c, 'raised'); openEye(c, EYE_LEFT, { sparkle: true }); openEye(c, EYE_RIGHT, { sparkle: true }); mouth(c, 'grin'); },
};
const BLINK_VARIANT = { neutral: 'neutralBlink', smile: 'smileBlink', determined: 'determinedBlink' };

function createFace() {
  const textures = Object.fromEntries(Object.entries(FACE_PAINTERS).map(([name, painter]) => [name, paintFace(painter)]));
  const material = new THREE.MeshLambertMaterial({ map: textures.neutral });
  let showing = 'neutral';
  let reaction = null;
  let blinkIn = 2.5;
  let blinkLeft = 0;

  return {
    material,
    // A reaction overrides the mood for a while; "wow" also flaps the mouth as if he's saying it out loud.
    react(name, seconds) {
      reaction = { name, left: seconds, age: 0 };
    },
    update(delta, time, mood) {
      let base = mood;
      if (reaction) {
        reaction.left -= delta;
        reaction.age += delta;
        if (reaction.left <= 0) reaction = null;
        else base = reaction.name;
      }
      blinkIn -= delta;
      if (blinkIn <= 0) {
        blinkLeft = 0.13;
        blinkIn = 2 + Math.abs(Math.sin(time * 12.9)) * 3.5;
      }
      blinkLeft -= delta;
      let name = base;
      if (base === 'wow') name = reaction && reaction.age < 1.8 && Math.sin(time * 26) > 0 ? 'wowTalking' : 'wowListening';
      else if (blinkLeft > 0 && BLINK_VARIANT[base]) name = BLINK_VARIANT[base];
      if (name !== showing) {
        material.map = textures[name];
        showing = name;
      }
    },
  };
}

// The face is its own mesh laid exactly over the flat cut on the front of the head.
function faceGeometry() {
  const rows = HEAD_RINGS.filter((ring) => ring.y >= FACE.bottom && ring.y <= FACE.top);
  const positions = [];
  const uvs = [];
  const add = (x, y) => {
    positions.push(x, y, FACE.front + 0.001);
    uvs.push(x / FACE.width + 0.5, (y - FACE.bottom) / (FACE.top - FACE.bottom));
  };
  const halfWidth = (ring) => ring.rx * Math.sin(frontCutAngle(ring, HEAD_FACETS, FACE.front));
  for (let r = 0; r < rows.length - 1; r++) {
    const low = rows[r];
    const high = rows[r + 1];
    add(-halfWidth(low), low.y); add(halfWidth(low), low.y); add(halfWidth(high), high.y);
    add(-halfWidth(low), low.y); add(halfWidth(high), high.y); add(-halfWidth(high), high.y);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function buildGlasses(head) {
  const pieces = [];
  for (const eyeX of [EYE_LEFT, EYE_RIGHT]) {
    const [x, y, z] = facePoint(eyeX, EYE_LINE);
    const front = z + 0.016;
    const side = Math.sign(x);
    pieces.push(box(0.062, 0.009, 0.009, { x, y: y + 0.025, z: front }));
    pieces.push(box(0.062, 0.009, 0.009, { x, y: y - 0.025, z: front }));
    pieces.push(box(0.009, 0.059, 0.009, { x: x + side * 0.031, y, z: front }));
    pieces.push(box(0.009, 0.059, 0.009, { x: x - side * 0.031, y, z: front }));
    pieces.push(beam(x + side * 0.033, y + 0.02, front, side * 0.126, y + 0.01, -0.02, 0.009));
  }
  const [, bridgeY, bridgeZ] = facePoint(FACE_MIDDLE, EYE_LINE - 4);
  pieces.push(box(0.014, 0.008, 0.008, { y: bridgeY, z: bridgeZ + 0.016 }));
  attach(head, pieces.map((piece) => [PALETTE.glassesFrame, piece]));
  const lens = new THREE.MeshPhongMaterial({
    color: PALETTE.glassesLens, specular: PALETTE.gemSpecular, shininess: 80, transparent: true, opacity: 0.42, depthWrite: false,
  });
  for (const eyeX of [EYE_LEFT, EYE_RIGHT]) {
    const [x, y, z] = facePoint(eyeX, EYE_LINE);
    const pane = new THREE.Mesh(box(0.056, 0.046, 0.003, { x, y, z: z + 0.016 }), lens);
    pane.renderOrder = 4;
    head.add(pane);
  }
}

function buildHead(head) {
  const face = createFace();
  const faceMesh = new THREE.Mesh(faceGeometry(), face.material);
  faceMesh.castShadow = true;
  head.add(faceMesh);
  const [noseX, noseY, noseZ] = facePoint(FACE_MIDDLE, 90);
  const scaled = (factor, rings) => rings.map((ring) => ({ ...ring, rx: ring.rx * factor, rz: ring.rz * factor }));
  const ringsBetween = (low, high) => HEAD_RINGS.filter((ring) => ring.y >= low && ring.y <= high);
  attach(head, [
    [PALETTE.skin, facetedSolid(HEAD_RINGS, { facets: HEAD_FACETS, flatFront: FACE.front })],
    [PALETTE.skin, cone(0.02, 0.044, 4, { x: noseX, y: noseY + 0.004, z: noseZ + 0.012, rx: Math.PI / 2 + 0.35, ry: Math.PI / 4 })],
    [PALETTE.skin, box(0.022, 0.015, 0.018, { x: noseX, y: noseY - 0.011, z: noseZ + 0.014 })],
    [PALETTE.skin, ico(0.03, { x: 0.128, y: 0.175, z: -0.005, sx: 0.45, sz: 0.75 })],
    [PALETTE.skin, ico(0.03, { x: -0.128, y: 0.175, z: -0.005, sx: 0.45, sz: 0.75 })],
    // Short hair round the back and sides under the cap; its front is cut away inside the head.
    [PALETTE.hairDark, facetedSolid(scaled(1.04, ringsBetween(0.16, 0.26)), { facets: HEAD_FACETS, flatFront: 0.02 })],
    // The beard wraps the jaw and climbs the cheeks, cut just behind the face; the front of it is painted on.
    [PALETTE.beard, facetedSolid([
      { y: -0.035, rx: 0.04, rz: 0.045, z: 0.05 },
      ...scaled(1.06, ringsBetween(0, 0.1)),
      { y: 0.15, rx: 0.133, rz: 0.142, z: 0.005 },
    ], { facets: HEAD_FACETS, flatFront: FACE.front - 0.005 })],
    // A red ballcap, sitting just above the eyebrows.
    [PALETTE.cap, facetedSolid([
      { y: 0.235, rx: 0.135, rz: 0.145 },
      { y: 0.29, rx: 0.128, rz: 0.138 },
      { y: 0.335, rx: 0.1, rz: 0.11 },
      { y: 0.365, rx: 0.055, rz: 0.065 },
      { y: 0.375, rx: 0.012, rz: 0.012 },
    ], { facets: HEAD_FACETS })],
    [PALETTE.cap, shaped(facetedSolid([{ y: -0.007, rx: 0.1, rz: 0.07 }, { y: 0.007, rx: 0.1, rz: 0.07 }], { facets: 12 }), { y: 0.236, z: 0.172, rx: 0.12 })],
  ]);
  buildGlasses(head);
  return face;
}

// ----- The body -----

function buildExplorer() {
  const root = new THREE.Group();
  const body = joint(root, 0, BODY_PIVOT, 0);
  const pelvis = joint(body, 0, 0, 0);

  attach(pelvis, [
    [PALETTE.shorts, facetedSolid([
      { y: -0.13, rx: 0.11, rz: 0.09 }, { y: -0.08, rx: 0.18, rz: 0.13 }, { y: 0, rx: 0.2, rz: 0.145 }, { y: 0.07, rx: 0.19, rz: 0.135 },
    ])],
    [PALETTE.shortsJoint, ico(0.075, { x: 0.11, y: -0.07 })],
    [PALETTE.shortsJoint, ico(0.075, { x: -0.11, y: -0.07 })],
    [PALETTE.teeJoint, jointRing(0.185, { y: 0.08, sz: 0.74 })],
    [PALETTE.bag, slab(0.25, 0.2, 0.09, {}, { x: 0.25, y: 0.02, z: 0.04, ry: -0.3 })],
    [PALETTE.bagFlap, slab(0.26, 0.075, 0.1, {}, { x: 0.25, y: 0.1, z: 0.04, ry: -0.3 })],
  ]);
  const lanternMount = joint(pelvis, -0.24, 0.01, 0.07);

  const legs = [-1, 1].map((side) => {
    const hip = joint(pelvis, side * LEG.hipWidth, -LEG.hipDrop, 0);
    attach(hip, [
      [PALETTE.shorts, limbPiece([[0, 0.112], [0.12, 0.112], [0.23, 0.104]])],
      [PALETTE.skin, limbPiece([[0.23, 0.092], [0.33, 0.088], [0.4, 0.076]])],
    ]);
    const knee = joint(hip, 0, -LEG.thigh, 0);
    attach(knee, [
      [PALETTE.skinJoint, jointRing(0.078)],
      [PALETTE.skin, limbPiece([[0.015, 0.072], [0.11, 0.08], [0.28, 0.056], [0.385, 0.048]])],
    ]);
    const ankle = joint(knee, 0, -LEG.shin, 0);
    attach(ankle, [
      [PALETTE.skinJoint, jointRing(0.05)],
      // Built nose to tail along the ring axis, then tipped forward.
      [PALETTE.sneaker, shaped(facetedSolid([
        { y: -0.075, rx: 0.045, rz: 0.03 }, { y: -0.055, rx: 0.062, rz: 0.042 }, { y: 0.06, rx: 0.065, rz: 0.04 },
        { y: 0.16, rx: 0.058, rz: 0.03 }, { y: 0.205, rx: 0.03, rz: 0.018 },
      ]), { rx: Math.PI / 2, y: -0.05 })],
      [PALETTE.sneakerSole, box(0.13, 0.022, 0.28, { y: -0.08, z: 0.065 })],
    ]);
    return { hip, knee, ankle };
  });

  const tummy = joint(pelvis, 0, 0.09, 0);
  attach(tummy, [
    [PALETTE.tshirt, facetedSolid([
      { y: 0, rx: 0.19, rz: 0.135, z: 0.005 }, { y: 0.09, rx: 0.205, rz: 0.155, z: 0.025 }, { y: 0.185, rx: 0.2, rz: 0.14, z: 0.01 },
    ])],
    [PALETTE.teeJoint, jointRing(0.19, { y: 0.198, sz: 0.72 })],
  ]);

  const chest = joint(tummy, 0, 0.21, 0);
  attach(chest, [
    [PALETTE.tshirt, facetedSolid([
      { y: 0, rx: 0.2, rz: 0.135 }, { y: 0.14, rx: 0.235, rz: 0.145 }, { y: 0.26, rx: 0.25, rz: 0.135 },
      { y: 0.315, rx: 0.19, rz: 0.11 }, { y: 0.345, rx: 0.075, rz: 0.06 },
    ])],
    // The bag strap runs from the right shoulder down across to the bag on the left hip.
    [PALETTE.bagStrap, box(0.05, 0.6, 0.02, { y: 0.1, z: 0.148, rz: 0.72 })],
    [PALETTE.bagStrap, box(0.05, 0.6, 0.02, { y: 0.1, z: -0.148, rz: 0.72 })],
  ]);

  const arms = [-1, 1].map((side) => {
    const shoulder = joint(chest, side * 0.27, 0.255, 0);
    attach(shoulder, [
      [PALETTE.tshirt, ico(0.078, {}, 1)],
      [PALETTE.tshirt, limbPiece([[0, 0.08], [0.13, 0.074]])],
      [PALETTE.skin, limbPiece([[0.13, 0.062], [0.2, 0.06], [0.29, 0.05]])],
    ]);
    const elbow = joint(shoulder, 0, -0.31, 0);
    attach(elbow, [
      [PALETTE.skinJoint, jointRing(0.055)],
      [PALETTE.skin, limbPiece([[0.01, 0.053], [0.09, 0.057], [0.25, 0.04]])],
    ]);
    const wrist = joint(elbow, 0, -0.27, 0);
    attach(wrist, [
      [PALETTE.skinJoint, jointRing(0.042)],
      [PALETTE.skin, facetedSolid([
        { y: -0.005, rx: 0.034, rz: 0.024 }, { y: -0.05, rx: 0.046, rz: 0.03 }, { y: -0.1, rx: 0.042, rz: 0.028 }, { y: -0.13, rx: 0.02, rz: 0.018 },
      ])],
      [PALETTE.skin, ico(0.02, { x: -side * 0.042, y: -0.045, z: 0.02 })],
    ]);
    return { shoulder, elbow, wrist };
  });

  // A short neck: the chin sits just above the collar.
  const neck = joint(chest, 0, 0.34, 0);
  attach(neck, [[PALETTE.skin, cylinder(0.055, 0.06, 0.05, 8, { y: 0.02 })]]);
  const head = joint(neck, 0, 0.035, 0);
  const face = buildHead(head);

  // Dust kicked up by hard landings.
  const effects = new THREE.Group();
  const puffs = Array.from({ length: 8 }, () => {
    const puff = new THREE.Mesh(ico(0.3), new THREE.MeshBasicMaterial({ color: PALETTE.dust, transparent: true, opacity: 0, depthWrite: false }));
    puff.visible = false;
    effects.add(puff);
    return { mesh: puff, age: 1, life: 1, drift: new THREE.Vector3() };
  });

  return { root, body, pelvis, tummy, chest, legs, arms, neck, head, lanternMount, face, effects, puffs };
}

function kickUpDust(explorer, position, strength) {
  explorer.puffs.forEach((puff, i) => {
    const angle = (i / explorer.puffs.length) * Math.PI * 2;
    puff.age = 0;
    puff.life = 0.5 + strength * 0.4;
    puff.mesh.visible = true;
    puff.mesh.position.set(position.x + Math.cos(angle) * 0.3, position.y + 0.15, position.z + Math.sin(angle) * 0.3);
    puff.drift.set(Math.cos(angle) * (1.5 + strength * 2), 0.6, Math.sin(angle) * (1.5 + strength * 2));
  });
}

function updateDust(explorer, delta) {
  for (const puff of explorer.puffs) {
    if (!puff.mesh.visible) continue;
    puff.age += delta;
    const t = puff.age / puff.life;
    if (t >= 1) {
      puff.mesh.visible = false;
      continue;
    }
    puff.mesh.position.addScaledVector(puff.drift, delta * (1 - t));
    puff.mesh.scale.setScalar(0.6 + t * 1.8);
    puff.mesh.material.opacity = 0.55 * (1 - t);
  }
}

// ----- Moving: hand-posed walk and run cycles -----

// Key poses for the left leg over one full stride; the right leg plays the same track half a stride later.
// Hip: negative swings the leg forward. Knee: positive bends. Ankle: relative to a flat foot, positive points the toes.
// Walk keys follow contact, down, passing, up for each foot.
const WALK_POSES = {
  hip: [[0, -0.42], [0.125, -0.3], [0.25, 0], [0.375, 0.22], [0.5, 0.38], [0.625, 0.25], [0.75, -0.15], [0.875, -0.45]],
  knee: [[0, 0.05], [0.125, 0.3], [0.25, 0.08], [0.375, 0.05], [0.5, 0.15], [0.625, 0.75], [0.75, 1.0], [0.875, 0.45]],
  ankle: [[0, -0.25], [0.125, 0], [0.25, 0], [0.375, 0.25], [0.5, 0.45], [0.625, 0.35], [0.75, 0.2], [0.875, -0.1]],
};
// Run keys follow stretch, recoil, passing, push-off, high point, then the swing back through: heel kick, knee drive.
const RUN_POSES = {
  hip: [[0, -0.55], [0.1, -0.25], [0.22, 0.05], [0.35, 0.55], [0.5, 0.65], [0.62, 0.35], [0.75, -0.4], [0.88, -0.95]],
  knee: [[0, 0.25], [0.1, 0.7], [0.22, 0.45], [0.35, 0.15], [0.5, 0.9], [0.62, 2.0], [0.75, 1.9], [0.88, 1.1]],
  ankle: [[0, -0.1], [0.1, 0.1], [0.22, 0.2], [0.35, 0.6], [0.5, 0.5], [0.62, 0.4], [0.75, 0.2], [0.88, 0]],
};

// Eases between neighbouring keys, wrapping round the end of the stride.
function sampleTrack(track, phase) {
  let next = track.findIndex(([key]) => key > phase);
  if (next === -1) next = 0;
  const previous = (next - 1 + track.length) % track.length;
  const [fromKey, from] = track[previous];
  const [toKey, to] = track[next];
  const span = (toKey - fromKey + 1) % 1 || 1;
  const t = ((phase - fromKey + 1) % 1) / span;
  return from + (to - from) * (1 - Math.cos(Math.PI * t)) / 2;
}

function legPose(phase, runBlend, runScale, stride, squat) {
  const pose = {};
  for (const part of ['hip', 'knee', 'ankle']) {
    const walk = sampleTrack(WALK_POSES[part], phase);
    const run = sampleTrack(RUN_POSES[part], phase) * runScale;
    pose[part] = (walk + (run - walk) * runBlend) * stride;
  }
  pose.knee = Math.max(0.04, pose.knee + 0.7 * squat);
  pose.hip -= 0.35 * squat;
  return pose;
}

// How far below the hip the sole reaches with the leg posed this way.
const legReach = ({ hip, knee }) => LEG.thigh * Math.cos(hip) + LEG.shin * Math.cos(hip + knee) + LEG.ankle;

function turnJoint(object, axis, target, rate, delta) {
  object.rotation[axis] = damp(object.rotation[axis], target, rate, delta);
}

function animateExplorer(explorer, state, delta, time) {
  const { body, pelvis, tummy, chest, legs, arms, neck, head } = explorer;
  const speed = Math.hypot(state.velocityX, state.velocityZ);
  state.idleSeconds = speed < 0.3 && state.onGround && !state.swimming ? state.idleSeconds + delta : 0;
  state.splashTimer = Math.max(0, state.splashTimer - delta);
  state.landingTimer = Math.max(0, state.landingTimer - delta);
  if (state.justLanded) {
    if (state.landingImpact > 9) kickUpDust(explorer, state.position, clamp(state.landingImpact / 25, 0, 1));
    state.justLanded = false;
  }
  updateDust(explorer, delta);
  const settle = 10;
  const limb = 22;

  if (state.swimming) {
    state.swimCycle += delta * (2.4 + speed * 0.6);
    turnJoint(body, 'x', SWIM_LEAN, 6, delta);
    body.position.y = damp(body.position.y, BODY_PIVOT, settle, delta);
    arms[0].shoulder.rotation.x = state.swimCycle;
    arms[1].shoulder.rotation.x = state.swimCycle + Math.PI;
    for (const arm of arms) {
      turnJoint(arm.shoulder, 'z', 0, settle, delta);
      turnJoint(arm.elbow, 'x', -0.35, settle, delta);
    }
    legs.forEach((leg, i) => {
      const kick = Math.sin(state.swimCycle * 2 + i * Math.PI);
      turnJoint(leg.hip, 'x', kick * 0.35, limb, delta);
      turnJoint(leg.knee, 'x', 0.25 + Math.max(0, kick) * 0.35, limb, delta);
      turnJoint(leg.ankle, 'x', 0.5, limb, delta);
    });
    for (const part of [pelvis, tummy, chest]) {
      turnJoint(part, 'y', 0, settle, delta);
      turnJoint(part, 'x', 0, settle, delta);
    }
    turnJoint(neck, 'x', -0.95, settle, delta);
    explorer.face.update(delta, time, state.splashTimer > 0 ? 'gasp' : 'neutral');
    return;
  }

  // Swim strokes leave the arms spun through whole turns; fold them back into one before easing home.
  for (const arm of arms) arm.shoulder.rotation.x = Math.atan2(Math.sin(arm.shoulder.rotation.x), Math.cos(arm.shoulder.rotation.x));
  turnJoint(body, 'x', 0, 8, delta);

  // A walk below jogging pace, then the run cycle, which stretches out further as he speeds up to a sprint.
  const stride = clamp(speed / 1.2, 0, 1);
  const runBlend = smoothstep(3.2, 5, speed);
  const sprint = smoothstep(5.5, PLAYER.runSpeed, speed);
  const runScale = 0.72 + 0.28 * sprint;
  const strideLength = 1.4 + 0.32 * speed;
  state.gaitPhase = (state.gaitPhase + (speed * delta) / strideLength) % 1;
  const squat = state.crouchTimer > 0 ? 1 : clamp(state.landingTimer / 0.3, 0, 1) * clamp(state.landingImpact / 18, 0.35, 1);
  const phases = [state.gaitPhase, (state.gaitPhase + 0.5) % 1];

  if (state.onGround) {
    const poses = phases.map((phase) => legPose(phase, runBlend, runScale, stride, squat));
    legs.forEach((leg, i) => {
      turnJoint(leg.hip, 'x', poses[i].hip, 30, delta);
      turnJoint(leg.knee, 'x', poses[i].knee, 30, delta);
      turnJoint(leg.ankle, 'x', -(poses[i].hip + poses[i].knee) + poses[i].ankle, 30, delta);
    });
    // The lower foot stays on the ground, which gives the walk its bob; the run adds the hang time between steps.
    const halfStride = (state.gaitPhase * 2) % 1;
    const hangTime = halfStride > 0.2 && halfStride < 0.7 ? Math.sin((Math.PI * (halfStride - 0.2)) / 0.5) * 0.07 * runBlend * stride : 0;
    const breathe = Math.sin(time * 1.8) * 0.004 * (1 - stride);
    const height = LEG.hipDrop + Math.max(legReach(poses[0]), legReach(poses[1])) + hangTime + breathe;
    body.position.y = damp(body.position.y, height, 25, delta);
  } else {
    body.position.y = damp(body.position.y, BODY_PIVOT, 10, delta);
    const rising = state.velocityY > 0;
    const falling = state.velocityY < -9;
    const flail = Math.sin(time * 14);
    const pose = rising ? [[-0.9, 1.5], [0.25, 0.5]] : falling ? [[flail * 0.5 - 0.3, 0.7], [-flail * 0.5 - 0.3, 0.7]] : [[-0.3, 0.5], [0.1, 0.3]];
    legs.forEach((leg, i) => {
      turnJoint(leg.hip, 'x', pose[i][0], limb, delta);
      turnJoint(leg.knee, 'x', pose[i][1], limb, delta);
      turnJoint(leg.ankle, 'x', 0.2, limb, delta);
    });
  }

  // Arms swing against the leg on the same side: loose for the walk, elbows bent and pumping for the run.
  const falling = !state.onGround && state.velocityY < -9;
  const swing = (0.35 + (0.75 * runScale - 0.35) * runBlend) * stride;
  arms.forEach((arm, i) => {
    const side = i === 0 ? -1 : 1;
    const back = Math.cos(phases[i] * Math.PI * 2);
    let shoulderX = back * swing + 0.3 * squat;
    let shoulderZ = side * (0.07 + 0.05 * runBlend);
    let elbow = -(0.15 + 0.25 * Math.max(0, -back) * stride) * (1 - runBlend) - (1.35 + 0.2 * back) * runBlend * stride;
    if (!state.onGround) {
      shoulderX = falling ? -2.3 + Math.sin(time * 14 + i * Math.PI) * 0.6 : state.velocityY > 0 ? (i === 0 ? -0.9 : 0.4) : -0.3;
      shoulderZ = side * (falling ? 0.75 : 0.45);
      elbow = -0.5;
    }
    turnJoint(arm.shoulder, 'x', shoulderX, limb, delta);
    turnJoint(arm.shoulder, 'z', shoulderZ, settle, delta);
    turnJoint(arm.elbow, 'x', elbow, limb, delta);
    turnJoint(arm.wrist, 'x', -elbow * 0.15, settle, delta);
  });

  // Hips turn toward the leading leg and the chest twists back; the lean grows with speed.
  const hipTurn = Math.cos(state.gaitPhase * Math.PI * 2) * (0.08 + 0.06 * runBlend) * stride;
  const lean = 0.05 * stride + 0.17 * runBlend * stride + 0.06 * sprint + 0.25 * squat;
  turnJoint(pelvis, 'y', hipTurn, limb, delta);
  turnJoint(pelvis, 'z', Math.sin(state.gaitPhase * Math.PI * 2) * 0.04 * stride, limb, delta);
  turnJoint(pelvis, 'x', 0, settle, delta);
  turnJoint(tummy, 'y', -0.9 * hipTurn, limb, delta);
  turnJoint(chest, 'y', -0.9 * hipTurn, limb, delta);
  turnJoint(tummy, 'x', lean * 0.45, settle, delta);
  turnJoint(chest, 'x', lean * 0.55 + Math.sin(time * 1.8) * 0.01 * (1 - stride), settle, delta);

  if (stride < 0.05) {
    state.glanceTimer -= delta;
    if (state.glanceTimer <= 0) {
      state.glanceAngle = state.glanceAngle === 0 ? (Math.sin(time * 7.7) > 0 ? 0.55 : -0.55) : 0;
      state.glanceTimer = state.glanceAngle === 0 ? 3 + Math.abs(Math.sin(time * 3.1)) * 4 : 1.3;
    }
  } else {
    state.glanceAngle = 0;
  }
  turnJoint(neck, 'x', -lean * 0.6, settle, delta);
  turnJoint(head, 'y', state.glanceAngle, 4, delta);

  let mood = 'neutral';
  if (falling) mood = 'yelp';
  else if (sprint > 0.6) mood = 'determined';
  else if (state.idleSeconds > 3.5) mood = 'smile';
  explorer.face.update(delta, time, mood);
}
