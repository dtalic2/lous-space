// Keyboard, mouse and touch in one place.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();     // keys pressed this frame
    this.move = { x: 0, y: 0 };   // from keys or joystick, -1..1
    this.look = { dx: 0, dy: 0 }; // camera drag this frame
    this.zoom = 0;
    this.click = null;            // {x, y} when the canvas is clicked without dragging
    this.mouse = { x: 0, y: 0, inside: false };
    this.run = false;             // touch run toggle
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.pointers = new Map();
    this.enabled = true;

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = e.code;
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.moveP(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    canvas.addEventListener('wheel', (e) => { this.zoom += Math.sign(e.deltaY) * 0.12; e.preventDefault(); }, { passive: false });
  }

  down(e) {
    const p = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0, type: e.pointerType, t: performance.now() };
    // the left side of a touch screen is the joystick
    if (e.pointerType !== 'mouse' && this.joy.id === null && e.clientX < window.innerWidth * 0.45) {
      this.joy.id = e.pointerId;
      this.joy.ox = e.clientX; this.joy.oy = e.clientY;
      this.joy.x = this.joy.y = 0;
      p.joy = true;
      this.onJoy?.(true, e.clientX, e.clientY);
    }
    this.pointers.set(e.pointerId, p);
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }

  moveP(e) {
    this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = true;
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    p.moved += Math.abs(dx) + Math.abs(dy);
    if (p.joy) {
      const R = 55;
      let jx = (e.clientX - this.joy.ox) / R, jy = (e.clientY - this.joy.oy) / R;
      const l = Math.hypot(jx, jy);
      if (l > 1) { jx /= l; jy /= l; }
      this.joy.x = jx; this.joy.y = jy;
      this.onJoy?.(true, this.joy.ox, this.joy.oy, jx, jy);
      return;
    }
    const others = [...this.pointers.values()].filter((q) => !q.joy);
    if (others.length >= 2) {
      // pinch to zoom
      const [a, b] = others;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this._pinch) this.zoom -= (d - this._pinch) * 0.006;
      this._pinch = d;
      return;
    }
    this._pinch = null;
    if (p.moved > 4) {
      const s = p.type === 'mouse' ? 1 : 1.4;
      this.look.dx += dx * s; this.look.dy += dy * s;
    }
  }

  up(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    if (p.joy) { this.joy.id = null; this.joy.x = this.joy.y = 0; this.onJoy?.(false); return; }
    if (p.moved < 8 && performance.now() - p.t < 450) this.click = { x: e.clientX, y: e.clientY, type: p.type };
    if (this.pointers.size < 2) this._pinch = null;
  }

  // call once per frame before reading
  poll() {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (this.joy.id !== null) { x = this.joy.x; y = -this.joy.y; }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    this.move.x = x; this.move.y = y;
  }

  get running() { return this.run || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Math.hypot(this.joy.x, this.joy.y) > 0.92; }
  was(code) { return this.pressed.has(code); }
  press(code) { this.pressed.add(code); }   // lets on-screen buttons act like keys
  endFrame() { this.pressed.clear(); this.look.dx = this.look.dy = 0; this.zoom = 0; this.click = null; }
}
