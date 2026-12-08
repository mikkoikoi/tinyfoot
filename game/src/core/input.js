// Keyboard and mouse state: held keys, presses and releases since the last frame, and the
// mouse position, which the broadcast camera turns into an aim point on the pitch.

export class Input {
  constructor(target) {
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.mouse = { x: 0, y: 0, ndcX: 0, ndcY: 0, movedAt: -1e9, inside: false };
    this.time = 0;
    this.pad = null; // a GamepadInput, when one is attached

    const keyName = (e) => e.code;
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!this.down.has(keyName(e))) this.pressed.add(keyName(e));
      this.down.add(keyName(e));
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(keyName(e));
      this.released.add(keyName(e));
    });
    window.addEventListener('blur', () => {
      for (const k of this.down) this.released.add(k);
      this.down.clear();
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    target.addEventListener('mousemove', (e) => {
      const r = target.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      this.mouse.ndcX = (this.mouse.x / r.width) * 2 - 1;
      this.mouse.ndcY = -(this.mouse.y / r.height) * 2 + 1;
      this.mouse.movedAt = this.time;
      this.mouse.inside = true;
    });
    target.addEventListener('mouseleave', () => (this.mouse.inside = false));
    target.addEventListener('mousedown', (e) => {
      const code = e.button === 2 ? 'MouseRight' : e.button === 1 ? 'MouseMiddle' : 'MouseLeft';
      this.pressed.add(code);
      this.down.add(code);
    });
    window.addEventListener('mouseup', (e) => {
      const code = e.button === 2 ? 'MouseRight' : e.button === 1 ? 'MouseMiddle' : 'MouseLeft';
      this.down.delete(code);
      this.released.add(code);
    });
  }

  isDown(...codes) {
    return codes.some((c) => this.down.has(c));
  }
  wasPressed(...codes) {
    return codes.some((c) => this.pressed.has(c));
  }
  wasReleased(...codes) {
    return codes.some((c) => this.released.has(c));
  }
  /** True while the player is steering with the mouse (it moved in the last few seconds). */
  mouseAiming() {
    const padNewer = this.pad && this.pad.lastUsed > this.mouse.movedAt;
    return this.mouse.inside && this.time - this.mouse.movedAt < 2.5 && !padNewer;
  }
  endFrame(dt) {
    this.time += dt;
    this.pressed.clear();
    this.released.clear();
  }
}
