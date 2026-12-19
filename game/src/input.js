// Keyboard and mouse controls. Mouse position steers like a stick when
// held or toggled; keys always work. Discrete actions fire as events.

export function makeInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false, steer: false };
  const events = [];
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) events.push(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  canvas.addEventListener('pointerdown', (e) => {
    mouse.down = true;
    events.push('PointerDown');
    const r = canvas.getBoundingClientRect();
    mouse.clickX = (e.clientX - r.left) / r.width;
    mouse.clickY = (e.clientY - r.top) / r.height;
  });
  addEventListener('pointerup', () => { mouse.down = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    events.push(e.deltaY < 0 ? 'WheelUp' : 'WheelDown');
  }, { passive: false });

  return {
    keys, mouse,
    drainEvents() { return events.splice(0, events.length); },
    // Continuous control axes for the flight model.
    axes() {
      let pitch = 0, roll = 0, yaw = 0, throttleDelta = 0;
      if (keys.has('ArrowUp')) pitch -= 1;      // push: nose down
      if (keys.has('ArrowDown')) pitch += 1;    // pull: nose up
      if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
      if (keys.has('KeyQ')) yaw -= 1;
      if (keys.has('KeyE')) yaw += 1;
      if (keys.has('KeyW') || keys.has('ShiftLeft')) throttleDelta += 0.55;
      if (keys.has('KeyS')) throttleDelta -= 0.55;
      if (mouse.down || mouse.steer) {
        roll += clampAxis(mouse.x * 1.5);
        pitch += clampAxis(-mouse.y * 1.4);
      }
      return { pitch: clampAxis(pitch), roll: clampAxis(roll), yaw, throttleDelta };
    },
  };
}

function clampAxis(v) { return Math.min(1, Math.max(-1, v)); }

export const CONTROL_LINES = [
  ['W / S or wheel', 'Throttle up / down'],
  ['Mouse (hold) or ← →', 'Roll into the turn'],
  ['Mouse pull or ↓ / ↑', 'Pitch up / down'],
  ['Q / E', 'Rudder yaw'],
  ['G · F · B', 'Gear · flaps · air brake'],
  ['C', 'Chase / cockpit camera'],
  ['M', 'Mouse-steer toggle'],
  ['Space', 'Drop cargo (tour bonus)'],
  ['P · R', 'Pause · restart sortie'],
];
