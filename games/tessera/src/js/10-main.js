// ===== Boot and main loop =====

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
const ENTRY_SECONDS = 1.8;
const TRAVEL_FADE_MS = 380;

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch (error) {
    return false;
  }
}

function introPose(time, outPosition, outTarget) {
  const angle = time * 0.035 + 0.6;
  const radius = 175;
  const x = Math.sin(angle) * radius;
  const z = Math.cos(angle) * radius;
  outPosition.set(x, Math.max(walkableHeight(x, z) + 45, 70), z);
  outTarget.set(0, 14, 0);
}

async function boot() {
  const status = document.getElementById('intro-status');
  const startButton = document.getElementById('start');
  const intro = document.getElementById('intro');
  const veil = document.getElementById('veil');
  const setStatus = (text) => { status.textContent = text; };

  if (!hasWebGL()) {
    setStatus('Scout’s Rainbow Bridge needs WebGL, which this browser has turned off or doesn’t support. Try a recent version of Chrome, Firefox, Safari or Edge.');
    return;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute('aria-label', 'Scout’s island, and her rainbow bridge');
  document.getElementById('stage').append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.3, 6000);

  setStatus('Raising mountains…');
  await nextFrame();
  prepareSites();
  computeHeightGrid();

  setStatus('Painting the land and filling the sea…');
  await nextFrame();
  scene.add(buildTerrainMesh(SHARED_UNIFORMS));
  scene.add(buildWater(SHARED_UNIFORMS));

  setStatus('Building landmarks…');
  await nextFrame();
  const landmarks = buildLandmarks(scene);

  setStatus('Planting forests…');
  await nextFrame();
  const kinds = createPropKinds();
  const props = buildPropChunks(scene, scatterProps(), kinds);

  setStatus('Drawing the map…');
  await nextFrame();
  const mapCanvas = paintMap();

  const sky = createSky(scene);
  const lights = createLights(scene);
  const timeOfDay = createTimeOfDay(1);
  const atmosphere = createAtmosphere(scene);
  const explorer = buildExplorer();
  scene.add(explorer.root, explorer.effects);
  const player = createPlayerState(PLAYER.spawn);
  const updateTorchLights = createTorchLights(scene);
  const updateLantern = createLantern(explorer);
  let indoorAmount = 0;
  const caveFog = new THREE.Color(PALETTE.caveFog);
  const updateUnderwater = createUnderwaterView(scene);
  const underwaterTint = new THREE.Color(PALETTE.underwaterFog);
  const particles = createParticles(scene, player.position);
  const rig = createCameraRig();
  const atlas = loadAtlas();

  let mode = 'intro';
  let entryProgress = 0;
  const entryFromPosition = new THREE.Vector3();
  const entryFromTarget = new THREE.Vector3();
  const cameraTarget = new THREE.Vector3();
  const followPosition = new THREE.Vector3();
  const followTarget = new THREE.Vector3();
  const playerWeights = new Float32Array(REGION_COUNT);
  const idleMove = { x: 0, z: 0, length: 0, running: false, jump: false };

  function travelTo(x, z, feetY) {
    hud.closeMap();
    input.stopAutoRun();
    if (feetY === undefined || typeof feetY !== 'number') feetY = Infinity;
    const fromCenter = Math.hypot(x, z);
    const limit = WORLD.boundary - 20;
    if (fromCenter > limit) {
      x *= limit / fromCenter;
      z *= limit / fromCenter;
    }
    veil.classList.add('is-visible');
    setTimeout(() => {
      teleportPlayer(player, x, z, feetY);
      if (scout.found) scout.arriveBeside(player);
      rig.targetY = null;
      veil.classList.remove('is-visible');
    }, reducedMotion ? 0 : TRAVEL_FADE_MS);
  }

  const hud = createHud({ landmarks, mapCanvas, atlas, onTravel: travelTo, onDiscovery: () => explorer.face.react('wow', 3.2) });
  const touch = createTouchControls();
  const scout = createScout(scene, {
    onFound: () => {
      hud.announce('Found', 'Scout', 'She’s decided to come along. Where you go, she goes.');
      openRainbowBridge(hud);
    },
  });

  const toggleMap = () => {
    if (hud.isMapOpen()) hud.closeMap();
    else {
      input.stopAutoRun();
      hud.openMap(player.position, player.facing);
    }
  };
  const actions = {
    map: toggleMap,
    time: () => timeOfDay.next(),
    hud: () => document.body.classList.toggle('hud-hidden'),
    autoRun: (on) => hud.setAutoRun(on),
    findScout: () => travelTo(scout.position.x + 3, scout.position.z, scout.position.y + 0.5),
    escape: () => {
      if (hud.isMapOpen()) hud.closeMap();
    },
  };
  const input = createInput({ canvas: renderer.domElement, rig, isPlaying: () => mode === 'playing', actions, touch });
  // Drop focus after a click so a later Space press jumps instead of re-pressing the button.
  // Links back to the games list only work on taylorglenn.games, so they only show when the game is served from there.
  const servedFromSite = location.pathname.startsWith('/games/');
  for (const link of document.querySelectorAll('[data-home-link]')) link.hidden = !servedFromSite;
  const releaseFocus = (handler) => (event) => {
    event.currentTarget.blur();
    handler();
  };
  document.getElementById('open-map').addEventListener('click', releaseFocus(toggleMap));
  document.getElementById('close-map').addEventListener('click', () => hud.closeMap());
  document.getElementById('map-overlay').addEventListener('click', (event) => {
    if (event.target.id === 'map-overlay') hud.closeMap();
  });
  document.getElementById('cycle-time').addEventListener('click', releaseFocus(actions.time));

  function startExploring() {
    if (mode !== 'intro') return;
    entryFromPosition.copy(camera.position);
    entryFromTarget.copy(cameraTarget);
    rig.yaw = Math.atan2(camera.position.x - player.position.x, camera.position.z - player.position.z);
    player.facing = rig.yaw + Math.PI;
    mode = 'entering';
    entryProgress = reducedMotion ? 1 : 0;
    intro.classList.add('is-leaving');
    document.body.classList.remove('is-intro');
    setTimeout(() => { intro.hidden = true; }, 900);
    renderer.domElement.focus?.();
  }
  startButton.addEventListener('click', startExploring);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  let elapsed = 0;
  let goldenAmount = 0;
  let previous = performance.now();

  // On a slow GPU with a high-density screen, trade sharpness for smoothness once, early on.
  const resolutionProbe = { seconds: 0, frames: 0, settled: false };
  function adaptResolution(delta) {
    if (resolutionProbe.settled || mode !== 'playing') return;
    resolutionProbe.seconds += delta;
    resolutionProbe.frames += 1;
    if (resolutionProbe.seconds < 4) return;
    resolutionProbe.settled = true;
    const framesPerSecond = resolutionProbe.frames / resolutionProbe.seconds;
    if (framesPerSecond < 40 && renderer.getPixelRatio() > 1) {
      renderer.setPixelRatio(1);
      renderer.setSize(window.innerWidth, window.innerHeight);
    }
  }

  function frame(now) {
    const delta = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    elapsed += delta;
    SHARED_UNIFORMS.uTime.value = elapsed;

    const timeState = timeOfDay.update(delta);
    applyTimeOfDay(timeState, timeOfDay.lightDirection, lights, sky);

    const place = mode === 'intro' ? null : zoneAt(player.position.x, player.position.y + 0.5, player.position.z);
    indoorAmount = damp(indoorAmount, place?.indoor ? 1 : 0, 3, delta);
    goldenAmount = damp(goldenAmount, place?.golden ?? 0, 1.2, delta);
    if (goldenAmount > 0.01) bathInGoldenLight(goldenAmount, lights, sky);
    // Rooms are lit by their torches, so the open sky's fill light fades as you step inside.
    const extraDarkness = place?.darkness ? place.darkness(player.position.y) : 0;
    lights.hemisphere.intensity *= 1 - (0.45 + extraDarkness) * indoorAmount;
    updateTorchLights(player.position, elapsed, mix(0.3, 1, Math.max(indoorAmount, timeState.night)));
    updateLantern(Math.max(indoorAmount, timeState.night * 0.8), elapsed);

    const canMove = mode === 'playing' && !hud.isMapOpen();
    const move = canMove ? input.read(delta) : idleMove;
    movePlayer(player, move, delta);
    explorer.root.position.copy(player.position);
    explorer.root.rotation.y = player.facing;
    animateExplorer(explorer, player, delta, elapsed);
    scout.update(delta, elapsed, player, camera, mode === 'playing');

    if (mode === 'intro') {
      introPose(reducedMotion ? 0 : elapsed, camera.position, cameraTarget);
    } else {
      cameraFollowPose(rig, player, delta, followPosition, followTarget, indoorAmount, place?.cameraRoom);
      if (mode === 'entering') {
        entryProgress = Math.min(1, entryProgress + delta / ENTRY_SECONDS);
        const t = entryProgress * entryProgress * (3 - 2 * entryProgress);
        camera.position.lerpVectors(entryFromPosition, followPosition, t);
        cameraTarget.lerpVectors(entryFromTarget, followTarget, t);
        if (entryProgress >= 1) mode = 'playing';
      } else {
        camera.position.copy(followPosition);
        cameraTarget.copy(followTarget);
      }
    }
    camera.lookAt(cameraTarget);

    weightsAt(player.position.x, player.position.z, playerWeights);
    const horizon = atmosphere.update(delta, playerWeights, timeState);
    if (goldenAmount > 0.01) {
      tintHorizonGolden(horizon, goldenAmount);
      scene.fog.color.copy(horizon);
    }
    if (extraDarkness > 0) scene.fog.color.lerp(caveFog, indoorAmount * Math.min(1, extraDarkness * 2.2));
    updateUnderwater(delta, camera);
    if (UNDERWATER.amount > 0.02) sky.uniforms.uTop.value.lerp(underwaterTint, UNDERWATER.amount * 0.85);
    sky.update(delta, camera.position, UNDERWATER.amount > 0.02 ? scene.fog.color : horizon);
    followWithShadows(lights.sun, timeOfDay.lightDirection, mode === 'intro' ? cameraTarget : player.position);
    particles.update(delta, elapsed, player.position, atmosphere.smoothedWeights, timeState.night);
    for (const landmark of landmarks) landmark.update?.(elapsed, delta, timeState.night);
    updateChunkVisibility(props.chunks, camera.position, scene.fog.far);
    adaptResolution(delta);

    if (mode !== 'intro') {
      const isOpenWater = player.swimming && groundHeight(player.position.x, player.position.z) < -8;
      hud.update(delta, {
        playerPosition: player.position, facing: player.facing, cameraYaw: rig.yaw,
        weights: playerWeights, isOpenWater, timeName: timeOfDay.name, place, companion: scout.found ? scout.position : null,
      });
    }

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // A small console hook for the curious: try tessera.travel(0, -390) or tessera.time(3).
  window.tessera = {
    travel: travelTo,
    time: (index, instant) => timeOfDay.set(index, instant),
    look: (yaw, pitch, distance) => Object.assign(rig, { yaw, pitch, targetDistance: distance ?? rig.targetDistance, distance: distance ?? rig.distance }),
    landmarks: () => landmarks.map(({ id, name, x, z }) => ({ id, name, x: Math.round(x), z: Math.round(z) })),
    stats: () => ({ instances: props.instanceTotal, meshes: props.meshTotal, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    start: startExploring,
    player,
    renderer,
    rig,
    scout,
    cameraLimits: CAMERA_LIMITS,
    lodge: LODGE,
    falls: FALLS,
    rainbow: RAINBOW,
  };

  setStatus('');
  startButton.disabled = false;
  startButton.focus();
}

boot().catch((error) => {
  console.error(error);
  const status = document.getElementById('intro-status');
  if (status) status.textContent = `Something broke while building the island: ${error.message}. Reloading the page usually fixes it.`;
});
