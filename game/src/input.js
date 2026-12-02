// Keyboard and mouse input. Keys are the driving controls; the mouse clicks the
// on-screen buttons (start, pause, restart, mute) drawn by the renderer.
export function createInput() {
  const keys = new Set();
  const state = { throttle: false, brake: false, steer: 0, handbrake: false };
  const clicks = [];
  let onKey = null;
  let onClick = null;

  function keyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.key.toLowerCase());
    if (onKey) onKey(e.key.toLowerCase(), true);
    sync();
  }
  function keyUp(e) {
    keys.delete(e.key.toLowerCase());
    if (onKey) onKey(e.key.toLowerCase(), false);
    sync();
  }
  function sync() {
    state.throttle = keys.has('arrowup') || keys.has('w');
    state.brake = keys.has('arrowdown') || keys.has('s');
    state.steer = (keys.has('arrowleft') || keys.has('a') ? -1 : 0) + (keys.has('arrowright') || keys.has('d') ? 1 : 0);
    state.handbrake = keys.has(' ');
  }
  function pointerDown(e) {
    const rect = e.target.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (e.target.width / rect.width);
    const y = (e.clientY - rect.top) * (e.target.height / rect.height);
    clicks.push({ x, y });
    if (onClick) onClick(x, y);
  }
  function attach(canvas) {
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    canvas.addEventListener('pointerdown', pointerDown);
  }
  function detach(canvas) {
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    canvas.removeEventListener('pointerdown', pointerDown);
  }
  return { state, clicks, attach, detach, set onKey(fn) { onKey = fn; }, set onClick(fn) { onClick = fn; } };
}
