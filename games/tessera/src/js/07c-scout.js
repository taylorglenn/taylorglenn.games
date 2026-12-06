// ===== Scout =====
// A yorkie and mini-schnauzer mix who turns up somewhere different on every visit. Once found, she follows
// in your footsteps, literally: she walks the trail you leave, so she goes through every doorway, down every
// ledge and into every lake you do.

const SCOUT = {
  findRadius: 7,
  followGap: 2.4,         // how far behind you she likes to trot, measured along your trail
  crumbSpacing: 0.25,
  wanderRadius: 9,
  trotSpeed: 1.7,
  maxSpeed: 18,
  radius: 0.25,
};
const SCOUT_STANDING_HEIGHT = 0.26;
const SCOUT_SETTLE_REACH = 13;   // how far from you she'll go to reach a favourite spot when you stop

// Places add spots here. When you stop nearby, she noses a sniffable one, then lies down in a sunny one.
const SCOUT_FAVOURITE_SPOTS = { sniffable: [], sunny: [] };

// Her favourite sniffing spots; one is picked at random each visit.
function scoutHomeCandidates() {
  const toward = (point, distance) => {
    const length = Math.hypot(point.x, point.z) || 1;
    return { x: point.x - (point.x / length) * distance, z: point.z - (point.z / length) * distance };
  };
  const offset = (point, dx, dz) => ({ x: point.x + dx, z: point.z + dz });
  return [
    offset(PLAYER.spawn, 30, -10), offset(SITES.stones, 24, 10), offset(SITES.pond, 0, 60), offset(SITES.elderOak, 12, 10),
    offset(SITES.windmill, 10, 12), offset(CASTLE.center, -14, 22), toward(SITES.pagoda, 34), offset(SITES.lighthouse, -14, -8),
    toward(SITES.stiltHouse, 42), offset(SITES.pyramid, 0, -56), offset(DEEP.center, 32, 6),
    { x: STATION.hut.x - STATION.along.x * 8, z: STATION.hut.z - STATION.along.z * 8 }, SITES.lodgeTerrace,
  ];
}

const isGoodScoutGround = (x, z) => {
  const surface = sampleSurface(x, z, { height: 0, normalY: 1 });
  return surface.height > WORLD.waterLevel + 0.6 && surface.normalY > 0.82 && !inTerrainCutout(x, z);
};

function pickScoutHome() {
  const candidates = scoutHomeCandidates().sort(() => Math.random() - 0.5);
  return candidates.find((spot) => isGoodScoutGround(spot.x, spot.z)) ?? { x: PLAYER.spawn.x + 8, z: PLAYER.spawn.z + 8 };
}

// ----- Her model -----

function barkBubbleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  context.fillStyle = paletteCss(PALETTE.bubble);
  context.beginPath();
  context.ellipse(64, 28, 58, 24, 0, 0, Math.PI * 2);
  context.moveTo(50, 46);
  context.lineTo(44, 62);
  context.lineTo(64, 48);
  context.fill();
  context.fillStyle = paletteCss(PALETTE.faceInk);
  context.font = 'bold 30px "Alegreya Sans", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('Woof!', 64, 29);
  return new THREE.CanvasTexture(canvas);
}

function buildScout() {
  const root = new THREE.Group();
  const body = joint(root, 0, SCOUT_STANDING_HEIGHT, 0);
  const front = joint(body, 0, 0, 0.06);
  const rear = joint(body, 0, 0, -0.07);

  attach(front, [
    [PALETTE.furTan, slab(0.17, 0.15, 0.16, {}, { z: 0.02 })],
    [PALETTE.furCream, slab(0.12, 0.08, 0.04, {}, { y: -0.03, z: 0.1 })],
  ]);
  attach(rear, [[PALETTE.furTan, slab(0.17, 0.14, 0.17, {}, { z: -0.04 })]]);
  attach(body, [[PALETTE.furSilver, slab(0.18, 0.05, 0.3, {}, { y: 0.075, z: -0.02 })]]);

  // Legs in the order front-left, front-right, rear-left, rear-right.
  const legs = [[front, -1, 0.06], [front, 1, 0.06], [rear, -1, -0.09], [rear, 1, -0.09]].map(([parent, side, z]) => {
    const hip = joint(parent, side * 0.055, -0.06, z);
    attach(hip, [[PALETTE.furTan, slab(0.055, 0.1, 0.06, {}, { y: -0.05 })]]);
    const knee = joint(hip, 0, -0.1, 0);
    attach(knee, [
      [PALETTE.furTan, slab(0.05, 0.08, 0.055, {}, { y: -0.04 })],
      [PALETTE.furCream, slab(0.06, 0.03, 0.07, {}, { y: -0.085, z: 0.01 })],
    ]);
    return { hip, knee, isFront: parent === front };
  });

  const neck = joint(front, 0, 0.07, 0.09);
  const head = joint(neck, 0, 0.06, 0.04);
  const ears = [-1, 1].map((side) => {
    const ear = joint(head, side * 0.05, 0.09, -0.01);
    ear.rotation.z = -side * 0.25;
    attach(ear, [
      [PALETTE.furTan, cone(0.032, 0.07, 4, { y: 0.03, ry: Math.PI / 4 })],
      [PALETTE.earTip, cone(0.016, 0.03, 4, { y: 0.065, ry: Math.PI / 4 })],
    ]);
    return ear;
  });
  attach(head, [
    [PALETTE.furFace, slab(0.15, 0.13, 0.13, {}, { y: 0.03 })],
    [PALETTE.furCream, slab(0.08, 0.06, 0.08, {}, { y: -0.005, z: 0.095 })],
    // Schnauzer furnishings: a beard and bushy brows.
    [PALETTE.furCream, slab(0.085, 0.04, 0.06, {}, { y: -0.045, z: 0.1 })],
    [PALETTE.furCream, box(0.04, 0.015, 0.02, { x: 0.035, y: 0.065, z: 0.068 })],
    [PALETTE.furCream, box(0.04, 0.015, 0.02, { x: -0.035, y: 0.065, z: 0.068 })],
    [PALETTE.dogNose, box(0.03, 0.022, 0.02, { y: 0.015, z: 0.14 })],
    [PALETTE.dogEye, box(0.022, 0.022, 0.01, { x: 0.035, y: 0.035, z: 0.067 })],
    [PALETTE.dogEye, box(0.022, 0.022, 0.01, { x: -0.035, y: 0.035, z: 0.067 })],
  ]);
  const mouth = joint(head, 0, -0.03, 0.11);
  attach(mouth, [
    [PALETTE.faceMouth, box(0.05, 0.014, 0.03, {})],
    [PALETTE.faceTongue, box(0.028, 0.008, 0.045, { y: -0.01, z: 0.012, rx: 0.5 })],
  ]);
  mouth.visible = false;
  attach(neck, [
    [PALETTE.collar, slab(0.11, 0.025, 0.11, {}, { rx: -0.4 })],
    [PALETTE.gold, box(0.02, 0.02, 0.008, { y: -0.03, z: 0.06 })],
  ]);

  const tail = joint(rear, 0, 0.06, -0.13);
  attach(tail, [[PALETTE.furSilver, slab(0.035, 0.08, 0.035, {}, { y: 0.04 })]]);

  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: barkBubbleTexture(), transparent: true, depthWrite: false }));
  bubble.visible = false;
  root.add(bubble);

  return { root, body, front, rear, legs, neck, head, ears, mouth, tail, bubble };
}

// ----- Her behaviour -----

function createScout(scene, { onFound }) {
  const model = buildScout();
  scene.add(model.root);
  const home = pickScoutHome();
  const state = {
    mode: 'wandering',
    position: new THREE.Vector3(home.x, groundHeight(home.x, home.z), home.z),
    heading: Math.random() * Math.PI * 2,
    speed: 0,
    target: null,
    pause: 1,
    pose: 'stand',
    restSeconds: 0,
    stopPlan: null,
    barkIn: 3,
    barkLeft: 0,
    gaitPhase: 0,
    swimming: false,
    trail: [],
    trailIndex: 0,
    lastPlayer: null,
  };
  const previous = new THREE.Vector3();

  function groundAt(x, z, nearY) {
    return supportHeightAt(x, z, nearY + 0.5);
  }

  function pickWanderTarget() {
    for (let tries = 0; tries < 8; tries++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 2 + Math.random() * SCOUT.wanderRadius;
      const x = home.x + Math.cos(angle) * distance;
      const z = home.z + Math.sin(angle) * distance;
      if (isGoodScoutGround(x, z)) return { x, z };
    }
    return { x: home.x, z: home.z };
  }

  function stepToward(x, z, speed, delta) {
    const dx = x - state.position.x;
    const dz = z - state.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.05) return 0;
    const step = Math.min(distance, speed * delta);
    state.position.x += (dx / distance) * step;
    state.position.z += (dz / distance) * step;
    resolveCollisions(state.position, SCOUT.radius);
    resolveWallCollisions(state.position, SCOUT.radius);
    state.position.y = groundAt(state.position.x, state.position.z, state.position.y);
    return distance - step;
  }

  function wander(delta, player) {
    if (Math.hypot(player.position.x - state.position.x, player.position.z - state.position.z) < SCOUT.findRadius
      && Math.abs(player.position.y - state.position.y) < 3) {
      state.mode = 'following';
      state.trail = [state.position.clone(), player.position.clone()];
      state.trailIndex = 0;
      model.bubble.visible = false;
      onFound();
      return;
    }
    if (state.pause > 0) {
      state.pause -= delta;
      return;
    }
    if (!state.target) state.target = pickWanderTarget();
    state.pose = 'stand';
    if (stepToward(state.target.x, state.target.z, SCOUT.trotSpeed, delta) <= 0.1) {
      state.target = null;
      state.pause = 1.5 + Math.random() * 3;
      state.pose = Math.random() < 0.55 ? 'sniff' : 'sit';
    }
  }

  // The trail is a breadcrumb line of your recent positions; she walks along it a couple of meters behind you.
  function recordTrail(player) {
    const last = state.trail[state.trail.length - 1];
    if (!last || last.distanceTo(player.position) >= SCOUT.crumbSpacing) {
      const crumb = player.position.clone();
      crumb.swimming = player.swimming;
      state.trail.push(crumb);
    }
    if (state.trailIndex > 200) {
      state.trail.splice(0, 150);
      state.trailIndex -= 150;
    }
  }

  function trailAhead() {
    let total = 0;
    const index = Math.floor(state.trailIndex);
    const from = state.trail[index];
    const fraction = state.trailIndex - index;
    for (let i = index; i < state.trail.length - 1; i++) {
      const segment = state.trail[i].distanceTo(state.trail[i + 1]);
      total += i === index ? segment * (1 - fraction) : segment;
    }
    return from ? total : 0;
  }

  function advanceAlongTrail(distance) {
    while (distance > 0 && state.trailIndex < state.trail.length - 1) {
      const index = Math.floor(state.trailIndex);
      const segment = Math.max(state.trail[index].distanceTo(state.trail[index + 1]), 0.0001);
      const left = (1 - (state.trailIndex - index)) * segment;
      if (distance >= left) {
        state.trailIndex = index + 1;
        distance -= left;
      } else {
        state.trailIndex += distance / segment;
        distance = 0;
      }
    }
    const index = Math.min(Math.floor(state.trailIndex), state.trail.length - 1);
    const next = state.trail[Math.min(index + 1, state.trail.length - 1)];
    const point = state.trail[index];
    state.position.lerpVectors(point, next, state.trailIndex - index);
    state.swimming = Boolean(point.swimming && next.swimming);
    if (state.swimming) state.position.y = waterLevelAt(state.position.x, state.position.y, state.position.z) - 0.22;
  }

  function follow(delta, player) {
    const jumped = state.lastPlayer && state.lastPlayer.distanceTo(player.position) > 12;
    if (jumped) arriveBeside(player);
    recordTrail(player);
    let ahead = trailAhead();
    if (ahead > 60) {
      advanceAlongTrail(ahead - 6);
      ahead = 6;
    }
    const playerSpeed = Math.hypot(player.velocityX, player.velocityZ);
    const playerStopped = playerSpeed < 0.3 && !player.swimming;
    if (state.stopPlan && playerStopped) {
      settle(delta, player);
      return;
    }
    state.stopPlan = null;
    if (ahead > SCOUT.followGap + 0.2) {
      const speed = clamp((ahead - SCOUT.followGap) * 2.5 + playerSpeed * 0.9, 0, SCOUT.maxSpeed);
      advanceAlongTrail(speed * delta);
      state.pose = state.swimming ? 'paddle' : 'stand';
      state.restSeconds = 0;
      return;
    }
    if (playerStopped) {
      state.stopPlan = planStop(player);
      settle(delta, player);
    }
  }

  function favouriteSpotsNear(kind, player) {
    return SCOUT_FAVOURITE_SPOTS[kind]
      .filter((spot) => Math.abs(spot.y - player.position.y) < 2 && Math.hypot(spot.x - player.position.x, spot.z - player.position.z) < SCOUT_SETTLE_REACH)
      .sort((a, b) => Math.hypot(a.x - state.position.x, a.z - state.position.z) - Math.hypot(b.x - state.position.x, b.z - state.position.z));
  }

  function planStop(player) {
    const sniffable = favouriteSpotsNear('sniffable', player);
    return {
      sniff: sniffable[Math.floor(Math.random() * Math.min(2, sniffable.length))] ?? null,
      sniffLeft: 2.5,
      sunnySpot: favouriteSpotsNear('sunny', player)[0] ?? null,
    };
  }

  const besideSpot = (player) => ({
    x: player.position.x - Math.cos(player.facing) * 0.9 - Math.sin(player.facing) * 0.5,
    z: player.position.z + Math.sin(player.facing) * 0.9 - Math.cos(player.facing) * 0.5,
  });

  // Heads for a spot off your trail; once she's there, the trail restarts from wherever she ended up.
  function walkTo(spot, speed, delta) {
    if (stepToward(spot.x, spot.z, speed, delta) <= 0.15) return false;
    state.pose = 'stand';
    state.restSeconds = 0;
    return true;
  }

  // You've stopped: a sniff of something interesting, then settle in the sun, or just beside you.
  function settle(delta, player) {
    const plan = state.stopPlan;
    state.trail = [state.position.clone(), player.position.clone()];
    state.trailIndex = 0;
    if (plan.sniff) {
      if (walkTo(plan.sniff, 3, delta)) return;
      state.pose = 'sniff';
      plan.sniffLeft -= delta;
      if (plan.sniffLeft <= 0) plan.sniff = null;
      return;
    }
    if (plan.sunnySpot) {
      if (walkTo(plan.sunnySpot, 3, delta)) return;
    } else {
      const side = besideSpot(player);
      const sideIsLevel = Math.abs(groundAt(side.x, side.z, player.position.y) - player.position.y) < 0.4;
      if (sideIsLevel && walkTo(side, 2.2, delta)) return;
    }
    state.restSeconds += delta;
    const lieDownAfter = plan.sunnySpot ? 1.2 : 12;
    state.pose = state.restSeconds > lieDownAfter ? 'lie' : state.restSeconds > 0.8 ? 'sit' : 'stand';
  }

  function arriveBeside(player) {
    const behindX = player.position.x - Math.sin(player.facing) * 1.6;
    const behindZ = player.position.z - Math.cos(player.facing) * 1.6;
    state.position.set(behindX, groundAt(behindX, behindZ, player.position.y), behindZ);
    state.stopPlan = null;
    state.trail = [state.position.clone(), player.position.clone()];
    state.trailIndex = 0;
  }

  function animate(delta, time, player, camera) {
    const { body, front, rear, legs, neck, head, ears, mouth, tail, bubble } = model;
    const moved = Math.hypot(state.position.x - previous.x, state.position.z - previous.z);
    state.speed = damp(state.speed, moved / Math.max(delta, 0.001), 10, delta);
    if (moved > 0.002) {
      const target = Math.atan2(state.position.x - previous.x, state.position.z - previous.z);
      state.heading += Math.atan2(Math.sin(target - state.heading), Math.cos(target - state.heading)) * (1 - Math.exp(-12 * delta));
    } else if (state.mode === 'following' && state.pose !== 'stand') {
      const toward = Math.atan2(player.position.x - state.position.x, player.position.z - state.position.z);
      state.heading += Math.atan2(Math.sin(toward - state.heading), Math.cos(toward - state.heading)) * (1 - Math.exp(-4 * delta));
    }
    model.root.position.copy(state.position);
    model.root.rotation.y = state.heading;

    const galloping = state.speed > 4.5;
    const stride = galloping ? 0.95 : 0.42;
    state.gaitPhase = (state.gaitPhase + moved / stride) % 1;
    const moving = clamp(state.speed / 1.2, 0, 1);
    const phases = galloping ? [0, 0.08, 0.5, 0.58] : [0, 0.5, 0.5, 0];
    const amplitude = galloping ? 0.85 : 0.5;
    const settle = 12;
    const sitting = state.pose === 'sit';
    const lying = state.pose === 'lie';
    const paddling = state.pose === 'paddle';

    legs.forEach((leg, i) => {
      const cycle = (state.gaitPhase + phases[i]) * Math.PI * 2;
      let swing = Math.sin(cycle) * amplitude * moving;
      let bend = Math.max(0, Math.sin(cycle + 1.2)) * 0.8 * moving;
      if (paddling) {
        swing = Math.sin(time * 9 + i * 1.6) * 0.7;
        bend = 0.5;
      } else if (sitting) {
        swing = leg.isFront ? 0.15 : -1.3;
        bend = leg.isFront ? 0 : 2.2;
      } else if (lying) {
        swing = leg.isFront ? -1.35 : -1.1;
        bend = leg.isFront ? 0.2 : 1.9;
      }
      turnJoint(leg.hip, 'x', swing, 20, delta);
      turnJoint(leg.knee, 'x', leg.isFront ? bend : -bend, 20, delta);
    });

    const bob = Math.abs(Math.sin(state.gaitPhase * Math.PI * 4)) * (galloping ? 0.03 : 0.012) * moving;
    const height = lying ? 0.11 : sitting ? 0.2 : paddling ? 0.15 : SCOUT_STANDING_HEIGHT + bob;
    body.position.y = damp(body.position.y, height, settle, delta);
    turnJoint(body, 'x', sitting ? -0.55 : paddling ? -0.35 : galloping ? Math.sin(state.gaitPhase * Math.PI * 2) * 0.14 : 0, settle, delta);
    turnJoint(neck, 'x', state.pose === 'sniff' ? 0.75 + Math.sin(time * 14) * 0.05 : sitting ? 0.35 : 0, 8, delta);
    turnJoint(head, 'z', state.pose === 'sniff' ? 0 : Math.sin(time * 0.9) * 0.12 * (1 - moving), 4, delta);

    const happy = state.mode === 'following' || model.bubble.visible;
    turnJoint(tail, 'x', -0.5, settle, delta);
    tail.rotation.z = Math.sin(time * (happy ? 18 : 7)) * (happy ? 0.55 : 0.2);
    for (const ear of ears) turnJoint(ear, 'x', galloping ? -0.35 : 0, settle, delta);
    mouth.visible = state.mode === 'following' && (moving > 0.3 || sitting) ? Math.sin(time * 10) > -0.6 : false;

    // While she's still waiting to be found, a "Woof!" now and then helps you spot her from a distance.
    if (state.mode === 'wandering') {
      state.barkIn -= delta;
      if (state.barkIn <= 0) {
        state.barkLeft = 1.3;
        state.barkIn = 5 + Math.random() * 4;
      }
      state.barkLeft -= delta;
      bubble.visible = state.barkLeft > 0;
      if (bubble.visible) {
        const scale = Math.max(0.7, camera.position.distanceTo(state.position) * 0.035);
        bubble.scale.set(scale, scale / 2, 1);
        bubble.position.set(0, 0.55 + scale * 0.3, 0);
      }
    }
  }

  return {
    get found() { return state.mode === 'following'; },
    get pose() { return state.pose; },
    position: state.position,
    arriveBeside,
    update(delta, time, player, camera, playing) {
      previous.copy(state.position);
      if (state.mode === 'wandering') {
        if (playing) wander(delta, player);
      } else {
        follow(delta, player);
      }
      state.lastPlayer = (state.lastPlayer ?? new THREE.Vector3()).copy(player.position);
      animate(delta, time, player, camera);
    },
  };
}
