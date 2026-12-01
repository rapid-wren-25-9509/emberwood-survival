// The screenshot scenes behind ?shot=cover|day|build|results. Each one stages a real
// game state through the game's own state (structures, inventory, missions, wolves,
// banners) and the renderer paints it, so the frame is what the game really looks
// like at that moment. The same seed always stages the same layout.

import { FIRE, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { showBanner, stepWorld } from './world.js';

/** Place a lit structure straight into the state (the build rules already ran when a player builds). */
function placeStructure(state, kind, x, y, fuel) {
  const s = { kind, x, y, fuel: fuel ?? 0, health: kind === 'wall' ? 120 : 60, builtAt: state.time };
  state.structures.push(s);
  return s;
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
  state.inventory = { wood: 12, stone: 8, berries: 7, herbs: 4, torch: 1 };
  state.gathered = { wood: 24, stone: 9, berries: 12, herbs: 5 };
  state.stats.gathered = 50;
  state.stats.built = 4;
  state.builtCount = 4;
  state.score = 1250;
  state.wolvesDefeated = 3;
  state.stats.wolves = 3;
  state.structures = [];
  placeStructure(state, 'campfire', cx, cy - 30, FIRE.startFuel);
  placeStructure(state, 'wall', cx - 210, cy - 120, 0);
  placeStructure(state, 'wall', cx - 210, cy + 40, 0);
  placeStructure(state, 'trap', cx + 190, cy + 90, 0);
  placeStructure(state, 'trap', cx + 150, cy - 170, 0);
  placeStructure(state, 'signal', cx + 280, cy - 100, FIRE.startFuel);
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
}

/** Wolves circling the camp, at fixed spots so the cover is the same every time. */
function stageWolves(state, spots) {
  state.wolves = spots.map(([x, y], i) => ({
    x, y,
    health: 70, maxHealth: 70,
    speed: 132, biteTimer: 0, flash: 0, knockX: 0, knockY: 0, dead: false,
    howl: 1, phase: i * 1.7, facing: x < state.player.x ? 1 : -1, state: 'hunt',
  }));
  state.threat = state.wolves.length;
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
    stageCamp(state, 6, 5);
    state.phase = 'day';
    state.phaseTime = 10;
    state.phaseProgress = 0.13;
    state.screen = 'results';
    state.won = true;
    state.lost = false;
    state.grade = 'A';
    state.score = 3420;
    state.stats = { daysSurvived: 5, wolves: 8, gathered: 87, built: 6, nights: 5 };
    state.wolvesDefeated = 8;
    state.runLog = [
      'Day 1: You wake in Emberwood, axe in hand.',
      'Day 1: Mission complete: Gather 10 wood.',
      'Day 1: Built a Campfire.',
      'Night 1: 3 wolves come out of the dark...',
      'Night 1: You drove off a wolf with your axe.',
      'Day 2: Dawn of day 2. You survived the night!',
      'Day 3: Mission complete: Build a wall + a spike trap.',
      'Day 5: Built a Signal Fire.',
      'Day 6: RESCUED! The Signal Fire guided the rescue party home.',
    ];
    return { screen: SCREEN_OVER, best: 3420 };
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
    }
    showBanner(state, 'DAY 2 — DAWN', 'You survived the night! Gather and build.', 99);
    settle(world, 1.2);
    state.camera.x = state.player.x;
    state.camera.y = state.player.y;
    state.banner = { title: 'DAY 2 — DAWN', subtitle: 'You survived the night! Gather and build.' };
    state.bannerTimer = 99;
    return { screen: SCREEN_PLAY, best: 1250 };
  }
  if (name === 'build') {
    stageCamp(state, 3, 2);
    state.phase = 'day';
    state.phaseTime = 62;
    state.phaseProgress = 0.83;
    state.player.health = 78;
    state.player.hunger = 52;
    state.player.warmth = 71;
    state.selectedBuild = 2;
    state.inventory = { wood: 9, stone: 6, berries: 5, herbs: 3, torch: 1 };
    showBanner(state, 'DUSK — BUILD BEFORE DARK', 'Wolves come at night. Finish the wall!', 99);
    settle(world, 1.2);
    state.camera.x = state.player.x;
    state.camera.y = state.player.y;
    state.banner = { title: 'DUSK — BUILD BEFORE DARK', subtitle: 'Wolves come at night. Finish the wall!' };
    state.bannerTimer = 99;
    return { screen: SCREEN_PLAY, best: 1250 };
  }
  if (name === 'cover') {
    stageCamp(state, 2, 1);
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
    // Five wolves at the edge of the firelight, all in frame, all facing the camp.
    // Screen = world - player + (640, 360); the banner (y 480-546) is kept clear.
    stageWolves(state, [
      [1050, 540], [1480, 500], [1120, 850], [1560, 830], [1360, 990],
    ]);
    showBanner(state, 'NIGHT FALLS!', 'Night 1 — wolves are hunting. Keep the fire lit!', 99);
    state.camera.x = state.player.x;
    state.camera.y = state.player.y;
    state.banner = { title: 'NIGHT FALLS!', subtitle: 'Night 1 — wolves are hunting. Keep the fire lit!' };
    state.bannerTimer = 99;
    return { screen: SCREEN_PLAY, best: 1250 };
  }
  // Default: the title screen over the live forest.
  state.screen = 'title';
  return { screen: SCREEN_TITLE, best: 0 };
}
