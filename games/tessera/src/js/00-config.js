// ============================================================================
// Scout's Rainbow Bridge — a small island of nine climates, and a bridge to the clouds.
// Everything is generated from SEED, so the world is identical on every visit.
// ============================================================================

const SEED = 1024;

const WORLD = {
  size: 1600,            // terrain square edge, in meters
  segments: 320,         // 5 m facets: chunky enough to read as low-poly, fine enough to walk on
  waterLevel: 0,
  ringRadius: 390,       // distance from the center to each outer region's heart
  boundary: 900,         // how far out you can swim before the sea politely says no
  chunkSize: 200,        // props are batched per chunk so whole chunks can be culled
};

const PALETTE = {
  // ground
  meadowGrass: 0x7fb447, meadowGold: 0xa8c25a,
  forestFloor: 0x4f8a3a, forestMoss: 0x3b6c32,
  autumnGrass: 0xa49a4a, autumnLitter: 0xb6733a,
  tundra: 0x8d9a7c, snow: 0xf2f6f9, snowShade: 0xd4e1ec,
  springGrass: 0x8fca6c, petalCarpet: 0xe7b9c9, terraceBank: 0x5f9b4c,
  beachSand: 0xefdcaa, tropicGrass: 0x6dbd4b,
  duneSand: 0xe2bc74, duneCrest: 0xf0d595, mesaLight: 0xcf7d4f, mesaDark: 0xa6573a,
  ash: 0x57504f, basalt: 0x3a3332, scorch: 0x5c2f25, lavaGlow: 0xff5a1f, lavaSurface: 0xff7a26,
  swampMud: 0x5a4a31, swampMoss: 0x4b5c2c, swampDark: 0x384424,
  rock: 0x8b8a84, rockDark: 0x6b6a65, rockSnowy: 0x9aa3ab,
  wetSand: 0xc9b37b, seabed: 0x6f8577, seabedDeep: 0x3c565b,

  // water
  waterDeep: 0x1d5f8f, waterTropic: 0x19a7b3, waterMurk: 0x3b4526, waterSpecular: 0x8aa6b8,

  // flora
  bark: 0x6b4a2f, barkDark: 0x3f2c1f, barkCherry: 0x4a3030, birchBark: 0xe8e4da,
  leafOak: 0x4f9a3c, leafBirch: 0x8cc152, leafPine: 0x2f6b3e, leafSwamp: 0x4a6b34,
  leafMapleRed: 0xd2462e, leafMapleOrange: 0xe8832f, leafMapleGold: 0xe9b93a,
  leafCherry: 0xf2a7c3, leafCherryPale: 0xfbd6e3, leafCherryDeep: 0xe58aae,
  palmLeaf: 0x5aa83b, palmTrunk: 0x9b7a52, coconut: 0x5a3d22,
  cactus: 0x5f9a4a, deadWood: 0x7a6a58, charredWood: 0x2e2724,
  bush: 0x5a9a3e, bushTropic: 0x3f9e4a, shrubDry: 0x9c8155,
  grassMeadow: 0x86bf4c, grassForest: 0x5f9a3e, grassAutumn: 0xc0a748, grassSpring: 0x9cd472,
  grassTropic: 0x74c24c, grassSwamp: 0x5c6e33, grassTundra: 0x9aa47f,
  fern: 0x3f8a3a, fernAutumn: 0xb08a3a,
  flowerRed: 0xe04848, flowerYellow: 0xf2cf3a, flowerPurple: 0x9a6ad8, flowerWhite: 0xf5f3ee,
  flowerPink: 0xf08fb8, flowerLilac: 0xc9a6ef, flowerHibiscus: 0xff5a5a, flowerOrange: 0xff9a3a,
  stem: 0x4f8a35,
  mushroomCap: 0xc8382c, mushroomStem: 0xefe6d6, glowcap: 0x58e0d8,
  reed: 0x7d8f45, cattail: 0x6a4527, lilypad: 0x4f8f3a,
  pumpkin: 0xe8862a, pumpkinStem: 0x5a6b2a,
  obsidian: 0x241d2a, ice: 0xbfe6f5,
  lanternStone: 0xa7a296, lanternLight: 0xffcf7a,

  // structures
  stone: 0x9a978f, stoneDark: 0x77746d, stoneLight: 0xc9c5ba,
  timber: 0x7a5434, timberDark: 0x4e3622, plaster: 0xeae2cf,
  roofRed: 0x9e2f2a, roofTeal: 0x2f6f6a, pagodaRed: 0xb8352c, pagodaWood: 0x5a2e22,
  copper: 0x5fa79a, sandstone: 0xd9b06c, sandstoneDark: 0xb98f50, gold: 0xf1c75b,
  thatch: 0xb39a5c, lighthouseRed: 0xc23a33, lighthouseWhite: 0xf3efe6,
  lampGlow: 0xffd27a, beam: 0xfff2b0, hull: 0x7c5b3c, hullDark: 0x4d3826,
  smoke: 0x4a4446, mapInk: 0x1b2a3a,

  // castle
  castleStone: 0xbdb5a5, castleStoneDark: 0x8e877a, castleFlagstone: 0x9d968a, castleWood: 0x8b6441,
  castleRoof: 0x4f5a6b, castleSpecular: 0x1a1a1a, iron: 0x3c3f45, bronze: 0xa8763a, goldGlint: 0x5a3f0a,
  bannerRed: 0x9e2330, bannerBlue: 0x2b4f8f, bannerGreen: 0x2f6b45, carpetRed: 0x8c2431,
  bedding: 0xdcd3c0, parchment: 0xe6d8b0, hay: 0xd8bf68, soil: 0x5a4330, wellWater: 0x1f3f5a,
  bookRed: 0x8c2f2f, bookGreen: 0x35704a, bookBlue: 0x2f4a7a, bookBrown: 0x6b4a2f, candleWax: 0xf3ead2,
  flame: 0xffb347, torchLight: 0xffa64d, lanternUnlit: 0x4a3f2c,
  potionGreen: 0x5cf08f, potionPurple: 0xb56cff, potionBlue: 0x58bcff,

  // sea caves
  caveRock: 0x9a6a4c, caveSand: 0xd9bf8a, caveDeep: 0x6a4a3a,
  crystalBlue: 0x7fe6ff, crystalViolet: 0xc58cff, glowtide: 0x3fd8ff, sunShaft: 0xfff1c4,

  // the deep cave
  deepMoss: 0x58704a, deepRock: 0x6c665c, deepDark: 0x2e2a36, deepFloor: 0x413c3a, deepLedge: 0x7a7266, deepRim: 0x6e7a5a,
  rope: 0xb59a6a, lakeWater: 0x1d5a66, waterfall: 0xdaf4ff, caveFog: 0x0d0c12, deepMapHole: 0x14121a,
  oreCopper: 0xe08a4c, oreSilver: 0xe2e9f0, oreGold: 0xffd24a, gemEmerald: 0x3cff9c, gemDiamond: 0xf0f9ff,
  gemRuby: 0xff3458, gemSapphire: 0x4170ff, gemAmethyst: 0xc47cff, gemSpecular: 0xffffff,
  glowworm: 0x7bffd8, capMagenta: 0xff5fd4, capCyan: 0x52f2ff, mushroomStemPale: 0xe8e0d0, heartstone: 0xa6f8ff,

  // the undersea station
  labSteel: 0x8d98a2, labFloor: 0x66737d, labPanel: 0xe6ebee, glassTint: 0xc8ecff, labLight: 0xd2f1ff, submarine: 0xffc23a,
  screenGlow: 0x5ae6ff, screenAmber: 0xffb75a, jellyPink: 0xff7ad8, jellyCyan: 0x7af1ff, growLight: 0xff5ef0,
  underwaterFog: 0x0f5868, waterUnderside: 0x86dbe9, stationMap: 0xd8f2ff,
  coralPink: 0xff6f91, coralOrange: 0xff9a4a, coralPurple: 0xa86bff, coralYellow: 0xffd84a, kelp: 0x4d7a33,
  fishOrange: 0xff8a3a, fishBlue: 0x3f8fff, fishYellow: 0xffd84a, fishSilver: 0xcdd7df, manta: 0x3b4a5a,

  // explorer
  skin: 0xf0c4a2, tshirt: 0x26262b, shorts: 0xc23a33, sneaker: 0x1d1d22, sneakerSole: 0x46464e,
  bag: 0x45474d, bagFlap: 0x3a3c42, bagStrap: 0x55575e, cap: 0xb3262a,
  hairDark: 0x4a3326, beard: 0x5b3b29, beardDark: 0x472d1f, glassesFrame: 0x2a2624, glassesLens: 0x45c98f,
  faceInk: 0x2a1a14, faceEyeWhite: 0xfbf8f2, faceIris: 0x3a2418, faceShine: 0xffffff, faceMouth: 0x5a1e1e,
  faceTongue: 0xd9666e, faceBlush: 0xf2928c, dust: 0xd8c8a6,
  shortsJoint: 0x9c2c27, teeJoint: 0x18181c, skinJoint: 0xdcab88,

  // Scout's Rainbow Bridge and the Cloud Meadow
  bridgeRail: 0xfff6e0, cloudPuff: 0xfbf8f2, cloudPuffShade: 0xe6e1ee, cloudMeadow: 0x9fd17a, cloudMeadowGold: 0xd2d77a, cloudGrass: 0x6fae4f,
  cloudGlow: 0x8a8274, cloudGlowShade: 0x6f6a74, cloudGoldLight: 0xffdca0, cloudGoldSky: 0xffd49a, cloudGoldFog: 0xf7dcb2,
  dogBedRed: 0xc8503f, dogBedBlue: 0x4f7fb5, bedPlush: 0xf3e6cf, blanketCream: 0xefe2c4, blanketRed: 0xb8473b,
  tennisBall: 0xd8ef4a, boneIvory: 0xf4ead2, toyPink: 0xff7fb0, toyBlue: 0x4fb0ff, toyYellow: 0xffd84a, toyGreen: 0x6ad46a,
  frisbeeOrange: 0xff8a3d, frisbeeTeal: 0x2fc4b5, biscuit: 0xc58a4a, hydrantRed: 0xd2332e, digHole: 0x3d2a1c,
  butterflyBlue: 0x7fc4ff, butterflyOrange: 0xffb04a, squirrelWhite: 0xf7f4ee, squirrelShade: 0xdad5e2,

  // The Blossom Falls
  fallsRock: 0x8b8c84, fallsRockDark: 0x676961, fallsMoss: 0x6e8f4c, streamWater: 0x4b9cbc, grottoBlossom: 0xf3a6c4,
  grottoBlossomLight: 0xf9d3e2, koiOrange: 0xf27c2c, koiWhite: 0xf5f0e6, stepStone: 0xbab4a6, lilyPad: 0x4f8a3c,
  rainbowRed: 0xff6b6b, rainbowOrange: 0xffa94d, rainbowYellow: 0xffe066, rainbowGreen: 0x8ce99a, rainbowBlue: 0x74c0fc, rainbowViolet: 0xb197fc,

  // Ashcrest Lodge
  lodgeLog: 0xb87a43, lodgeLogEnd: 0xe2b77c, lodgeStone: 0x9b938a, lodgeStoneDark: 0x6c645c, lodgeShingle: 0x4d4039,
  lodgeCeiling: 0xc99358, leather: 0x6e3b22, granite: 0x2f3034, poolFelt: 0x2d7a45, gravel: 0xb2a998, antler: 0xe8dcc0,
  porcelain: 0xf2f0ea, lampGlow: 0xffd28f,

  // Scout
  furTan: 0xcfa774, furCream: 0xe9d6b4, furFace: 0xd8b07a, furSilver: 0xd6d3cc, furSilverLight: 0xe4e1da,
  earTip: 0x7a5a3c, dogNose: 0x141214, dogEye: 0x1a1210, collar: 0x2b3d52, bubble: 0xfdfaf2,

  // sky and light
  skyTopDay: 0x4f94d8, skyHorizonDay: 0xbfdcec,
  skyTopMorning: 0x6aa0d6, skyHorizonMorning: 0xf2d6b8,
  skyTopSunset: 0x3d4f8f, skyHorizonSunset: 0xf29a63,
  skyTopNight: 0x070d1f, skyHorizonNight: 0x1c2a45,
  sunMorning: 0xffe0b8, sunDay: 0xfff4e0, sunSunset: 0xff9a5a, moonlight: 0x9fb4e8,
  sunDiscMorning: 0xffe7c4, sunDiscDay: 0xfffbe8, sunDiscSunset: 0xffb070, moonDisc: 0xe8eefc,
  hemiSkyDay: 0xcfe6ff, hemiGroundDay: 0x8f8468,
  hemiSkyNight: 0x41557f, hemiGroundNight: 0x26252e,
  hemiSkySunset: 0xf0b49a, hemiGroundSunset: 0x4a3a3a,
  cloud: 0xffffff, star: 0xffffff,

  // fog tints per region
  fogSwamp: 0x7c8a66, fogVolcano: 0x6e5a52, fogDesert: 0xe8d2a8, fogSnow: 0xdfe8f0, fogBlossom: 0xf3d9e3,

  // ambient particles
  particleSnow: 0xffffff, particlePetal: 0xf6b3cc, particleLeaf: 0xe2782f,
  particleEmber: 0xff7a2a, particleDust: 0xe9d3a3, particleFirefly: 0xd8ff6a,
};

// The outer regions sit on a compass rose around the central meadow.
// `angle` is degrees clockwise from north; `bias` grows or shrinks a region's share of the island.
const REGIONS = [
  { id: 'meadow',  name: 'Middlemead',       angle: null, bias: 24,
    blurb: 'Rolling grass, wildflowers, a ring of old stones and a castle on the hill.' },
  { id: 'snow',    name: 'Frostspire Peaks', angle: 0,    bias: 0,
    blurb: 'Thin air, snow-heavy pines and the island’s highest point.' },
  { id: 'autumn',  name: 'Emberleaf Woods',  angle: 45,   bias: 0,
    blurb: 'Maples in every shade of fire, and a mill that never stops turning.' },
  { id: 'blossom', name: 'Blossom Vale',     angle: 90,   bias: 0,
    blurb: 'Terraced hills under a permanent snowfall of petals.' },
  { id: 'palm',    name: 'Coral Strand',     angle: 135,  bias: 0,
    blurb: 'White sand, warm shallows and a lighthouse keeping watch.' },
  { id: 'desert',  name: 'Sunscald Dunes',   angle: 180,  bias: 0,
    blurb: 'Wind-combed dunes, red mesas and something very old and pointed.' },
  { id: 'volcano', name: 'Cinder Reach',     angle: 225,  bias: 0,
    blurb: 'Black rock veined with lava. The mountain is awake.' },
  { id: 'swamp',   name: 'Mirefen',          angle: 270,  bias: 0,
    blurb: 'Still water, hanging moss and mushrooms that glow after dark.' },
  { id: 'forest',  name: 'Greenwood',        angle: 315,  bias: 0,
    blurb: 'Deep oak and birch forest around one tree older than the rest.' },
];

const REGION_INDEX = Object.fromEntries(REGIONS.map((region, index) => [region.id, index]));

for (const region of REGIONS) {
  if (region.angle === null) {
    region.x = 0;
    region.z = 0;
  } else {
    const radians = region.angle * Math.PI / 180;
    region.x = Math.sin(radians) * WORLD.ringRadius;
    region.z = -Math.cos(radians) * WORLD.ringRadius;
  }
}

// Weather and mood per region, blended by how deep into a region you stand.
const AMBIENCE = {
  meadow:  { fogTint: null,                 fogNear: 140, fogFar: 760, particles: 'fireflyNight' },
  forest:  { fogTint: null,                 fogNear: 90,  fogFar: 600, particles: 'fireflyNight' },
  autumn:  { fogTint: null,                 fogNear: 120, fogFar: 680, particles: 'leaves' },
  snow:    { fogTint: PALETTE.fogSnow,      fogNear: 90,  fogFar: 560, particles: 'snow' },
  blossom: { fogTint: PALETTE.fogBlossom,   fogNear: 130, fogFar: 700, particles: 'petals' },
  palm:    { fogTint: null,                 fogNear: 160, fogFar: 800, particles: null },
  desert:  { fogTint: PALETTE.fogDesert,    fogNear: 110, fogFar: 620, particles: 'dust' },
  volcano: { fogTint: PALETTE.fogVolcano,   fogNear: 60,  fogFar: 460, particles: 'embers' },
  swamp:   { fogTint: PALETTE.fogSwamp,     fogNear: 25,  fogFar: 250, particles: 'fireflies' },
};

const TIME_PRESETS = [
  {
    name: 'Morning', elevation: 13, azimuth: 95, night: 0,
    lightColor: PALETTE.sunMorning, lightIntensity: 0.72,
    hemiSky: PALETTE.hemiSkyDay, hemiGround: PALETTE.hemiGroundDay, hemiIntensity: 0.58,
    skyTop: PALETTE.skyTopMorning, skyHorizon: PALETTE.skyHorizonMorning,
    discColor: PALETTE.sunDiscMorning, discSize: 0.0016, starAlpha: 0,
  },
  {
    name: 'Afternoon', elevation: 42, azimuth: 205, night: 0,
    lightColor: PALETTE.sunDay, lightIntensity: 0.74,
    hemiSky: PALETTE.hemiSkyDay, hemiGround: PALETTE.hemiGroundDay, hemiIntensity: 0.6,
    skyTop: PALETTE.skyTopDay, skyHorizon: PALETTE.skyHorizonDay,
    discColor: PALETTE.sunDiscDay, discSize: 0.0012, starAlpha: 0,
  },
  {
    name: 'Sunset', elevation: 5, azimuth: 280, night: 0.35,
    lightColor: PALETTE.sunSunset, lightIntensity: 0.72,
    hemiSky: PALETTE.hemiSkySunset, hemiGround: PALETTE.hemiGroundSunset, hemiIntensity: 0.48,
    skyTop: PALETTE.skyTopSunset, skyHorizon: PALETTE.skyHorizonSunset,
    discColor: PALETTE.sunDiscSunset, discSize: 0.0022, starAlpha: 0.15,
  },
  {
    name: 'Night', elevation: 38, azimuth: 150, night: 1,
    lightColor: PALETTE.moonlight, lightIntensity: 0.45,
    hemiSky: PALETTE.hemiSkyNight, hemiGround: PALETTE.hemiGroundNight, hemiIntensity: 0.62,
    skyTop: PALETTE.skyTopNight, skyHorizon: PALETTE.skyHorizonNight,
    discColor: PALETTE.moonDisc, discSize: 0.0009, starAlpha: 1,
  },
];

const PLAYER = {
  walkSpeed: 2.5,
  runSpeed: 10,
  swimSpeed: 3.5,
  jumpSpeed: 9.5,
  gravity: 30,
  radius: 0.45,
  swimDepth: 1.35,       // water deeper than this and you start paddling
  spawn: { x: 12, z: 40 },
};

const STORAGE_KEY = 'tessera-atlas-v1';
