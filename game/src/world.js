// EMBERWOOD world: the simulation. One fixed-step update advances the day/night
// clock, meters, wolves, gathering, building, missions and particles. The renderer
// only paints this state; nothing here touches the canvas.

import { BUILD, DAY_LENGTH, FIRE, METERS, MISSIONS, NIGHT_LENGTH, NIGHTS_TO_WIN, PLAYER, RESOURCE, SIDE_MISSIONS, WOLF, WORLD } from './config.js';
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
  // A few starter resources close to the camp, so the first mission is quick.
  const starters = [
    { kind: 'tree', dx: -150, dy: -90 }, { kind: 'tree', dx: 170, dy: -60 },
    { kind: 'tree', dx: -120, dy: 130 }, { kind: 'rock', dx: 150, dy: 120 },
    { kind: 'bush', dx: -190, dy: 40 }, { kind: 'bush', dx: 210, dy: 30 },
    { kind: 'herb', dx: 90, dy: -160 },
  ];
  for (const s of starters) {
    const max = s.kind === 'tree' ? RESOURCE.treeYields : s.kind === 'rock' ? RESOURCE.rockYields : s.kind === 'bush' ? RESOURCE.bushYields : RESOURCE.herbYields;
    resources.push({ kind: s.kind, x: startX + s.dx, y: startY + s.dy, size: 1.1, yields: max, maxYields: max, shape: 0, hue: 0, respawnIn: 0, sway: rng() * TAU, zone: 'forest' });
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
      hurtTimer: 0, gatherTimer: 0, walkPhase: 0,
      health: METERS.maxHealth, hunger: METERS.maxHunger, warmth: METERS.maxWarmth,
    },
    inventory: { wood: 0, stone: 0, berries: 3, herbs: 1, torch: 0 },
    structures: [],
    wolves: [],
    particles: [],
    floaters: [],
    resources: gen.resources,
    decor: gen.decor,
    fireflies: gen.fireflies,
    score: 0,
    wolvesDefeated: 0,
    gathered: { wood: 0, stone: 0, berries: 0, herbs: 0 },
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
    signalLit: false,
    won: false,
    lost: false,
    grade: 'C',
    selectedBuild: 0,
    gatherTarget: null,
    fireFuel: 0,
    camera: { x: WORLD.width / 2, y: WORLD.height / 2 + 40 },
    stats: { daysSurvived: 0, wolves: 0, gathered: 0, built: 0, nights: 0 },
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

/** The nearest resource the ranger can gather, within the generous gather radius. */
export function nearestGatherable(state) {
  const p = state.player;
  let best = null;
  let bestDist = PLAYER.gatherRange;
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
  const names = { tree: 'wood', rock: 'stone', bush: 'berries', herb: 'herbs' };
  const got = names[target.kind];
  target.yields -= 1;
  state.inventory[got] += 1;
  state.gathered[got] += 1;
  state.stats.gathered += 1;
  addScore(state, got === 'wood' || got === 'stone' ? 10 : 8);
  const labels = { wood: '+1 WOOD', stone: '+1 STONE', berries: '+1 BERRY', herbs: '+1 HERB' };
  addFloater(state, target.x, target.y - 30, labels[got], '#ffd23e');
  if (target.kind === 'tree') { spawnParticles(state, target.x, target.y, 'leaf', 8); }
  else if (target.kind === 'rock') { spawnParticles(state, target.x, target.y, 'chip', 6); }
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
  const sig = state.missions[4];
  if (!sig.done && state.currentMission >= 4) {
    sig.progress = state.gathered.wood >= 15 && state.gathered.stone >= 5 ? 1 : 0;
    if (sig.progress === 1) completeMission(state, 4, 150);
  }
  return true;
}

function eatBerry(state) {
  const p = state.player;
  if (state.inventory.berries <= 0) { showToast(state, 'No berries — pick some from a bush!'); return; }
  state.inventory.berries -= 1;
  p.hunger = clamp(p.hunger + METERS.eatBerryHunger, 0, METERS.maxHunger);
  p.health = clamp(p.health + METERS.eatBerryHealth, 0, METERS.maxHealth);
  addFloater(state, p.x, p.y - 60, '+HUNGER', '#ff9f2e');
  spawnParticles(state, p.x, p.y - 20, 'sparkle', 6);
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

const BUILD_ORDER = ['campfire', 'wall', 'trap', 'signal'];

function canAfford(state, kind) {
  const cost = BUILD[kind];
  return state.inventory.wood >= cost.wood && state.inventory.stone >= cost.stone;
}

function buildAt(state, kind, x, y) {
  const cost = BUILD[kind];
  if (!canAfford(state, kind)) {
    showToast(state, `Need ${cost.wood} wood${cost.stone ? ` + ${cost.stone} stone` : ''} for ${cost.name}`);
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
  state.inventory.wood -= cost.wood;
  state.inventory.stone -= cost.stone;
  const structure = { kind, x, y, fuel: kind === 'campfire' || kind === 'signal' ? FIRE.startFuel : 0, health: kind === 'wall' ? 120 : 60, builtAt: state.time };
  state.structures.push(structure);
  state.builtCount += 1;
  state.stats.built += 1;
  addScore(state, kind === 'signal' ? 300 : kind === 'campfire' ? 120 : 60);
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

function swingAxe(state) {
  const p = state.player;
  if (p.swingTimer > 0) return;
  p.swingTimer = PLAYER.swingSeconds;
  p.swingAngle = p.facing >= 0 ? 0 : Math.PI;
  let hitAny = false;
  for (const w of state.wolves) {
    const d = distance(p.x, p.y, w.x, w.y);
    if (d > PLAYER.swingRange + WOLF.radius) continue;
    const angle = Math.atan2(w.y - p.y, w.x - p.x);
    let diff = Math.abs(angle - p.swingAngle);
    if (diff > Math.PI) diff = TAU - diff;
    if (diff > PLAYER.swingArc) continue;
    w.health -= PLAYER.axeDamage;
    w.flash = 0.18;
    w.knockX = Math.cos(angle) * 190;
    w.knockY = Math.sin(angle) * 190;
    addFloater(state, w.x, w.y - 34, `-${PLAYER.axeDamage}`, '#ff8a7a');
    spawnParticles(state, w.x, w.y, 'hit', 8);
    hitAny = true;
    if (w.health <= 0) {
      w.dead = true;
      state.wolvesDefeated += 1;
      state.stats.wolves += 1;
      addScore(state, 50);
      addFloater(state, w.x, w.y - 56, 'WOLF DOWN! +50', '#ffd23e');
      spawnParticles(state, w.x, w.y, 'hit', 18);
      logEvent(state, 'You drove off a wolf with your axe.');
      if (!state.sideMissions[0].done) {
        state.sideMissions[0].progress = Math.min(state.wolvesDefeated, 5);
        if (state.wolvesDefeated >= 5) completeSideMission(state, 0, 150);
      }
    }
  }
  return hitAny;
}

function spawnWolves(state) {
  const night = state.nightCount;
  const count = Math.min(WOLF.spawnPerNight + night, WOLF.spawnCap);
  const p = state.player;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * TAU + Math.random() * 0.8;
    const radius = 620 + Math.random() * 220;
    const x = clamp(p.x + Math.cos(angle) * radius, 60, WORLD.width - 60);
    const y = clamp(p.y + Math.sin(angle) * radius, 60, WORLD.height - 60);
    state.wolves.push({
      x, y, health: WOLF.health + WOLF.healthPerNight * (night - 1),
      maxHealth: WOLF.health + WOLF.healthPerNight * (night - 1),
      speed: Math.min(WOLF.speed + WOLF.speedPerNight * (night - 1), WOLF.maxSpeed),
      biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
      howl: 0.4 + Math.random() * 1.2, phase: Math.random() * TAU, state: 'hunt',
    });
  }
  state.threat = count;
  logEvent(state, `${count} wolves come out of the dark...`);
}

function startNight(state) {
  state.phase = 'night';
  state.phaseTime = 0;
  state.nightCount += 1;
  spawnWolves(state);
  showBanner(state, 'NIGHT FALLS!', `Night ${state.nightCount} — wolves are hunting. Keep the fire lit!`, 3.4);
  logEvent(state, `Night ${state.nightCount} falls over Emberwood.`);
}

function startDay(state) {
  state.phase = 'day';
  state.phaseTime = 0;
  state.day += 1;
  state.stats.daysSurvived = state.day - 1;
  state.stats.nights = state.nightCount;
  state.wolves = [];
  state.threat = 0;
  if (state.day > NIGHTS_TO_WIN + 1) return;
  if (state.day === NIGHTS_TO_WIN + 1) {
    // Dawn of day 6: the rescue check.
    const signal = state.structures.find((s) => s.kind === 'signal');
    if (signal && signal.fuel > 0) {
      finishGame(state, true);
      return;
    }
    showBanner(state, 'THE SIGNAL DIED...', 'The Signal Fire went out. Build and light it again — one more night!', 4);
    logEvent(state, 'Dawn of day 6 — but the Signal Fire was dark. One more night.');
    state.day = NIGHTS_TO_WIN + 1;
    return;
  }
  const m = state.missions;
  if (state.nightCount >= 1 && !m[2].done) completeMission(state, 2, 200);
  showBanner(state, `DAY ${state.day} — DAWN`, state.day === 2 ? 'You survived the night! Gather and build.' : 'Gather wood and stone. The Signal Fire needs 15 wood + 5 stone.', 3);
  logEvent(state, `Dawn of day ${state.day}. You survived the night!`);
}

function gradeFor(state) {
  const s = state.score;
  const nights = state.nightCount;
  if (state.won && s >= 2600) return 'S';
  if (state.won || s >= 1800 || nights >= 4) return 'A';
  if (s >= 1100 || nights >= 3) return 'B';
  return 'C';
}

function finishGame(state, won) {
  state.screen = 'results';
  state.won = won;
  state.lost = !won;
  state.grade = gradeFor(state);
  if (won) {
    addScore(state, 1000);
    showBanner(state, 'RESCUED!', 'The Signal Fire blazed at dawn — a rescue party found you!', 4);
    logEvent(state, 'RESCUED! The Signal Fire guided the rescue party home.');
  } else {
    logEvent(state, 'Your strength gave out in the dark forest...');
  }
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
  // Walls block the ranger too (soft push-out).
  for (const s of state.structures) {
    if (s.kind !== 'wall') continue;
    const d = distance(p.x, p.y, s.x, s.y);
    if (d < 46 && d > 0.01) {
      p.x = s.x + ((p.x - s.x) / d) * 46;
      p.y = s.y + ((p.y - s.y) / d) * 46;
    }
  }

  // --- Meters. ---
  p.hunger = clamp(p.hunger - METERS.hungerDrainPerSecond * dt, 0, METERS.maxHunger);
  const { fire, dist } = nearestFire(state);
  const nearFire = fire && dist < FIRE.warmthRadius;
  if (state.phase === 'night' && !nearFire) p.warmth = clamp(p.warmth - METERS.warmthDrainNightPerSecond * dt, 0, METERS.maxWarmth);
  else if (nearFire) p.warmth = clamp(p.warmth + METERS.warmthRegenFirePerSecond * dt, 0, METERS.maxWarmth);
  else if (state.phase === 'day') p.warmth = clamp(p.warmth + 6 * dt, 0, METERS.maxWarmth);
  if (p.hunger <= 0) p.health -= METERS.healthStarvePerSecond * dt;
  if (p.warmth <= 0) p.health -= METERS.healthFreezePerSecond * dt;
  if (p.hunger > 40 && p.warmth > 40 && p.health > 0) p.health = clamp(p.health + METERS.healthRegenPerSecond * dt, 0, METERS.maxHealth);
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
  if (actions.buildSelect >= 1 && actions.buildSelect <= 4) {
    state.selectedBuild = state.selectedBuild === actions.buildSelect ? 0 : actions.buildSelect;
  }
  if (actions.place && state.selectedBuild >= 1) {
    const kind = BUILD_ORDER[state.selectedBuild - 1];
    const px = clamp(actions.placeX ?? p.x + p.facing * 90, 60, WORLD.width - 60);
    const py = clamp(actions.placeY ?? p.y + 60, 60, WORLD.height - 60);
    if (buildAt(state, kind, px, py)) state.selectedBuild = 0;
  }

  // --- Resource respawn. ---
  for (const r of state.resources) {
    if (r.yields <= 0 && r.respawnIn > 0) {
      r.respawnIn -= dt;
      if (r.respawnIn <= 0) r.yields = r.maxYields;
    }
  }

  // --- Wolves: hunt the ranger, fear the fire, chew walls, die on traps. ---
  const litFires = state.structures.filter((s) => (s.kind === 'campfire' || s.kind === 'signal') && s.fuel > 0);
  for (const w of state.wolves) {
    if (w.dead) continue;
    if (w.flash > 0) w.flash -= dt;
    if (w.biteTimer > 0) w.biteTimer -= dt;
    if (w.howl > 0) w.howl -= dt;
    w.x += w.knockX * dt;
    w.y += w.knockY * dt;
    w.knockX *= 0.86;
    w.knockY *= 0.86;
    const dPlayer = distance(w.x, w.y, p.x, p.y);
    // A lit fire pushes wolves back unless they are already close and hungry.
    let flee = false;
    for (const f of litFires) {
      if (distance(w.x, w.y, f.x, f.y) < WOLF.fireAvoidRadius && dPlayer > 130) { flee = true; break; }
    }
    let tx = p.x;
    let ty = p.y;
    if (flee) {
      const f = litFires[0];
      tx = w.x + (w.x - f.x);
      ty = w.y + (w.y - f.y);
    }
    const dx = tx - w.x;
    const dy = ty - w.y;
    const dl = Math.hypot(dx, dy) || 1;
    const speed = flee ? w.speed * 1.15 : w.speed;
    w.x += (dx / dl) * speed * dt;
    w.y += (dy / dl) * speed * dt;
    w.facing = dx >= 0 ? 1 : -1;
    // Spike traps bite back.
    for (const s of state.structures) {
      if (s.kind !== 'trap') continue;
      if (distance(w.x, w.y, s.x, s.y) < 44) {
        w.health -= 26 * dt * 4;
        if (Math.random() < dt * 6) spawnParticles(state, w.x, w.y, 'hit', 3);
        if (w.health <= 0 && !w.dead) {
          w.dead = true;
          state.wolvesDefeated += 1;
          state.stats.wolves += 1;
          addScore(state, 50);
          addFloater(state, w.x, w.y - 50, 'TRAP KILL! +50', '#ffd23e');
          logEvent(state, 'A spike trap finished a wolf.');
        }
      }
    }
    // Walls slow wolves down (they chew through them).
    for (const s of state.structures) {
      if (s.kind !== 'wall') continue;
      const d = distance(w.x, w.y, s.x, s.y);
      if (d < 48 && d > 0.01) {
        w.x = s.x + ((w.x - s.x) / d) * 48;
        w.y = s.y + ((w.y - s.y) / d) * 48;
        s.health -= 14 * dt;
        if (s.health <= 0) {
          s.broken = true;
          addFloater(state, s.x, s.y - 40, 'WALL BROKEN!', '#ff8a7a');
          logEvent(state, 'Wolves smashed through a wall!');
        }
      }
    }
    // Bite when close.
    if (dPlayer < PLAYER.radius + WOLF.radius + 6 && w.biteTimer <= 0 && p.hurtTimer <= 0) {
      p.health = clamp(p.health - WOLF.biteDamage, 0, METERS.maxHealth);
      p.hurtTimer = 0.7;
      w.biteTimer = WOLF.biteCooldown;
      addFloater(state, p.x, p.y - 62, `-${WOLF.biteDamage}`, '#ff5a4e');
      spawnParticles(state, p.x, p.y - 10, 'hit', 10);
      logEvent(state, 'A wolf bit you!');
      if (p.health <= 0) {
        p.health = 0;
        finishGame(state, false);
        return EVENT_OVER;
      }
    }
  }
  state.wolves = state.wolves.filter((w) => !w.dead);
  state.structures = state.structures.filter((s) => !s.broken);
  state.threat = state.wolves.length;

  // --- Fire particles + ambient embers, smoke, leaves, fireflies. ---
  for (const s of state.structures) {
    if ((s.kind === 'campfire' || s.kind === 'signal') && s.fuel > 0) {
      if (Math.random() < 0.55) spawnParticles(state, s.x + (Math.random() - 0.5) * 26, s.y - 6, 'ember', 1);
      if (Math.random() < 0.3) spawnParticles(state, s.x, s.y - 14, 'smoke', 1);
    }
  }
  if (Math.random() < 0.12) {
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
