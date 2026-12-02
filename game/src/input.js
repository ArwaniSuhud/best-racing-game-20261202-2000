// Keyboard and mouse for Senja Circuit: arrows/WASD to drive, Enter to start,
// R to restart, P to pause, M to mute, click for the on-screen buttons.
const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'Enter', 'KeyR', 'KeyP', 'KeyM', 'Space',
]);

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const input = {
    keys,
    pressed,
    mouse: { x: 0, y: 0, clicked: false },
    attach() {
      window.addEventListener('keydown', (e) => {
        if (GAME_KEYS.has(e.code)) e.preventDefault();
        if (!e.repeat) pressed.add(e.code);
        keys.add(e.code);
      });
      window.addEventListener('keyup', (e) => keys.delete(e.code));
      window.addEventListener('blur', () => keys.clear());
      canvas.addEventListener('pointerdown', (e) => {
        const rect = canvas.getBoundingClientRect();
        input.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
        input.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
        input.mouse.clicked = true;
      });
    },
    // Driving state for this frame: throttle, brake and steering in [-1, 1].
    drive() {
      const up = keys.has('ArrowUp') || keys.has('KeyW');
      const down = keys.has('ArrowDown') || keys.has('KeyS');
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      return {
        throttle: up,
        brake: down,
        steer: (left ? -1 : 0) + (right ? 1 : 0),
      };
    },
    // True once for a key pressed since the last frame; call after reading.
    wasPressed(code) {
      return pressed.has(code);
    },
    endFrame() {
      pressed.clear();
      input.mouse.clicked = false;
    },
  };
  return input;
}
