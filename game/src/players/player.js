// One footballer's body in the simulation: position, velocity, heading, stamina and the
// action it is busy with. Steering (moveToward / moveWithInput) is here; decisions are not.

import * as THREE from 'three';
import { MOVE, PITCH, STAMINA } from '../config.js';
import { angleDelta, clamp, headingOf } from '../core/mathUtil.js';

export class Player {
  constructor(spec, team, slot) {
    this.spec = spec;
    this.team = team; // team record from world.teams
    this.side = team.side; // +1 attacks +x, -1 attacks -x
    this.slot = slot;
    this.role = slot.role;
    this.isKeeper = slot.role === 'GK';
    this.name = spec.name;
    this.number = spec.number;

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.heading = 0; // 0 faces +z
    this.stamina = 1;
    this.sprinting = false;
    this.controlled = false;

    this.action = null; // { name, t, dur, ... } a kick, tackle, slide, dive or stumble in progress
    this.mood = null; // { name: 'celebrate' | 'sad' | 'cheer', t }
    this.kickLock = 0; // seconds before it may touch the ball again after kicking it
    this.tackleLock = 0;
    this.holdTime = 0; // seconds it has had the ball
    this.thinkTimer = 0;
    this.assignment = 'shape';
    this.target = new THREE.Vector3();
    this.stats = { goals: 0, passes: 0, tackles: 0 };
  }

  get speed() {
    return Math.hypot(this.vel.x, this.vel.z);
  }
  get tired() {
    return this.stamina < STAMINA.tiredBelow;
  }
  get busy() {
    return this.action !== null && this.action.lockMove;
  }

  /** Top speed now, from pace, sprint, stamina and whether it has the ball. */
  topSpeed(sprint, withBall) {
    const s = this.spec;
    let v = (sprint && this.stamina > STAMINA.sprintMin ? MOVE.sprint : MOVE.jog) * s.pace;
    if (this.stamina < STAMINA.tiredBelow) v *= 0.7 + 0.3 * (this.stamina / STAMINA.tiredBelow);
    if (withBall) v *= MOVE.dribbleFactor;
    return v;
  }

  /** Accelerate toward a desired ground velocity and integrate. */
  steer(desiredX, desiredZ, sprint, dt) {
    const maxDv = MOVE.accel * dt * (this.isKeeper ? 1.2 : 1);
    let dvx = desiredX - this.vel.x;
    let dvz = desiredZ - this.vel.z;
    const dv = Math.hypot(dvx, dvz);
    if (dv > maxDv) {
      dvx *= maxDv / dv;
      dvz *= maxDv / dv;
    }
    this.vel.x += dvx;
    this.vel.z += dvz;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const lim = { x: PITCH.length / 2 + 2.5, z: PITCH.width / 2 + 2 };
    this.pos.x = clamp(this.pos.x, -lim.x, lim.x);
    this.pos.z = clamp(this.pos.z, -lim.z, lim.z);

    const sp = this.speed;
    this.sprinting = sprint && sp > MOVE.jog * 0.8 && this.stamina > STAMINA.sprintMin;
    if (this.sprinting) this.stamina -= (STAMINA.sprintDrain / this.spec.engine) * dt;
    else this.stamina += (sp < 1.5 ? STAMINA.regenRest : STAMINA.regenJog) * this.spec.engine * dt;
    this.stamina = clamp(this.stamina, 0, 1);

    if (sp > 0.4) this.turnToward(headingOf(this.vel.x, this.vel.z), dt);
  }

  turnToward(angle, dt) {
    const d = angleDelta(this.heading, angle);
    const step = MOVE.turnRate * dt;
    this.heading += clamp(d, -step, step);
  }

  /** Run to a point, slowing to arrive. */
  moveToward(tx, tz, sprint, dt, withBall = false) {
    const dx = tx - this.pos.x;
    const dz = tz - this.pos.z;
    const d = Math.hypot(dx, dz);
    const top = this.topSpeed(sprint, withBall);
    const want = d < 0.15 ? 0 : Math.min(top, d * 3.2);
    this.steer(d > 1e-4 ? (dx / d) * want : 0, d > 1e-4 ? (dz / d) * want : 0, sprint && d > 2, dt);
  }

  /** Run in a direction given by the keyboard (unit or zero vector). */
  moveWithInput(ix, iz, sprint, dt, withBall) {
    const top = this.topSpeed(sprint, withBall);
    this.steer(ix * top, iz * top, sprint && (ix !== 0 || iz !== 0), dt);
  }

  /** Spend stamina on an effort, such as a tackle or a shot. */
  spend(amount) {
    this.stamina = clamp(this.stamina - amount / this.spec.engine, 0, 1);
  }

  startAction(name, dur, extra = {}) {
    this.action = { name, t: 0, dur, lockMove: true, ...extra };
  }

  tickTimers(dt) {
    this.kickLock = Math.max(0, this.kickLock - dt);
    this.tackleLock = Math.max(0, this.tackleLock - dt);
    if (this.action) {
      this.action.t += dt;
      if (this.action.t >= this.action.dur) this.action = null;
    }
    if (this.mood) this.mood.t += dt;
  }
}
