// Keyboard and mouse, both driving the same car. Keys are the precise way to
// race; the mouse is the casual way: point where you want to go and hold the
// button to drive there. Either way the game also listens for the confirm and
// pause keys, and the canvas keeps focus so a click never scrolls the page.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESCUE = 4;

const KEY_MAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'boost', ShiftLeft: 'boost', ShiftRight: 'boost',
  Enter: 'confirm',
  KeyP: 'pause', Escape: 'pause',
  KeyR: 'rescue',
};

/** Attach listeners to the canvas and return the live input state. */
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false, active: false };
  let actions = 0;

  function onKeyDown(event) {
    const name = KEY_MAP[event.code];
    if (!name) return;
    event.preventDefault();
    if (name === 'confirm') actions |= ACTION_CONFIRM;
    else if (name === 'pause') actions |= ACTION_PAUSE;
    else if (name === 'rescue') actions |= ACTION_RESCUE;
    else keys.add(name);
  }
  function onKeyUp(event) {
    const name = KEY_MAP[event.code];
    if (name) keys.delete(name);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
    mouse.active = true;
  }
  function onMouseDown(event) {
    event.preventDefault();
    mouse.down = true;
    mouse.active = true;
    onMouseMove(event);
  }
  function onMouseUp() {
    mouse.down = false;
  }
  function onClick() {
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  // If the window loses focus mid-race, forget every held key: a stuck
  // throttle or steering key would otherwise keep driving unseen.
  window.addEventListener('blur', () => {
    keys.clear();
    mouse.down = false;
  });

  return {
    keys,
    mouse,
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /**
     * The player's drive this frame. `car` and `camera` let the mouse steer
     * toward the pointer in world space; without a mouse the keys drive.
     */
    drive(car, toWorld) {
      let steer = 0;
      if (keys.has('left')) steer -= 1;
      if (keys.has('right')) steer += 1;
      let throttle = keys.has('up') ? 1 : 0;
      let brake = keys.has('down') ? 1 : 0;
      if (mouse.active && toWorld) {
        const world = toWorld(mouse.x, mouse.y);
        const want = Math.atan2(world.y - car.y, world.x - car.x);
        let diff = want - car.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > 0.08) steer = Math.max(-1, Math.min(1, diff * 1.6));
        if (mouse.down) throttle = 1;
      }
      return {
        throttle,
        brake,
        steer,
        boost: keys.has('boost') || (mouse.down && mouse.active && keys.has('boost')),
      };
    },
  };
}
