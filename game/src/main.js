// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and results.
//
// ?seed=N fixes the world. ?shot=cover|day|build|results (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.

import { BEST_KEY, FIELD, STEP, WORLD } from './config.js';
import { createAudio } from './audio.js';
import { ACTION_BUILD_SELECT, ACTION_CONFIRM, ACTION_EAT, ACTION_FEED, ACTION_GATHER, ACTION_PAUSE, ACTION_SWING, createInput } from './input.js';
import { createRandom } from './random.js';
import { createWorld, debugRollEvent, EVENT_OVER, EVENT_WIN, startRun, stepWorld } from './world.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
// Test hook: lets a play-test (and the player, in the console) read the live state.
window.__emberwood = world;
// Test hook: fire a named Wild Event on demand (playtest only).
window.__emberwood.debugRollEvent = (id) => debugRollEvent(world, id);
const renderer = createRenderer(canvas);
const audio = createAudio();
let screen = SCREEN_TITLE;
let best = readBest();
let paused = false;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

function beginRun() {
  audio.unlock();
  startRun(world);
  screen = SCREEN_PLAY;
  announce('Playing. Survive 7 nights and light the Signal Fire.');
}

function backToTitle() {
  const fresh = createWorld(seed);
  world.state = fresh.state;
  world.rng = fresh.rng;
  world.state.screen = 'title';
  screen = SCREEN_TITLE;
  announce('Emberwood. Press Space to begin.');
}

function runShot(name) {
  const scene = stageShot(name, world);
  screen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, screen, scene.best, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  let pendingActions = {};
  let crackling = false;

  const input = createInput(canvas, (action, code) => {
    audio.unlock();
    if (action === ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) beginRun();
      else if (screen === SCREEN_OVER) beginRun();
      return;
    }
    // Space is the axe swing in play — but on the title / results screens it
    // is also the "begin" key, as the screens promise.
    if (action === ACTION_SWING && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      beginRun();
      return;
    }
    if (action === ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; paused = true; announce('Paused.'); }
      else if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; paused = false; announce('Playing.'); }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (action === ACTION_GATHER) pendingActions.gather = true;
    if (action === ACTION_EAT) pendingActions.eat = true;
    if (action === ACTION_FEED) pendingActions.feed = true;
    if (action === ACTION_SWING) pendingActions.swing = true;
    // Build selection fires on the keydown itself: a quick tap must not be
    // missed between animation frames. Digit0 selects build 10.
    if (action === ACTION_BUILD_SELECT) pendingActions.buildSelect = code === 'Digit0' ? 10 : Number(code.slice(5));
  });

  // Mouse clicks are polled each frame.
  function pollFrameInput() {
    if (input.takeClick()) {
      if (screen === SCREEN_TITLE) { beginRun(); return; }
      if (screen === SCREEN_OVER) {
        // PLAY AGAIN (430..610, 610..656) or MENU (670..850, 610..656).
        const m = input.mouse;
        if (m.x >= 430 && m.x <= 610 && m.y >= 610 && m.y <= 656) beginRun();
        else if (m.x >= 670 && m.x <= 850 && m.y >= 610 && m.y <= 656) backToTitle();
        return;
      }
      if (screen === SCREEN_PLAY) {
        const cam = world.state.camera;
        const wx = input.mouse.x - FIELD.width / 2 + cam.x;
        const wy = input.mouse.y - FIELD.height / 2 + cam.y;
        pendingActions.place = true;
        pendingActions.placeX = Math.max(60, Math.min(WORLD.width - 60, wx));
        pendingActions.placeY = Math.max(60, Math.min(WORLD.height - 60, wy));
        pendingActions.swing = true;
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    pollFrameInput();
    if (screen === SCREEN_PLAY && !paused) {
      accumulator += elapsed;
      const move = input.moveAxis();
      let event = 0;
      while (accumulator >= STEP) {
        const actions = pendingActions;
        pendingActions = {};
        event = stepWorld(world, STEP, move, actions);
        accumulator -= STEP;
        if (event !== 0) break;
      }
      if (event === EVENT_OVER || event === EVENT_WIN) {
        screen = SCREEN_OVER;
        const st = world.state;
        if (st.score > best) { best = st.score; saveBest(best); }
        if (event === EVENT_WIN) audio.win();
        else audio.lose();
        announce(st.won ? `Rescued! Score ${st.score}.` : `Game over. Score ${st.score}.`);
      }
      // Sound cues from the world state.
      const st = world.state;
      const anyFireLit = st.structures.some((s) => (s.kind === 'campfire' || s.kind === 'signal') && s.fuel > 0);
      if (anyFireLit && !crackling) { audio.crackle(); crackling = true; }
      if (!anyFireLit && crackling) { audio.stopCrackle(); crackling = false; }
      if (st.phase === 'night' && st.wolves.length > 0 && Math.random() < 0.002) audio.growl();
    }
    const cam = world.state.camera;
    const mouseWorld = screen === SCREEN_PLAY
      ? { x: input.mouse.x - FIELD.width / 2 + cam.x, y: input.mouse.y - FIELD.height / 2 + cam.y }
      : null;
    renderer.draw(world.state, screen, best, mouseWorld);
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
