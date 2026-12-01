// EMBERWOOD world: the simulation. One fixed-step update advances the day/night
// clock, meters, wolves, gathering, building, missions and particles. The renderer
// only paints this state; nothing here touches the canvas.

import { ALPHA, BEAR, BUILD, BUILD_ORDER, CAMP_TIERS, DAY_LENGTH, FIRE, FOX, METERS, MISSIONS, NIGHT_LENGTH, NIGHTS_TO_WIN, PLAYER, RESOURCE, SIDE_MISSIONS, SNAKE, WEATHER, WILD_EVENTS, WOLF, WORLD, ZONE_NAMES } from './config.js';
import { createRandom, randomInt, randomPick } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_OVER = 1;
export const EVENT_WIN = 2;

const TAU = Math.PI * 2;

/** Distance between two points. */
export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function randomPointInWorld(rng, margin) {
  return {
    x: margin + rng() * (WORLD.width - margin * 2),
    y: margin + rng() * (WORLD.height - margin * 2),
  };
}

/** Zones that feel different: pine forest in the middle, berries north-west, rocks north-east, wolves south. */
function zoneAt(x, y) {
  if (y < WORLD.height * 0.42 && x < WORLD.width * 0.45) return 'grove';
  if (y < WORLD.height * 0.42 && x >= WORLD.width * 0.55) return 'rocks';
  if (y > WORLD.height * 0.68) return 'den';
  return 'forest';
}

/** The readable name of the zone at a point, for the HUD zone chip. */
export function zoneNameAt(x, y) {
  return ZONE_NAMES[zoneAt(x, y)];
}

/** Build a fresh world from a seed. Resources and decoration are placed once; the player starts by the campfire clearing. */
function generateWorld(rng) {
  const resources = [];
  const decor = [];
  const startX = WORLD.width / 2;
  const startY = WORLD.height / 2;

  // Pine trees everywhere, denser in the forest, sparser near the start clearing.
  for (let i = 0; i < 150; i += 1) {
    const p = randomPointInWorld(rng, 70);
    if (distance(p.x, p.y, startX, startY) < 260) continue;
    const zone = zoneAt(p.x, p.y);
    // Size spread: saplings (shorter than the ranger) up to huge old pines
    // ~3x the ranger's height, so the scale reads at a glance.
    const size = randomPick(rng, [0.4, 0.6, 0.9, 1.0, 1.0, 1.15, 1.3, 1.5]);
    resources.push({
      kind: 'tree', x: p.x, y: p.y, size,
      yields: RESOURCE.treeYields, maxYields: RESOURCE.treeYields,
      shape: randomInt(rng, 0, 2), hue: randomInt(rng, 0, 2),
      respawnIn: 0, sway: rng() * TAU, zone,
    });
    if (zone === 'forest' && rng() < 0.35) {
      const q = randomPointInWorld(rng, 70);
      if (distance(q.x, q.y, startX, startY) > 260) {
        resources.push({ kind: 'tree', x: q.x, y: q.y, size: randomPick(rng, [0.5, 0.8, 1.0, 1.2]), yields: RESOURCE.treeYields, maxYields: RESOURCE.treeYields, shape: randomInt(rng, 0, 2), hue: randomInt(rng, 0, 2), respawnIn: 0, sway: rng() * TAU, zone });
      }
    }
  }
  // Rocks cluster in the north-east outcrop.
  for (let i = 0; i < 46; i += 1) {
    const p = randomPointInWorld(rng, 70);
    const zone = zoneAt(p.x, p.y);
    if (zone !== 'rocks' && rng() < 0.55) continue;
    if (distance(p.x, p.y, startX, startY) < 220) continue;
    resources.push({ kind: 'rock', x: p.x, y: p.y, size: randomPick(rng, [0.8, 1, 1.25]), yields: RESOURCE.rockYields, maxYields: RESOURCE.rockYields, shape: randomInt(rng, 0, 2), hue: 0, respawnIn: 0, sway: 0, zone });
  }
  // Berry bushes cluster in the north-west grove.
  for (let i = 0; i < 42; i += 1) {
    const p = randomPointInWorld(rng, 70);
    const zone = zoneAt(p.x, p.y);
    if (zone !== 'grove' && rng() < 0.55) continue;
    if (distance(p.x, p.y, startX, startY) < 200) continue;
    resources.push({ kind: 'bush', x: p.x, y: p.y, size: randomPick(rng, [0.9, 1.1, 1.3]), yields: RESOURCE.bushYields, maxYields: RESOURCE.bushYields, shape: randomInt(rng, 0, 1), hue: 0, respawnIn: 0, sway: rng() * TAU, zone });
  }
  // Herbs scattered everywhere.
  for (let i = 0; i < 30; i += 1) {
    const p = randomPointInWorld(rng, 70);
    if (distance(p.x, p.y, startX, startY) < 180) continue;
    resources.push({ kind: 'herb', x: p.x, y: p.y, size: 1, yields: RESOURCE.herbYields, maxYields: RESOURCE.herbYields, shape: 0, hue: 0, respawnIn: 0, sway: rng() * TAU, zone: zoneAt(p.x, p.y) });
  }
  // Mushrooms cluster in the damp grove and forest floor.
  for (let i = 0; i < 26; i += 1) {
    const p = randomPointInWorld(rng, 70);
    const zone = zoneAt(p.x, p.y);
    if (zone === 'rocks' && rng() < 0.6) continue;
    if (distance(p.x, p.y, startX, startY) < 180) continue;
    resources.push({ kind: 'mushroom', x: p.x, y: p.y, size: randomPick(rng, [0.9, 1.1, 1.3]), yields: RESOURCE.mushroomYields, maxYields: RESOURCE.mushroomYields, shape: randomInt(rng, 0, 1), hue: 0, respawnIn: 0, sway: rng() * TAU, zone });
  }
  // Crystals glint in the rocky outcrop, a few in the forest too.
  for (let i = 0; i < 22; i += 1) {
    const p = randomPointInWorld(rng, 70);
    const zone = zoneAt(p.x, p.y);
    if (zone !== 'rocks' && rng() < 0.65) continue;
    if (distance(p.x, p.y, startX, startY) < 200) continue;
    resources.push({ kind: 'crystal', x: p.x, y: p.y, size: randomPick(rng, [0.9, 1.1, 1.3]), yields: RESOURCE.crystalYields, maxYields: RESOURCE.crystalYields, shape: randomInt(rng, 0, 1), hue: 0, respawnIn: 0, sway: 0, zone });
  }
  // Flint shards chip off the rocks and the den floor — sharp, orange, useful.
  for (let i = 0; i < 18; i += 1) {
    const p = randomPointInWorld(rng, 70);
    const zone = zoneAt(p.x, p.y);
    if (zone !== 'rocks' && zone !== 'den' && rng() < 0.6) continue;
    if (distance(p.x, p.y, startX, startY) < 200) continue;
    resources.push({ kind: 'flint', x: p.x, y: p.y, size: randomPick(rng, [0.9, 1.1, 1.3]), yields: RESOURCE.flintYields, maxYields: RESOURCE.flintYields, shape: randomInt(rng, 0, 1), hue: 0, respawnIn: 0, sway: 0, zone });
  }
  // Beehives hang in the grove and the forest — honey is food and medicine.
  for (let i = 0; i < 12; i += 1) {
    const p = randomPointInWorld(rng, 70);
    const zone = zoneAt(p.x, p.y);
    if (zone === 'rocks' && rng() < 0.6) continue;
    if (distance(p.x, p.y, startX, startY) < 200) continue;
    resources.push({ kind: 'hive', x: p.x, y: p.y, size: randomPick(rng, [0.9, 1.1, 1.3]), yields: RESOURCE.honeyYields, maxYields: RESOURCE.honeyYields, shape: randomInt(rng, 0, 1), hue: 0, respawnIn: 0, sway: rng() * TAU, zone });
  }
  // A few starter resources close to the camp, so the first mission is quick.
  const starters = [
    { kind: 'tree', dx: -150, dy: -90 }, { kind: 'tree', dx: 170, dy: -60 },
    { kind: 'tree', dx: -120, dy: 130 }, { kind: 'rock', dx: 150, dy: 120 },
    { kind: 'bush', dx: -190, dy: 40 }, { kind: 'bush', dx: 210, dy: 30 },
    { kind: 'herb', dx: 90, dy: -160 },
    { kind: 'mushroom', dx: -240, dy: 90 }, { kind: 'crystal', dx: 260, dy: -110 },
    { kind: 'flint', dx: 280, dy: 160 }, { kind: 'hive', dx: -290, dy: -140 },
  ];
  for (const s of starters) {
    const max = s.kind === 'tree' ? RESOURCE.treeYields : s.kind === 'rock' ? RESOURCE.rockYields : s.kind === 'bush' ? RESOURCE.bushYields : s.kind === 'herb' ? RESOURCE.herbYields : s.kind === 'mushroom' ? RESOURCE.mushroomYields : s.kind === 'flint' ? RESOURCE.flintYields : s.kind === 'hive' ? RESOURCE.honeyYields : RESOURCE.crystalYields;
    resources.push({ kind: s.kind, x: startX + s.dx, y: startY + s.dy, size: 1.1, yields: max, maxYields: max, shape: 0, hue: 0, respawnIn: 0, sway: rng() * TAU, zone: 'forest' });
  }
  // Camp props: the ranger's tent, supply crates and torch posts ring the
  // clearing, so the camp reads as lived-in from the first frame.
  const campProps = [
    { kind: 'tent', x: startX - 260, y: startY - 150 },
    { kind: 'tent', x: startX + 300, y: startY + 170 },
    { kind: 'crate', x: startX - 300, y: startY + 90 },
    { kind: 'crate', x: startX + 250, y: startY - 190 },
    { kind: 'crate', x: startX - 180, y: startY + 220 },
    { kind: 'torchpost', x: startX - 200, y: startY - 60 },
    { kind: 'torchpost', x: startX + 210, y: startY + 60 },
    { kind: 'torchpost', x: startX + 40, y: startY - 210 },
  ];
  for (const cp of campProps) {
    decor.push({ kind: cp.kind, x: cp.x, y: cp.y, size: 1, hue: 0, sway: rng() * TAU });
  }
  // Decoration: grass tufts, flowers, stumps, mushrooms — no gameplay, all warmth.
  for (let i = 0; i < 420; i += 1) {
    const p = randomPointInWorld(rng, 40);
    decor.push({ kind: randomPick(rng, ['grass', 'grass', 'grass', 'flower', 'flower', 'stump', 'mushroom', 'pinecone']), x: p.x, y: p.y, size: 0.7 + rng() * 0.8, hue: randomInt(rng, 0, 2), sway: rng() * TAU });
  }
  // Fireflies live in the grove and the forest.
  const fireflies = [];
  for (let i = 0; i < 46; i += 1) {
    const p = randomPointInWorld(rng, 60);
    fireflies.push({ x: p.x, y: p.y, phase: rng() * TAU, speed: 0.3 + rng() * 0.7 });
  }
  return { resources, decor, fireflies };
}

/** A fresh, empty game state. */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const gen = generateWorld(rng);
  const state = {
    seed,
    screen: 'title',
    time: 0,
    day: 1,
    phase: 'day',
    phaseTime: 0,
    /** 0 = dawn, 1 = end of the current phase. */
    phaseProgress: 0,
    player: {
      x: WORLD.width / 2, y: WORLD.height / 2 + 40,
      facing: 1, moving: false, swingTimer: 0, swingAngle: 0,
      hurtTimer: 0, gatherTimer: 0, walkPhase: 0, poisonTimer: 0,
      health: METERS.maxHealth, hunger: METERS.maxHunger, warmth: METERS.maxWarmth,
    },
    inventory: { wood: 0, stone: 0, berries: 3, herbs: 1, torch: 0, mushroom: 0, crystal: 0, flint: 0, honey: 0 },
    structures: [],
    wolves: [],
    bears: [],
    alphas: [],
    snakes: [],
    /** ASH the ember fox: null until she joins at dawn of day 2. */
    fox: null,
    foxFetched: 0,
    /** Wild Events that have fired this run, in order (names for the HUD). */
    events: [],
    lastEventId: null,
    /** The wandering trader, while a TRADER event is active during the day. */
    trader: null,
    /** Camp tier 1-3, from structures built (4 = LV 2, 8 = LV 3). */
    campLevel: 1,
    /** A FULL MOON event arms this; the next night spawns extra, faster wolves. */
    fullMoon: false,
    /** A FOG event sets this for the day: fog overlay, wider gather range. */
    fog: 0,
    weather: { kind: 'clear', lightningIn: 8, flash: 0 },
    particles: [],
    floaters: [],
    resources: gen.resources,
    decor: gen.decor,
    fireflies: gen.fireflies,
    score: 0,
    wolvesDefeated: 0,
    bearsDefeated: 0,
    alphasDefeated: 0,
    snakesDefeated: 0,
    gathered: { wood: 0, stone: 0, berries: 0, herbs: 0, mushroom: 0, crystal: 0, flint: 0, honey: 0 },
    builtCount: 0,
    missions: MISSIONS.map((m) => ({ ...m, done: false, progress: 0 })),
    sideMissions: SIDE_MISSIONS.map((m) => ({ ...m, done: false, progress: 0 })),
    currentMission: 0,
    banner: null,
    bannerTimer: 0,
    toasts: [],
    log: [],
    runLog: [],
    threat: 0,
    nightCount: 0,
    /** A SURGE night (every even night) spawns extra wolves. */
    surge: false,
    signalLit: false,
    won: false,
    lost: false,
    grade: 'C',
    selectedBuild: 0,
    gatherTarget: null,
    fireFuel: 0,
    camera: { x: WORLD.width / 2, y: WORLD.height / 2 + 40 },
    stats: { daysSurvived: 0, wolves: 0, bears: 0, alphas: 0, snakes: 0, gathered: 0, built: 0, nights: 0, clashes: 0 },
    best: 0,
  };
  logEvent(state, 'Day 1 — you wake in Emberwood, axe in hand.');
  return { state, rng };
}

/** Reset the world to a fresh run with the same seed. */
export function resetWorld(world) {
  const fresh = createWorld(world.state.seed);
  world.state = fresh.state;
  world.rng = fresh.rng;
}

function logEvent(state, text) {
  const stamp = state.phase === 'day' ? `Day ${state.day}` : `Night ${state.day}`;
  state.log.push({ stamp, text });
  state.runLog.push(`${stamp}: ${text}`);
  if (state.runLog.length > 40) state.runLog.shift();
}

export function showBanner(state, title, subtitle, seconds = 3.2) {
  state.banner = { title, subtitle };
  state.bannerTimer = seconds;
}

export function showToast(state, text) {
  state.toasts.push({ text, timer: 3.5 });
  if (state.toasts.length > 3) state.toasts.shift();
}

/** Camp tier from structures built: LV 2 at 4, LV 3 at 8. */
function campLevelFor(builtCount) {
  let level = 1;
  for (const tier of CAMP_TIERS) {
    if (builtCount >= tier.minBuilt) level = tier.level;
  }
  return level;
}

function updateCampLevel(state) {
  const level = campLevelFor(state.builtCount);
  if (level <= state.campLevel) return;
  state.campLevel = level;
  const tier = CAMP_TIERS[level - 1];
  addScore(state, level === 2 ? 100 : 200);
  showBanner(state, `CAMP LEVEL UP! — LV ${level} ${tier.name.toUpperCase()}`, level === 2 ? 'The camp feels like home. The fire burns brighter.' : 'A real stronghold in the pines. Warmth comes easier now.');
  logEvent(state, `Camp level up! Your camp is now LV ${level} ${tier.name}.`);
}

/** ASH the ember fox trots out of the pines and joins the ranger. */
function spawnFox(state) {
  const p = state.player;
  state.fox = {
    x: clamp(p.x - 120, 60, WORLD.width - 60), y: clamp(p.y + 90, 60, WORLD.height - 60),
    facing: 1, walkPhase: 0, fetchTimer: 4, barkTimer: 0, moving: false,
  };
  showBanner(state, 'NEW FRIEND! 🦊 ASH JOINS YOU', 'A red fox trots out of the pines. She fetches berries — and snakes hate her.');
  logEvent(state, 'A red fox trots out of the pines — Ash joins your camp.');
}

/** The fox follows the ranger, fetches the nearest berries/mushrooms, and
 * barks a warning when a threat closes in. */
function updateFox(state, dt) {
  const fox = state.fox;
  if (!fox) return;
  const p = state.player;
  const tx = p.x - p.facing * FOX.followDistance;
  const ty = p.y + 46;
  const d = distance(fox.x, fox.y, tx, ty);
  fox.moving = d > 12;
  if (fox.moving) {
    const step = Math.min(d, FOX.followSpeed * dt);
    fox.x += ((tx - fox.x) / d) * step;
    fox.y += ((ty - fox.y) / d) * step;
    fox.facing = tx >= fox.x ? 1 : -1;
    fox.walkPhase += dt * 12;
  }
  // Bark when a threat is close.
  if (fox.barkTimer > 0) fox.barkTimer -= dt;
  let nearThreat = false;
  for (const e of allEnemies(state)) {
    if (distance(e.x, e.y, p.x, p.y) < FOX.barkRange) { nearThreat = true; break; }
  }
  if (nearThreat && fox.barkTimer <= 0) {
    fox.barkTimer = FOX.barkCooldown;
    addFloater(state, fox.x, fox.y - 46, '!', '#ffd23e');
  }
  // Fetch: the nearest berry bush or mushroom in range becomes a gift.
  if (fox.fetchTimer > 0) fox.fetchTimer -= dt;
  if (fox.fetchTimer <= 0) {
    let best = null;
    let bestDist = FOX.fetchRange;
    for (const r of state.resources) {
      if ((r.kind !== 'bush' && r.kind !== 'mushroom') || r.yields <= 0) continue;
      const dd = distance(fox.x, fox.y, r.x, r.y);
      if (dd < bestDist) { bestDist = dd; best = r; }
    }
    if (best) {
      best.yields -= 1;
      if (best.yields <= 0) best.respawnIn = RESOURCE.respawnSeconds;
      const got = best.kind === 'bush' ? 'berries' : 'mushroom';
      state.inventory[got] += 1;
      state.gathered[got] += 1;
      state.stats.gathered += 1;
      state.foxFetched += 1;
      addScore(state, 8);
      addFloater(state, fox.x, fox.y - 44, got === 'berries' ? 'ASH +1 BERRY!' : 'ASH +1 MUSHROOM!', '#f5d9a8');
      spawnParticles(state, fox.x, fox.y - 10, 'sparkle', 5);
      logEvent(state, `Ash fetches a ${got === 'berries' ? 'berry' : 'mushroom'} for you.`);
      if (!state.sideMissions[7].done) {
        state.sideMissions[7].progress = Math.min(state.foxFetched, 5);
        if (state.foxFetched >= 5) completeSideMission(state, 7, 150);
      }
      fox.fetchTimer = FOX.fetchCooldown;
    } else {
      fox.fetchTimer = 6;
    }
  }
}

/** Pick one of the six Wild Events (never the same twice in a row) and fire it. */
function rollWildEvent(state) {
  const pool = WILD_EVENTS.filter((e) => e.id !== state.lastEventId);
  const event = pool[Math.floor(Math.random() * pool.length)];
  applyWildEvent(state, event.id);
}

/** Fire a named Wild Event now: banner, log, real effect. Also the playtest
 * hook — debugRollEvent(world, id) calls this from outside. */
function applyWildEvent(state, id) {
  const event = WILD_EVENTS.find((e) => e.id === id);
  if (!event) return;
  state.lastEventId = id;
  state.events.push(id);
  showBanner(state, event.title, event.subtitle, 3.8);
  const p = state.player;
  if (id === 'trader') {
    state.trader = {
      x: clamp(p.x + 190, 80, WORLD.width - 80), y: clamp(p.y - 130, 80, WORLD.height - 80),
      gifted: false, phase: Math.random() * TAU,
    };
    logEvent(state, 'A wandering trader sets up by the camp. Walk close to trade!');
  } else if (id === 'meteor') {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU + Math.random() * 0.7;
      const r = 200 + Math.random() * 220;
      state.resources.push({
        kind: 'crystal',
        x: clamp(p.x + Math.cos(a) * r, 70, WORLD.width - 70),
        y: clamp(p.y + Math.sin(a) * r, 70, WORLD.height - 70),
        size: 1.2, yields: RESOURCE.crystalYields, maxYields: RESOURCE.crystalYields,
        shape: 0, hue: 0, respawnIn: 0, sway: 0, zone: zoneAt(p.x, p.y),
      });
    }
    logEvent(state, 'A meteor shower scatters crystal shards around the camp!');
  } else if (id === 'fullmoon') {
    state.fullMoon = true;
    logEvent(state, 'A full moon rises tonight — the pack will be frenzied.');
  } else if (id === 'fog') {
    state.fog = 1;
    logEvent(state, 'Thick fog rolls in — hard to see, but gathering is easier.');
  } else if (id === 'bloom') {
    for (const r of state.resources) {
      if (r.kind === 'bush') r.yields = r.maxYields;
    }
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * TAU + Math.random() * 0.6;
      const r = 160 + Math.random() * 180;
      state.resources.push({
        kind: 'bush',
        x: clamp(p.x + Math.cos(a) * r, 70, WORLD.width - 70),
        y: clamp(p.y + Math.sin(a) * r, 70, WORLD.height - 70),
        size: 1.1, yields: RESOURCE.bushYields, maxYields: RESOURCE.bushYields,
        shape: 0, hue: 0, respawnIn: 0, sway: Math.random() * TAU, zone: zoneAt(p.x, p.y),
      });
    }
    logEvent(state, 'A berry bloom bursts across the grove — every bush refills!');
  } else if (id === 'pack') {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU + Math.random() * 0.8;
      const radius = 560 + Math.random() * 180;
      state.wolves.push({
        kind: 'wolf',
        x: clamp(p.x + Math.cos(a) * radius, 60, WORLD.width - 60),
        y: clamp(p.y + Math.sin(a) * radius, 60, WORLD.height - 60),
        health: WOLF.health, maxHealth: WOLF.health, speed: WOLF.speed,
        biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
        howl: 0.5, phase: Math.random() * TAU, state: 'hunt',
      });
    }
    state.threat = state.wolves.length + state.bears.length + state.alphas.length + state.snakes.length;
    logEvent(state, 'A wolf pack hunts in broad daylight!');
  }
}

/** Test hook: fire a named Wild Event on demand (playtest only). */
export function debugRollEvent(world, id) {
  applyWildEvent(world.state, id);
}

function addScore(state, points) {
  state.score += points;
}

function completeMission(state, index, points) {
  const mission = state.missions[index];
  if (!mission || mission.done) return;
  mission.done = true;
  mission.progress = mission.target;
  addScore(state, points);
  showToast(state, `MISI SELESAI: ${mission.text}  (+${points})`);
  logEvent(state, `Mission complete: ${mission.text}.`);
  if (state.currentMission === index) {
    state.currentMission = Math.min(index + 1, state.missions.length - 1);
  }
}

function completeSideMission(state, index, points) {
  const mission = state.sideMissions[index];
  if (!mission || mission.done) return;
  mission.done = true;
  mission.progress = mission.target;
  addScore(state, points);
  showToast(state, `SIDE QUEST: ${mission.text}  (+${points})`);
  logEvent(state, `Side quest complete: ${mission.text}.`);
}

function spawnParticles(state, x, y, kind, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * TAU;
    const speed = 20 + Math.random() * 70;
    state.particles.push({
      kind, x, y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - (kind === 'ember' ? 40 : 0),
      life: 0.5 + Math.random() * 0.9, maxLife: 1.4,
      size: 2 + Math.random() * 3.5, hue: Math.random(),
    });
  }
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
}

function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, life: 1.1 });
  if (state.floaters.length > 24) state.floaters.shift();
}

/** The nearest resource the ranger can gather, within the generous gather radius.
 * Fog makes gathering easier: the radius stretches 20% while it lasts. */
export function nearestGatherable(state) {
  const p = state.player;
  let best = null;
  let bestDist = PLAYER.gatherRange * (state.fog ? 1.2 : 1);
  for (const r of state.resources) {
    if (r.yields <= 0) continue;
    const d = distance(p.x, p.y, r.x, r.y);
    if (d < bestDist) { bestDist = d; best = r; }
  }
  return best;
}

function nearestFire(state) {
  let best = null;
  let bestDist = Infinity;
  for (const s of state.structures) {
    if (s.kind !== 'campfire' && s.kind !== 'signal') continue;
    if (s.fuel <= 0) continue;
    const d = distance(state.player.x, state.player.y, s.x, s.y);
    if (d < bestDist) { bestDist = d; best = s; }
  }
  return { fire: best, dist: bestDist };
}

function gather(state) {
  const target = nearestGatherable(state);
  if (!target) return false;
  const p = state.player;
  p.gatherTimer = PLAYER.gatherCooldown;
  p.facing = target.x >= p.x ? 1 : -1;
  const names = { tree: 'wood', rock: 'stone', bush: 'berries', herb: 'herbs', mushroom: 'mushroom', crystal: 'crystal', flint: 'flint', hive: 'honey' };
  const got = names[target.kind];
  target.yields -= 1;
  state.inventory[got] += 1;
  state.gathered[got] += 1;
  state.stats.gathered += 1;
  addScore(state, got === 'wood' || got === 'stone' ? 10 : got === 'crystal' ? 15 : got === 'flint' ? 12 : 8);
  const labels = { wood: '+1 WOOD', stone: '+1 STONE', berries: '+1 BERRY', herbs: '+1 HERB', mushroom: '+1 MUSHROOM', crystal: '+1 CRYSTAL', flint: '+1 FLINT', honey: '+1 HONEY' };
  addFloater(state, target.x, target.y - 30, labels[got], '#ffd23e');
  if (target.kind === 'tree') { spawnParticles(state, target.x, target.y, 'leaf', 8); }
  else if (target.kind === 'rock') { spawnParticles(state, target.x, target.y, 'chip', 6); }
  else if (target.kind === 'crystal') { spawnParticles(state, target.x, target.y, 'crystal', 8); }
  else if (target.kind === 'flint') { spawnParticles(state, target.x, target.y, 'chip', 8); }
  else { spawnParticles(state, target.x, target.y, 'sparkle', 6); }
  if (target.yields <= 0) {
    target.respawnIn = RESOURCE.respawnSeconds;
    addFloater(state, target.x, target.y - 55, target.kind === 'tree' ? 'Tree felled!' : 'Depleted', '#9fb0c3');
    if (target.kind === 'tree') spawnParticles(state, target.x, target.y, 'leaf', 16);
  }
  // Mission progress.
  const m = state.missions;
  if (!m[0].done) { m[0].progress = Math.min(state.gathered.wood, 10); if (state.gathered.wood >= 10) completeMission(state, 0, 100); }
  if (!state.sideMissions[1].done) {
    state.sideMissions[1].progress = Math.min(state.gathered.berries, 20);
    if (state.gathered.berries >= 20) completeSideMission(state, 1, 120);
  }
  if (!state.sideMissions[3].done) {
    state.sideMissions[3].progress = Math.min(state.gathered.mushroom, 10);
    if (state.gathered.mushroom >= 10) completeSideMission(state, 3, 120);
  }
  const sig = state.missions[4];
  if (!sig.done && state.currentMission >= 4) {
    sig.progress = state.gathered.wood >= 15 && state.gathered.stone >= 5 ? 1 : 0;
    if (sig.progress === 1) completeMission(state, 4, 150);
  }
  return true;
}

/** Q eats: berries first (hunger), mushrooms when out of berries (heals), honey last. */
function eatBerry(state) {
  const p = state.player;
  if (state.inventory.berries > 0) {
    state.inventory.berries -= 1;
    p.hunger = clamp(p.hunger + METERS.eatBerryHunger, 0, METERS.maxHunger);
    p.health = clamp(p.health + METERS.eatBerryHealth, 0, METERS.maxHealth);
    addFloater(state, p.x, p.y - 60, '+HUNGER', '#ff9f2e');
    spawnParticles(state, p.x, p.y - 20, 'sparkle', 6);
    return;
  }
  if (state.inventory.mushroom > 0) {
    state.inventory.mushroom -= 1;
    p.health = clamp(p.health + METERS.eatMushroomHealth, 0, METERS.maxHealth);
    p.hunger = clamp(p.hunger + METERS.eatMushroomHunger, 0, METERS.maxHunger);
    addFloater(state, p.x, p.y - 60, '+HEALTH', '#e87ab0');
    spawnParticles(state, p.x, p.y - 20, 'sparkle', 6);
    return;
  }
  if (state.inventory.honey > 0) {
    state.inventory.honey -= 1;
    p.hunger = clamp(p.hunger + 24, 0, METERS.maxHunger);
    p.health = clamp(p.health + 8, 0, METERS.maxHealth);
    addFloater(state, p.x, p.y - 60, '+HONEY', '#f2b234');
    spawnParticles(state, p.x, p.y - 20, 'sparkle', 6);
    return;
  }
  showToast(state, 'Nothing to eat — pick berries, mushrooms or honey!');
}

function feedFire(state) {
  const { fire, dist } = nearestFire(state);
  const lit = state.structures.find((s) => (s.kind === 'campfire' || s.kind === 'signal') && s.fuel > 0);
  const target = fire ?? lit;
  if (!target) { showToast(state, 'No campfire yet — build one first! (key 1)'); return; }
  if (dist > 340 && fire) { showToast(state, 'Move closer to the fire to feed it!'); return; }
  if (state.inventory.wood <= 0) { showToast(state, 'No wood — chop a tree first!'); return; }
  state.inventory.wood -= 1;
  target.fuel = clamp(target.fuel + FIRE.fuelPerWood, 0, FIRE.maxFuel);
  addFloater(state, target.x, target.y - 50, '+FIRE', '#ff9a2e');
  spawnParticles(state, target.x, target.y - 10, 'ember', 10);
}

function costText(cost) {
  const parts = [];
  if (cost.wood) parts.push(`${cost.wood} wood`);
  if (cost.stone) parts.push(`${cost.stone} stone`);
  if (cost.crystal) parts.push(`${cost.crystal} crystal`);
  if (cost.berries) parts.push(`${cost.berries} berries`);
  if (cost.flint) parts.push(`${cost.flint} flint`);
  if (cost.herbs) parts.push(`${cost.herbs} herbs`);
  if (cost.honey) parts.push(`${cost.honey} honey`);
  return parts.join(' + ');
}

function canAfford(state, kind) {
  const cost = BUILD[kind];
  // Tiered crafting: T2 needs Camp LV 2, T3 needs Camp LV 3.
  if ((cost.tier ?? 1) > state.campLevel) return false;
  return (state.inventory.wood ?? 0) >= (cost.wood ?? 0)
    && (state.inventory.stone ?? 0) >= (cost.stone ?? 0)
    && (state.inventory.crystal ?? 0) >= (cost.crystal ?? 0)
    && (state.inventory.berries ?? 0) >= (cost.berries ?? 0)
    && (state.inventory.flint ?? 0) >= (cost.flint ?? 0)
    && (state.inventory.herbs ?? 0) >= (cost.herbs ?? 0)
    && (state.inventory.honey ?? 0) >= (cost.honey ?? 0);
}

function payCost(state, kind) {
  const cost = BUILD[kind];
  if (cost.wood) state.inventory.wood -= cost.wood;
  if (cost.stone) state.inventory.stone -= cost.stone;
  if (cost.crystal) state.inventory.crystal -= cost.crystal;
  if (cost.berries) state.inventory.berries -= cost.berries;
  if (cost.flint) state.inventory.flint -= cost.flint;
  if (cost.herbs) state.inventory.herbs -= cost.herbs;
  if (cost.honey) state.inventory.honey -= cost.honey;
}

function buildAt(state, kind, x, y) {
  const cost = BUILD[kind];
  if ((cost.tier ?? 1) > state.campLevel) {
    showToast(state, `${cost.name} is Tier ${cost.tier} — needs Camp LV ${cost.tier}!`);
    return false;
  }
  if (!canAfford(state, kind)) {
    showToast(state, `Need ${costText(cost)} for ${cost.name}`);
    return false;
  }
  // Keep structures out of the player's feet and off each other and off resources.
  // Each rejection tells the player why, so a click that does nothing is never silent.
  if (distance(x, y, state.player.x, state.player.y) < 70) {
    showToast(state, 'Too close to you — click a little further away!');
    return false;
  }
  for (const s of state.structures) {
    if (distance(x, y, s.x, s.y) < 90) {
      showToast(state, 'Too close to another structure!');
      return false;
    }
  }
  for (const r of state.resources) {
    if (r.yields > 0 && distance(x, y, r.x, r.y) < 42) {
      showToast(state, 'Too close to a tree or rock — pick a clear spot!');
      return false;
    }
  }
  payCost(state, kind);
  const structure = { kind, x, y, fuel: kind === 'campfire' || kind === 'signal' ? FIRE.startFuel : 0, health: kind === 'wall' || kind === 'spikewall' ? 120 : 60, builtAt: state.time, timer: 0 };
  state.structures.push(structure);
  state.builtCount += 1;
  state.stats.built += 1;
  addScore(state, kind === 'signal' ? 300 : kind === 'campfire' ? 120 : kind === 'furnace' ? 150 : kind === 'medtent' ? 150 : kind === 'garden' ? 100 : kind === 'spikewall' ? 100 : kind === 'herbgarden' ? 100 : 60);
  addFloater(state, x, y - 46, `${cost.name.toUpperCase()} BUILT!`, '#7be495');
  spawnParticles(state, x, y, 'sparkle', 14);
  logEvent(state, `Built a ${cost.name}.`);
  const m = state.missions;
  if (kind === 'campfire' && !m[1].done) completeMission(state, 1, 150);
  if (kind === 'signal' && !m[5].done) completeMission(state, 5, 300);
  if ((kind === 'wall' || kind === 'trap') && !m[3].done) {
    const hasWall = state.structures.some((s) => s.kind === 'wall');
    const hasTrap = state.structures.some((s) => s.kind === 'trap');
    m[3].progress = (hasWall ? 1 : 0) + (hasTrap ? 1 : 0);
    if (hasWall && hasTrap) completeMission(state, 3, 200);
  }
  if (!state.sideMissions[2].done) {
    state.sideMissions[2].progress = Math.min(state.builtCount, 3);
    if (state.builtCount >= 3) completeSideMission(state, 2, 120);
  }
  return true;
}

/** Every enemy on the field, wolves, bears, alphas and snakes alike. */
function allEnemies(state) {
  return state.wolves.concat(state.bears, state.alphas, state.snakes);
}

/** Score, floaters and side quests when an enemy goes down. */
function killEnemy(state, e) {
  e.dead = true;
  if (e.kind === 'alpha') {
    state.alphasDefeated += 1;
    state.stats.alphas += 1;
    addScore(state, 100);
    addFloater(state, e.x, e.y - 64, 'ALPHA DOWN! +100', '#ffd23e');
    spawnParticles(state, e.x, e.y, 'hit', 22);
    logEvent(state, 'You drove off the alpha wolf with your axe.');
    if (!state.sideMissions[5].done) {
      state.sideMissions[5].progress = Math.min(state.alphasDefeated, 2);
      if (state.alphasDefeated >= 2) completeSideMission(state, 5, 180);
    }
  } else if (e.kind === 'snake') {
    state.snakesDefeated += 1;
    state.stats.snakes += 1;
    addScore(state, 30);
    addFloater(state, e.x, e.y - 40, 'SNAKE DOWN! +30', '#ffd23e');
    spawnParticles(state, e.x, e.y, 'hit', 10);
    logEvent(state, 'You cut down a snake before it could strike.');
    if (!state.sideMissions[6].done) {
      state.sideMissions[6].progress = Math.min(state.snakesDefeated, 6);
      if (state.snakesDefeated >= 6) completeSideMission(state, 6, 120);
    }
  } else if (e.kind === 'bear') {
    state.bearsDefeated += 1;
    state.stats.bears += 1;
    addScore(state, 150);
    addFloater(state, e.x, e.y - 70, 'BEAR DOWN! +150', '#ffd23e');
    spawnParticles(state, e.x, e.y, 'hit', 26);
    logEvent(state, 'You drove off a bear with your axe.');
    if (!state.sideMissions[4].done) {
      state.sideMissions[4].progress = Math.min(state.bearsDefeated, 2);
      if (state.bearsDefeated >= 2) completeSideMission(state, 4, 200);
    }
  } else {
    state.wolvesDefeated += 1;
    state.stats.wolves += 1;
    addScore(state, 50);
    addFloater(state, e.x, e.y - 56, 'WOLF DOWN! +50', '#ffd23e');
    spawnParticles(state, e.x, e.y, 'hit', 18);
    logEvent(state, 'You drove off a wolf with your axe.');
    if (!state.sideMissions[0].done) {
      state.sideMissions[0].progress = Math.min(state.wolvesDefeated, 5);
      if (state.wolvesDefeated >= 5) completeSideMission(state, 0, 150);
    }
  }
}

function swingAxe(state) {
  const p = state.player;
  if (p.swingTimer > 0) return;
  p.swingTimer = PLAYER.swingSeconds;
  p.swingAngle = p.facing >= 0 ? 0 : Math.PI;
  let hitAny = false;
  for (const w of allEnemies(state)) {
    const radius = w.kind === 'bear' ? BEAR.radius : WOLF.radius;
    const d = distance(p.x, p.y, w.x, w.y);
    if (d > PLAYER.swingRange + radius) continue;
    const angle = Math.atan2(w.y - p.y, w.x - p.x);
    let diff = Math.abs(angle - p.swingAngle);
    if (diff > Math.PI) diff = TAU - diff;
    if (diff > PLAYER.swingArc) continue;
    w.health -= PLAYER.axeDamage;
    w.flash = 0.18;
    const knock = w.kind === 'bear' ? 60 : 190;
    w.knockX = Math.cos(angle) * knock;
    w.knockY = Math.sin(angle) * knock;
    addFloater(state, w.x, w.y - 34, `-${PLAYER.axeDamage}`, '#ff8a7a');
    spawnParticles(state, w.x, w.y, 'hit', 8);
    hitAny = true;
    if (w.health <= 0) killEnemy(state, w);
  }
  return hitAny;
}

function spawnWolves(state) {
  const night = state.nightCount;
  // Surge nights (every even night) send two extra wolves.
  const count = Math.min(WOLF.spawnPerNight + night + (state.surge ? 2 : 0), WOLF.spawnCap + 2);
  const p = state.player;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * TAU + Math.random() * 0.8;
    const radius = 620 + Math.random() * 220;
    const x = clamp(p.x + Math.cos(angle) * radius, 60, WORLD.width - 60);
    const y = clamp(p.y + Math.sin(angle) * radius, 60, WORLD.height - 60);
    state.wolves.push({
      kind: 'wolf', x, y, health: WOLF.health + WOLF.healthPerNight * (night - 1),
      maxHealth: WOLF.health + WOLF.healthPerNight * (night - 1),
      speed: Math.min(WOLF.speed + WOLF.speedPerNight * (night - 1), WOLF.maxSpeed),
      biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
      howl: 0.4 + Math.random() * 1.2, phase: Math.random() * TAU, state: 'hunt',
    });
  }
  state.threat = count;
  logEvent(state, `${count} wolves come out of the dark...`);
}

/** Bears from night 2: one, then one more every two nights, max three. */
function spawnBears(state) {
  const night = state.nightCount;
  if (night < BEAR.firstNight) return 0;
  const count = Math.min(1 + Math.floor((night - BEAR.firstNight) / 2), BEAR.spawnCap);
  const p = state.player;
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * TAU;
    const radius = 700 + Math.random() * 200;
    const x = clamp(p.x + Math.cos(angle) * radius, 80, WORLD.width - 80);
    const y = clamp(p.y + Math.sin(angle) * radius, 80, WORLD.height - 80);
    state.bears.push({
      kind: 'bear', x, y,
      health: BEAR.health + BEAR.healthPerNight * (night - BEAR.firstNight),
      maxHealth: BEAR.health + BEAR.healthPerNight * (night - BEAR.firstNight),
      speed: Math.min(BEAR.speed + BEAR.speedPerNight * (night - BEAR.firstNight), BEAR.maxSpeed),
      biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
      howl: 0.6 + Math.random(), phase: Math.random() * TAU, state: 'hunt',
    });
  }
  logEvent(state, `${count} bear${count > 1 ? 's' : ''} crash${count > 1 ? '' : 'es'} out of the dark...`);
  return count;
}

/** Alpha wolves from night 3: one, then one more every two nights, max two.
 * The pack leader is fast, tough and bold — it ignores the fire. */
function spawnAlphas(state) {
  const night = state.nightCount;
  if (night < ALPHA.firstNight) return 0;
  const count = Math.min(1 + Math.floor((night - ALPHA.firstNight) / 2), ALPHA.spawnCap);
  const p = state.player;
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * TAU;
    const radius = 680 + Math.random() * 220;
    const x = clamp(p.x + Math.cos(angle) * radius, 80, WORLD.width - 80);
    const y = clamp(p.y + Math.sin(angle) * radius, 80, WORLD.height - 80);
    state.alphas.push({
      kind: 'alpha', x, y,
      health: ALPHA.health + ALPHA.healthPerNight * (night - ALPHA.firstNight),
      maxHealth: ALPHA.health + ALPHA.healthPerNight * (night - ALPHA.firstNight),
      speed: Math.min(ALPHA.speed + ALPHA.speedPerNight * (night - ALPHA.firstNight), ALPHA.maxSpeed),
      biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
      howl: 0.6 + Math.random(), phase: Math.random() * TAU, state: 'hunt',
    });
  }
  logEvent(state, `An alpha wolf leads the pack — faster, tougher, fearless.`);
  return count;
}

/** Snakes slither out of the den every night: small, quick, and their bite poisons. */
function spawnSnakes(state) {
  const night = state.nightCount;
  const count = Math.min(SNAKE.spawnPerNight + night, SNAKE.spawnCap);
  const p = state.player;
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * TAU;
    const radius = 520 + Math.random() * 260;
    const x = clamp(p.x + Math.cos(angle) * radius, 60, WORLD.width - 60);
    // Snakes come from the southern den.
    const y = clamp(Math.max(p.y + Math.sin(angle) * radius, WORLD.height * 0.62), 60, WORLD.height - 60);
    state.snakes.push({
      kind: 'snake', x, y,
      health: SNAKE.health + SNAKE.healthPerNight * (night - 1),
      maxHealth: SNAKE.health + SNAKE.healthPerNight * (night - 1),
      speed: Math.min(SNAKE.speed + SNAKE.speedPerNight * (night - 1), SNAKE.maxSpeed),
      biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
      howl: 0, phase: Math.random() * TAU, state: 'hunt',
    });
  }
  logEvent(state, `${count} snakes slither out of the den...`);
  return count;
}

function startNight(state) {
  state.phase = 'night';
  state.phaseTime = 0;
  state.nightCount += 1;
  const night = state.nightCount;
  // The trader packs up at dusk; the fog lifts with the dark.
  if (state.trader) {
    state.trader = null;
    logEvent(state, 'The trader packs up and vanishes into the trees.');
  }
  state.fog = 0;
  // The night cycle: odd nights are CALM, even nights are SURGE — the forest
  // stirs and two extra wolves come out.
  state.surge = night % 2 === 0;
  // Storms roll in from night 2: rain, lightning, colder nights.
  const stormy = night >= WEATHER.rainChanceFromNight && Math.random() < WEATHER.rainChance;
  state.weather = {
    kind: stormy ? 'rain' : 'clear',
    lightningIn: WEATHER.lightningMinGap + Math.random() * (WEATHER.lightningMaxGap - WEATHER.lightningMinGap),
    flash: 0,
  };
  spawnWolves(state);
  const bears = spawnBears(state);
  const alphas = spawnAlphas(state);
  const snakes = spawnSnakes(state);
  // A FULL MOON event arms the night: three extra wolves, and the whole
  // pack hunts 15% faster.
  if (state.fullMoon) {
    state.fullMoon = false;
    const p = state.player;
    for (let i = 0; i < 3; i += 1) {
      const angle = Math.random() * TAU;
      const radius = 600 + Math.random() * 200;
      state.wolves.push({
        kind: 'wolf',
        x: clamp(p.x + Math.cos(angle) * radius, 60, WORLD.width - 60),
        y: clamp(p.y + Math.sin(angle) * radius, 60, WORLD.height - 60),
        health: WOLF.health, maxHealth: WOLF.health, speed: WOLF.speed * 1.15,
        biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
        howl: 0.5, phase: Math.random() * TAU, state: 'hunt',
      });
    }
    for (const e of allEnemies(state)) e.speed *= 1.15;
    state.threat = state.wolves.length + state.bears.length + state.alphas.length + state.snakes.length;
    logEvent(state, 'The full moon drives the pack wild — extra wolves, faster wolves!');
  }
  if (stormy) showBanner(state, 'STORM COMING!', `Night ${night} — rain and lightning. The cold bites harder!`, 3.6);
  else if (state.surge) showBanner(state, 'SURGE NIGHT!', `Night ${night} — the forest stirs. More wolves than usual!`, 3.6);
  else if (bears > 0) showBanner(state, 'BEAR ATTACK!', `Night ${night} — a bear crashes through the dark!`, 3.6);
  else if (alphas > 0) showBanner(state, 'ALPHA WOLF!', `Night ${night} — the pack leader hunts with the wolves!`, 3.6);
  else if (snakes > 0) showBanner(state, 'SNAKES IN THE DARK!', `Night ${night} — watch the grass. Their bite poisons!`, 3.6);
  else showBanner(state, 'NIGHT FALLS!', `Night ${night} — wolves are hunting. Keep the fire lit!`, 3.4);
  logEvent(state, `Night ${night} falls over Emberwood.${stormy ? ' A storm rolls in.' : ''}${state.surge ? ' Surge night — more wolves.' : ''}`);
}

function startDay(state) {
  state.phase = 'day';
  state.phaseTime = 0;
  state.day += 1;
  state.stats.daysSurvived = state.day - 1;
  state.stats.nights = state.nightCount;
  state.wolves = [];
  state.bears = [];
  state.alphas = [];
  state.snakes = [];
  state.threat = 0;
  state.weather = { kind: 'clear', lightningIn: 8, flash: 0 };
  if (state.day > NIGHTS_TO_WIN + 1) return;
  if (state.day === NIGHTS_TO_WIN + 1) {
    // Dawn of day 8: the rescue check.
    const signal = state.structures.find((s) => s.kind === 'signal');
    if (signal && signal.fuel > 0) {
      finishGame(state, true);
      return;
    }
    showBanner(state, 'THE SIGNAL DIED...', 'The Signal Fire went out. Build and light it again — one more night!', 4);
    logEvent(state, 'Dawn of day 8 — but the Signal Fire was dark. One more night.');
    state.day = NIGHTS_TO_WIN + 1;
    return;
  }
  const m = state.missions;
  if (state.nightCount >= 1 && !m[2].done) completeMission(state, 2, 200);
  showBanner(state, `DAY ${state.day} — DAWN`, state.day === 2 ? 'You survived the night! Gather and build.' : 'Gather wood and stone. The Signal Fire needs 15 wood + 5 stone.', 3);
  logEvent(state, `Dawn of day ${state.day}. You survived the night!`);
  // Dawn of day 2: Ash the fox joins the camp. From day 3 on, every dawn
  // rolls one Wild Event — the last banner shown is the news of the day.
  if (state.day === 2 && !state.fox) spawnFox(state);
  if (state.day >= 3) rollWildEvent(state);
}

function gradeFor(state) {
  const s = state.score;
  const nights = state.nightCount;
  if (state.won && s >= 3000) return 'S';
  if (state.won || s >= 2200 || nights >= 6) return 'A';
  if (s >= 1300 || nights >= 4) return 'B';
  return 'C';
}

function finishGame(state, won) {
  state.screen = 'results';
  state.won = won;
  state.lost = !won;
  state.grade = gradeFor(state);
  state.stats.events = state.events.length;
  state.stats.campLevel = state.campLevel;
  state.stats.foxFetched = state.foxFetched;
  if (won) {
    addScore(state, 1000);
    showBanner(state, 'RESCUED!', 'The Signal Fire blazed at dawn — a rescue party found you!', 4);
    logEvent(state, 'RESCUED! The Signal Fire guided the rescue party home.');
  } else {
    logEvent(state, 'Your strength gave out in the dark forest...');
  }
}

/** One enemy's step: chase, flee fire (wolves and snakes only), traps, walls, bite.
 * Returns true if the ranger died from this enemy's bite. */
function updateEnemy(state, e, dt, litFires) {
  if (e.dead) return false;
  const p = state.player;
  const isBear = e.kind === 'bear';
  const isAlpha = e.kind === 'alpha';
  const isSnake = e.kind === 'snake';
  const radius = isBear ? BEAR.radius : isAlpha ? ALPHA.radius : isSnake ? SNAKE.radius : WOLF.radius;
  const biteDamage = isBear ? BEAR.biteDamage : isAlpha ? ALPHA.biteDamage : isSnake ? SNAKE.biteDamage : WOLF.biteDamage;
  const biteCooldown = isBear ? BEAR.biteCooldown : isAlpha ? ALPHA.biteCooldown : isSnake ? SNAKE.biteCooldown : WOLF.biteCooldown;
  if (e.flash > 0) e.flash -= dt;
  if (e.biteTimer > 0) e.biteTimer -= dt;
  if (e.howl > 0) e.howl -= dt;
  e.x += e.knockX * dt;
  e.y += e.knockY * dt;
  e.knockX *= 0.86;
  e.knockY *= 0.86;
  const dPlayer = distance(e.x, e.y, p.x, p.y);
  // A lit fire pushes wolves and snakes back unless they are already close and
  // hungry. Bears and alphas do NOT fear the fire — they walk straight through.
  let flee = false;
  if (!isBear && !isAlpha) {
    for (const f of litFires) {
      if (distance(e.x, e.y, f.x, f.y) < WOLF.fireAvoidRadius && dPlayer > 130) { flee = true; break; }
    }
  }
  // Snakes hate the fox: they flee from Ash whenever she is close.
  if (isSnake && state.fox && distance(e.x, e.y, state.fox.x, state.fox.y) < FOX.scareRadius) {
    const fx = state.fox.x;
    const fy = state.fox.y;
    const ax = e.x - fx;
    const ay = e.y - fy;
    const al = Math.hypot(ax, ay) || 1;
    e.x += (ax / al) * e.speed * 1.2 * dt;
    e.y += (ay / al) * e.speed * 1.2 * dt;
    e.facing = ax >= 0 ? 1 : -1;
    // A fleeing snake does not bite this step.
    if (e.flash > 0) e.flash -= dt;
    return false;
  }
  let tx = p.x;
  let ty = p.y;
  if (flee) {
    const f = litFires[0];
    tx = e.x + (e.x - f.x);
    ty = e.y + (e.y - f.y);
  }
  const dx = tx - e.x;
  const dy = ty - e.y;
  const dl = Math.hypot(dx, dy) || 1;
  const speed = flee ? e.speed * 1.15 : e.speed;
  e.x += (dx / dl) * speed * dt;
  e.y += (dy / dl) * speed * dt;
  e.facing = dx >= 0 ? 1 : -1;
  // Turf clash: a bear that meets a wolf mauls it — the forest fights itself,
  // and the ranger can watch (or profit from) the brawl.
  if (isBear) {
    if (e.clashTimer === undefined) e.clashTimer = 0;
    if (e.clashTimer > 0) e.clashTimer -= dt;
    for (const w of state.wolves) {
      if (w.dead) continue;
      if (distance(e.x, e.y, w.x, w.y) < 130) {
        w.health -= 45 * dt;
        w.flash = 0.1;
        if (Math.random() < dt * 5) spawnParticles(state, w.x, w.y, 'hit', 3);
        if (w.health <= 0) {
          w.dead = true;
          state.stats.clashes += 1;
          spawnParticles(state, w.x, w.y, 'hit', 18);
          addFloater(state, w.x, w.y - 56, 'BEAR vs WOLF!', '#ff8a3a');
          logEvent(state, 'A bear mauled a wolf in the dark!');
        } else if (e.clashTimer <= 0) {
          e.clashTimer = 6;
          addFloater(state, e.x, e.y - 70, 'BEAR vs WOLF!', '#ff8a3a');
          logEvent(state, 'A bear and a wolf clash over the territory!');
        }
        break;
      }
    }
  }
  // Spike traps and spike walls bite back.
  for (const s of state.structures) {
    if (s.kind !== 'trap' && s.kind !== 'spikewall') continue;
    if (distance(e.x, e.y, s.x, s.y) < 44) {
      e.health -= 26 * dt * 4;
      if (Math.random() < dt * 6) spawnParticles(state, e.x, e.y, 'hit', 3);
      if (e.health <= 0 && !e.dead) {
        killEnemy(state, e);
        logEvent(state, isBear ? 'A spike trap finished a bear.' : isAlpha ? 'A spike trap finished the alpha.' : isSnake ? 'A spike trap finished a snake.' : 'A spike trap finished a wolf.');
      }
    }
  }
  // Walls and spike walls slow enemies down (they chew through them; bears
  // much faster, alphas faster than wolves).
  for (const s of state.structures) {
    if (s.kind !== 'wall' && s.kind !== 'spikewall') continue;
    const d = distance(e.x, e.y, s.x, s.y);
    if (d < 48 && d > 0.01) {
      e.x = s.x + ((e.x - s.x) / d) * 48;
      e.y = s.y + ((e.y - s.y) / d) * 48;
      s.health -= (isBear ? 40 : isAlpha ? 20 : 14) * dt;
      if (s.health <= 0) {
        s.broken = true;
        addFloater(state, s.x, s.y - 40, 'WALL BROKEN!', '#ff8a7a');
        logEvent(state, isBear ? 'A bear smashed through a wall!' : isAlpha ? 'The alpha smashed through a wall!' : 'Wolves smashed through a wall!');
      }
    }
  }
  // Bite when close. A snake's bite poisons the ranger for a few seconds.
  if (dPlayer < PLAYER.radius + radius + 6 && e.biteTimer <= 0 && p.hurtTimer <= 0) {
    p.health = clamp(p.health - biteDamage, 0, METERS.maxHealth);
    p.hurtTimer = 0.7;
    e.biteTimer = biteCooldown;
    addFloater(state, p.x, p.y - 62, `-${biteDamage}`, '#ff5a4e');
    spawnParticles(state, p.x, p.y - 10, 'hit', 10);
    if (isSnake) {
      p.poisonTimer = SNAKE.poisonSeconds;
      addFloater(state, p.x, p.y - 84, 'POISONED!', '#7be495');
      logEvent(state, 'A snake bit you — poisoned!');
    } else {
      logEvent(state, isBear ? 'A bear mauled you!' : isAlpha ? 'The alpha wolf mauled you!' : 'A wolf bit you!');
    }
    if (p.health <= 0) {
      p.health = 0;
      finishGame(state, false);
      return true;
    }
  }
  return false;
}

/** Advance the simulation one fixed step. `move` is {-1,0,1} per axis; `actions` are one-shot intents. Returns an event bitmask. */
export function stepWorld(world, dt, move, actions) {
  const state = world.state;
  if (state.screen !== 'play') return EVENT_NONE;
  state.time += dt;
  const p = state.player;

  // --- Clock: day 75 s, night 60 s. ---
  state.phaseTime += dt;
  const phaseLength = state.phase === 'day' ? DAY_LENGTH : NIGHT_LENGTH;
  state.phaseProgress = clamp(state.phaseTime / phaseLength, 0, 1);
  if (state.phaseTime >= phaseLength) {
    if (state.phase === 'day') startNight(state);
    else startDay(state);
    if (state.screen !== 'play') return state.won ? EVENT_WIN : EVENT_OVER;
  }

  // --- Movement (camera follows; world is bigger than the screen). ---
  const len = Math.hypot(move.x, move.y) || 1;
  const nx = move.x / len;
  const ny = move.y / len;
  p.moving = move.x !== 0 || move.y !== 0;
  if (p.moving) {
    p.x = clamp(p.x + nx * PLAYER.speed * dt, 50, WORLD.width - 50);
    p.y = clamp(p.y + ny * PLAYER.speed * dt, 50, WORLD.height - 50);
    p.walkPhase += dt * 11;
    if (Math.abs(nx) > 0.1) p.facing = nx >= 0 ? 1 : -1;
  }
  // Walls and spike walls block the ranger too (soft push-out).
  for (const s of state.structures) {
    if (s.kind !== 'wall' && s.kind !== 'spikewall') continue;
    const d = distance(p.x, p.y, s.x, s.y);
    if (d < 46 && d > 0.01) {
      p.x = s.x + ((p.x - s.x) / d) * 46;
      p.y = s.y + ((p.y - s.y) / d) * 46;
    }
  }

  // --- Meters. ---
  p.hunger = clamp(p.hunger - METERS.hungerDrainPerSecond * dt, 0, METERS.maxHunger);
  const { fire, dist } = nearestFire(state);
  // A Stone Furnace is a permanent heat source, no fuel needed.
  let nearFurnace = false;
  for (const s of state.structures) {
    if (s.kind === 'furnace' && distance(p.x, p.y, s.x, s.y) < 200) { nearFurnace = true; break; }
  }
  const nearFire = (fire && dist < FIRE.warmthRadius) || nearFurnace;
  const stormy = state.weather.kind === 'rain';
  if (state.phase === 'night' && !nearFire) {
    p.warmth = clamp(p.warmth - (METERS.warmthDrainNightPerSecond + (stormy ? WEATHER.rainWarmthDrainExtra : 0)) * dt, 0, METERS.maxWarmth);
  } else if (nearFire) p.warmth = clamp(p.warmth + (METERS.warmthRegenFirePerSecond + (state.campLevel >= 3 ? 6 : 0)) * dt, 0, METERS.maxWarmth);
  else if (state.phase === 'day') p.warmth = clamp(p.warmth + 6 * dt, 0, METERS.maxWarmth);
  if (p.hunger <= 0) p.health -= METERS.healthStarvePerSecond * dt;
  if (p.warmth <= 0) p.health -= METERS.healthFreezePerSecond * dt;
  if (p.hunger > 40 && p.warmth > 40 && p.health > 0) p.health = clamp(p.health + METERS.healthRegenPerSecond * dt, 0, METERS.maxHealth);
  // A Medic Tent mends wounds nearby, even on a hard night.
  let nearMedtent = false;
  for (const s of state.structures) {
    if (s.kind === 'medtent' && distance(p.x, p.y, s.x, s.y) < 170) { nearMedtent = true; break; }
  }
  if (nearMedtent && p.health > 0) p.health = clamp(p.health + 6 * dt, 0, METERS.maxHealth);
  // Snake poison drains health until it wears off.
  if (p.poisonTimer > 0) {
    p.poisonTimer -= dt;
    p.health = clamp(p.health - SNAKE.poisonDps * dt, 0, METERS.maxHealth);
    if (Math.random() < dt * 4) spawnParticles(state, p.x, p.y - 20, 'poison', 2);
    if (p.poisonTimer <= 0) logEvent(state, 'The poison wears off.');
  }
  if (p.health <= 0) {
    p.health = 0;
    finishGame(state, false);
    return EVENT_OVER;
  }

  // --- Fire fuel burns down; a dead fire is a cold night. ---
  for (const s of state.structures) {
    if ((s.kind === 'campfire' || s.kind === 'signal') && s.fuel > 0) {
      s.fuel = Math.max(0, s.fuel - dt);
      if (s.fuel === 0) {
        showToast(state, s.kind === 'signal' ? 'The Signal Fire went out! Feed it wood (F)!' : 'The campfire went out! Feed it wood (F)!');
        logEvent(state, s.kind === 'signal' ? 'The Signal Fire died down.' : 'The campfire died down.');
      }
    }
  }

  // --- Timers. ---
  if (p.swingTimer > 0) p.swingTimer -= dt;
  if (p.gatherTimer > 0) p.gatherTimer -= dt;
  if (p.hurtTimer > 0) p.hurtTimer -= dt;
  if (state.bannerTimer > 0) state.bannerTimer -= dt;
  for (const t of state.toasts) t.timer -= dt;
  state.toasts = state.toasts.filter((t) => t.timer > 0);

  // --- One-shot actions. ---
  if (actions.gather && p.gatherTimer <= 0) gather(state);
  if (actions.eat) eatBerry(state);
  if (actions.feed) feedFire(state);
  if (actions.swing) swingAxe(state);
  if (actions.buildSelect >= 1 && actions.buildSelect <= 10) {
    state.selectedBuild = state.selectedBuild === actions.buildSelect ? 0 : actions.buildSelect;
  }
  if (actions.place && state.selectedBuild >= 1) {
    const kind = BUILD_ORDER[state.selectedBuild - 1];
    const px = clamp(actions.placeX ?? p.x + p.facing * 90, 60, WORLD.width - 60);
    const py = clamp(actions.placeY ?? p.y + 60, 60, WORLD.height - 60);
    if (buildAt(state, kind, px, py)) state.selectedBuild = 0;
  }

  // --- Camp tier, the fox, and the trader. ---
  updateCampLevel(state);
  updateFox(state, dt);
  if (state.trader && !state.trader.gifted && distance(p.x, p.y, state.trader.x, state.trader.y) < 130) {
    state.trader.gifted = true;
    state.inventory.wood += 5;
    state.inventory.stone += 3;
    state.inventory.berries += 2;
    state.gathered.wood += 5;
    state.gathered.stone += 3;
    state.gathered.berries += 2;
    addScore(state, 60);
    addFloater(state, state.trader.x, state.trader.y - 60, 'TRADER GIFT! +5 WOOD', '#ffd23e');
    spawnParticles(state, state.trader.x, state.trader.y - 10, 'sparkle', 12);
    logEvent(state, 'The trader shares supplies: wood, stone and berries.');
  }

  // --- Resource respawn. ---
  for (const r of state.resources) {
    if (r.yields <= 0 && r.respawnIn > 0) {
      r.respawnIn -= dt;
      if (r.respawnIn <= 0) r.yields = r.maxYields;
    }
  }

  // --- Enemies: wolves hunt the ranger and fear the fire; bears and alphas
  // ignore the fire and hit much harder; snakes are small, quick and poison. ---
  const litFires = state.structures.filter((s) => (s.kind === 'campfire' || s.kind === 'signal') && s.fuel > 0);
  let died = false;
  for (const w of state.wolves) { if (updateEnemy(state, w, dt, litFires)) died = true; }
  for (const b of state.bears) { if (updateEnemy(state, b, dt, litFires)) died = true; }
  for (const a of state.alphas) { if (updateEnemy(state, a, dt, litFires)) died = true; }
  for (const sn of state.snakes) { if (updateEnemy(state, sn, dt, litFires)) died = true; }
  if (died) return EVENT_OVER;
  state.wolves = state.wolves.filter((w) => !w.dead);
  state.bears = state.bears.filter((b) => !b.dead);
  state.alphas = state.alphas.filter((a) => !a.dead);
  state.snakes = state.snakes.filter((sn) => !sn.dead);
  state.structures = state.structures.filter((s) => !s.broken);
  state.threat = state.wolves.length + state.bears.length + state.alphas.length + state.snakes.length;

  // --- Berry Gardens grow a berry into your pack every 25 s; Herb Gardens
  // grow a herb on the same clock. ---
  for (const s of state.structures) {
    if (s.kind !== 'garden' && s.kind !== 'herbgarden') continue;
    s.timer += dt;
    if (s.timer >= 25) {
      s.timer = 0;
      if (s.kind === 'garden') {
        state.inventory.berries += 1;
        state.gathered.berries += 1;
        addFloater(state, s.x, s.y - 46, '+1 BERRY', '#ff7a8a');
      } else {
        state.inventory.herbs += 1;
        state.gathered.herbs += 1;
        addFloater(state, s.x, s.y - 46, '+1 HERB', '#7be495');
      }
      spawnParticles(state, s.x, s.y - 10, 'sparkle', 5);
    }
  }

  // --- Weather: rain streaks and lightning while a storm lasts. ---
  if (state.weather.kind === 'rain') {
    state.weather.lightningIn -= dt;
    if (state.weather.lightningIn <= 0) {
      state.weather.flash = WEATHER.flashSeconds;
      state.weather.lightningIn = WEATHER.lightningMinGap + Math.random() * (WEATHER.lightningMaxGap - WEATHER.lightningMinGap);
    }
    for (let i = 0; i < 3; i += 1) {
      const rx = state.camera.x + (Math.random() - 0.5) * 1400;
      const ry = state.camera.y - 380 + Math.random() * 120;
      state.particles.push({
        kind: 'rain', x: rx, y: ry,
        vx: -40, vy: 720,
        life: 0.9, maxLife: 0.9,
        size: 3 + Math.random() * 4, hue: Math.random(),
      });
    }
    if (state.particles.length > 600) state.particles.splice(0, state.particles.length - 600);
  }
  if (state.weather.flash > 0) state.weather.flash -= dt;

  // --- Fire particles + ambient embers, smoke, leaves, fireflies. ---
  for (const s of state.structures) {
    if ((s.kind === 'campfire' || s.kind === 'signal') && s.fuel > 0) {
      if (Math.random() < 0.8) spawnParticles(state, s.x + (Math.random() - 0.5) * 26, s.y - 6, 'ember', 1);
      if (Math.random() < 0.45) spawnParticles(state, s.x, s.y - 14, 'smoke', 1);
    }
    if (s.kind === 'torch' || s.kind === 'furnace') {
      if (Math.random() < 0.35) spawnParticles(state, s.x + (Math.random() - 0.5) * 14, s.y - 20, 'ember', 1);
    }
  }
  if (Math.random() < 0.2) {
    const fx = state.camera.x + (Math.random() - 0.5) * 1300;
    const fy = state.camera.y + (Math.random() - 0.5) * 760;
    spawnParticles(state, fx, fy, state.phase === 'night' ? 'firefly' : 'leaf', 1);
  }
  for (const pt of state.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'ember') pt.vy -= 26 * dt;
    if (pt.kind === 'smoke') { pt.vy -= 34 * dt; pt.vx *= 0.98; }
    if (pt.kind === 'leaf') { pt.vy += 12 * dt; pt.vx += Math.sin(state.time * 2 + pt.hue * 9) * 14 * dt; }
    if (pt.kind === 'firefly') { pt.vx += Math.sin(state.time * 1.4 + pt.hue * 12) * 8 * dt; pt.vy += Math.cos(state.time * 1.1 + pt.hue * 8) * 8 * dt; }
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floaters) { f.life -= dt; f.y -= 26 * dt; }
  state.floaters = state.floaters.filter((f) => f.life > 0);

  // --- Camera follows the ranger, clamped to the world. ---
  const cam = state.camera;
  cam.x += (clamp(p.x, 640, WORLD.width - 640) - cam.x) * Math.min(1, dt * 6);
  cam.y += (clamp(p.y, 360, WORLD.height - 360) - cam.y) * Math.min(1, dt * 6);

  // --- Nearest gatherable, for the prompt + highlight. ---
  state.gatherTarget = nearestGatherable(state);

  // --- Signal Fire check: keep it lit into dawn of day 6 (handled in startDay). ---
  return EVENT_NONE;
}

/** Start a fresh run from the title screen. */
export function startRun(world) {
  resetWorld(world);
  world.state.screen = 'play';
  showBanner(world.state, 'DAY 1 — EMBERWOOD', 'Gather 10 wood. Build a campfire before night falls!', 3.6);
}

/** Grade from score and nights, for the results screen (also used by tests). */
export function gradeForScore(score, nights, won) {
  const fake = { score, nightCount: nights, won };
  return gradeFor(fake);
}
