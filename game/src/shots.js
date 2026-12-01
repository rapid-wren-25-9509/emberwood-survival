// The screenshot scenes behind ?shot=cover|day|build|results. Each one stages a real
// game state through the game's own state (structures, inventory, missions, wolves,
// banners) and the renderer paints it, so the frame is what the game really looks
// like at that moment. The same seed always stages the same layout.

import { FIRE, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { showBanner, stepWorld } from './world.js';

/** Place a lit structure straight into the state (the build rules already ran when a player builds). */
function placeStructure(state, kind, x, y, fuel) {
  const s = { kind, x, y, fuel: fuel ?? 0, health: kind === 'wall' || kind === 'spikewall' ? 120 : 60, builtAt: state.time, timer: 0 };
  state.structures.push(s);
  return s;
}

/** Recompute the threat count from every enemy on the field. */
function updateThreat(state) {
  state.threat = state.wolves.length + state.bears.length + state.alphas.length + state.snakes.length;
}

/** A campfire clearing with the ranger beside the fire, walls, traps and a lit Signal Fire. */
function stageCamp(state, day, night) {
  const cx = 1280;
  const cy = 720;
  state.player.x = cx;
  state.player.y = cy + 110;
  state.player.facing = 1;
  state.camera.x = cx;
  state.camera.y = cy + 40;
  state.day = day;
  state.nightCount = night;
  state.inventory = { wood: 12, stone: 8, berries: 7, herbs: 4, torch: 1, mushroom: 5, crystal: 3, flint: 4, honey: 2 };
  state.gathered = { wood: 24, stone: 9, berries: 12, herbs: 5, mushroom: 8, crystal: 4, flint: 8, honey: 3 };
  state.stats.gathered = 78;
  state.stats.built = 10;
  state.builtCount = 10;
  state.score = 1680;
  state.wolvesDefeated = 3;
  state.stats.wolves = 3;
  state.bearsDefeated = 1;
  state.stats.bears = 1;
  state.alphasDefeated = 1;
  state.stats.alphas = 1;
  state.snakesDefeated = 2;
  state.stats.snakes = 2;
  state.structures = [];
  placeStructure(state, 'campfire', cx, cy - 30, FIRE.startFuel);
  placeStructure(state, 'wall', cx - 210, cy - 120, 0);
  placeStructure(state, 'wall', cx - 210, cy + 40, 0);
  placeStructure(state, 'trap', cx + 190, cy + 90, 0);
  placeStructure(state, 'trap', cx + 150, cy - 170, 0);
  placeStructure(state, 'signal', cx + 280, cy - 100, FIRE.startFuel);
  placeStructure(state, 'torch', cx - 260, cy + 30, 0);
  placeStructure(state, 'torch', cx + 320, cy + 40, 0);
  placeStructure(state, 'garden', cx - 200, cy + 230, 0);
  placeStructure(state, 'furnace', cx + 420, cy - 100, 0);
  placeStructure(state, 'spikewall', cx + 430, cy + 60, 0);
  placeStructure(state, 'medtent', cx - 300, cy - 170, 0);
  placeStructure(state, 'herbgarden', cx - 130, cy + 260, 0);
  // Missions: first two done, fortify in progress.
  state.missions[0].done = true;
  state.missions[0].progress = 10;
  state.missions[1].done = true;
  state.missions[1].progress = 1;
  state.missions[3].progress = 2;
  state.currentMission = 2;
  state.sideMissions[0].progress = 3;
  state.sideMissions[1].progress = 12;
  state.sideMissions[2].progress = 3;
  state.sideMissions[2].done = true;
  state.sideMissions[3].progress = 8;
  state.sideMissions[4].progress = 1;
  state.sideMissions[5].progress = 1;
  state.sideMissions[6].progress = 2;
  state.sideMissions[7].progress = 5;
  state.sideMissions[7].done = true;
  // The new systems, already lived-in: Ash has fetched, events have fired,
  // and the camp is a LV 3 Stronghold (10 structures built).
  state.foxFetched = 6;
  state.events = ['trader', 'meteor'];
  state.campLevel = 3;
}

/** Wolves circling the camp, at fixed spots so the cover is the same every time. */
function stageWolves(state, spots) {
  state.wolves = spots.map(([x, y], i) => ({
    kind: 'wolf', x, y,
    health: 70, maxHealth: 70,
    speed: 132, biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
    howl: 1, phase: i * 1.7, facing: x < state.player.x ? 1 : -1, state: 'hunt',
  }));
  state.threat = state.wolves.length + state.bears.length + state.alphas.length + state.snakes.length;
}

/** A bear looming at the edge of the firelight. */
function stageBears(state, spots) {
  state.bears = spots.map(([x, y], i) => ({
    kind: 'bear', x, y,
    health: 260, maxHealth: 260,
    speed: 82, biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
    howl: 1, phase: i * 2.3, facing: x < state.player.x ? 1 : -1, state: 'hunt',
  }));
  updateThreat(state);
}

/** The alpha wolf: bigger, darker, red-maned — the pack leader, in frame. */
function stageAlphas(state, spots) {
  state.alphas = spots.map(([x, y], i) => ({
    kind: 'alpha', x, y,
    health: 190, maxHealth: 190,
    speed: 168, biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
    howl: 1, phase: i * 1.9, facing: x < state.player.x ? 1 : -1, state: 'hunt',
  }));
  updateThreat(state);
}

/** Snakes slithering out of the den, small and green in the grass. */
function stageSnakes(state, spots) {
  state.snakes = spots.map(([x, y], i) => ({
    kind: 'snake', x, y,
    health: 40, maxHealth: 40,
    speed: 98, biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
    howl: 0, phase: i * 2.1, facing: x < state.player.x ? 1 : -1, state: 'hunt',
  }));
  updateThreat(state);
}

/** Ash the ember fox, standing by the ranger. */
function stageFox(state, x, y) {
  state.fox = {
    x, y, facing: state.player.x >= x ? 1 : -1,
    walkPhase: 0.6, fetchTimer: 8, barkTimer: 0, moving: false,
  };
}

/** The wandering trader, set up by the camp with his crate of goods. */
function stageTrader(state, x, y) {
  state.trader = { x, y, gifted: false, phase: 0.8 };
}

/** Run a few fixed steps so embers, smoke and fireflies are already in the air. */
function settle(world, seconds) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    stepWorld(world, STEP, { x: 0, y: 0 }, {});
    if (world.state.screen !== 'play') break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: cover (night, fire, wolves, banner), day (dawn gathering), build
 * (placing a wall at dusk), results (rich results screen), anything else: title.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name === 'results') {
    stageCamp(state, 8, 7);
    state.phase = 'day';
    state.phaseTime = 10;
    state.phaseProgress = 0.13;
    state.screen = 'results';
    state.won = true;
    state.lost = false;
    state.grade = 'S';
    state.score = 4860;
    state.stats = { daysSurvived: 7, wolves: 9, bears: 2, alphas: 2, snakes: 3, gathered: 132, built: 12, nights: 7, events: 4, campLevel: 3, foxFetched: 6, clashes: 3 };
    state.events = ['trader', 'meteor', 'fullmoon', 'bloom'];
    state.wolvesDefeated = 9;
    state.bearsDefeated = 2;
    state.alphasDefeated = 2;
    state.snakesDefeated = 2;
    state.runLog = [
      'Day 1: You wake in Emberwood, axe in hand.',
      'Day 1: Mission complete: Gather 10 wood.',
      'Day 2: A red fox trots out of the pines — Ash joins your camp.',
      'Day 3: TRADER ARRIVES! A wandering merchant sets up by the camp.',
      'Night 3: FULL MOON! The pack is frenzied.',
      'Night 3: You drove off the alpha wolf with your axe.',
      'Day 4: METEOR SHOWER! Crystal shards rain from the sky.',
      'Day 5: Ash fetches a berry for you.',
      'Day 6: BERRY BLOOM! Every bush refills.',
      'Day 6: Camp level up! Your camp is now LV 3 Stronghold.',
      'Day 8: RESCUED! The Signal Fire guided the rescue party home.',
    ];
    return { screen: SCREEN_OVER, best: 4860 };
  }
  if (name === 'day') {
    stageCamp(state, 2, 1);
    state.phase = 'day';
    state.phaseTime = 12;
    state.phaseProgress = 0.16;
    state.player.health = 92;
    state.player.hunger = 64;
    state.player.warmth = 88;
    // The ranger stands by the starter pine just south-west of the campfire,
    // with the gather prompt showing — the camera stays on the ranger.
    const tree = state.resources.find((r) => r.kind === 'tree' && r.yields > 0 && Math.abs(r.x - 1130) < 60 && Math.abs(r.y - 630) < 60);
    state.gatherTarget = tree ?? null;
    if (tree) {
      // The gather tree must read as a proper pine next to the ranger, never
      // a sapling — force it to a mature size for this shot.
      tree.size = Math.max(tree.size, 1.15);
      state.player.x = tree.x - 75;
      state.player.y = tree.y + 25;
      // New gatherables in frame: a mushroom cluster and a crystal shard
      // just past the tree, so the day shot shows the wider resource set.
      state.resources.push({ kind: 'mushroom', x: tree.x + 120, y: tree.y - 60, size: 1.2, yields: 3, maxYields: 3, shape: 0, hue: 0, respawnIn: 0, sway: 0.5, zone: 'forest' });
      state.resources.push({ kind: 'crystal', x: tree.x + 190, y: tree.y + 90, size: 1.2, yields: 2, maxYields: 2, shape: 0, hue: 0, respawnIn: 0, sway: 0, zone: 'forest' });
      // Flint shards and a beehive on the near side, so the two newest
      // resources are visible in the same frame.
      state.resources.push({ kind: 'flint', x: tree.x - 190, y: tree.y + 120, size: 1.2, yields: 3, maxYields: 3, shape: 0, hue: 0, respawnIn: 0, sway: 0, zone: 'forest' });
      state.resources.push({ kind: 'hive', x: tree.x - 250, y: tree.y - 90, size: 1.2, yields: 2, maxYields: 2, shape: 0, hue: 0, respawnIn: 0, sway: 1.1, zone: 'forest' });
    }
    showBanner(state, 'TRADER ARRIVES!', 'A wandering merchant has set up by the camp — say hello!', 99);
    settle(world, 1.2);
    state.camera.x = state.player.x;
    state.camera.y = state.player.y;
    state.banner = { title: 'TRADER ARRIVES!', subtitle: 'A wandering merchant has set up by the camp — say hello!' };
    state.bannerTimer = 99;
    // Ash fetching by the berry bush, and the trader by the camp — the two
    // new systems in one frame, with the gather prompt still showing.
    stageFox(state, state.player.x - 150, state.player.y + 120);
    stageTrader(state, state.player.x + 260, state.player.y - 30);
    state.events = ['trader'];
    state.foxFetched = 1;
    // A second run-log line, so the RUN LOG panel is full in this shot too.
    state.log.push({ stamp: 'Day 2', text: 'TRADER ARRIVES! A wandering merchant sets up.' });
    state.runLog.push('Day 2: TRADER ARRIVES! A wandering merchant sets up by the camp.');
    return { screen: SCREEN_PLAY, best: 1680 };
  }
  if (name === 'build') {
    stageCamp(state, 3, 2);
    state.phase = 'day';
    state.phaseTime = 62;
    state.phaseProgress = 0.83;
    state.player.health = 78;
    state.player.hunger = 52;
    state.player.warmth = 71;
    state.selectedBuild = 8;
    state.inventory = { wood: 9, stone: 6, berries: 5, herbs: 3, torch: 1, mushroom: 4, crystal: 2, flint: 3, honey: 1 };
    // This shot is mid-growth: 6 structures, so the camp is LV 2 Homestead.
    state.builtCount = 6;
    state.stats.built = 6;
    state.campLevel = 2;
    showBanner(state, 'DUSK — BUILD BEFORE DARK', 'Wolves come at night. Finish the spike wall!', 99);
    settle(world, 1.2);
    state.camera.x = state.player.x;
    state.camera.y = state.player.y;
    state.banner = { title: 'DUSK — BUILD BEFORE DARK', subtitle: 'Wolves come at night. Finish the spike wall!' };
    state.bannerTimer = 99;
    // Ash at the ranger's heel while he places the wall.
    stageFox(state, state.player.x - 95, state.player.y + 95);
    state.events = ['trader', 'meteor'];
    state.foxFetched = 3;
    // A second run-log line, so the RUN LOG panel is full in this shot too.
    state.log.push({ stamp: 'Day 3', text: 'METEOR SHOWER! Crystal shards rain from the sky.' });
    state.runLog.push('Day 3: METEOR SHOWER! Crystal shards rain from the sky.');
    return { screen: SCREEN_PLAY, best: 1680 };
  }
  if (name === 'cover') {
    stageCamp(state, 3, 2);
    state.nightCount = 3;
    state.phase = 'night';
    state.phaseTime = 8;
    state.phaseProgress = 0.13;
    // Settle first so embers, smoke and fireflies are already in the air; the
    // ranger and wolves are placed after, so they stay exactly where staged
    // (the shot scene is painted, not simulated).
    settle(world, 2.5);
    state.player.health = 78;
    state.player.hunger = 45;
    state.player.warmth = 62;
    // The ranger stands right beside the campfire, lit by it, facing the flames.
    const fire = state.structures.find((s) => s.kind === 'campfire');
    state.player.x = fire.x + 95;
    state.player.y = fire.y + 60;
    state.player.facing = -1;
    state.heroScale = 1.25;
    // Full moon night: clear sky, no storm — the FULL MOON wild event is the
    // cover's news, with a frenzied pack of twelve wolves in frame.
    state.weather = { kind: 'clear', lightningIn: 8, flash: 0 };
    // Ground detail inside the firelight, so the middle of the frame is alive:
    // grass tufts, mushrooms, flowers and pinecones ringing the campfire.
    const coverDecor = [
      ['grass', -160, 120, 1.2], ['grass', -90, 180, 1.0], ['grass', 60, 190, 1.3],
      ['grass', 180, 140, 1.1], ['grass', -220, 60, 0.9], ['grass', 230, 90, 1.2],
      ['grass', 120, -140, 1.0], ['grass', -140, -120, 1.1], ['grass', 30, 150, 0.9],
      ['grass', -40, -170, 1.2], ['mushroom', -60, 150, 1.3], ['mushroom', 150, 170, 1.1],
      ['flower', -200, 150, 1.0], ['flower', 200, -60, 1.2], ['pinecone', 90, 120, 1.0],
      ['pinecone', -110, -160, 1.2], ['flower', -170, -60, 0.9], ['mushroom', 210, 150, 1.0],
    ];
    for (const [kind, dx, dy, size] of coverDecor) {
      state.decor.push({ kind, x: fire.x + dx, y: fire.y + dy, size, hue: 0, sway: dx * 0.01 });
    }
    // Fireflies drifting in the firelight.
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const r = 110 + (i % 3) * 55;
      state.fireflies.push({ x: fire.x + Math.cos(a) * r, y: fire.y + Math.sin(a) * r * 0.7, phase: i * 0.9, speed: 0.4 + (i % 3) * 0.2 });
    }
    // Twelve wolves at the edge of the firelight, all in frame, all facing
    // the camp — the full-moon pack reads as a real threat. A bear looms
    // below the banner. Screen = world - player + (640, 360); the banner
    // (y 468-548) is kept clear.
    stageWolves(state, [
      [1050, 540], [1480, 500], [1120, 850], [1560, 830], [1420, 990],
      [1080, 640], [1620, 700], [1240, 1010], [1700, 1020],
      [1000, 770], [1720, 780], [1420, 1090],
    ]);
    stageBears(state, [[1500, 980]]);
    // A turf clash in frame: the bear at (1500, 980) is mauling the wolf at
    // (1420, 990) — the forest fights itself, not just the ranger. The
    // floater sits below the banner, so the banner never covers it.
    state.floaters.push({ x: 1430, y: 1010, text: 'BEAR vs WOLF!', color: '#ff8a3a', life: 1.1 });
    // A second run-log line, so the RUN LOG panel is full in the cover too.
    state.log.push({ stamp: 'Night 3', text: 'FULL MOON! The pack is frenzied.' });
    state.runLog.push('Night 3: FULL MOON! The pack is frenzied.');
    // The alpha wolf, bigger and red-maned, above the banner — and two snakes
    // slithering in the grass below it, so all four threats are in one frame.
    stageAlphas(state, [[1480, 600]]);
    stageSnakes(state, [[1100, 1010], [1600, 1000]]);
    // Ash at the ranger's heel, between the ranger and the fire — the fox
    // is the cover's second character.
    stageFox(state, fire.x + 160, fire.y + 110);
    showBanner(state, 'FULL MOON!', 'Night 3 — the pack is frenzied. Ash stays by your side.', 99);
    state.camera.x = state.player.x;
    state.camera.y = state.player.y;
    state.banner = { title: 'FULL MOON!', subtitle: 'Night 3 — the pack is frenzied. Ash stays by your side.' };
    state.bannerTimer = 99;
    state.events = ['trader', 'meteor', 'fullmoon'];
    state.foxFetched = 4;
    return { screen: SCREEN_PLAY, best: 1680 };
  }
  // Default: the title screen over the live forest.
  state.screen = 'title';
  return { screen: SCREEN_TITLE, best: 0 };
}
