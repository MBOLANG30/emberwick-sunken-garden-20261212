// Keyboard and mouse input for Emberwick.
// Held movement keys form one direction vector (WASD or arrows); one-shot
// actions (flare, pause, mute, confirm) arrive as named events. Mouse clicks
// are reported in canvas coordinates so main.js can turn a click on a maze
// cell into a click-to-walk route.

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

const ACTION_KEYS = {
  Space: 'flare',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  KeyH: 'routeGuide',
  Enter: 'confirm',
  KeyR: 'retry',
};

export class GardenInput {
  constructor(canvas, onAction, onCanvasClick) {
    this.canvas = canvas;
    this.onAction = onAction;
    this.onCanvasClick = onCanvasClick;
    this.held = new Set();
    this.dashHeld = false;
    this.pointer = { x: -1, y: -1, inside: false };
    this.bindKeyboard();
    this.bindMouse();
  }

  bindKeyboard() {
    window.addEventListener('keydown', (event) => {
      if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
      if (event.repeat) return;
      if (MOVE_KEYS[event.code]) this.held.add(event.code);
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') this.dashHeld = true;
      const action = ACTION_KEYS[event.code];
      if (action) this.onAction(action);
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') this.dashHeld = false;
    });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.dashHeld = false;
    });
  }

  bindMouse() {
    const toCanvasPoint = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
        y: ((event.clientY - rect.top) / rect.height) * this.canvas.height,
      };
    };
    this.canvas.addEventListener('pointermove', (event) => {
      const point = toCanvasPoint(event);
      this.pointer = { ...point, inside: true };
    });
    this.canvas.addEventListener('pointerleave', () => {
      this.pointer.inside = false;
    });
    this.canvas.addEventListener('pointerdown', (event) => {
      const point = toCanvasPoint(event);
      this.pointer = { ...point, inside: true };
      this.onCanvasClick(point.x, point.y);
    });
  }

  // The keeper's intended direction right now, normalised for diagonals.
  moveVector() {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      const [dx, dy] = MOVE_KEYS[code];
      x += dx;
      y += dy;
    }
    if (x !== 0 && y !== 0) {
      const scale = 1 / Math.SQRT2;
      x *= scale;
      y *= scale;
    }
    return { x, y, moving: x !== 0 || y !== 0 };
  }

  get dashing() {
    return this.dashHeld;
  }
}
