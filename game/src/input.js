// Keyboard and mouse plumbing: held keys, pointer lock, and the three clicks the
// game cares about (dig, build, hotbar number).
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = Object.create(null);
    this.dx = 0;
    this.dy = 0;
    this.locked = false;
    this.onBreak = null;
    this.onPlace = null;
    this.onDigit = null;
    this.onLockChange = null;

    window.addEventListener('keydown', (event) => {
      this.keys[event.code] = true;
      if (event.code.startsWith('Digit')) {
        const n = Number(event.code.slice(5));
        if (n >= 1 && n <= 9) this.onDigit?.(n);
      }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.code)) {
        event.preventDefault();
      }
    });
    window.addEventListener('keyup', (event) => {
      this.keys[event.code] = false;
    });
    window.addEventListener('blur', () => {
      this.keys = Object.create(null);
    });
    window.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.dx += event.movementX || 0;
      this.dy += event.movementY || 0;
    });
    window.addEventListener('mousedown', (event) => {
      if (!this.locked) return;
      if (event.button === 0) this.onBreak?.();
      else if (event.button === 2) this.onPlace?.();
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      this.onLockChange?.(this.locked);
    });
  }

  lock() {
    const request = this.canvas.requestPointerLock?.();
    if (request && typeof request.catch === 'function') request.catch(() => {});
  }

  consumeMouse() {
    const delta = { dx: this.dx, dy: this.dy };
    this.dx = 0;
    this.dy = 0;
    return delta;
  }

  clear() {
    this.keys = Object.create(null);
    this.dx = 0;
    this.dy = 0;
  }
}
