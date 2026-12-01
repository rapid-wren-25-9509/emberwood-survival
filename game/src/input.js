// Keyboard + mouse input. Keys are tracked by code so WASD and arrows both work;
// the mouse position is kept in logical (1280x720) coordinates for build placement.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_GATHER = 'gather';
export const ACTION_EAT = 'eat';
export const ACTION_FEED = 'feed';
export const ACTION_SWING = 'swing';
export const ACTION_BUILD_SELECT = 'build-select';

/** Create the input state for a canvas. Callbacks fire once per press, not per frame. */
export function createInput(canvas, onPress) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, worldX: 0, worldY: 0, down: false, clicked: false };
  const codeToAction = {
    Space: ACTION_SWING,
    Enter: ACTION_CONFIRM,
    KeyP: ACTION_PAUSE,
    Escape: ACTION_PAUSE,
    KeyE: ACTION_GATHER,
    KeyQ: ACTION_EAT,
    KeyF: ACTION_FEED,
    Digit1: ACTION_BUILD_SELECT,
    Digit2: ACTION_BUILD_SELECT,
    Digit3: ACTION_BUILD_SELECT,
    Digit4: ACTION_BUILD_SELECT,
    Digit5: ACTION_BUILD_SELECT,
    Digit6: ACTION_BUILD_SELECT,
    Digit7: ACTION_BUILD_SELECT,
    Digit8: ACTION_BUILD_SELECT,
    Digit9: ACTION_BUILD_SELECT,
    Digit0: ACTION_BUILD_SELECT,
  };

  function logicalPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    const action = codeToAction[event.code];
    if (action) onPress(action, event.code);
    // Build selection keys 1-7 are handled by the game through `isDown`.
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    const pos = logicalPosition(event);
    mouse.x = pos.x;
    mouse.y = pos.y;
  }

  function onMouseDown(event) {
    const pos = logicalPosition(event);
    mouse.x = pos.x;
    mouse.y = pos.y;
    mouse.down = true;
    mouse.clicked = true;
    onPress(ACTION_SWING, 'Mouse');
  }

  function onMouseUp() {
    mouse.down = false;
  }

  function onBlur() {
    keys.clear();
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    mouse,
    isDown(code) { return keys.has(code); },
    /** -1, 0 or 1 on each axis from WASD or the arrow keys. */
    moveAxis() {
      const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      return { x, y };
    },
    /** Consume the click flag so one click places one structure. */
    takeClick() {
      const was = mouse.clicked;
      mouse.clicked = false;
      return was;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
    },
  };
}
