// Arrow keys / WASD, plus a floating joystick: press anywhere on the game and drag.
export class Input {
  constructor(el, knob) {
    this.el = el;
    this.knob = knob;          // { base, thumb } DOM elements
    this.keys = new Set();
    this.joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.move = { x: 0, z: 0 };
    this.enabled = false;
    this.onKey = null;

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      this.onKey?.(e);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.release(); });

    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.joy.id !== null) return;
      if (e.target.closest('button, a, .overlay, #quiz, #speedboard')) return;
      this.joy.id = e.pointerId;
      this.joy.ox = e.clientX; this.joy.oy = e.clientY;
      this.joy.x = this.joy.y = 0;
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      this.show(true);
      e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joy.id) return;
      const R = 56;
      let x = (e.clientX - this.joy.ox) / R, y = (e.clientY - this.joy.oy) / R;
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      this.joy.x = x; this.joy.y = y;
      this.show(true);
    });
    const up = (e) => { if (e.pointerId === this.joy.id) this.release(); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  release() {
    this.joy.id = null;
    this.joy.x = this.joy.y = 0;
    this.show(false);
  }

  show(on) {
    const { base, thumb } = this.knob;
    if (!on) { base.style.opacity = 0; return; }
    base.style.opacity = 1;
    base.style.transform = `translate(${this.joy.ox - 60}px, ${this.joy.oy - 60}px)`;
    thumb.style.transform = `translate(${this.joy.x * 40}px, ${this.joy.y * 40}px)`;
  }

  poll() {
    let x = 0, z = 0;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) z -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) z += 1;
    if (this.joy.id !== null) {
      const l = Math.hypot(this.joy.x, this.joy.y);
      // small dead zone, then full speed quickly
      const k2 = l < 0.12 ? 0 : Math.min(1, (l - 0.12) / 0.5) / l;
      x = this.joy.x * k2; z = this.joy.y * k2;
    }
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    this.move.x = this.enabled ? x : 0;
    this.move.z = this.enabled ? z : 0;
    return this.move;
  }
}
