// Keyboard and mouse, read fresh every frame. WASD or arrows move, Shift sprints,
// Space shoots, X or a left click passes, P pauses, Enter starts, R restarts.
// The mouse also steers a pass: click anywhere and the ball goes to the teammate
// nearest that spot.
export const ACTION_SHOOT = 'shoot';
export const ACTION_PASS = 'pass';
export const ACTION_SPRINT = 'sprint';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  let click = null;
  let mouse = { x: 0, y: 0 };

  function onKeyDown(event) {
    if (event.repeat) return;
    down.add(event.code);
    pressed.add(event.code);
    if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
  }
  function onKeyUp(event) {
    down.delete(event.code);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  /** The movement vector this frame, normalised, plus the held actions. */
  function read() {
    let x = 0;
    let y = 0;
    for (const code of down) {
      const dir = MOVE_KEYS[code];
      if (dir) {
        x += dir[0];
        y += dir[1];
      }
    }
    const len = Math.hypot(x, y);
    if (len > 0) {
      x /= len;
      y /= len;
    }
    return {
      move: { x, y },
      sprint: down.has('ShiftLeft') || down.has('ShiftRight'),
      shoot: pressed.has('Space'),
      pass: pressed.has('KeyX') || click !== null,
      click,
      mouse,
      confirm: pressed.has('Enter') || pressed.has('Space'),
      pause: pressed.has('KeyP') || pressed.has('Escape'),
      restart: pressed.has('KeyR'),
    };
  }

  /** Clear the edge-triggered presses after the frame consumed them. */
  function endFrame() {
    pressed.clear();
    click = null;
  }

  return { read, endFrame };
}
