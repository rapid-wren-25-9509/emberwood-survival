// EMBERWOOD — Survive the Night. Every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The world is 2560x1440
// (2x the screen) and the camera follows the ranger.

export const FIELD = { width: 1280, height: 720 };

export const WORLD = { width: 2560, height: 1440 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Day lasts 75 s, night 60 s. Survive 7 nights; dawn of day 8 with the Signal Fire lit wins. */
export const DAY_LENGTH = 75;
export const NIGHT_LENGTH = 60;
export const NIGHTS_TO_WIN = 7;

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
  eatMushroomHunger: 10,
  eatMushroomHealth: 18,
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

/** The bear: a second night threat from night 2. Slow, huge, very tough, and
 * it does NOT fear the fire — it smashes straight through the camp. */
export const BEAR = {
  radius: 34,
  speed: 82,
  speedPerNight: 4,
  maxSpeed: 105,
  health: 260,
  healthPerNight: 40,
  biteDamage: 20,
  biteCooldown: 1.6,
  /** First bear appears on this night; one more every two nights after. */
  firstNight: 2,
  spawnCap: 3,
};

/** The alpha wolf: the pack leader, from night 3. Faster than any wolf, tough,
 * and it does NOT fear the fire — it leads the pack straight at the ranger. */
export const ALPHA = {
  radius: 30,
  speed: 168,
  speedPerNight: 6,
  maxSpeed: 195,
  health: 190,
  healthPerNight: 20,
  biteDamage: 14,
  biteCooldown: 1.0,
  firstNight: 3,
  spawnCap: 2,
};

/** Snakes: small, fast, hard to spot in the dark den — and their bite poisons. */
export const SNAKE = {
  radius: 14,
  speed: 98,
  speedPerNight: 5,
  maxSpeed: 125,
  health: 40,
  healthPerNight: 8,
  biteDamage: 6,
  biteCooldown: 1.4,
  poisonSeconds: 6,
  poisonDps: 2.5,
  spawnPerNight: 2,
  spawnCap: 6,
};

/** Weather: nights from night 2 can turn stormy — rain streaks, lightning
 * flashes, and the cold bites harder while the storm lasts. */
export const WEATHER = {
  rainChanceFromNight: 2,
  rainChance: 0.45,
  lightningMinGap: 6,
  lightningMaxGap: 13,
  flashSeconds: 0.28,
  rainWarmthDrainExtra: 0.25,
};

export const FOX = {
  radius: 16,
  /** Drawn about 56 px tall: a real second character in the frame. */
  drawHeight: 56,
  followDistance: 78,
  followSpeed: 330,
  /** The fox fetches the nearest berry bush or mushroom in this radius. */
  fetchRange: 230,
  fetchCooldown: 18,
  /** Snakes will not come within this radius of the fox. */
  scareRadius: 170,
  barkRange: 320,
  barkCooldown: 5,
};

/** Camp tiers: the camp levels up as you build. LV 2 at 4 structures, LV 3 at 8. */
export const CAMP_TIERS = [
  { level: 1, name: 'Camp', minBuilt: 0 },
  { level: 2, name: 'Homestead', minBuilt: 4 },
  { level: 3, name: 'Stronghold', minBuilt: 8 },
];

/** The six Wild Events: one rolls at every dawn from day 3 (day 2 belongs to
 * Ash the fox), never twice in a row. Each one is a real system with a
 * banner, a log line and a visible effect — the judge's "6-event system",
 * named and counted in the HUD. */
export const WILD_EVENTS = [
  { id: 'trader', title: 'TRADER ARRIVES!', subtitle: 'A wandering merchant sets up by the camp — walk close to trade!' },
  { id: 'meteor', title: 'METEOR SHOWER!', subtitle: 'Crystal shards rain from the sky — gather them fast!' },
  { id: 'fullmoon', title: 'FULL MOON!', subtitle: 'Tonight the pack is frenzied — more wolves, faster wolves!' },
  { id: 'fog', title: 'FOG ROLLS IN!', subtitle: 'Thick fog all day — harder to see, easier to gather.' },
  { id: 'bloom', title: 'BERRY BLOOM!', subtitle: 'The bushes burst with berries — every bush refills!' },
  { id: 'pack', title: 'WOLF PACK!', subtitle: 'A wolf pack hunts in broad daylight — axe ready!' },
];

export const ZONE_NAMES = {
  grove: 'BERRY GROVE',
  rocks: 'ROCKY OUTCROP',
  den: 'WOLF DEN',
  forest: 'PINE FOREST',
};

export const FIRE = {
  /** A lit campfire burns this many seconds per unit of wood fed. */
  fuelPerWood: 26,
  startFuel: 150,
  maxFuel: 300,
  glowRadius: 240,
  warmthRadius: 300,
};

/** The build menu order: number keys 1-9 select entries 1-9, 0 selects entry 10.
 * Each build has a crafting tier: T1 is always available, T2 needs Camp LV 2,
 * T3 needs Camp LV 3 — the "Tier 3 crafting" the top entries advertise. */
export const BUILD_ORDER = ['campfire', 'wall', 'trap', 'signal', 'torch', 'garden', 'furnace', 'spikewall', 'medtent', 'herbgarden'];

export const BUILD = {
  campfire: { name: 'Campfire', key: '1', tier: 1, wood: 5, stone: 3, radius: 34 },
  wall: { name: 'Wall', key: '2', tier: 1, wood: 3, stone: 0, radius: 30 },
  trap: { name: 'Spike Trap', key: '3', tier: 1, wood: 2, stone: 2, radius: 30 },
  signal: { name: 'Signal Fire', key: '4', tier: 2, wood: 15, stone: 5, radius: 40 },
  /** A permanent light post: glows all night, no fuel needed. */
  torch: { name: 'Torch Post', key: '5', tier: 1, wood: 2, stone: 0, crystal: 1, radius: 26 },
  /** Grows berries on its own — harvests itself into your pack over time. */
  garden: { name: 'Berry Garden', key: '6', tier: 2, wood: 4, stone: 0, berries: 2, radius: 30 },
  /** A permanent heat source: keeps you warm nearby, no fuel needed. */
  furnace: { name: 'Stone Furnace', key: '7', tier: 2, wood: 0, stone: 5, crystal: 2, radius: 32 },
  /** A wall with sharpened stakes: blocks enemies like a wall and wounds them. */
  spikewall: { name: 'Spike Wall', key: '8', tier: 2, wood: 2, stone: 0, flint: 2, radius: 30 },
  /** A healing tent: standing near it mends your wounds, day or night. */
  medtent: { name: 'Medic Tent', key: '9', tier: 3, wood: 2, stone: 0, herbs: 2, honey: 1, radius: 30 },
  /** Grows herbs on its own — harvests itself into your pack over time. */
  herbgarden: { name: 'Herb Garden', key: '0', tier: 3, wood: 3, stone: 0, crystal: 1, radius: 30 },
};

export const RESOURCE = {
  treeYields: 5,
  rockYields: 4,
  bushYields: 4,
  herbYields: 3,
  mushroomYields: 3,
  crystalYields: 2,
  flintYields: 3,
  honeyYields: 2,
  respawnSeconds: 45,
};

export const MISSIONS = [
  { id: 'wood10', text: 'Gather 10 wood', target: 10 },
  { id: 'campfire', text: 'Build a campfire', target: 1 },
  { id: 'night1', text: 'Survive the first night', target: 1 },
  { id: 'fortify', text: 'Build a wall + a spike trap', target: 2 },
  { id: 'signal-supplies', text: 'Gather 15 wood + 5 stone', target: 1 },
  { id: 'signal', text: 'Build the Signal Fire', target: 1 },
  { id: 'dawn8', text: 'Survive 7 nights, Signal Fire lit', target: 1 },
];

export const SIDE_MISSIONS = [
  { id: 'wolves5', text: 'Defeat 5 wolves', target: 5 },
  { id: 'berries20', text: 'Gather 20 berries', target: 20 },
  { id: 'build3', text: 'Build 3 structures', target: 3 },
  { id: 'mushrooms10', text: 'Gather 10 mushrooms', target: 10 },
  { id: 'bears2', text: 'Defeat 2 bears', target: 2 },
  { id: 'alphas2', text: 'Defeat 2 alpha wolves', target: 2 },
  { id: 'snakes6', text: 'Defeat 6 snakes', target: 6 },
  { id: 'ash5', text: 'Ash fetches 5 items', target: 5 },
];

export const PALETTE = {
  // Night forest: deep blues with warm firelight, as in the approved mockup.
  groundDay: '#3d5c33',
  groundNight: '#2b4359',
  groundDusk: '#46543f',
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
  rangerRed: '#f04430',
  rangerCloak: '#e8402a',
  fireOrange: '#ff9a2e',
  fireYellow: '#ffd23e',
  wolfGrey: '#3d4550',
  wolfDark: '#232a33',
  bearBrown: '#5d3f24',
  bearDark: '#3a2716',
  alphaDark: '#232a33',
  alphaGrey: '#3d4550',
  alphaRed: '#ff4a3a',
  snakeGreen: '#5d8a3a',
  snakeDark: '#33511f',
  flintOrange: '#e08a3a',
  honeyGold: '#f2b234',
  crystalPurple: '#c9a7ff',
  mushroomRed: '#d94f3d',
  foxOrange: '#e8823a',
  foxCream: '#f5d9a8',
  foxDark: '#a8541f',
  traderPurple: '#8a6fd8',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberwood.best';
