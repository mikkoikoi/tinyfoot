// An Xbox-style controller through the browser's Gamepad API (the "standard" button layout).
// Each frame it reads the first connected pad and feeds its buttons into the same Input object
// the keyboard uses, as codes like 'PadA', so every control works from either. The left stick
// (or the d-pad) runs, the right stick aims, and rumble() shakes the pad on big moments.

const BUTTONS = {
  0: 'PadA',
  1: 'PadB',
  2: 'PadX',
  3: 'PadY',
  4: 'PadLB',
  5: 'PadRB',
  6: 'PadLT',
  7: 'PadRT',
  8: 'PadView',
  9: 'PadMenu',
  12: 'PadUp',
  13: 'PadDown',
  14: 'PadLeft',
  15: 'PadRight',
};
const DEAD_ZONE = 0.22;

/** A stick's two axes with a round dead zone, rescaled so just past it reads as a gentle push. */
function stick(x, y) {
  const len = Math.hypot(x, y);
  if (len < DEAD_ZONE) return { x: 0, z: 0 };
  const k = Math.min(1, (len - DEAD_ZONE) / (1 - DEAD_ZONE)) / len;
  return { x: x * k, z: y * k };
}

export class GamepadInput {
  constructor(input) {
    this.input = input;
    this.held = new Set();
    this.fresh = new Set(); // buttons pressed at this poll, for menus and pause, which run while the match is stopped
    this.move = { x: 0, z: 0 };
    this.aim = { x: 0, z: 0 };
    this.lastUsed = -1e9;
    this.name = null;
    this.onChange = null; // (name | null) => void, when a pad connects or goes away
    input.pad = this;
    window.addEventListener('gamepadconnected', (e) => this.onChange?.(e.gamepad.id));
    window.addEventListener('gamepaddisconnected', () => this.onChange?.(null));
  }

  /** The first connected pad, or null. */
  get pad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  /** Reads the pad once a frame: button edges into Input, sticks into move and aim. */
  poll() {
    const inp = this.input;
    const pad = this.pad;
    this.fresh.clear();
    if (!pad) {
      for (const code of this.held) {
        inp.down.delete(code);
        inp.released.add(code);
      }
      this.held.clear();
      this.move = { x: 0, z: 0 };
      this.aim = { x: 0, z: 0 };
      this.name = null;
      return;
    }
    this.name = pad.id;
    let used = false;
    for (const [i, code] of Object.entries(BUTTONS)) {
      const b = pad.buttons[i];
      const on = !!b && (b.pressed || b.value > 0.5);
      if (on && !this.held.has(code)) {
        this.held.add(code);
        this.fresh.add(code);
        inp.down.add(code);
        inp.pressed.add(code);
        used = true;
      } else if (!on && this.held.has(code)) {
        this.held.delete(code);
        inp.down.delete(code);
        inp.released.add(code);
      }
    }
    const ax = pad.axes;
    this.move = stick(ax[0] ?? 0, ax[1] ?? 0);
    this.aim = stick(ax[2] ?? 0, ax[3] ?? 0);
    // The d-pad runs too.
    const dx = (this.held.has('PadRight') ? 1 : 0) - (this.held.has('PadLeft') ? 1 : 0);
    const dz = (this.held.has('PadDown') ? 1 : 0) - (this.held.has('PadUp') ? 1 : 0);
    if (dx || dz) {
      const l = Math.hypot(dx, dz);
      this.move = { x: dx / l, z: dz / l };
    }
    if (used || this.move.x || this.move.z || this.aim.x || this.aim.z) this.lastUsed = inp.time;
  }

  /** Shakes the pad, if it can: strong and weak motor strength 0..1, for `ms` milliseconds. */
  rumble(strong, weak, ms) {
    const act = this.pad?.vibrationActuator;
    if (!act || !act.playEffect) return;
    act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
  }
}
