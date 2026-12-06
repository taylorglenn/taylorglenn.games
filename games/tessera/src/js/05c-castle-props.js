// ===== Furnishings =====
// Props are built facing south (+z) around their own floor-level origin, then turned to face into the room.
// `facing` is a compass letter (n, e, s, w) or an angle in radians.

const FACING_ROTATION = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };
const BOOK_COLORS = ['bookRed', 'bookGreen', 'bookBlue', 'bookBrown'];

function turned(geometry, x, z, angle) {
  return geometry.applyMatrix4(new THREE.Matrix4().makeRotationY(angle).setPosition(x, 0, z));
}

function chairParts() {
  const legs = [-0.22, 0.22].flatMap((x) => [-0.22, 0.22].map((z) => box(0.06, 0.46, 0.06, { x, y: 0.23, z })));
  return mergeGeometries([box(0.55, 0.08, 0.55, { y: 0.48 }), box(0.55, 0.72, 0.08, { y: 0.88, z: -0.24 }), ...legs]);
}

function placeProp(bins, kind, x, y, z, facing = 's', options = {}) {
  const rotation = typeof facing === 'number' ? facing : FACING_ROTATION[facing];
  const matrix = new THREE.Matrix4().makeRotationY(rotation).setPosition(x, y, z);
  const cos = Math.abs(Math.cos(rotation));
  const sin = Math.abs(Math.sin(rotation));
  // Collision boxes stay axis-aligned, so a turned prop gets the box that covers its turned footprint.
  const toWorldBox = (width, height, depth, offsetX, offsetZ, base) => {
    const cx = x + offsetX * Math.cos(rotation) + offsetZ * Math.sin(rotation);
    const cz = z - offsetX * Math.sin(rotation) + offsetZ * Math.cos(rotation);
    const halfX = (cos * width + sin * depth) / 2;
    const halfZ = (sin * width + cos * depth) / 2;
    return { minX: cx - halfX, maxX: cx + halfX, minY: y + base, maxY: y + base + height, minZ: cz - halfZ, maxZ: cz + halfZ };
  };
  const prop = {
    add(material, geometry) {
      geometry.applyMatrix4(matrix);
      bins.add(material, geometry);
    },
    solid(width, height, depth, { offsetX = 0, offsetZ = 0, base = 0 } = {}) {
      if (options.solid === false) return;
      addWall({ ...toWorldBox(width, height, depth, offsetX, offsetZ, base), isProp: true }, { blocksCamera: false });
    },
    platform(width, height, depth) {
      addSlab(toWorldBox(width, height, depth, 0, 0, 0));
    },
    light(localX, localY, localZ, strength = 1, color = PALETTE.torchLight) {
      const point = new THREE.Vector3(localX, localY, localZ).applyMatrix4(matrix);
      TORCH_SPOTS.push({ x: point.x, y: point.y, z: point.z, strength, color });
    },
  };
  PROP_BUILDERS[kind](prop, options);
}

const PROP_BUILDERS = {
  longTable(p, { length = 10 }) {
    p.add('wood', box(1.7, 0.14, length, { y: 0.86 }));
    for (const z of [-length / 2 + 0.4, 0, length / 2 - 0.4]) {
      for (const x of [-0.65, 0.65]) p.add('woodDark', box(0.14, 0.8, 0.14, { x, y: 0.4, z }));
    }
    for (const side of [-1, 1]) {
      p.add('wood', box(0.45, 0.1, length - 0.6, { x: side * 1.3, y: 0.48 }));
      for (const z of [-length / 2 + 0.6, length / 2 - 0.6]) p.add('woodDark', box(0.1, 0.45, 0.35, { x: side * 1.3, y: 0.22, z }));
    }
    for (let z = -length / 2 + 1.5; z < length / 2 - 1; z += 2.5) {
      p.add('wax', cylinder(0.05, 0.05, 0.24, 5, { y: 1.05, z }));
      p.add('flame', ico(0.06, { y: 1.22, z, sy: 1.5 }));
    }
    p.solid(3.2, 1.0, length);
  },
  table(p, { width = 2.4, depth = 1.4 }) {
    p.add('wood', box(width, 0.12, depth, { y: 0.84 }));
    for (const x of [-width / 2 + 0.15, width / 2 - 0.15]) {
      for (const z of [-depth / 2 + 0.15, depth / 2 - 0.15]) p.add('woodDark', box(0.12, 0.8, 0.12, { x, y: 0.4, z }));
    }
    p.solid(width, 0.95, depth);
  },
  roundTable(p, { radius = 2.0, seats = 8 }) {
    p.add('wood', cylinder(radius, radius, 0.14, 18, { y: 0.84 }));
    p.add('woodDark', cylinder(0.3, 0.5, 0.8, 8, { y: 0.4 }));
    for (let k = 0; k < seats; k++) {
      const angle = (k / seats) * Math.PI * 2;
      p.add('woodDark', turned(chairParts(), Math.sin(angle) * (radius + 0.55), Math.cos(angle) * (radius + 0.55), angle + Math.PI));
    }
    p.add('wax', cylinder(0.08, 0.08, 0.3, 6, { y: 1.06 }));
    p.add('flame', ico(0.08, { y: 1.28, sy: 1.5 }));
    p.solid(radius * 2 + 1.2, 1.0, radius * 2 + 1.2);
  },
  chair(p) {
    p.add('woodDark', chairParts());
    p.solid(0.6, 1.0, 0.6);
  },
  armchair(p) {
    p.add('clothGreen', box(0.9, 0.45, 0.9, { y: 0.35 }));
    p.add('clothGreen', box(0.9, 0.75, 0.2, { y: 0.9, z: -0.35 }));
    for (const x of [-0.45, 0.45]) p.add('woodDark', box(0.12, 0.6, 0.9, { x, y: 0.45 }));
    p.solid(1.0, 1.2, 1.0);
  },
  throne(p) {
    p.add('wood', box(1.5, 0.55, 1.2, { y: 0.28 }));
    p.add('clothRed', box(1.2, 0.12, 1.0, { y: 0.61 }));
    p.add('wood', box(1.5, 2.6, 0.3, { y: 1.3, z: -0.5 }));
    p.add('clothRed', box(1.1, 1.8, 0.05, { y: 1.5, z: -0.33 }));
    for (const x of [-0.7, 0.7]) {
      p.add('wood', box(0.2, 0.5, 1.1, { x, y: 0.85 }));
      p.add('gold', ico(0.13, { x, y: 2.75, z: -0.5 }));
    }
    p.add('gold', cone(0.22, 0.45, 4, { y: 2.85, z: -0.5, ry: Math.PI / 4 }));
    p.solid(1.6, 2.8, 1.3);
  },
  dais(p, { width = 8, depth = 2.2, height = 0.45 }) {
    p.add('stoneDark', box(width, height, depth, { y: height / 2 }));
    p.add('carpet', box(width - 0.4, 0.03, depth - 0.3, { y: height + 0.015 }));
    p.platform(width, height, depth);
  },
  bed(p, { cover = 'clothRed', canopy = false }) {
    p.add('woodDark', box(1.8, 0.4, 2.3, { y: 0.2 }));
    p.add('bedding', box(1.7, 0.25, 2.2, { y: 0.52 }));
    p.add(cover, box(1.74, 0.1, 1.5, { y: 0.66, z: 0.35 }));
    p.add('bedding', box(1.3, 0.18, 0.4, { y: 0.72, z: -0.82 }));
    p.add('woodDark', box(1.9, 1.15, 0.12, { y: 0.58, z: -1.15 }));
    if (canopy) {
      for (const x of [-0.9, 0.9]) {
        for (const z of [-1.1, 1.1]) p.add('woodDark', box(0.12, 2.6, 0.12, { x, y: 1.3, z }));
      }
      p.add(cover, box(1.95, 0.08, 2.35, { y: 2.6 }));
      for (const x of [-0.95, 0.95]) p.add(cover, box(0.04, 1.4, 2.3, { x, y: 1.9 }));
    }
    p.solid(1.9, canopy ? 2.6 : 0.8, 2.4);
  },
  bookshelf(p, { length = 4, height = 3.2 }) {
    p.add('woodDark', box(length, height, 0.5, { y: height / 2 }));
    let pick = Math.floor(length * 7 + height * 3);
    for (let shelfY = 0.3; shelfY + 0.55 < height; shelfY += 0.72) {
      let x = -length / 2 + 0.12;
      while (x < length / 2 - 0.2) {
        const width = 0.22 + ((pick * 37) % 5) * 0.06;
        const bookHeight = 0.4 + ((pick * 13) % 3) * 0.06;
        p.add(BOOK_COLORS[pick % BOOK_COLORS.length], box(Math.min(width, length / 2 - 0.1 - x), bookHeight, 0.08, {
          x: x + width / 2, y: shelfY + bookHeight / 2, z: 0.24,
        }));
        x += width + 0.03;
        pick++;
      }
      p.add('wood', box(length - 0.1, 0.05, 0.1, { y: shelfY - 0.03, z: 0.24 }));
    }
    p.solid(length, height, 0.5);
  },
  barrel(p) {
    p.add('wood', cylinder(0.42, 0.42, 1.0, 10, { y: 0.5 }));
    for (const y of [0.18, 0.82]) p.add('iron', cylinder(0.44, 0.44, 0.07, 10, { y }));
    p.solid(0.9, 1.0, 0.9);
  },
  barrels(p) {
    for (const [x, z] of [[-0.5, 0], [0.48, 0.1], [0, 0.82]]) {
      p.add('wood', cylinder(0.42, 0.42, 1.0, 10, { x, y: 0.5, z }));
      for (const y of [0.18, 0.82]) p.add('iron', cylinder(0.44, 0.44, 0.07, 10, { x, y, z }));
    }
    p.add('wood', cylinder(0.38, 0.38, 0.9, 10, { y: 1.45, z: 0.3 }));
    p.solid(2.0, 1.9, 1.9, { offsetZ: 0.3 });
  },
  barrelRack(p, { length = 6 }) {
    p.add('woodDark', box(1.6, 0.15, length, { y: 0.08 }));
    for (let z = -length / 2 + 0.55; z < length / 2 - 0.3; z += 1.0) {
      for (const y of [0.55, 1.45]) {
        p.add('wood', cylinder(0.42, 0.42, 1.3, 10, { y, z, rx: Math.PI / 2, ry: Math.PI / 2 }));
        p.add('iron', cylinder(0.44, 0.44, 0.07, 10, { y, z, x: 0.45, rz: Math.PI / 2 }));
      }
    }
    p.solid(1.6, 1.9, length);
  },
  crates(p) {
    p.add('wood', box(1.0, 1.0, 1.0, { x: -0.55, y: 0.5 }));
    p.add('wood', box(0.9, 0.9, 0.9, { x: 0.5, y: 0.45, z: 0.15, ry: 0.3 }));
    p.add('wood', box(0.75, 0.75, 0.75, { x: -0.4, y: 1.38, z: 0.05, ry: -0.2 }));
    for (const x of [-0.55]) p.add('woodDark', box(1.02, 0.08, 1.02, { x, y: 0.5 }));
    p.solid(2.1, 1.8, 1.2);
  },
  sacks(p) {
    for (const [x, z, s] of [[-0.4, 0, 1], [0.35, 0.15, 0.9], [0, -0.1, 0.8]]) {
      p.add('bedding', ico(0.42 * s, { x, y: 0.3 * s + (s < 0.85 ? 0.45 : 0), z, sy: 0.75 }, 1));
    }
    p.solid(1.4, 1.0, 1.0);
  },
  hearth(p, { size = 'large' }) {
    const width = size === 'large' ? 3.6 : 2.4;
    const opening = size === 'large' ? 1.6 : 1.2;
    p.add('stoneDark', box(width, 4.4, 0.5, { y: 2.2, z: -0.25 }));
    for (const x of [-width / 2 + 0.3, width / 2 - 0.3]) p.add('stone', box(0.6, opening, 0.9, { x, y: opening / 2, z: 0.2 }));
    p.add('stone', box(width + 0.3, 0.3, 1.1, { y: opening + 0.15, z: 0.2 }));
    p.add('stoneDark', box(width - 0.6, 0.12, 0.8, { y: 0.06, z: 0.2 }));
    p.add('coals', box(width - 1.4, 0.12, 0.5, { y: 0.15, z: 0.15 }));
    for (const x of [-0.35, 0.35]) p.add('woodDark', cylinder(0.11, 0.11, 0.9, 6, { x, y: 0.28, z: 0.2, rz: Math.PI / 2, ry: x * 0.8 }));
    for (const [x, s] of [[-0.25, 0.22], [0.2, 0.28], [0, 0.18]]) p.add('flame', ico(s, { x, y: 0.5, z: 0.18, sy: 1.8 }));
    p.light(0, 0.8, 0.8, 1.7);
    p.solid(width, 1.2, 1.1, { offsetZ: 0.1 });
  },
  banner(p, { color = 'clothRed', length = 3.2, top = 3.9 }) {
    p.add('iron', cylinder(0.04, 0.04, 1.5, 4, { y: top, z: 0.06, rz: Math.PI / 2 }));
    p.add(color, box(1.2, length, 0.05, { y: top - length / 2 - 0.08, z: 0.06 }));
    p.add('gold', box(1.24, 0.12, 0.06, { y: top - length - 0.08, z: 0.06 }));
    p.add('gold', box(0.38, 0.38, 0.06, { y: top - length * 0.42, z: 0.08, rz: Math.PI / 4 }));
  },
  chandelier(p, { hang = 3.5 }) {
    p.add('iron', shaped(new THREE.TorusGeometry(0.95, 0.05, 4, 16), { y: hang, rx: Math.PI / 2 }));
    p.add('iron', cylinder(0.03, 0.03, 1.2, 4, { y: hang + 0.6 }));
    for (let k = 0; k < 6; k++) {
      const angle = (k / 6) * Math.PI * 2;
      const x = Math.sin(angle) * 0.95;
      const z = Math.cos(angle) * 0.95;
      p.add('wax', cylinder(0.05, 0.05, 0.22, 5, { x, y: hang + 0.13, z }));
      p.add('flame', ico(0.06, { x, y: hang + 0.3, z, sy: 1.5 }));
    }
    p.light(0, hang, 0, 1.3);
  },
  armorStand(p) {
    p.add('woodDark', box(0.6, 0.1, 0.6, { y: 0.05 }));
    for (const x of [-0.13, 0.13]) p.add('iron', box(0.14, 0.85, 0.16, { x, y: 0.5 }));
    p.add('iron', box(0.56, 0.75, 0.32, { y: 1.3 }));
    p.add('iron', box(0.8, 0.18, 0.34, { y: 1.62 }));
    for (const x of [-0.36, 0.36]) p.add('iron', box(0.13, 0.6, 0.16, { x, y: 1.25 }));
    p.add('iron', ico(0.21, { y: 1.95 }, 1));
    p.add('clothRed', cone(0.06, 0.35, 4, { y: 2.25 }));
    p.solid(0.8, 2.2, 0.6);
  },
  weaponRack(p) {
    for (const y of [0.4, 1.6]) p.add('woodDark', box(2.2, 0.12, 0.25, { y, z: 0.12 }));
    for (let x = -0.8; x <= 0.81; x += 0.4) {
      p.add('woodDark', cylinder(0.035, 0.035, 2.3, 4, { x, y: 1.15, z: 0.12 }));
      p.add('iron', cone(0.07, 0.28, 4, { x, y: 2.43, z: 0.12 }));
    }
    p.add('iron', cylinder(0.32, 0.32, 0.06, 8, { x: 0.65, y: 1.0, z: 0.28, rx: Math.PI / 2 }));
    p.solid(2.2, 2.5, 0.45);
  },
  carpet(p, { width = 2.4, length = 12, color = 'carpet' }) {
    p.add(color, box(width, 0.03, length, { y: 0.015 }));
    for (const x of [-width / 2 + 0.12, width / 2 - 0.12]) p.add('gold', box(0.08, 0.035, length - 0.1, { x, y: 0.017 }));
  },
  rug(p, { width = 2.6, length = 3.4, color = 'clothBlue' }) {
    p.add(color, box(width, 0.03, length, { y: 0.015 }));
  },
  pillar(p) {
    p.add('stone', cylinder(0.5, 0.6, 4.5, 10, { y: 2.25 }));
    p.add('stoneDark', box(1.3, 0.3, 1.3, { y: 0.15 }));
    p.add('stoneDark', box(1.2, 0.3, 1.2, { y: 4.35 }));
    p.solid(1.3, 4.5, 1.3);
  },
  sarcophagus(p) {
    p.add('stone', box(1.1, 0.8, 2.4, { y: 0.4 }));
    p.add('stoneDark', box(1.25, 0.16, 2.55, { y: 0.88 }));
    p.add('stone', box(0.5, 0.18, 1.5, { y: 1.04, z: 0.2 }));
    p.add('stone', ico(0.2, { y: 1.1, z: -0.8 }));
    p.solid(1.25, 1.1, 2.55);
  },
  goldPile(p, { size = 1 }) {
    p.add('gold', cone(0.9 * size, 0.7 * size, 7, { y: 0.35 * size }));
    p.add('gold', cone(0.6 * size, 0.5 * size, 6, { x: 0.7 * size, y: 0.25 * size, z: 0.3 }));
    p.add('gold', cone(0.5 * size, 0.4 * size, 6, { x: -0.6 * size, y: 0.2 * size, z: 0.5 * size }));
    for (let k = 0; k < 7; k++) p.add('gold', cylinder(0.12, 0.12, 0.03, 8, { x: Math.cos(k * 2.4) * 1.2 * size, y: 0.02, z: Math.sin(k * 2.4) * 1.2 * size }));
  },
  chest(p, { treasure = false }) {
    p.add('wood', box(1.1, 0.6, 0.7, { y: 0.3 }));
    p.add('woodDark', box(1.12, 0.22, 0.72, { y: 0.71 }));
    for (const x of [-0.35, 0.35]) p.add('iron', box(0.08, 0.84, 0.74, { x, y: 0.42 }));
    if (treasure) {
      p.add('gold', box(0.9, 0.12, 0.5, { y: 0.88 }));
      p.add('gold', ico(0.12, { x: 0.2, y: 0.98 }));
    }
    p.solid(1.1, 0.9, 0.7);
  },
  crownPedestal(p) {
    p.add('stone', cylinder(0.35, 0.45, 1.1, 8, { y: 0.55 }));
    p.add('clothRed', box(0.6, 0.12, 0.6, { y: 1.16 }));
    p.add('gold', cylinder(0.22, 0.2, 0.16, 10, { y: 1.31 }));
    for (let k = 0; k < 6; k++) {
      const angle = (k / 6) * Math.PI * 2;
      p.add('gold', cone(0.05, 0.16, 4, { x: Math.sin(angle) * 0.2, y: 1.47, z: Math.cos(angle) * 0.2 }));
    }
    p.solid(0.9, 1.5, 0.9);
  },
  cauldron(p) {
    p.add('iron', cylinder(0.75, 0.5, 0.85, 10, { y: 0.62 }));
    p.add('potionGreen', cylinder(0.7, 0.7, 0.04, 10, { y: 1.02 }));
    for (let k = 0; k < 3; k++) p.add('iron', box(0.08, 0.3, 0.08, { x: Math.sin(k * 2.1) * 0.45, y: 0.15, z: Math.cos(k * 2.1) * 0.45 }));
    p.add('flame', ico(0.18, { y: 0.15, sy: 1.4 }));
    for (const [x, z] of [[0.2, 0.1], [-0.25, -0.15]]) p.add('potionGreen', ico(0.1, { x, y: 1.12, z }));
    p.light(0, 1.4, 0, 0.9);
    p.solid(1.6, 1.1, 1.6);
  },
  potionShelf(p, { length = 3 }) {
    for (const x of [-length / 2, length / 2]) p.add('woodDark', box(0.08, 2.5, 0.4, { x, y: 1.25 }));
    const glows = ['potionGreen', 'potionPurple', 'potionBlue'];
    [0.9, 1.6, 2.3].forEach((y, row) => {
      p.add('woodDark', box(length, 0.06, 0.4, { y }));
      for (let x = -length / 2 + 0.3, k = row; x < length / 2 - 0.2; x += 0.36, k++) {
        p.add(glows[k % 3], cylinder(0.08, 0.11, 0.28, 6, { x, y: y + 0.17 }));
      }
    });
    p.solid(length, 2.5, 0.45);
  },
  globe(p) {
    p.add('woodDark', cylinder(0.08, 0.25, 0.9, 6, { y: 0.45 }));
    p.add('bookBlue', ico(0.42, { y: 1.3 }, 1));
    p.add('leaf', ico(0.3, { x: 0.15, y: 1.38, z: 0.18, sx: 0.8, sy: 0.6 }));
    p.add('bronze', shaped(new THREE.TorusGeometry(0.48, 0.03, 4, 16), { y: 1.3, rz: 0.4 }));
    p.solid(1.0, 1.75, 1.0);
  },
  mapTable(p) {
    PROP_BUILDERS.table(p, { width: 3.2, depth: 2.2 });
    p.add('parchment', box(2.8, 0.02, 1.8, { y: 0.91 }));
    for (const [x, z, color] of [[-0.6, 0.2, 'clothRed'], [0.5, -0.3, 'clothBlue'], [0.9, 0.5, 'clothRed']]) p.add(color, cone(0.07, 0.25, 4, { x, y: 1.04, z }));
  },
  desk(p) {
    PROP_BUILDERS.table(p, { width: 1.6, depth: 0.9 });
    p.add('bookRed', box(0.35, 0.08, 0.25, { x: -0.4, y: 0.94 }));
    p.add('parchment', box(0.5, 0.01, 0.35, { x: 0.25, y: 0.905 }));
    p.add('wax', cylinder(0.04, 0.04, 0.18, 5, { x: 0.6, y: 0.99, z: -0.25 }));
    p.add('flame', ico(0.05, { x: 0.6, y: 1.13, z: -0.25, sy: 1.5 }));
    p.add('woodDark', turned(chairParts(), 0, -0.85, 0));
  },
  portrait(p, { color = 'bookGreen' }) {
    p.add('gold', box(1.4, 1.8, 0.08, { y: 2.3, z: 0.04 }));
    p.add(color, box(1.15, 1.5, 0.1, { y: 2.3, z: 0.05 }));
    p.add('skinTone', ico(0.25, { y: 2.45, z: 0.12, sz: 0.3 }));
  },
  bench(p, { length = 3 }) {
    p.add('wood', box(length, 0.1, 0.5, { y: 0.48 }));
    for (const x of [-length / 2 + 0.25, length / 2 - 0.25]) p.add('woodDark', box(0.1, 0.45, 0.4, { x, y: 0.22 }));
    p.solid(length, 0.55, 0.5);
  },
  railing(p, { length = 4 }) {
    p.add('woodDark', box(0.12, 0.1, length, { y: 1.0 }));
    for (let z = -length / 2 + 0.1; z <= length / 2; z += 1.0) p.add('woodDark', box(0.08, 1.0, 0.08, { y: 0.5, z }));
    p.solid(0.2, 1.1, length);
  },
  well(p) {
    p.add('stone', shaped(new THREE.CylinderGeometry(1.35, 1.45, 1.0, 12, 1, true), { y: 0.5 }));
    p.add('stoneDark', shaped(new THREE.TorusGeometry(1.38, 0.12, 4, 12), { y: 1.0, rx: Math.PI / 2 }));
    p.add('water', cylinder(1.3, 1.3, 0.05, 12, { y: 0.35 }));
    for (const x of [-1.3, 1.3]) p.add('woodDark', box(0.18, 2.7, 0.18, { x, y: 1.35 }));
    p.add('woodDark', cylinder(0.08, 0.08, 2.8, 6, { y: 2.3, rz: Math.PI / 2 }));
    p.add('roof', cone(2.0, 1.0, 4, { y: 3.1, ry: Math.PI / 4, sx: 1.0, sz: 0.7 }));
    p.add('wood', cylinder(0.2, 0.16, 0.3, 8, { y: 1.7 }));
    p.solid(2.9, 1.1, 2.9);
  },
  dummy(p) {
    p.add('woodDark', cylinder(0.08, 0.1, 1.8, 6, { y: 0.9 }));
    p.add('hay', cylinder(0.32, 0.36, 0.9, 8, { y: 1.3 }));
    p.add('hay', ico(0.24, { y: 1.95 }));
    p.add('woodDark', cylinder(0.05, 0.05, 1.4, 5, { y: 1.5, rz: Math.PI / 2 }));
    p.solid(0.7, 2.1, 0.7);
  },
  hayBale(p) {
    p.add('hay', box(1.4, 0.7, 0.9, { x: -0.1, y: 0.35 }));
    p.add('hay', box(1.4, 0.7, 0.9, { x: 0.1, y: 0.35, z: 0.95, ry: 0.1 }));
    p.add('hay', box(1.4, 0.7, 0.9, { y: 1.05, z: 0.45, ry: -0.15 }));
    p.solid(1.6, 1.4, 1.9, { offsetZ: 0.45 });
  },
  hay(p) {
    p.add('hay', ico(0.8, { y: 0.1, sx: 1.2, sy: 0.25 }, 1));
  },
  bucket(p) {
    p.add('wood', cylinder(0.22, 0.18, 0.35, 8, { y: 0.17 }));
    p.add('iron', cylinder(0.23, 0.23, 0.04, 8, { y: 0.26 }));
  },
  anvil(p) {
    p.add('woodDark', cylinder(0.32, 0.36, 0.5, 8, { y: 0.25 }));
    p.add('iron', box(0.35, 0.3, 0.28, { y: 0.65 }));
    p.add('iron', box(0.85, 0.22, 0.34, { y: 0.9 }));
    p.add('iron', cone(0.12, 0.35, 4, { x: 0.58, y: 0.92, rz: -Math.PI / 2 }));
    p.solid(1.0, 1.0, 0.6);
  },
  forge(p) {
    p.add('stone', box(2.4, 1.0, 1.6, { y: 0.5 }));
    p.add('coals', box(1.8, 0.08, 1.1, { y: 1.04 }));
    for (const [x, z, s] of [[-0.4, 0.1, 0.22], [0.3, -0.1, 0.26], [0.0, 0.25, 0.18]]) p.add('flame', ico(s, { x, y: 1.2, z, sy: 1.6 }));
    p.add('stoneDark', box(2.2, 0.8, 1.4, { y: 3.1, z: -0.1 }));
    p.add('stoneDark', box(0.9, 1.6, 0.9, { y: 4.2, z: -0.2 }));
    p.light(0, 1.5, 0.3, 1.6);
    p.solid(2.4, 1.1, 1.6);
  },
  cart(p) {
    p.add('wood', box(1.8, 0.35, 3.0, { y: 0.9 }));
    for (const x of [-1.0, 1.0]) p.add('woodDark', cylinder(0.55, 0.55, 0.12, 10, { x, y: 0.55, z: 0.5, rz: Math.PI / 2 }));
    for (const x of [-0.5, 0.5]) p.add('woodDark', box(0.1, 0.1, 2.2, { x, y: 0.75, z: -2.4 }));
    p.add('hay', box(1.6, 0.5, 2.6, { y: 1.32 }));
    p.solid(2.2, 1.6, 3.2);
  },
  flowerBed(p, { length = 4 }) {
    p.add('stoneDark', box(1.4, 0.3, length + 0.2, { y: 0.15 }));
    p.add('soil', box(1.2, 0.08, length, { y: 0.33 }));
    const colors = ['flowerRed', 'flowerYellow', 'flowerPurple'];
    for (let z = -length / 2 + 0.3, k = 0; z < length / 2; z += 0.45, k++) {
      for (const x of [-0.3, 0.3]) {
        p.add('leaf', ico(0.16, { x, y: 0.45, z, sy: 0.7 }));
        p.add(colors[(k + (x > 0 ? 1 : 0)) % 3], ico(0.09, { x, y: 0.6, z }));
      }
    }
    p.solid(1.4, 0.4, length);
  },
  pew(p, { length = 3.2 }) {
    p.add('wood', box(length, 0.1, 0.55, { y: 0.46 }));
    p.add('wood', box(length, 0.7, 0.08, { y: 0.85, z: -0.25 }));
    for (const x of [-length / 2, length / 2]) p.add('woodDark', box(0.08, 0.95, 0.6, { x, y: 0.47 }));
    p.solid(length, 1.0, 0.6);
  },
  altar(p) {
    p.add('stone', box(2.4, 1.1, 1.0, { y: 0.55 }));
    p.add('clothRed', box(2.5, 0.05, 1.1, { y: 1.12 }));
    p.add('gold', box(0.1, 0.9, 0.1, { y: 1.6 }));
    p.add('gold', box(0.5, 0.1, 0.1, { y: 1.8 }));
    for (const x of [-0.9, 0.9]) {
      p.add('wax', cylinder(0.06, 0.06, 0.35, 6, { x, y: 1.32 }));
      p.add('flame', ico(0.07, { x, y: 1.55, sy: 1.5 }));
    }
    p.light(0, 1.8, 0.4, 0.8);
    p.solid(2.4, 1.2, 1.0);
  },
  candles(p) {
    for (const [x, z, h] of [[0, 0, 0.5], [0.2, 0.15, 0.35], [-0.18, 0.1, 0.4], [0.1, -0.2, 0.25], [-0.15, -0.15, 0.3]]) {
      p.add('wax', cylinder(0.05, 0.05, h, 5, { x, y: h / 2, z }));
      p.add('flame', ico(0.05, { x, y: h + 0.07, z, sy: 1.5 }));
    }
    p.light(0, 0.7, 0, 0.55);
  },
  bell(p) {
    p.add('bronze', cylinder(0.35, 0.9, 1.3, 12, { y: 2.95 }));
    p.add('bronze', ico(0.15, { y: 2.25 }));
    p.add('woodDark', box(2.6, 0.25, 0.3, { y: 3.8 }));
    for (const x of [-1.2, 1.2]) p.add('woodDark', box(0.25, 3.9, 0.25, { x, y: 1.95 }));
    p.solid(2.6, 4, 1.0);
  },
  winch(p) {
    p.add('woodDark', cylinder(0.7, 0.7, 5, 10, { y: 1.2, rz: Math.PI / 2 }));
    for (const x of [-2.2, -1.2, 0, 1.2, 2.2]) p.add('iron', cylinder(0.73, 0.73, 0.12, 10, { x, y: 1.2, rz: Math.PI / 2 }));
    for (const x of [-2.7, 2.7]) p.add('wood', box(0.3, 1.9, 0.8, { x, y: 0.95 }));
    p.solid(5.8, 2.0, 1.6);
  },
  telescope(p) {
    for (let k = 0; k < 3; k++) {
      const angle = (k / 3) * Math.PI * 2;
      p.add('woodDark', cylinder(0.03, 0.04, 1.6, 4, { x: Math.sin(angle) * 0.3, y: 0.75, z: Math.cos(angle) * 0.3, rx: Math.cos(angle) * 0.2, rz: -Math.sin(angle) * 0.2 }));
    }
    p.add('bronze', cylinder(0.11, 0.2, 2.2, 8, { y: 1.9, z: -0.3, rx: -0.75 }));
    p.solid(1.0, 1.8, 1.0);
  },
  flagpole(p, { color = 'clothRed', height = 7 }) {
    p.add('woodDark', cylinder(0.07, 0.1, height, 6, { y: height / 2 }));
    p.add(color, box(1.8, 1.1, 0.05, { x: 0.95, y: height - 0.7 }));
    p.add('gold', ico(0.13, { y: height + 0.1 }));
    p.solid(0.4, height, 0.4);
  },
  brazier(p) {
    p.add('iron', cylinder(0.1, 0.22, 1.1, 6, { y: 0.55 }));
    p.add('iron', cylinder(0.55, 0.3, 0.35, 8, { y: 1.27 }));
    p.add('coals', cylinder(0.48, 0.48, 0.05, 8, { y: 1.42 }));
    for (const [x, z, s] of [[0, 0, 0.3], [0.2, 0.15, 0.2], [-0.2, -0.1, 0.22]]) p.add('flame', ico(s, { x, y: 1.62, z, sy: 1.6 }));
    p.light(0, 2.0, 0, 1.4);
    p.solid(0.9, 1.6, 0.9);
  },
  wardrobe(p) {
    p.add('woodDark', box(1.6, 2.4, 0.7, { y: 1.2 }));
    p.add('wood', box(0.05, 2.2, 0.72, { y: 1.2 }));
    for (const x of [-0.12, 0.12]) p.add('gold', box(0.05, 0.2, 0.05, { x, y: 1.2, z: 0.37 }));
    p.solid(1.6, 2.4, 0.7);
  },
  stall(p, { length = 4 }) {
    p.add('wood', box(0.15, 1.4, length, { y: 0.7 }));
    p.add('woodDark', box(0.25, 1.7, 0.25, { y: 0.85, z: length / 2 }));
    p.solid(0.2, 1.4, length);
  },
};

// ----- Where everything goes (tile coordinates inside each building, before mirroring) -----

const prop = (level, u, v, kind, facing = 's', options = {}) => ({ level, u, v, kind, facing, ...options });

KEEP.props = [
  // Below ground
  prop(-1, 1.4, 3, 'barrelRack', 'e', { length: 7 }), prop(-1, 1.4, 12.5, 'barrelRack', 'e', { length: 14 }),
  prop(-1, 5.6, 15.6, 'barrels'), prop(-1, 5.5, 1.8, 'barrels'),
  prop(-1, 12.5, 8.5, 'table'), prop(-1, 12.5, 7.6, 'chair'), prop(-1, 14.5, 9.6, 'bucket'),
  ...[9.5, 13.5, 17].flatMap((u) => [prop(-1, u, 1.8, 'hay'), prop(-1, u, 15.6, 'hay')]),
  prop(-1, 10.3, 3.3, 'bucket'), prop(-1, 14.3, 15.0, 'bucket'),
  prop(-1, 20.5, 2.2, 'goldPile'), prop(-1, 23.6, 2.4, 'goldPile', 's', { size: 1.3 }), prop(-1, 23.6, 6.2, 'goldPile'),
  prop(-1, 20.6, 6.0, 'chest', 'e', { treasure: true }), prop(-1, 22, 4.2, 'crownPedestal'),
  prop(-1, 20.6, 10.5, 'sarcophagus'), prop(-1, 23.3, 10.5, 'sarcophagus'), prop(-1, 22, 14.6, 'sarcophagus', 'e'),
  prop(-1, 19.7, 9.5, 'candles'), prop(-1, 24.3, 16.3, 'candles'), prop(-1, 24.3, 13.0, 'candles'),
  // Ground floor
  prop(0, 10.5, 12.8, 'longTable', 's', { length: 10 }), prop(0, 15.5, 12.8, 'longTable', 's', { length: 10 }),
  prop(0, 17.75, 10, 'hearth', 'w'), prop(0, 13, 10.5, 'chandelier'), prop(0, 13, 14.5, 'chandelier'),
  prop(0, 13, 12.5, 'carpet', 's', { width: 2.4, length: 17 }),
  prop(0, 8.06, 10.5, 'banner', 'e', { color: 'clothRed' }), prop(0, 8.06, 14.5, 'banner', 'e', { color: 'clothBlue' }),
  prop(0, 1.25, 10, 'hearth', 'e'), prop(0, 2.6, 10, 'cauldron'), prop(0, 4.6, 13, 'table', 'e', { width: 4, depth: 1.6 }),
  prop(0, 5.8, 15.7, 'barrels'), prop(0, 2.2, 15.9, 'sacks'), prop(0, 5.6, 8.8, 'crates'),
  prop(0, 2, 1.6, 'barrels'), prop(0, 5, 1.6, 'crates'), prop(0, 6.3, 3.0, 'sacks'),
  prop(0, 8.7, 1.6, 'armorStand'), prop(0, 17.3, 1.6, 'armorStand'),
  prop(0, 9.5, 1.06, 'banner', 's', { color: 'clothRed' }), prop(0, 15.5, 1.06, 'banner', 's', { color: 'clothBlue' }),
  prop(0, 21.5, 3.2, 'table'), prop(0, 20.6, 3.2, 'chair', 'e'), prop(0, 22.4, 3.2, 'chair', 'w'),
  prop(0, 24.85, 3.5, 'weaponRack', 'w'), prop(0, 20, 1.6, 'barrels'),
  prop(0, 24.94, 9.5, 'banner', 'w', { color: 'clothRed' }), prop(0, 24.94, 11.5, 'banner', 'w', { color: 'clothBlue' }),
  prop(0, 24.94, 13.5, 'banner', 'w', { color: 'clothGreen' }), prop(0, 24.94, 15.5, 'banner', 'w', { color: 'clothRed' }),
  prop(0, 19.8, 9.5, 'armorStand', 'e'), prop(0, 19.8, 15.5, 'armorStand', 'e'), prop(0, 22, 12.5, 'armorStand'),
  // First floor
  prop(1, 3.8, 3.4, 'mapTable'), prop(1, 5.8, 1.8, 'globe'), prop(1, 1.13, 3.5, 'bookshelf', 'e', { length: 7, height: 3.6 }),
  prop(1, 1.13, 12.5, 'bookshelf', 'e', { length: 16, height: 4.2 }), prop(1, 3.6, 16.87, 'bookshelf', 'n', { length: 9, height: 4.2 }),
  prop(1, 4.4, 12.5, 'table', 's', { width: 1.6, depth: 4 }), prop(1, 3.6, 11.5, 'chair', 'e'), prop(1, 3.6, 13.5, 'chair', 'e'),
  prop(1, 13, 15.9, 'dais', 's', { width: 8, depth: 2.2 }), prop(1, 13, 16.25, 'throne', 'n', { lift: 0.45 }),
  prop(1, 13, 11.6, 'carpet', 's', { width: 2.6, length: 15 }), prop(1, 13, 12, 'chandelier'),
  ...[[9.5, 10], [16.5, 10], [9.5, 13.5], [16.5, 13.5]].map(([u, v]) => prop(1, u, v, 'pillar')),
  prop(1, 11, 16.94, 'banner', 'n', { color: 'clothRed' }), prop(1, 15, 16.94, 'banner', 'n', { color: 'clothRed' }),
  prop(1, 21, 2.2, 'bed', 's', { cover: 'clothBlue' }), prop(1, 21, 3.9, 'chest'), prop(1, 24.65, 5.2, 'wardrobe', 'w'),
  prop(1, 22.5, 4.6, 'rug'),
  prop(1, 22, 12.5, 'roundTable'), prop(1, 24.94, 9.5, 'banner', 'w', { color: 'clothRed' }), prop(1, 24.94, 15.5, 'banner', 'w', { color: 'clothBlue' }),
  // Second floor
  prop(2, 2.6, 2.4, 'desk'), prop(2, 5.2, 2.4, 'desk'), prop(2, 2.6, 5.0, 'desk'),
  prop(2, 6.87, 2, 'bookshelf', 'w', { length: 3, height: 3.4 }),
  prop(2, 24.75, 3.2, 'hearth', 'w', { size: 'small' }), prop(2, 22.6, 2.4, 'armchair', 'e'), prop(2, 22.6, 4.0, 'armchair', 'e'),
  prop(2, 23.2, 3.2, 'rug', 'e', { color: 'clothGreen' }), prop(2, 19.6, 1.5, 'candles'),
  prop(2, 4, 9.97, 'railing', 'e', { length: 8 }), prop(2, 4, 15.03, 'railing', 'e', { length: 8 }),
  prop(2, 1.97, 12.5, 'railing', 's', { length: 10 }), prop(2, 6.03, 12.5, 'railing', 's', { length: 10 }),
  prop(2, 1.13, 12.5, 'bookshelf', 'e', { length: 16, height: 3.6 }), prop(2, 4, 8.6, 'armchair'),
  prop(2, 8.04, 9.5, 'portrait', 'e', { color: 'bookGreen' }), prop(2, 8.04, 14.5, 'portrait', 'e', { color: 'clothRed' }),
  prop(2, 17.96, 9.5, 'portrait', 'w', { color: 'bookBlue' }), prop(2, 17.96, 14.5, 'portrait', 'w', { color: 'bookBrown' }),
  prop(2, 13, 10.5, 'bench', 's', { length: 3 }), prop(2, 13, 14.5, 'bench', 's', { length: 3 }),
  prop(2, 13, 12.5, 'carpet', 's', { width: 2.4, length: 17, color: 'clothBlue' }),
  prop(2, 23.3, 9.6, 'bed', 's', { cover: 'clothRed', canopy: true }), prop(2, 23.3, 10.9, 'chest'),
  prop(2, 24.75, 13, 'hearth', 'w', { size: 'small' }), prop(2, 24.65, 15.6, 'wardrobe', 'w'),
  prop(2, 21.5, 13, 'rug'), prop(2, 21, 15.5, 'armchair', 'e'),
  // Roof and outside walls
  prop(3, 13, 9, 'flagpole', 's', { color: 'clothRed', height: 9 }),
  prop(1, 4.5, 18.07, 'banner', 's', { color: 'clothRed', length: 6, top: 4.4 }),
  prop(1, 21.5, 18.07, 'banner', 's', { color: 'clothBlue', length: 6, top: 4.4 }),
];

TOWERS[0].props = [
  prop(0, 4, 1.15, 'weaponRack'), prop(0, 6.85, 3.0, 'weaponRack', 'w'), prop(0, 4.5, 6.4, 'armorStand', 'n'),
  prop(1, 3.6, 4, 'table'), prop(1, 3, 6.4, 'barrels'),
  prop(2, 4, 4, 'table'), prop(2, 4, 3.3, 'chair'),
  prop(3, 4.5, 4.5, 'flagpole', 's', { color: 'clothRed' }),
];
TOWERS[1].props = [
  prop(0, 4, 1.15, 'potionShelf'), prop(0, 5.8, 6.3, 'sacks'), prop(0, 3, 6.4, 'barrels'),
  prop(1, 3.6, 4, 'cauldron'), prop(1, 3.5, 1.15, 'potionShelf'), prop(1, 3.8, 6.3, 'table', 's', { width: 2, depth: 1 }),
  prop(2, 4, 1.13, 'bookshelf', 's', { length: 5, height: 3.4 }), prop(2, 3.8, 4, 'desk'), prop(2, 3.2, 6.3, 'globe'),
  prop(3, 4.5, 4.5, 'flagpole', 's', { color: 'clothGreen' }),
];
TOWERS[2].props = [
  prop(0, 4, 1.6, 'crates'), prop(0, 5.8, 6.3, 'barrels'),
  prop(1, 3, 5.9, 'bed', 'n', { cover: 'clothGreen' }), prop(1, 4.9, 5.9, 'bed', 'n', { cover: 'clothGreen' }), prop(1, 4, 3.6, 'chest'),
  prop(2, 3.8, 4, 'bell'),
  prop(3, 4.5, 4.5, 'flagpole', 's', { color: 'clothBlue' }),
];
TOWERS[3].props = [
  prop(0, 4, 1.6, 'crates'), prop(0, 5.8, 6.3, 'sacks'),
  prop(1, 3.8, 4, 'telescope'), prop(1, 4, 6.2, 'desk'),
  prop(2, 4, 5.9, 'bed', 'n', { cover: 'clothBlue' }), prop(2, 4, 4.3, 'chest'),
  prop(3, 4.5, 4.5, 'telescope'),
];

GATEHOUSE.props = [
  prop(0, 2.6, 5.8, 'table', 's', { width: 1.6, depth: 1 }), prop(0, 2.6, 1.15, 'weaponRack'),
  prop(0, 11.4, 5.8, 'table', 's', { width: 1.6, depth: 1 }), prop(0, 11.4, 1.15, 'weaponRack'),
  prop(1, 7, 4, 'winch'),
  prop(2, 4, 4, 'brazier'), prop(2, 10, 4, 'brazier'),
];

// Site tiles; open-air props stand on the courtyard ground, a step below building floors.
const COURTYARD_PROPS = [
  prop(0, 32, 31.5, 'well', 's', { lift: -0.3 }),
  ...[28.5, 31.5, 34.5].map((v) => prop(0, 13.5, v, 'dummy', 'e', { lift: -0.3 })),
  prop(0, 11.2, 13.4, 'hayBale', 's', { lift: -0.3 }), prop(0, 11.4, 22.2, 'hayBale', 's', { lift: -0.3 }),
  prop(0, 14.5, 17.5, 'cart', 'n', { lift: -0.3 }), prop(0, 51.6, 12.8, 'barrels', 's', { lift: -0.3 }),
  ...[[46.5, 29.5], [46.5, 34.5], [49, 29.5], [49, 34.5]].map(([u, v]) => prop(0, u, v, 'flowerBed', 's', { lift: -0.3 })),
  prop(0, 29, 24.8, 'brazier', 's', { lift: -0.3 }), prop(0, 35, 24.8, 'brazier', 's', { lift: -0.3 }),
  prop(0, 29.5, 48.8, 'brazier', 's', { lift: -0.3 }), prop(0, 34.5, 48.8, 'brazier', 's', { lift: -0.3 }),
  ...[15, 17.5, 20].map((v) => prop(0, 4, v, 'stall', 'e', { length: 4 })),
  ...[14, 16.3, 18.8, 21.5].map((v) => prop(0, 4, v, 'hay')),
  ...[28.6, 29.8, 33.2, 34.4].map((v) => prop(0, 3.58, v, 'bed', 'e', { cover: 'clothBlue' })),
  prop(0, 7, 34, 'table'),
  prop(0, 60.6, 14.8, 'forge', 'w'), prop(0, 58.2, 15.5, 'anvil', 'w'), prop(0, 58, 13.15, 'weaponRack'), prop(0, 60.2, 18.2, 'barrels'),
  prop(0, 60.5, 32, 'altar', 'w'),
  ...[55.6, 57.6].flatMap((u) => [prop(0, u, 29.6, 'pew', 'e'), prop(0, u, 34.4, 'pew', 'e')]),
  prop(0, 60.4, 29.2, 'candles'), prop(0, 60.4, 34.8, 'candles'),
  prop(0, 57, 32, 'carpet', 'e', { width: 2, length: 8 }),
];

function propSitePosition(building, item) {
  if (!building) return { u: item.u, v: item.v, facing: item.facing };
  const rows = Object.values(building.levels)[0];
  const width = rows[0].length;
  const depth = rows.length;
  let facing = item.facing;
  if (building.flipX && (facing === 'e' || facing === 'w')) facing = facing === 'e' ? 'w' : 'e';
  if (building.flipZ && (facing === 'n' || facing === 's')) facing = facing === 'n' ? 's' : 'n';
  return {
    u: building.at[0] + (building.flipX ? width - item.u : item.u),
    v: building.at[1] + (building.flipZ ? depth - item.v : item.v),
    facing,
  };
}

function buildCastleProps(bins) {
  const furnished = [[KEEP, KEEP.props], [GATEHOUSE, GATEHOUSE.props], [null, COURTYARD_PROPS], ...TOWERS.map((tower) => [tower, tower.props])];
  for (const [building, items] of furnished) {
    for (const item of items) {
      const { u, v, facing } = propSitePosition(building, item);
      placeProp(bins, item.kind, tileToWorldX(u), levelElevation(item.level) + (item.lift ?? 0), tileToWorldZ(v), facing, item);
    }
  }
}
