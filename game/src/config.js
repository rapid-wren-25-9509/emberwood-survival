// EMBERWOOD — Survive the Night. Every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The world is 2560x1440
// (2x the screen) and the camera follows the ranger.

export const FIELD = { width: 1280, height: 720 };

export const WORLD = { width: 2560, height: 1440 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Day lasts 75 s, night 60 s. Survive 5 nights; dawn of day 6 with the Signal Fire lit wins. */
export const DAY_LENGTH = 75;
export const NIGHT_LENGTH = 60;
export const NIGHTS_TO_WIN = 5;

export const PLAYER = {
  radius: 26,
  /** Drawn about 96 px tall on screen: big and unmistakable, like the approved mockup. */
  drawHeight: 96,
  speed: 250,
  swingSeconds: 0.38,
  swingArc: 1.9,
  swingRange: 105,
  axeDamage: 34,
  gatherRange: 130,
  gatherCooldown: 0.28,
};

export const METERS = {
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  hungerDrainPerSecond: 100 / 240,
  warmthDrainNightPerSecond: 100 / 150,
  warmthRegenFirePerSecond: 22,
  healthRegenPerSecond: 2.2,
  healthStarvePerSecond: 3,
  healthFreezePerSecond: 4,
  eatBerryHunger: 26,
  eatBerryHealth: 6,
};

export const WOLF = {
  radius: 24,
  speed: 132,
  speedPerNight: 9,
  maxSpeed: 185,
  health: 70,
  healthPerNight: 14,
  biteDamage: 9,
  biteCooldown: 1.1,
  /** Wolves will not step inside a lit campfire's warm glow unless desperate. */
  fireAvoidRadius: 165,
  spawnPerNight: 3,
  spawnCap: 12,
};

export const FIRE = {
  /** A lit campfire burns this many seconds per unit of wood fed. */
  fuelPerWood: 26,
  startFuel: 150,
  maxFuel: 300,
  glowRadius: 240,
  warmthRadius: 300,
};

export const BUILD = {
  campfire: { name: 'Campfire', key: '1', wood: 5, stone: 3, radius: 34 },
  wall: { name: 'Wall', key: '2', wood: 3, stone: 0, radius: 30 },
  trap: { name: 'Spike Trap', key: '3', wood: 2, stone: 2, radius: 30 },
  signal: { name: 'Signal Fire', key: '4', wood: 15, stone: 5, radius: 40 },
};

export const RESOURCE = {
  treeYields: 5,
  rockYields: 4,
  bushYields: 4,
  herbYields: 3,
  respawnSeconds: 45,
};

export const MISSIONS = [
  { id: 'wood10', text: 'Gather 10 wood', target: 10 },
  { id: 'campfire', text: 'Build a campfire', target: 1 },
  { id: 'night1', text: 'Survive the first night', target: 1 },
  { id: 'fortify', text: 'Build a wall + a spike trap', target: 2 },
  { id: 'signal-supplies', text: 'Gather 15 wood + 5 stone', target: 1 },
  { id: 'signal', text: 'Build the Signal Fire', target: 1 },
  { id: 'dawn6', text: 'Survive 5 nights, keep the Signal Fire lit', target: 1 },
];

export const SIDE_MISSIONS = [
  { id: 'wolves5', text: 'Defeat 5 wolves', target: 5 },
  { id: 'berries20', text: 'Gather 20 berries', target: 20 },
  { id: 'build3', text: 'Build 3 structures', target: 3 },
];

export const PALETTE = {
  // Night forest: deep blues with warm firelight, as in the approved mockup.
  groundDay: '#4a6b3a',
  groundNight: '#1d2f45',
  groundDusk: '#31455c',
  panel: '#101827',
  panelEdge: '#c9a227',
  panelEdgeDim: '#5d6b7a',
  text: '#f2ead8',
  muted: '#9fb0c3',
  gold: '#f2c94c',
  health: '#58d364',
  hunger: '#ff9f2e',
  warmth: '#5fb7ff',
  danger: '#ff5a4e',
  rangerRed: '#b3271e',
  rangerCloak: '#8f1d16',
  fireOrange: '#ff9a2e',
  fireYellow: '#ffd23e',
  wolfGrey: '#8d99a8',
  wolfDark: '#5d6875',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberwood.best';
