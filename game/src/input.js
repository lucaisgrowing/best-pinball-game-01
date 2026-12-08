// Keyboard + mouse for Aurora Pinball. The game reads actions, never raw events:
// flippers are held states, the plunger is a hold-then-release, nudges and
// pauses are one-shot actions consumed by the loop.
export const ACTION_LEFT_FLIP = 1;
export const ACTION_RIGHT_FLIP = 2;
export const ACTION_PLUNGE = 4;
export const ACTION_PAUSE = 8;
export const ACTION_MUTE = 16;
export const ACTION_CONFIRM = 32;

const LEFT_KEYS = new Set(['KeyZ', 'ShiftLeft']);
const RIGHT_KEYS = new Set(['Slash', 'ShiftRight']);
const NUDGE_KEYS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let nudgeX = 0;
  let nudgeY = 0;
  let plungeHeld = false;
  let plungeReleased = false;
  let pointerFlipper = null;
  let pointerPlunger = false;

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function onKeyDown(event) {
    if (event.repeat) {
      if (LEFT_KEYS.has(event.code) || RIGHT_KEYS.has(event.code) || event.code === 'Space') event.preventDefault();
      return;
    }
    held.add(event.code);
    if (LEFT_KEYS.has(event.code)) event.preventDefault();
    else if (RIGHT_KEYS.has(event.code)) event.preventDefault();
    else if (event.code === 'Space') {
      plungeHeld = true;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    else if (NUDGE_KEYS[event.code]) {
      const [dx, dy] = NUDGE_KEYS[event.code];
      nudgeX = dx;
      nudgeY = dy;
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
    if (event.code === 'Space') {
      plungeHeld = false;
      plungeReleased = true;
      event.preventDefault();
    }
  }

  function onPointerDown(event) {
    const p = canvasPoint(event);
    if (p.x >= 980 && p.y >= 120) {
      pointerPlunger = true;
      plungeHeld = true;
    } else if (p.x < canvas.width / 2) {
      pointerFlipper = 'left';
    } else {
      pointerFlipper = 'right';
    }
    actions |= ACTION_CONFIRM;
    event.preventDefault();
  }

  function onPointerUp(event) {
    if (pointerPlunger) {
      pointerPlunger = false;
      plungeHeld = false;
      plungeReleased = true;
    }
    pointerFlipper = null;
  }

  function onBlur() {
    held.clear();
    plungeHeld = false;
    pointerFlipper = null;
    pointerPlunger = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('blur', onBlur);

  function leftDown() {
    if (pointerFlipper === 'left') return true;
    for (const code of LEFT_KEYS) if (held.has(code)) return true;
    return false;
  }

  function rightDown() {
    if (pointerFlipper === 'right') return true;
    for (const code of RIGHT_KEYS) if (held.has(code)) return true;
    return false;
  }

  return {
    /** Held flipper states, read every physics step. */
    flippers() {
      return { left: leftDown(), right: rightDown() };
    },
    /**
     * Plunger for this frame: 1 while held, -1 on the release frame, 0 otherwise.
     * Consumed on read, so a release is never fired twice.
     */
    takePlunge() {
      if (plungeReleased) {
        plungeReleased = false;
        return -1;
      }
      return plungeHeld ? 1 : 0;
    },
    /** A nudge queued since the last read; consumed on read. */
    takeNudge() {
      const nudge = { x: nudgeX, y: nudgeY };
      nudgeX = 0;
      nudgeY = 0;
      return nudge;
    },
    /** One-shot actions (pause, mute, confirm) queued since the last read. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
