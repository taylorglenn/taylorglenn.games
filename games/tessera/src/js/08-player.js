// ===== The player: movement, camera and controls =====

const CAMERA_LIMITS = { minPitch: -0.25, maxPitch: 1.35, minDistance: 3.5, maxDistance: 40 };
const INDOOR_CAMERA_DISTANCE = 6.5;
const CAMERA_KEY_SPEED = { turn: 1.9, tilt: 1.0, zoom: 1.2 };

const damp = (current, target, rate, delta) => current + (target - current) * (1 - Math.exp(-rate * delta));

// ----- Movement -----

function createPlayerState(spawn) {
  return {
    position: new THREE.Vector3(spawn.x, supportHeightAt(spawn.x, spawn.z, Infinity), spawn.z),
    velocityX: 0,
    velocityZ: 0,
    velocityY: 0,
    facing: Math.PI,
    onGround: true,
    swimming: false,
    walkCycle: 0,
    swimCycle: 0,
    gaitPhase: 0,
    crouchTimer: 0,
    landingTimer: 0,
    landingImpact: 0,
    justLanded: false,
    splashTimer: 0,
    idleSeconds: 0,
    glanceTimer: 3,
    glanceAngle: 0,
  };
}

function resolveCollisions(position, radius = PLAYER.radius) {
  for (let pass = 0; pass < 2; pass++) {
    for (const collider of collidersNear(position.x, position.z)) {
      const dx = position.x - collider.x;
      const dz = position.z - collider.z;
      const reach = collider.radius + radius;
      const distanceSquared = dx * dx + dz * dz;
      if (distanceSquared >= reach * reach || distanceSquared < 1e-8) continue;
      const distance = Math.sqrt(distanceSquared);
      position.x = collider.x + (dx / distance) * reach;
      position.z = collider.z + (dz / distance) * reach;
    }
  }
  const fromCenter = Math.hypot(position.x, position.z);
  if (fromCenter > WORLD.boundary) {
    position.x *= WORLD.boundary / fromCenter;
    position.z *= WORLD.boundary / fromCenter;
  }
}

function movePlayer(state, move, delta) {
  const { position } = state;
  const ground = supportHeightAt(position.x, position.z, position.y);
  const wantsSwim = waterLevelAt(position.x, position.y, position.z) - ground > PLAYER.swimDepth;

  let topSpeed = move.running ? PLAYER.runSpeed : PLAYER.walkSpeed;
  if (wantsSwim) topSpeed = PLAYER.swimSpeed * (move.running ? 1.5 : 1);
  if (move.length > 0.01 && state.onGround) {
    const probe = 1.2;
    const rise = supportHeightAt(position.x + move.x * probe, position.z + move.z * probe, position.y) - ground;
    topSpeed *= clamp(1 - (rise / probe - 0.5) * 0.55, 0.35, 1);
  }

  const response = !state.onGround && !state.swimming ? 2.5 : move.length > 0.01 ? 5.5 : 4.5;
  state.velocityX = damp(state.velocityX, move.x * topSpeed * move.length, response, delta);
  state.velocityZ = damp(state.velocityZ, move.z * topSpeed * move.length, response, delta);
  const carried = state.onGround ? walkwayCarry(position, move) : null;
  position.x += (state.velocityX + (carried?.x ?? 0)) * delta;
  position.z += (state.velocityZ + (carried?.z ?? 0)) * delta;
  resolveCollisions(position);
  resolveWallCollisions(position);
  constrainToCaves(position);
  keepBehindGuardRails(position);

  const groundHere = supportHeightAt(position.x, position.z, position.y);
  const waterHere = waterLevelAt(position.x, position.y, position.z);
  const swimming = waterHere - groundHere > PLAYER.swimDepth;
  const floatHeight = waterHere - BODY_PIVOT - 0.05;

  const ledge = swimming ? supportHeightAt(position.x, position.z, waterHere + 0.4) : -Infinity;
  if (swimming && ledge > waterHere - 0.1 && ledge < waterHere + 1.0) {
    // A step up out of the water: onto a pool rim, a dock, a shelving shore.
    state.swimming = false;
    state.onGround = true;
    position.y = ledge;
  } else if (swimming) {
    if (!state.swimming) state.splashTimer = 1.4;
    state.swimming = true;
    state.onGround = false;
    state.crouchTimer = 0;
    if (state.velocityY > 0 && position.y > floatHeight) {
      state.velocityY -= PLAYER.gravity * delta;
      position.y += state.velocityY * delta;
    } else {
      state.velocityY = 0;
      position.y = damp(position.y, floatHeight, 5, delta);
    }
  } else {
    if (state.swimming) {
      state.swimming = false;
      state.onGround = position.y <= groundHere + 0.5;
    }
    if (state.onGround) {
      if (move.jump && state.crouchTimer <= 0) state.crouchTimer = JUMP_WINDUP_SECONDS;
      if (state.crouchTimer > 0) {
        // A quick crouch before leaving the ground sells the effort of the jump.
        state.crouchTimer -= delta;
        position.y = groundHere;
        if (state.crouchTimer <= 0) {
          state.velocityY = PLAYER.jumpSpeed;
          state.onGround = false;
        }
      } else if (groundHere < position.y - 1.2) {
        state.onGround = false;
        state.velocityY = 0;
      } else {
        position.y = groundHere;
      }
    }
    if (!state.onGround) {
      state.velocityY -= PLAYER.gravity * delta;
      position.y += state.velocityY * delta;
      if (position.y <= groundHere) {
        position.y = groundHere;
        state.landingImpact = -state.velocityY;
        state.landingTimer = state.landingImpact > 4 ? 0.3 : 0;
        state.justLanded = true;
        state.velocityY = 0;
        state.onGround = true;
      }
    }
  }

  const ceiling = ceilingAbove(position.x, position.z, position.y);
  if (position.y + HEADROOM > ceiling) {
    position.y = Math.max(groundHere, ceiling - HEADROOM);
    if (state.velocityY > 0) state.velocityY = 0;
  }

  const speed = Math.hypot(state.velocityX, state.velocityZ);
  if (speed > 0.4) {
    const target = Math.atan2(state.velocityX, state.velocityZ);
    const turn = Math.atan2(Math.sin(target - state.facing), Math.cos(target - state.facing));
    state.facing += turn * (1 - Math.exp(-(state.onGround ? 9 : 4) * delta));
  }
}

function teleportPlayer(state, x, z, feetY = Infinity) {
  const ground = supportHeightAt(x, z, feetY);
  const water = waterLevelAt(x, ground, z);
  const inDeepWater = water - ground > PLAYER.swimDepth;
  state.position.set(x, inDeepWater ? water - BODY_PIVOT - 0.05 : ground, z);
  state.velocityX = state.velocityZ = state.velocityY = 0;
  state.onGround = !inDeepWater;
  state.swimming = inDeepWater;
}

// ----- Camera -----

function createCameraRig() {
  return { yaw: 0, pitch: 0.32, distance: 9, targetDistance: 9, targetY: null, clearance: 1 };
}

function cameraFollowPose(rig, player, delta, outPosition, outTarget, indoorAmount = 0, roomDistance = INDOOR_CAMERA_DISTANCE) {
  rig.pitch = clamp(rig.pitch, CAMERA_LIMITS.minPitch, CAMERA_LIMITS.maxPitch);
  rig.targetDistance = clamp(rig.targetDistance, CAMERA_LIMITS.minDistance, CAMERA_LIMITS.maxDistance);
  rig.distance = damp(rig.distance, rig.targetDistance, 10, delta);
  const distance = mix(rig.distance, Math.min(rig.distance, roomDistance), indoorAmount);

  const eyeHeight = player.swimming ? 0.9 : 1.7;
  const wantedY = player.position.y + eyeHeight;
  rig.targetY = rig.targetY === null ? wantedY : damp(rig.targetY, wantedY, 12, delta);
  outTarget.set(player.position.x, rig.targetY, player.position.z);

  const horizontal = Math.cos(rig.pitch) * distance;
  outPosition.set(
    outTarget.x + Math.sin(rig.yaw) * horizontal,
    outTarget.y + Math.sin(rig.pitch) * distance,
    outTarget.z + Math.cos(rig.yaw) * horizontal,
  );

  // Pull the camera in when a hillside, or the edge of the room you're in, sits between it and the explorer.
  let clearFraction = 1;
  const samples = 12;
  const enclosure = CAMERA_ENCLOSURES.find((candidate) => candidate.contains(outTarget.x, outTarget.y, outTarget.z, 0));
  for (let step = 1; step <= samples; step++) {
    const t = step / samples;
    const x = outTarget.x + (outPosition.x - outTarget.x) * t;
    const y = outTarget.y + (outPosition.y - outTarget.y) * t;
    const z = outTarget.z + (outPosition.z - outTarget.z) * t;
    const buried = !inTerrainCutout(x, z) && walkableHeight(x, z) + 0.5 > y;
    const leavesEnclosure = enclosure && !enclosure.contains(x, y, z, 0.35);
    if ((buried && !insideAnyCave(x, y, z, 0.35)) || leavesEnclosure) {
      clearFraction = Math.max(0.15, (step - 1) / samples);
      break;
    }
  }
  clearFraction = Math.max(0.08, Math.min(clearFraction, structureClearFraction(outTarget, outPosition)));
  rig.clearance = clearFraction < rig.clearance ? clearFraction : damp(rig.clearance, clearFraction, 4, delta);
  outPosition.sub(outTarget).multiplyScalar(rig.clearance).add(outTarget);

  const cameraIsCaved = inTerrainCutout(outPosition.x, outPosition.z) || insideAnyCave(outPosition.x, outPosition.y, outPosition.z, 0.2);
  const terrainFloor = cameraIsCaved ? -Infinity : walkableHeight(outPosition.x, outPosition.z) + 0.8;
  const floor = Math.max(terrainFloor, waterLevelAt(outPosition.x, outPosition.y, outPosition.z) + 0.5);
  if (outPosition.y < floor) outPosition.y = floor;
}

// ----- Input -----

const MOVE_KEYS = {
  forward: ['KeyW'],
  back: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  run: ['ShiftLeft', 'ShiftRight'],
  turnLeft: ['ArrowLeft', 'KeyQ'],
  turnRight: ['ArrowRight', 'KeyE'],
  lookUp: ['ArrowUp'],
  lookDown: ['ArrowDown'],
  zoomIn: ['Equal', 'NumpadAdd'],
  zoomOut: ['Minus', 'NumpadSubtract'],
};
function createInput({ canvas, rig, isPlaying, actions, touch }) {
  const pressed = new Set();
  const stick = { x: 0, y: 0, pointer: null, originX: 0, originY: 0 };
  const look = { pointer: null, lastX: 0, lastY: 0 };
  let jumpQueued = false;
  let runToggled = false;
  let autoRunning = false;
  // Shh: typing "woof" in quick succession takes you to Scout.
  const SECRET_WORD = ['KeyW', 'KeyO', 'KeyO', 'KeyF'];
  let typed = [];
  let lastTypedAt = 0;
  const setAutoRun = (on) => {
    if (autoRunning === on) return;
    autoRunning = on;
    actions.autoRun(on);
  };
  const stickReach = 55;

  const held = (name) => MOVE_KEYS[name].some((code) => pressed.has(code));

  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return;
    if (event.code === 'Escape') actions.escape();
    if (!isPlaying()) return;
    if (event.code === 'KeyM') actions.map();
    if (event.code === 'KeyT') actions.time();
    if (event.code === 'KeyH') actions.hud();
    if (!event.repeat) {
      const now = performance.now();
      if (now - lastTypedAt > 1000) typed = [];
      lastTypedAt = now;
      typed = [...typed, event.code].slice(-SECRET_WORD.length);
      if (typed.join() === SECRET_WORD.join()) {
        typed = [];
        actions.findScout();
      }
    }
    // R starts auto-run only mid-stride, so it can't set him off from a standstill by accident.
    if (event.code === 'KeyR' && !event.repeat) setAutoRun(!autoRunning && held('forward'));
    const freshForwardPress = event.code === 'KeyW' && !event.repeat;
    if (autoRunning && (event.code === 'KeyS' || freshForwardPress)) setAutoRun(false);
    if (event.code === 'Space') {
      jumpQueued = true;
      event.preventDefault();
    }
    if (event.code.startsWith('Arrow')) event.preventDefault();
    pressed.add(event.code);
  });
  window.addEventListener('keyup', (event) => pressed.delete(event.code));
  window.addEventListener('blur', () => pressed.clear());

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    if (!isPlaying()) return;
    const isTouch = event.pointerType === 'touch';
    if (isTouch && stick.pointer === null && event.clientX < window.innerWidth * 0.45) {
      stick.pointer = event.pointerId;
      stick.originX = event.clientX;
      stick.originY = event.clientY;
      touch.showStick(event.clientX, event.clientY);
    } else if (look.pointer === null) {
      look.pointer = event.pointerId;
      look.lastX = event.clientX;
      look.lastY = event.clientY;
    } else {
      return;
    }
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId === stick.pointer) {
      let dx = event.clientX - stick.originX;
      let dy = event.clientY - stick.originY;
      const length = Math.hypot(dx, dy);
      if (length > stickReach) {
        dx *= stickReach / length;
        dy *= stickReach / length;
      }
      stick.x = dx / stickReach;
      stick.y = -dy / stickReach;
      touch.moveKnob(dx, dy);
    } else if (event.pointerId === look.pointer) {
      const sensitivity = event.pointerType === 'touch' ? 0.007 : 0.0045;
      rig.yaw -= (event.clientX - look.lastX) * sensitivity;
      rig.pitch += (event.clientY - look.lastY) * sensitivity * 0.8;
      look.lastX = event.clientX;
      look.lastY = event.clientY;
    }
  });
  const release = (event) => {
    if (event.pointerId === stick.pointer) {
      stick.pointer = null;
      stick.x = stick.y = 0;
      touch.hideStick();
    }
    if (event.pointerId === look.pointer) look.pointer = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (event) => {
    if (!isPlaying()) return;
    rig.targetDistance *= Math.exp(event.deltaY * 0.001);
    event.preventDefault();
  }, { passive: false });

  touch.onJump(() => { jumpQueued = true; });
  touch.onRunToggle(() => {
    runToggled = !runToggled;
    return runToggled;
  });

  const move = { x: 0, z: 0, length: 0, running: false, jump: false };

  function read(delta) {
    if (held('turnLeft')) rig.yaw += delta * CAMERA_KEY_SPEED.turn;
    if (held('turnRight')) rig.yaw -= delta * CAMERA_KEY_SPEED.turn;
    if (held('lookUp')) rig.pitch -= delta * CAMERA_KEY_SPEED.tilt;
    if (held('lookDown')) rig.pitch += delta * CAMERA_KEY_SPEED.tilt;
    if (held('zoomIn')) rig.targetDistance *= Math.exp(-delta * CAMERA_KEY_SPEED.zoom);
    if (held('zoomOut')) rig.targetDistance *= Math.exp(delta * CAMERA_KEY_SPEED.zoom);
    const forward = (held('forward') || autoRunning ? 1 : 0) - (held('back') ? 1 : 0) + stick.y;
    const strafe = (held('right') ? 1 : 0) - (held('left') ? 1 : 0) + stick.x;
    const length = Math.min(1, Math.hypot(forward, strafe));
    const norm = length > 0 ? Math.hypot(forward, strafe) : 1;
    const forwardX = -Math.sin(rig.yaw);
    const forwardZ = -Math.cos(rig.yaw);
    const rightX = Math.cos(rig.yaw);
    const rightZ = -Math.sin(rig.yaw);
    move.x = (forwardX * forward + rightX * strafe) / norm;
    move.z = (forwardZ * forward + rightZ * strafe) / norm;
    move.length = length;
    move.running = held('run') || runToggled || autoRunning || Math.hypot(stick.x, stick.y) > 0.92;
    move.jump = jumpQueued;
    jumpQueued = false;
    return move;
  }

  return { read, clear: () => pressed.clear(), stopAutoRun: () => setAutoRun(false) };
}
