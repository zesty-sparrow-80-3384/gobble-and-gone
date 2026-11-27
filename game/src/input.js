// Gobble & Gone — input. Keyboard bound by event.code (layout-independent)
// plus pointer/touch: a virtual joystick on the left half of the screen and
// action buttons on the right. Double-fire from simultaneous pointer and
// touch events is guarded by tracking active pointer ids.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered: consumed once per frame
    this.joy = { active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 };
    this.touchButtons = new Set(); // action names held by touch buttons
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onBlur = () => {
      this.keys.clear();
      this.joy.active = false;
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    canvas.addEventListener('pointerdown', (e) => this._pointerDown(e));
    canvas.addEventListener('pointermove', (e) => this._pointerMove(e));
    canvas.addEventListener('pointerup', (e) => this._pointerUp(e));
    canvas.addEventListener('pointercancel', (e) => this._pointerUp(e));
  }

  _canvasPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }

  _pointerDown(e) {
    e.preventDefault();
    const p = this._canvasPos(e);
    // Left 45% of the screen is the joystick zone.
    if (p.x < this.canvas.width * 0.45 && !this.joy.active) {
      this.joy.active = true;
      this.joy.id = e.pointerId;
      this.joy.ox = p.x;
      this.joy.oy = p.y;
      this.joy.dx = 0;
      this.joy.dy = 0;
    }
  }

  _pointerMove(e) {
    if (!this.joy.active || e.pointerId !== this.joy.id) return;
    const p = this._canvasPos(e);
    const max = 56;
    let dx = p.x - this.joy.ox;
    let dy = p.y - this.joy.oy;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    this.joy.dx = dx / max;
    this.joy.dy = dy / max;
  }

  _pointerUp(e) {
    if (this.joy.active && e.pointerId === this.joy.id) {
      this.joy.active = false;
      this.joy.dx = 0;
      this.joy.dy = 0;
    }
  }

  // A named action button (touch UI) was pressed/released.
  pressAction(name) {
    this.touchButtons.add(name);
    this.pressed.add('touch:' + name);
  }

  releaseAction(name) {
    this.touchButtons.delete(name);
  }

  held(code) {
    return this.keys.has(code);
  }

  // True once, on the frame the key went down (or a touch button fired).
  wasPressed(code) {
    return this.pressed.has(code);
  }

  endFrame() {
    this.pressed.clear();
  }

  // Movement vector from keys or joystick, normalized.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (this.joy.active) {
      x += this.joy.dx;
      y += this.joy.dy;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y, active: len > 0.12 };
  }

  dashHeld() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchButtons.has('dash');
  }

  dashPressed() {
    return this.wasPressed('ShiftLeft') || this.wasPressed('ShiftRight') || this.wasPressed('touch:dash');
  }

  flutterPressed() {
    return this.wasPressed('Space') || this.wasPressed('touch:flutter');
  }

  hideHeld() {
    return this.keys.has('KeyC') || this.keys.has('KeyS') || this.touchButtons.has('hide');
  }

  tossPressed() {
    return this.wasPressed('KeyQ') || this.wasPressed('touch:corn');
  }

  confirmPressed() {
    return this.wasPressed('Enter') || this.wasPressed('Space');
  }

  restartPressed() {
    return this.wasPressed('KeyR') || this.wasPressed('Space') || this.wasPressed('Enter');
  }

  mutePressed() {
    return this.wasPressed('KeyM');
  }

  pausePressed() {
    return this.wasPressed('KeyP') || this.wasPressed('Escape');
  }
}
