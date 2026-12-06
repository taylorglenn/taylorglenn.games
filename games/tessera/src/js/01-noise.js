// ===== Randomness and math =====

function mulberry32(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createSimplex2D(random) {
  const source = new Uint8Array(256);
  for (let i = 0; i < 256; i++) source[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [source[i], source[j]] = [source[j], source[i]];
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = source[i & 255];

  const gradX = [1, -1, 1, -1, 1, -1, 0, 0];
  const gradY = [1, 1, -1, -1, 0, 0, 1, -1];
  const F2 = 0.5 * (Math.sqrt(3) - 1);
  const G2 = (3 - Math.sqrt(3)) / 6;

  function corner(gradIndex, x, y) {
    let t = 0.5 - x * x - y * y;
    if (t <= 0) return 0;
    t *= t;
    return t * t * (gradX[gradIndex] * x + gradY[gradIndex] * y);
  }

  return function simplex(xin, yin) {
    const skew = (xin + yin) * F2;
    const i = Math.floor(xin + skew);
    const j = Math.floor(yin + skew);
    const unskew = (i + j) * G2;
    const x0 = xin - (i - unskew);
    const y0 = yin - (j - unskew);
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    const ii = i & 255;
    const jj = j & 255;
    return 70 * (
      corner(perm[ii + perm[jj]] & 7, x0, y0) +
      corner(perm[ii + i1 + perm[jj + j1]] & 7, x1, y1) +
      corner(perm[ii + 1 + perm[jj + 1]] & 7, x2, y2)
    );
  };
}

function fbm(noise, x, z, octaves) {
  let sum = 0;
  let amplitude = 1;
  let frequency = 1;
  let norm = 0;
  for (let octave = 0; octave < octaves; octave++) {
    sum += noise(x * frequency, z * frequency) * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return sum / norm;
}

// Sharp crests where the noise crosses zero: mountain ridgelines, lava veins.
function ridged(noise, x, z, octaves) {
  let sum = 0;
  let amplitude = 1;
  let frequency = 1;
  let norm = 0;
  for (let octave = 0; octave < octaves; octave++) {
    const crest = 1 - Math.abs(noise(x * frequency, z * frequency));
    sum += crest * crest * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.1;
  }
  return sum / norm;
}

const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};
const distance2D = (x, z, point) => Math.hypot(x - point.x, z - point.z);
const gaussian = (x, z, point, radius) => {
  const dx = x - point.x;
  const dz = z - point.z;
  return Math.exp(-(dx * dx + dz * dz) / (2 * radius * radius));
};

// Colors live as [r, g, b] in 0..1 during generation; far cheaper than THREE.Color in hot loops.
function rgb(hex) {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

function mixRgb(a, b, t, out) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
  return out;
}

function copyRgb(source, out) {
  out[0] = source[0];
  out[1] = source[1];
  out[2] = source[2];
  return out;
}

const noiseTerrain = createSimplex2D(mulberry32(SEED + 1));
const noiseDetail = createSimplex2D(mulberry32(SEED + 2));
const noiseWarp = createSimplex2D(mulberry32(SEED + 3));
const noiseColor = createSimplex2D(mulberry32(SEED + 4));
const noiseScatter = createSimplex2D(mulberry32(SEED + 5));
