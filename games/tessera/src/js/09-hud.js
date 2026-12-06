// ===== Heads-up display and the atlas =====

const MAP_RESOLUTION = 512;
const MINIMAP_SPAN = 320;            // meters shown across the minimap
const CONTOUR_INTERVAL = 20;
const HILLSHADE_LIGHT = new THREE.Vector3(-0.6, 0.75, -0.45).normalize();
const DISCOVERY_SECONDS = 5;

function cssColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function paintMap() {
  const size = MAP_RESOLUTION;
  const metersPerPixel = WORLD.size / size;
  const heights = new Float32Array(size * size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      heights[py * size + px] = groundHeight(-HALF + (px + 0.5) * metersPerPixel, -HALF + (py + 0.5) * metersPerPixel);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  const weights = new Float32Array(REGION_COUNT);
  const color = [0, 0, 0];
  const tint = [0, 0, 0];
  const normal = new THREE.Vector3();
  const lavaRadius = VOLCANO.rimRadius - VOLCANO.craterDepth / VOLCANO.innerSlope + 3;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const index = py * size + px;
      const x = -HALF + (px + 0.5) * metersPerPixel;
      const z = -HALF + (py + 0.5) * metersPerPixel;
      const h = heights[index];
      const left = heights[py * size + Math.max(px - 1, 0)];
      const right = heights[py * size + Math.min(px + 1, size - 1)];
      const up = heights[Math.max(py - 1, 0) * size + px];
      const down = heights[Math.min(py + 1, size - 1) * size + px];
      weightsAt(x, z, weights);

      if (distance2D(x, z, SITES.crater) < lavaRadius) {
        copyRgb(COLOR.lavaSurface, color);
      } else if (h < WORLD.waterLevel) {
        const tropic = weights[REGION_INDEX.palm] * smoothstep(-28, -6, h);
        const murk = weights[REGION_INDEX.swamp] * smoothstep(-5, -1, h);
        mixRgb(COLOR.waterDeep, COLOR.waterTropic, smoothstep(0.1, 0.7, tropic), tint);
        mixRgb(tint, COLOR.waterMurk, smoothstep(0.2, 0.7, murk), tint);
        const shallow = [Math.min(tint[0] * 1.7 + 0.12, 1), Math.min(tint[1] * 1.7 + 0.12, 1), Math.min(tint[2] * 1.7 + 0.12, 1)];
        mixRgb(shallow, tint, smoothstep(0, 12, -h), color);
      } else {
        normal.set((left - right) / (2 * metersPerPixel), 1, (up - down) / (2 * metersPerPixel)).normalize();
        surfaceColor(x, z, h, 1 - normal.y, weights, color);
        const shade = 0.62 + 0.5 * Math.max(0, normal.dot(HILLSHADE_LIGHT));
        color[0] *= shade;
        color[1] *= shade;
        color[2] *= shade;
        const band = Math.floor(h / CONTOUR_INTERVAL);
        if (h > 2 && (band !== Math.floor(right / CONTOUR_INTERVAL) || band !== Math.floor(down / CONTOUR_INTERVAL))) {
          color[0] *= 0.8;
          color[1] *= 0.8;
          color[2] *= 0.8;
        }
      }
      const isShore = (h >= 0) !== (right >= 0) || (h >= 0) !== (down >= 0);
      if (isShore) mixRgb(color, COLOR.mapInk, 0.65, color);

      image.data[index * 4] = clamp(color[0], 0, 1) * 255;
      image.data[index * 4 + 1] = clamp(color[1], 0, 1) * 255;
      image.data[index * 4 + 2] = clamp(color[2], 0, 1) * 255;
      image.data[index * 4 + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  paintCastleOnMap(context, size);
  paintDeepOnMap(context, size);
  paintStationOnMap(context, size);
  paintLodgeOnMap(context, size);
  paintFallsOnMap(context, size);
  return canvas;
}

// ----- Atlas persistence -----

function loadAtlas() {
  const atlas = { regions: new Set(), landmarks: new Set() };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved) {
      saved.regions?.forEach((id) => atlas.regions.add(id));
      saved.landmarks?.forEach((id) => atlas.landmarks.add(id));
    }
  } catch (error) {
    // Storage can be unavailable (private mode, embedded viewers); the atlas just won't persist.
  }
  return atlas;
}

function saveAtlas(atlas) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ regions: [...atlas.regions], landmarks: [...atlas.landmarks] }));
  } catch (error) {
    // See loadAtlas.
  }
}

// ----- Drawing helpers -----

function drawDiamond(context, x, y, radius, fill, stroke) {
  context.beginPath();
  context.moveTo(x, y - radius);
  context.lineTo(x + radius, y);
  context.lineTo(x, y + radius);
  context.lineTo(x - radius, y);
  context.closePath();
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke) {
    context.strokeStyle = stroke;
    context.stroke();
  }
}

function drawPlayerArrow(context, x, y, facing, size, fill, stroke) {
  context.save();
  context.translate(x, y);
  context.rotate(-facing);
  context.beginPath();
  context.moveTo(0, size);
  context.lineTo(size * 0.62, -size * 0.7);
  context.lineTo(0, -size * 0.35);
  context.lineTo(-size * 0.62, -size * 0.7);
  context.closePath();
  context.fillStyle = fill;
  context.strokeStyle = stroke;
  context.lineWidth = size * 0.18;
  context.fill();
  context.stroke();
  context.restore();
}

// ----- HUD -----

function createHud({ landmarks, mapCanvas, atlas, onTravel, onDiscovery }) {
  const element = (id) => document.getElementById(id);
  // Some landmarks stay secret, even from the compass, until something in the world opens them up.
  const isRevealed = (landmark) => landmark.isRevealed?.() ?? true;
  const ui = {
    regionName: element('region-name'),
    elevation: element('region-elevation'),
    timeName: element('time-name'),
    compassTrack: element('compass-track'),
    minimap: element('minimap'),
    discovery: element('discovery'),
    discoveryKicker: element('discovery-kicker'),
    discoveryName: element('discovery-name'),
    discoveryBlurb: element('discovery-blurb'),
    atlasRegions: element('atlas-regions'),
    atlasLandmarks: element('atlas-landmarks'),
    mapOverlay: element('map-overlay'),
    atlasMap: element('atlas-map'),
    mapLegend: element('map-legend'),
    autoRunTag: element('autorun-tag'),
  };
  const colors = {
    brass: cssColor('--brass'),
    paper: cssColor('--paper'),
    ink: cssColor('--ink'),
    sea: cssColor('--sea'),
    paperFaint: cssColor('--paper-faint'),
  };

  // Compass: cardinal letters, quarter ticks, and a pip for every landmark.
  const compassMarks = [];
  const cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let degrees = 0; degrees < 360; degrees += 15) {
    const mark = document.createElement('span');
    if (degrees % 45 === 0) {
      mark.className = degrees % 90 === 0 ? 'compass-mark compass-cardinal' : 'compass-mark compass-intercardinal';
      mark.textContent = cardinals[degrees / 45];
    } else {
      mark.className = 'compass-mark compass-tick';
    }
    ui.compassTrack.append(mark);
    compassMarks.push({ element: mark, bearing: degrees });
  }
  const companionPip = document.createElement('span');
  companionPip.className = 'compass-pip compass-companion';
  ui.compassTrack.append(companionPip);
  const landmarkPips = landmarks.map((landmark) => {
    const pip = document.createElement('span');
    pip.className = 'compass-pip';
    ui.compassTrack.append(pip);
    return { element: pip, landmark };
  });

  const minimapContext = ui.minimap.getContext('2d');
  const atlasContext = ui.atlasMap.getContext('2d');
  let currentRegion = -1;
  let elevationTimer = 0;
  const discoveryQueue = [];
  let toastRemaining = 0;
  let toastGap = 0;

  function refreshAtlasCount() {
    ui.atlasRegions.textContent = `${atlas.regions.size} of ${REGIONS.length} regions`;
    ui.atlasLandmarks.textContent = `${atlas.landmarks.size} of ${landmarks.length} landmarks`;
  }
  refreshAtlasCount();

  function announce(kicker, name, blurb) {
    discoveryQueue.push({ kicker, name, blurb });
    onDiscovery?.();
  }

  function discover(playerPosition, regionIndex, isOnLand) {
    const region = REGIONS[regionIndex];
    if (isOnLand && !atlas.regions.has(region.id)) {
      atlas.regions.add(region.id);
      announce('New region', region.name, region.blurb);
      saveAtlas(atlas);
      refreshAtlasCount();
    }
    for (const landmark of landmarks) {
      if (atlas.landmarks.has(landmark.id) || !isRevealed(landmark)) continue;
      const discoverBelow = typeof landmark.discoverBelow === 'function' ? landmark.discoverBelow() : landmark.discoverBelow;
      if (discoverBelow !== undefined && playerPosition.y > discoverBelow) continue;
      const discoverAbove = typeof landmark.discoverAbove === 'function' ? landmark.discoverAbove() : landmark.discoverAbove;
      if (discoverAbove !== undefined && playerPosition.y < discoverAbove) continue;
      if (Math.hypot(playerPosition.x - landmark.x, playerPosition.z - landmark.z) < landmark.discoverRadius) {
        atlas.landmarks.add(landmark.id);
        announce('New landmark', landmark.name, landmark.blurb);
        saveAtlas(atlas);
        refreshAtlasCount();
      }
    }
  }

  function updateDiscoveryToast(delta) {
    if (toastRemaining > 0) {
      toastRemaining -= delta;
      if (toastRemaining <= 0) {
        ui.discovery.classList.remove('is-visible');
        toastGap = 0.7;   // let the fade-out finish before the next one arrives
      }
      return;
    }
    if (toastGap > 0) {
      toastGap -= delta;
      return;
    }
    const next = discoveryQueue.shift();
    if (!next) return;
    ui.discoveryKicker.textContent = next.kicker;
    ui.discoveryName.textContent = next.name;
    ui.discoveryBlurb.textContent = next.blurb;
    ui.discovery.classList.add('is-visible');
    toastRemaining = DISCOVERY_SECONDS;
  }

  function updateRegionCard(weights, playerPosition, isOpenWater, timeName, place) {
    const candidate = dominantRegion(weights);
    if (currentRegion === -1 || weights[candidate] > 0.55 || weights[currentRegion] < 0.3) {
      currentRegion = candidate;
    }
    const label = place ? place.title : isOpenWater ? 'The open sea' : REGIONS[currentRegion].name;
    if (ui.regionName.textContent !== label) {
      ui.regionName.textContent = label;
      ui.regionName.classList.remove('is-changing');
      void ui.regionName.offsetWidth;
      ui.regionName.classList.add('is-changing');
    }
    const subtitle = typeof place?.subtitle === 'function' ? place.subtitle(playerPosition.y) : place?.subtitle;
    ui.elevation.textContent = subtitle ?? `Elevation ${Math.max(0, Math.round(playerPosition.y))} m`;
    ui.timeName.textContent = timeName;
    return currentRegion;
  }

  function updateCompass(cameraYaw, playerPosition, companion) {
    const heading = ((-cameraYaw * 180 / Math.PI) % 360 + 360) % 360;
    const halfWidth = ui.compassTrack.clientWidth / 2;
    const place = (item, bearing) => {
      const offset = ((bearing - heading + 540) % 360) - 180;
      const visible = Math.abs(offset) < 88;
      item.style.opacity = visible ? String(1 - Math.abs(offset) / 110) : '0';
      item.style.transform = `translateX(${halfWidth + (offset / 90) * halfWidth}px) translateX(-50%)`;
    };
    for (const mark of compassMarks) place(mark.element, mark.bearing);
    for (const pip of landmarkPips) {
      const bearing = (Math.atan2(pip.landmark.x - playerPosition.x, -(pip.landmark.z - playerPosition.z)) * 180 / Math.PI + 360) % 360;
      pip.element.classList.toggle('is-found', atlas.landmarks.has(pip.landmark.id));
      pip.element.hidden = !isRevealed(pip.landmark);
      place(pip.element, bearing);
    }
    companionPip.hidden = !companion;
    if (companion) place(companionPip, (Math.atan2(companion.x - playerPosition.x, -(companion.z - playerPosition.z)) * 180 / Math.PI + 360) % 360);
  }

  function drawMinimap(playerPosition, facing, companion) {
    const size = ui.minimap.width;
    const pixelsPerMeter = MAP_RESOLUTION / WORLD.size;
    const sourceSize = MINIMAP_SPAN * pixelsPerMeter;
    const sourceX = (playerPosition.x + HALF) * pixelsPerMeter - sourceSize / 2;
    const sourceY = (playerPosition.z + HALF) * pixelsPerMeter - sourceSize / 2;
    const scale = size / MINIMAP_SPAN;
    const context = minimapContext;
    context.save();
    context.clearRect(0, 0, size, size);
    context.beginPath();
    context.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = colors.sea;
    context.fillRect(0, 0, size, size);
    context.imageSmoothingEnabled = true;
    context.drawImage(mapCanvas, sourceX, sourceY, sourceSize, sourceSize, 0, 0, size, size);
    context.lineWidth = size * 0.008;
    for (const landmark of landmarks) {
      if (!isRevealed(landmark)) continue;
      const x = size / 2 + (landmark.x - playerPosition.x) * scale;
      const y = size / 2 + (landmark.z - playerPosition.z) * scale;
      if (x < -10 || y < -10 || x > size + 10 || y > size + 10) continue;
      const found = atlas.landmarks.has(landmark.id);
      drawDiamond(context, x, y, size * 0.03, found ? colors.brass : colors.paperFaint, colors.ink);
    }
    if (companion) {
      context.beginPath();
      context.arc(size / 2 + (companion.x - playerPosition.x) * scale, size / 2 + (companion.z - playerPosition.z) * scale, size * 0.022, 0, Math.PI * 2);
      context.fillStyle = colors.paper;
      context.strokeStyle = colors.brass;
      context.lineWidth = size * 0.012;
      context.fill();
      context.stroke();
    }
    drawPlayerArrow(context, size / 2, size / 2, facing, size * 0.045, colors.paper, colors.ink);
    context.restore();
  }

  function drawAtlasMap(playerPosition, facing) {
    const size = ui.atlasMap.width;
    const scale = size / WORLD.size;
    const toMap = (x, z) => [(x + HALF) * scale, (z + HALF) * scale];
    const context = atlasContext;
    context.fillStyle = colors.sea;
    context.fillRect(0, 0, size, size);
    context.drawImage(mapCanvas, 0, 0, size, size);

    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (const region of REGIONS) {
      const [x, y] = toMap(region.x * 1.05, region.z * 1.05 + (region.id === 'meadow' ? -40 : 0));
      const known = atlas.regions.has(region.id);
      context.font = `italic ${Math.round(size * 0.03)}px "IM Fell English", Georgia, serif`;
      context.lineWidth = size * 0.006;
      context.strokeStyle = colors.ink;
      context.fillStyle = known ? colors.paper : colors.paperFaint;
      const label = known ? region.name : 'Uncharted';
      context.strokeText(label, x, y);
      context.fillText(label, x, y);
    }

    context.font = `${Math.round(size * 0.017)}px "Alegreya Sans", "Gill Sans", sans-serif`;
    for (const landmark of landmarks) {
      if (!isRevealed(landmark)) continue;
      const [x, y] = toMap(landmark.x, landmark.z);
      const found = atlas.landmarks.has(landmark.id);
      context.lineWidth = size * 0.003;
      drawDiamond(context, x, y, size * 0.011, found ? colors.brass : colors.paperFaint, colors.ink);
      if (found) {
        context.lineWidth = size * 0.005;
        context.strokeText(landmark.name, x, y + size * 0.026);
        context.fillStyle = colors.paper;
        context.fillText(landmark.name, x, y + size * 0.026);
      }
    }
    const [px, py] = toMap(playerPosition.x, playerPosition.z);
    drawPlayerArrow(context, px, py, facing, size * 0.016, colors.brass, colors.ink);
  }

  function renderLegend() {
    ui.mapLegend.replaceChildren(...landmarks.map((landmark) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      const found = atlas.landmarks.has(landmark.id);
      button.className = found ? 'legend-entry is-found' : 'legend-entry';
      const name = document.createElement('span');
      name.className = 'legend-name';
      name.textContent = found ? landmark.name : 'Undiscovered landmark';
      const region = document.createElement('span');
      region.className = 'legend-region';
      region.textContent = atlas.regions.has(REGIONS[landmark.regionIndex].id) ? REGIONS[landmark.regionIndex].name : 'Uncharted region';
      button.append(name, region);
      button.addEventListener('click', () => onTravel(landmark.x, landmark.z, landmark));
      item.append(button);
      return item;
    }));
  }

  ui.atlasMap.addEventListener('click', (event) => {
    const bounds = ui.atlasMap.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * WORLD.size - HALF;
    const z = ((event.clientY - bounds.top) / bounds.height) * WORLD.size - HALF;
    onTravel(x, z, null);
  });

  return {
    isMapOpen: () => !ui.mapOverlay.hidden,
    openMap(playerPosition, facing) {
      drawAtlasMap(playerPosition, facing);
      renderLegend();
      ui.mapOverlay.hidden = false;
      element('close-map').focus();
    },
    closeMap() {
      ui.mapOverlay.hidden = true;
    },
    announce,
    setAutoRun(on) {
      ui.autoRunTag.hidden = !on;
    },
    update(delta, { playerPosition, facing, cameraYaw, weights, isOpenWater, timeName, place, companion }) {
      const regionIndex = updateRegionCard(weights, playerPosition, isOpenWater, timeName, place);
      elevationTimer -= delta;
      if (elevationTimer <= 0) {
        elevationTimer = 0.25;
        discover(playerPosition, regionIndex, !isOpenWater);
      }
      updateCompass(cameraYaw, playerPosition, companion);
      drawMinimap(playerPosition, facing, companion);
      updateDiscoveryToast(delta);
    },
  };
}

// ----- Touch controls -----

function createTouchControls() {
  const root = document.getElementById('touch');
  const stick = document.getElementById('stick');
  const knob = document.getElementById('stick-knob');
  const jump = document.getElementById('touch-jump');
  const run = document.getElementById('touch-run');
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;
  root.hidden = !isTouchDevice;
  document.body.classList.toggle('is-touch', isTouchDevice);

  return {
    showStick(x, y) {
      stick.style.left = `${x}px`;
      stick.style.top = `${y}px`;
      stick.classList.add('is-active');
      knob.style.transform = 'translate(-50%, -50%)';
    },
    moveKnob(dx, dy) {
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    },
    hideStick() {
      stick.classList.remove('is-active');
    },
    onJump(handler) {
      jump.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        handler();
      });
    },
    onRunToggle(handler) {
      run.addEventListener('click', () => run.setAttribute('aria-pressed', String(handler())));
    },
  };
}
