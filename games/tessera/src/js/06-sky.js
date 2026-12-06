// ===== Sky, light and time of day =====

const SHADOW_EXTENT = 95;
const SHADOW_MAP_SIZE = 2048;
const TIME_TRANSITION_SECONDS = 2.5;

function createSky(scene) {
  const uniforms = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uDiscDirection: { value: new THREE.Vector3(0, 1, 0) },
    uDiscColor: { value: new THREE.Color() },
    uDiscSize: { value: 0.001 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3000, 32, 16),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uDiscDirection;
        uniform vec3 uDiscColor;
        uniform float uDiscSize;
        varying vec3 vDirection;
        void main() {
          vec3 direction = normalize(vDirection);
          vec3 color = mix(uHorizon, uTop, smoothstep(0.0, 0.5, direction.y));
          float facing = max(dot(direction, uDiscDirection), 0.0);
          color += uDiscColor * pow(facing, 14.0) * 0.35;
          color = mix(color, uDiscColor, smoothstep(1.0 - uDiscSize, 1.0 - uDiscSize * 0.5, facing));
          gl_FragColor = vec4(color, 1.0);
        }`,
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  const random = mulberry32(SEED + 41);
  const starCount = 1400;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = random() * Math.PI * 2;
    const height = 0.02 + random() * 0.98;
    const ring = Math.sqrt(1 - height * height);
    starPositions.set([Math.cos(theta) * ring * 2800, height * 2800, Math.sin(theta) * ring * 2800], i * 3);
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMaterial = new THREE.PointsMaterial({
    color: PALETTE.star, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false,
  });
  const stars = new THREE.Points(starGeometry, starMaterial);
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  scene.add(stars);

  const cloudGeometry = mergeGeometries([
    ico(14, { sy: 0.55 }), ico(10, { x: 14, y: -3, sy: 0.6, ry: 1 }), ico(11, { x: -13, y: -2, sy: 0.55, ry: 2 }),
    ico(8, { x: 5, y: 5, z: 4, sy: 0.7 }), ico(7, { x: -4, y: 3, z: -6, sy: 0.6 }),
  ]);
  const cloudMaterial = new THREE.MeshLambertMaterial({ color: PALETTE.cloud, fog: false });
  const cloudCount = 42;
  const clouds = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, cloudCount);
  clouds.frustumCulled = false;
  const cloudState = [];
  for (let i = 0; i < cloudCount; i++) {
    cloudState.push({
      x: (random() - 0.5) * 2800, z: (random() - 0.5) * 2800, y: 240 + random() * 90,
      scale: 1 + random() * 1.6, rotation: random() * Math.PI * 2,
    });
  }
  scene.add(clouds);
  const cloudMatrix = new THREE.Matrix4();
  const cloudQuaternion = new THREE.Quaternion();
  const cloudPosition = new THREE.Vector3();
  const cloudScale = new THREE.Vector3();

  function update(delta, cameraPosition, horizonColor) {
    clouds.visible = UNDERWATER.amount < 0.5;
    dome.position.copy(cameraPosition);
    stars.position.copy(cameraPosition);
    uniforms.uHorizon.value.copy(horizonColor);
    cloudMaterial.emissive.copy(horizonColor).multiplyScalar(0.35);
    cloudState.forEach((cloud, i) => {
      cloud.x += delta * 4;
      if (cloud.x > 1400) cloud.x -= 2800;
      cloudPosition.set(cloud.x, cloud.y, cloud.z);
      cloudQuaternion.setFromAxisAngle(THREE.Object3D.DefaultUp, cloud.rotation);
      cloudMatrix.compose(cloudPosition, cloudQuaternion, cloudScale.setScalar(cloud.scale));
      clouds.setMatrixAt(i, cloudMatrix);
    });
    clouds.instanceMatrix.needsUpdate = true;
  }

  return { uniforms, starMaterial, update };
}

function createLights(scene) {
  const hemisphere = new THREE.HemisphereLight();
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  Object.assign(sun.shadow.camera, { left: -SHADOW_EXTENT, right: SHADOW_EXTENT, top: SHADOW_EXTENT, bottom: -SHADOW_EXTENT, near: 10, far: 900 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.15;
  scene.add(sun);
  scene.add(sun.target);
  return { hemisphere, sun };
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const lightRight = new THREE.Vector3();
const lightUp = new THREE.Vector3();
const snappedCenter = new THREE.Vector3();

// Snap the shadow camera to whole shadow-map texels so shadows don't shimmer as you walk.
function followWithShadows(sun, direction, center) {
  const texel = (2 * SHADOW_EXTENT) / SHADOW_MAP_SIZE;
  lightRight.crossVectors(WORLD_UP, direction).normalize();
  lightUp.crossVectors(direction, lightRight);
  const right = Math.round(center.dot(lightRight) / texel) * texel;
  const up = Math.round(center.dot(lightUp) / texel) * texel;
  const along = center.dot(direction);
  snappedCenter.copy(lightRight).multiplyScalar(right)
    .addScaledVector(lightUp, up)
    .addScaledVector(direction, along);
  sun.target.position.copy(snappedCenter);
  sun.position.copy(snappedCenter).addScaledVector(direction, 400);
}

const TIME_COLOR_KEYS = ['lightColor', 'hemiSky', 'hemiGround', 'skyTop', 'skyHorizon', 'discColor'];
const TIME_NUMBER_KEYS = ['elevation', 'night', 'lightIntensity', 'hemiIntensity', 'discSize', 'starAlpha'];

function timeStateFromPreset(preset) {
  const state = { name: preset.name, azimuth: preset.azimuth };
  for (const key of TIME_NUMBER_KEYS) state[key] = preset[key];
  for (const key of TIME_COLOR_KEYS) state[key] = new THREE.Color(preset[key]);
  return state;
}

function createTimeOfDay(startIndex) {
  const current = timeStateFromPreset(TIME_PRESETS[startIndex]);
  let from = timeStateFromPreset(TIME_PRESETS[startIndex]);
  let to = from;
  let progress = 1;
  let index = startIndex;
  const lightDirection = new THREE.Vector3();

  function setIndex(nextIndex, instant = false) {
    index = (nextIndex + TIME_PRESETS.length) % TIME_PRESETS.length;
    to = timeStateFromPreset(TIME_PRESETS[index]);
    from = instant ? to : { ...current, ...Object.fromEntries(TIME_COLOR_KEYS.map((key) => [key, current[key].clone()])) };
    progress = 0;
  }

  function update(delta) {
    if (progress < 1) {
      progress = Math.min(1, progress + delta / TIME_TRANSITION_SECONDS);
      const t = progress * progress * (3 - 2 * progress);
      for (const key of TIME_NUMBER_KEYS) current[key] = mix(from[key], to[key], t);
      for (const key of TIME_COLOR_KEYS) current[key].copy(from[key]).lerp(to[key], t);
      const turn = ((to.azimuth - from.azimuth + 540) % 360) - 180;
      current.azimuth = from.azimuth + turn * t;
      current.name = to.name;
    }
    const elevation = current.elevation * Math.PI / 180;
    const azimuth = current.azimuth * Math.PI / 180;
    lightDirection.set(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation));
    return current;
  }

  return {
    get index() { return index; },
    get name() { return TIME_PRESETS[index].name; },
    current,
    lightDirection,
    next: () => setIndex(index + 1),
    set: setIndex,
    update,
  };
}

function applyTimeOfDay(state, lightDirection, lights, sky) {
  lights.sun.color.copy(state.lightColor);
  lights.sun.intensity = state.lightIntensity;
  lights.hemisphere.color.copy(state.hemiSky);
  lights.hemisphere.groundColor.copy(state.hemiGround);
  lights.hemisphere.intensity = state.hemiIntensity;
  sky.uniforms.uTop.value.copy(state.skyTop);
  sky.uniforms.uDiscColor.value.copy(state.discColor);
  sky.uniforms.uDiscSize.value = state.discSize;
  sky.uniforms.uDiscDirection.value.copy(lightDirection);
  sky.starMaterial.opacity = state.starAlpha;
  for (const entry of NIGHT_GLOW) {
    entry.material.emissive.copy(entry.color).multiplyScalar(mix(entry.dayLevel, 1, state.night));
  }
}

const UNDERWATER = { amount: 0 };

// Below the surface: thick blue-green fog, and the waves seen from underneath.
function createUnderwaterView(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const random = mulberry32(SEED + 210);
  for (let k = 0; k < 70; k++) {
    context.fillStyle = `rgba(${CAUSTIC_RGB}, ${0.08 + random() * 0.22})`;
    context.beginPath();
    context.ellipse(random() * 128, random() * 128, 4 + random() * 14, 2 + random() * 6, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(30, 30);
  const underside = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshBasicMaterial({ color: PALETTE.waterUnderside, map: texture, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }),
  );
  underside.rotation.x = Math.PI / 2;
  underside.visible = false;
  scene.add(underside);
  const fogTint = new THREE.Color(PALETTE.underwaterFog);

  return function update(delta, camera) {
    // Caves sit under land, so the ground check alone keeps them dry; glass domes under the sea count as submerged.
    const submerged = camera.position.y < WORLD.waterLevel - 0.15
      && groundHeight(camera.position.x, camera.position.z) < WORLD.waterLevel + 1.5;
    UNDERWATER.amount = damp(UNDERWATER.amount, submerged ? 1 : 0, 6, delta);
    underside.visible = UNDERWATER.amount > 0.02;
    if (!underside.visible) return;
    underside.position.set(camera.position.x, WORLD.waterLevel - 0.05, camera.position.z);
    texture.offset.x += delta * 0.01;
    texture.offset.y += delta * 0.006;
    scene.fog.color.lerp(fogTint, UNDERWATER.amount);
    scene.fog.near = mix(scene.fog.near, 6, UNDERWATER.amount);
    scene.fog.far = mix(scene.fog.far, 75, UNDERWATER.amount);
  };
}

const CAUSTIC_RGB = '255, 255, 255';

// Fog and horizon lean toward the mood of whichever regions you're standing in.
function createAtmosphere(scene) {
  scene.fog = new THREE.Fog(PALETTE.skyHorizonDay, 140, 760);
  const smoothedWeights = new Float32Array(REGION_COUNT);
  smoothedWeights[REGION_INDEX.meadow] = 1;
  const fogColor = new THREE.Color();
  const tint = new THREE.Color();
  const ambienceList = REGIONS.map((region) => AMBIENCE[region.id]);
  const tintColors = ambienceList.map((ambience) => (ambience.fogTint === null ? null : new THREE.Color(ambience.fogTint)));

  function update(delta, playerWeights, timeState) {
    const follow = 1 - Math.exp(-delta * 1.5);
    for (let i = 0; i < REGION_COUNT; i++) smoothedWeights[i] += (playerWeights[i] - smoothedWeights[i]) * follow;

    fogColor.copy(timeState.skyHorizon);
    const daylight = 1 - timeState.night * 0.75;
    let near = 0;
    let far = 0;
    for (let i = 0; i < REGION_COUNT; i++) {
      const weight = smoothedWeights[i];
      near += ambienceList[i].fogNear * weight;
      far += ambienceList[i].fogFar * weight;
      if (tintColors[i] && weight > 0.001) {
        tint.copy(tintColors[i]).multiplyScalar(daylight);
        fogColor.lerp(tint, weight * 0.55);
      }
    }
    scene.fog.color.copy(fogColor);
    scene.fog.near = near;
    scene.fog.far = far;
    return fogColor;
  }

  return { update, smoothedWeights };
}
