// ===== Ambient particles: snow, petals, leaves, embers, dust, fireflies =====

const PARTICLE_BOX = { half: 42, below: 6, above: 24 };

const PARTICLE_TYPES = {
  snow: { color: PALETTE.particleSnow, count: 900, size: 0.32, fall: 3.0, drift: 0.7, swirl: 0.6, opacity: 0.95 },
  petals: { color: PALETTE.particlePetal, count: 380, size: 0.34, fall: 1.0, drift: 1.4, swirl: 1.4, opacity: 0.95 },
  leaves: { color: PALETTE.particleLeaf, count: 260, size: 0.5, fall: 1.4, drift: 1.6, swirl: 1.6, opacity: 0.95 },
  embers: { color: PALETTE.particleEmber, count: 420, size: 0.3, fall: -2.6, drift: 0.8, swirl: 0.8, opacity: 1, additive: true },
  dust: { color: PALETTE.particleDust, count: 500, size: 0.28, fall: 0.15, drift: 6, swirl: 0.4, opacity: 0.55 },
  fireflies: { color: PALETTE.particleFirefly, count: 220, size: 0.42, fall: 0, drift: 0.5, swirl: 1.2, opacity: 1, additive: true, hover: true },
};

const SPRITE_CORE = 'rgba(255, 255, 255, 1)';
const SPRITE_EDGE = 'rgba(255, 255, 255, 0)';

function softDotTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, SPRITE_CORE);
  gradient.addColorStop(0.45, SPRITE_CORE);
  gradient.addColorStop(1, SPRITE_EDGE);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function createParticles(scene, origin) {
  const texture = softDotTexture();
  const random = mulberry32(SEED + 51);
  const span = PARTICLE_BOX.below + PARTICLE_BOX.above;

  const systems = Object.entries(PARTICLE_TYPES).map(([name, type]) => {
    const positions = new Float32Array(type.count * 3);
    const colors = new Float32Array(type.count * 3).fill(1);
    const phases = new Float32Array(type.count);
    for (let i = 0; i < type.count; i++) {
      positions[i * 3] = origin.x + (random() * 2 - 1) * PARTICLE_BOX.half;
      positions[i * 3 + 1] = origin.y - PARTICLE_BOX.below + random() * span;
      positions[i * 3 + 2] = origin.z + (random() * 2 - 1) * PARTICLE_BOX.half;
      phases[i] = random() * Math.PI * 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({
      color: type.color, size: type.size, map: texture, transparent: true, depthWrite: false, vertexColors: true,
      blending: type.additive ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 0,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.visible = false;
    scene.add(points);
    return { name, type, points, positions, colors, phases, level: 0 };
  });

  const targets = {};

  function update(delta, time, center, weights, night) {
    targets.snow = weights[REGION_INDEX.snow];
    targets.petals = weights[REGION_INDEX.blossom];
    targets.leaves = weights[REGION_INDEX.autumn];
    targets.embers = weights[REGION_INDEX.volcano];
    targets.dust = weights[REGION_INDEX.desert] * (1 - night * 0.6);
    targets.fireflies = weights[REGION_INDEX.swamp] * mix(0.35, 1, night)
      + (weights[REGION_INDEX.meadow] + weights[REGION_INDEX.forest]) * night;

    const follow = 1 - Math.exp(-delta * 1.2);
    for (const system of systems) {
      system.level += (clamp(targets[system.name], 0, 1) - system.level) * follow;
      system.points.visible = system.level > 0.01;
      if (!system.points.visible) continue;
      system.points.material.opacity = system.type.opacity * system.level;

      const { type, positions, colors, phases } = system;
      for (let i = 0; i < type.count; i++) {
        const k = i * 3;
        const phase = phases[i];
        const sway = Math.sin(time * type.swirl + phase) * type.swirl;
        positions[k] += (type.drift * 0.6 + sway) * delta;
        positions[k + 2] += Math.cos(time * type.swirl * 0.8 + phase * 1.3) * type.swirl * delta;

        const dx = positions[k] - center.x;
        if (dx > PARTICLE_BOX.half) positions[k] -= PARTICLE_BOX.half * 2;
        else if (dx < -PARTICLE_BOX.half) positions[k] += PARTICLE_BOX.half * 2;
        const dz = positions[k + 2] - center.z;
        if (dz > PARTICLE_BOX.half) positions[k + 2] -= PARTICLE_BOX.half * 2;
        else if (dz < -PARTICLE_BOX.half) positions[k + 2] += PARTICLE_BOX.half * 2;

        if (type.hover) {
          const ground = Math.max(groundHeight(positions[k], positions[k + 2]), WORLD.waterLevel);
          positions[k + 1] = ground + 0.6 + 1.6 * (0.5 + 0.5 * Math.sin(time * 0.7 + phase));
          const blink = Math.max(0, Math.sin(time * 2 + phase * 3));
          colors[k] = colors[k + 1] = colors[k + 2] = 0.2 + 0.8 * blink * blink;
        } else {
          positions[k + 1] -= type.fall * delta;
          const dy = positions[k + 1] - center.y;
          if (dy < -PARTICLE_BOX.below) positions[k + 1] += span;
          else if (dy > PARTICLE_BOX.above) positions[k + 1] -= span;
        }
      }
      system.points.geometry.attributes.position.needsUpdate = true;
      if (type.hover) system.points.geometry.attributes.color.needsUpdate = true;
    }
  }

  return { update };
}
