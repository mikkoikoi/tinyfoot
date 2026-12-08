// The keyboard-and-mouse player. WASD or arrows run, Shift sprints. With the ball: J or left
// click passes (hold for a firmer ball), K or right click shoots (hold for power and height),
// L or Space plays a lofted through ball. Without it: J or left click tackles (hold to press
// the carrier), K or right click slides in, L or Space calls a teammate into a double press.
// Q or Tab switches player. The mouse cursor aims every pass and shot. An Xbox controller
// does the same: left stick runs, right stick aims; with the ball A low pass, B lofted pass,
// X shoot, Y through ball; without it A press and tackle, B sliding tackle, X call a teammate
// to press, Y send the keeper out; RB or RT sprint, LB switch. U lofts a pass and I sends the
// keeper out from the keyboard. At a throw-in, corner or goal kick
// for the human side the taker waits for the human to aim and pick short or long.

import { BODY, GOAL, PITCH } from '../config.js';
import { clamp, flatDist } from '../core/mathUtil.js';
import { attackGoalX } from '../match/world.js';
import { passIntoSpace, passTo, shoot, slideTackle, tackle, throughBall } from './playerActions.js';

// Pad layout: A low pass / press, B lofted pass / sliding tackle, X shoot / call a teammate to
// press, Y through ball / send the keeper out, RB or RT sprint, LB switch.
const PASS_KEYS = ['KeyJ', 'MouseLeft', 'PadA'];
const SHOOT_KEYS = ['KeyK', 'MouseRight', 'PadX'];
const SLIDE_KEYS = ['KeyK', 'MouseRight', 'PadB'];
const LOFT_KEYS = ['KeyL', 'Space', 'PadY'];
const LOB_KEYS = ['KeyU', 'PadB'];
const PRESS_CALL_KEYS = ['KeyL', 'Space', 'PadX'];
const KEEPER_KEYS = ['KeyI', 'PadY'];
const SPRINT_KEYS = ['ShiftLeft', 'ShiftRight', 'PadRT', 'PadRB'];
const SWITCH_KEYS = ['KeyQ', 'Tab', 'PadLB'];

export class HumanController {
  constructor(world, input, aimPoint) {
    this.world = world;
    this.input = input;
    this.aimPoint = aimPoint; // () => {x, z} | null, the mouse on the pitch
    this.charge = null; // { kind: 'pass' | 'shot', t }
    this.switchCooldown = 0;
    this.lastAim = { x: 1, z: 0 };
  }

  get team() {
    return this.world.teams[this.world.humanTeam];
  }

  setControlled(p) {
    const w = this.world;
    if (w.controlled === p) return;
    if (w.controlled) w.controlled.controlled = false;
    w.controlled = p;
    if (p) {
      p.controlled = true;
      w.events.push({ type: 'switch', player: p });
    }
    this.charge = null;
  }

  /** Picks who the human runs: the ball carrier, a pass's receiver, or the nearest to the ball. */
  autoSwitch(dt) {
    const w = this.world;
    const ball = w.ball;
    this.switchCooldown = Math.max(0, this.switchCooldown - dt);
    const team = this.team;
    if (ball.owner && ball.owner.team === team) {
      if (!ball.owner.isKeeper) this.setControlled(ball.owner);
      return;
    }
    const pass = w.pendingPass;
    if (pass && pass.from.team === team && pass.to && !pass.to.isKeeper) {
      this.setControlled(pass.to);
      return;
    }
    const cur = w.controlled;
    const nearest = this.nearestToBall(null);
    if (!cur) {
      this.setControlled(nearest);
      return;
    }
    if (this.switchCooldown <= 0 && nearest !== cur && !cur.busy) {
      const dc = flatDist(cur.pos, ball.pos);
      const dn = flatDist(nearest.pos, ball.pos);
      if (dc > dn + 5) {
        this.setControlled(nearest);
        this.switchCooldown = 0.8;
      }
    }
  }

  nearestToBall(except) {
    const ball = this.world.ball;
    let best = null;
    let bd = Infinity;
    for (const p of this.team.players) {
      if (p.isKeeper || p === except) continue;
      const d = flatDist(p.pos, ball.pos);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** The run direction from the keys, or the controller's left stick (analog, length up to 1). */
  readMove() {
    const inp = this.input;
    let ix = (inp.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (inp.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    let iz = (inp.isDown('KeyS', 'ArrowDown') ? 1 : 0) - (inp.isDown('KeyW', 'ArrowUp') ? 1 : 0);
    const il = Math.hypot(ix, iz);
    if (il > 0) return { ix: ix / il, iz: iz / il };
    const pad = inp.pad;
    if (pad && (pad.move.x || pad.move.z)) return { ix: pad.move.x, iz: pad.move.z };
    return { ix: 0, iz: 0 };
  }

  /** The aim direction: the right stick, else the mouse if it is in use, else the run direction, else the heading. */
  aimDirection(p, ix, iz) {
    const pad = this.input.pad;
    if (pad && Math.hypot(pad.aim.x, pad.aim.z) > 0.35) {
      const d = Math.hypot(pad.aim.x, pad.aim.z);
      return { x: pad.aim.x / d, z: pad.aim.z / d, point: null };
    }
    const m = this.input.mouseAiming() ? this.aimPoint() : null;
    if (m) {
      const dx = m.x - p.pos.x;
      const dz = m.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.5) return { x: dx / d, z: dz / d, point: m };
    }
    if (ix || iz) {
      const d = Math.hypot(ix, iz);
      return { x: ix / d, z: iz / d, point: null };
    }
    return { x: Math.sin(p.heading), z: Math.cos(p.heading), point: null };
  }

  /** The teammate a pass in direction `dir` goes to: the best mix of angle and distance. */
  pickReceiver(p, dir) {
    let best = null;
    let bestScore = -Infinity;
    for (const t of this.team.players) {
      if (t === p) continue;
      const dx = t.pos.x - p.pos.x;
      const dz = t.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const cos = (dx * dir.x + dz * dir.z) / d;
      if (cos < 0.35) continue;
      const score = cos * 3 - d * 0.045 - (t.isKeeper ? 1.2 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }

  update(dt) {
    const w = this.world;
    const inp = this.input;
    if (inp.wasPressed(...SWITCH_KEYS)) {
      const ball = w.ball;
      if (!(ball.owner && ball.owner.team === this.team)) {
        this.setControlled(this.nearestToBall(w.controlled));
        this.switchCooldown = 1.2;
      }
    }
    this.autoSwitch(dt);
    const p = w.controlled;
    if (!p) return;

    const { ix, iz } = this.readMove();
    const sprint = inp.isDown(...SPRINT_KEYS);
    const hasBall = w.ball.owner === p;

    if (hasBall) this.onBall(p, ix, iz, sprint, dt);
    else this.offBall(p, ix, iz, sprint, dt);
  }

  onBall(p, ix, iz, sprint, dt) {
    const w = this.world;
    const inp = this.input;
    if (!p.busy) p.moveWithInput(ix, iz, sprint, dt, true);

    if (inp.wasPressed(...PASS_KEYS)) this.charge = { kind: 'pass', t: 0 };
    if (inp.wasPressed(...SHOOT_KEYS)) this.charge = { kind: 'shot', t: 0 };
    if (this.charge) this.charge.t += dt;

    const aim = this.aimDirection(p, ix, iz);
    this.lastAim = aim;

    if (this.charge?.kind === 'pass' && (inp.wasReleased(...PASS_KEYS) || this.charge.t > 1.1)) {
      const power = clamp(this.charge.t / 0.9, 0, 1);
      const to = this.pickReceiver(p, aim);
      this.charge = null;
      if (to) passTo(w, p, to, power, false);
      else passIntoSpace(w, p, aim, power);
      return;
    }
    if (this.charge?.kind === 'shot' && (inp.wasReleased(...SHOOT_KEYS) || this.charge.t > 1.2)) {
      const power = clamp(this.charge.t / 1.0, 0.15, 1);
      this.charge = null;
      const gx = attackGoalX(p.team);
      let aimZ;
      if (aim.point && Math.abs(aim.point.x - gx) < 14) aimZ = clamp(aim.point.z, -GOAL.halfWidth - 0.5, GOAL.halfWidth + 0.5);
      else if (aim.point) {
        // Project the aim line onto the goal line.
        const t = (gx - p.pos.x) / (aim.x || 1e-3);
        aimZ = clamp(p.pos.z + aim.z * Math.max(0, t), -GOAL.halfWidth - 0.5, GOAL.halfWidth + 0.5);
      } else aimZ = p.pos.z > 0 ? -(GOAL.halfWidth - 0.7) : GOAL.halfWidth - 0.7;
      shoot(w, p, aimZ, power, -iz * p.side * 0.5);
      return;
    }
    if (inp.wasPressed(...LOFT_KEYS)) {
      const to = this.pickReceiver(p, aim);
      if (to) throughBall(w, p, to);
      else passIntoSpace(w, p, aim, 0.8);
      return;
    }
    if (inp.wasPressed(...LOB_KEYS)) {
      // A lofted pass over the top to the teammate in the aim.
      const to = this.pickReceiver(p, aim);
      if (to) passTo(w, p, to, 0.7, true);
      else passIntoSpace(w, p, aim, 1);
    }
  }

  /**
   * The human's own throw-in, corner or goal kick: aim, then J / A for a short one (hold for a
   * firmer ball), L / Y or U / B for a long one, or K / X to cross a corner into the box.
   * Returns the choice for the set piece to carry out, or null while the human is still aiming.
   */
  setPieceInput(r, dt) {
    const inp = this.input;
    const p = r.taker;
    const { ix, iz } = this.readMove();
    const aim = this.aimDirection(p, ix, iz);
    this.lastAim = aim;
    if (aim.point || ix || iz || this.input.pad?.aim.x || this.input.pad?.aim.z) p.turnToward(Math.atan2(aim.x, aim.z), dt);
    const thrown = r.kind === 'throw';
    if (inp.wasPressed(...PASS_KEYS)) this.charge = { kind: 'pass', t: 0 };
    if (this.charge) this.charge.t += dt;
    if (this.charge && (inp.wasReleased(...PASS_KEYS) || this.charge.t > 1.1)) {
      const power = clamp(this.charge.t / 0.9, 0, 1);
      this.charge = null;
      const len = 6 + power * 10;
      return { type: thrown ? 'throw' : 'pass', to: this.pickReceiver(p, aim), point: aim.point ?? { x: p.pos.x + aim.x * len, z: p.pos.z + aim.z * len }, power };
    }
    const cross = r.kind === 'corner' && inp.wasPressed(...SHOOT_KEYS);
    if (inp.wasPressed(...LOFT_KEYS) || inp.wasPressed(...LOB_KEYS) || cross) {
      this.charge = null;
      return { type: thrown ? 'throwLong' : 'loft', to: aim.point && cross ? null : this.pickReceiver(p, aim), point: aim.point ?? { x: p.pos.x + aim.x * 18, z: p.pos.z + aim.z * 18 }, power: 1 };
    }
    return null;
  }

  /** While the other side takes a set piece, the human may move their player into position. */
  moveOnly(p, dt) {
    const { ix, iz } = this.readMove();
    const sprint = this.input.isDown(...SPRINT_KEYS);
    p.moveWithInput(ix, iz, sprint, dt, false);
    if (ix === 0 && iz === 0 && p.speed < 0.6) {
      const ball = this.world.ball;
      p.turnToward(Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), dt);
    }
  }

  offBall(p, ix, iz, sprint, dt) {
    const w = this.world;
    const inp = this.input;
    const ball = w.ball;
    this.charge = null;
    this.lastAim = this.aimDirection(p, ix, iz);
    if (p.busy) return;
    const car = ball.owner && ball.owner.team !== p.team ? ball.owner : null;

    if (inp.wasPressed(...SLIDE_KEYS)) {
      if (car) p.heading = Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z);
      slideTackle(w, p);
      return;
    }
    if (inp.wasPressed(...PRESS_CALL_KEYS)) {
      this.team.pressCall = 3.5;
      w.events.push({ type: 'pressCall', team: this.team.id });
    }
    if (inp.wasPressed(...KEEPER_KEYS)) {
      this.team.keeperCall = 1.6;
      w.events.push({ type: 'keeperCall', team: this.team.id });
    }
    const pressing = inp.isDown(...PASS_KEYS) && (car || !ball.owner);
    if (inp.wasPressed(...PASS_KEYS) && car && flatDist(p.pos, ball.pos) < BODY.tackleRange) {
      tackle(w, p);
      return;
    }
    if (pressing && ix === 0 && iz === 0) {
      // Hold to press: run at the ball (and tackle when in reach).
      p.moveToward(ball.pos.x, ball.pos.z, true, dt);
      if (car && flatDist(p.pos, ball.pos) < BODY.tackleRange * 0.85 && p.tackleLock <= 0) tackle(w, p);
      return;
    }
    const pass = w.pendingPass;
    if (pass && pass.to === p && ix === 0 && iz === 0) {
      // Receiving with no input: step in to meet the ball.
      p.moveToward(pass.point.x, pass.point.z, sprint, dt);
      return;
    }
    p.moveWithInput(ix, iz, sprint, dt, false);
    if (ix === 0 && iz === 0 && p.speed < 0.6) p.turnToward(Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), dt);
  }
}

/** Whether a point is inside the playing area (used to keep the aim marker on the grass). */
export const onPitch = (pt) => Math.abs(pt.x) <= PITCH.length / 2 + 1 && Math.abs(pt.z) <= PITCH.width / 2 + 1;
