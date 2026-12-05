// Keyboard + mouse: WASD/arrows fly, Q scans, hold Space to cut, 1/2/3 buy upgrades
// at the bay, P pauses, R restarts, Enter/Space confirms. Clicking the canvas sets a
// nav target and scans; clicking the SCAN / CUT buttons on the bottom strip does the
// same. Every frame the game reads a plain input object, never the event stream.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let mouse = { x: 0, y: 0, clicked: false, down: false };
  let actions = 0;

  function key(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }
  window.addEventListener('keydown', (e) => {
    const k = key(e);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
    if (k === ' ' || k === 'enter') actions |= ACTION_CONFIRM;
    if (k === 'p' || k === 'escape') actions |= ACTION_PAUSE;
    if (k === 'r') actions |= ACTION_RESTART;
  });
  window.addEventListener('keyup', (e) => keys.delete(key(e)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
    mouse.down = true;
    mouse.clicked = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });

  /** The frame's input: turn, thrust, brake, cut, scan pulse, upgrade key, mouse. */
  function read() {
    const left = keys.has('a') || keys.has('arrowleft');
    const right = keys.has('d') || keys.has('arrowright');
    const up = keys.has('w') || keys.has('arrowup');
    const down = keys.has('s') || keys.has('arrowdown');
    const out = {
      turn: (right ? 1 : 0) - (left ? 1 : 0),
      thrust: up,
      brake: down,
      cut: keys.has(' ') || mouse.down,
      scan: pressed.has('q'),
      upgrade: pressed.has('1') ? '1' : pressed.has('2') ? '2' : pressed.has('3') ? '3' : null,
      click: mouse.clicked,
      mouseX: mouse.x,
      mouseY: mouse.y,
    };
    pressed.clear();
    mouse.clicked = false;
    return out;
  }

  function takeActions() {
    const a = actions;
    actions = 0;
    return a;
  }

  return { read, takeActions };
}
