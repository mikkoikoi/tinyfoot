// The ball's flight: gravity, bounces, rolling friction, a little curl, the posts, the crossbar
// and the nets. Who holds it lives here too (owner), but dribbling is moved by playerActions.

import * as THREE from 'three';
import { BALL, GOAL, PITCH } from '../config.js';

const GOAL_LINE = PITCH.length / 2;

export class Ball {
  constructor() {
    this.pos = new THREE.Vector3(0, BALL.radius, 0);
    this.vel = new THREE.Vector3();
    this.curl = 0; // sideways acceleration while airborne or rolling fast
    this.owner = null;
    this.lastTouch = null;
    this.lastKickKind = null;
    this.inNet = 0; // -1 / +1 once it has gone in at that end
    this.spinAngle = 0; // visual roll
    this.flightTime = 0;
  }

  get speed() {
    return Math.hypot(this.vel.x, this.vel.z);
  }
  get airborne() {
    return this.pos.y > BALL.radius + 0.05;
  }

  placeAt(x, z) {
    this.pos.set(x, BALL.radius, z);
    this.vel.set(0, 0, 0);
    this.curl = 0;
    this.owner = null;
    this.inNet = 0;
    this.flightTime = 0;
  }

  /** Free flight for one step. Returns the events it raised (bounces and woodwork). */
  integrate(dt, events) {
    const r = BALL.radius;
    const p = this.pos;
    const v = this.vel;
    this.flightTime += dt;

    if (this.airborne || v.y > 0) {
      v.y -= BALL.gravity * dt;
      const drag = Math.exp(-BALL.airDrag * dt);
      v.x *= drag;
      v.z *= drag;
    } else {
      const f = Math.exp(-BALL.rollFriction * dt * (this.speed > 3 ? 1 : 1.8));
      v.x *= f;
      v.z *= f;
      if (this.speed < 0.08) v.x = v.z = 0;
    }
    // Curl bends the path sideways relative to the direction of travel, fading as it slows.
    if (this.curl !== 0 && this.speed > 4) {
      const sp = this.speed;
      v.x += (-v.z / sp) * this.curl * dt;
      v.z += (v.x / sp) * this.curl * dt;
      this.curl *= Math.exp(-1.4 * dt);
    }

    p.addScaledVector(v, dt);
    this.spinAngle += (this.speed / r) * dt;

    if (p.y < r) {
      p.y = r;
      if (v.y < -1.4) {
        v.y = -v.y * BALL.bounce;
        v.x *= 0.86;
        v.z *= 0.86;
        events.push({ type: 'bounce', strength: Math.min(1, Math.abs(v.y) / 8), x: p.x, z: p.z });
      } else v.y = 0;
    }

    this.collideGoal(Math.sign(p.x) || 1, events);
  }

  /** Posts, crossbar and net of the goal at end `end` (+1 right, -1 left). */
  collideGoal(end, events) {
    const r = BALL.radius;
    const p = this.pos;
    const v = this.vel;
    const lineX = GOAL_LINE * end;
    const pr = GOAL.postRadius;

    // Posts: vertical cylinders at the goal line.
    if (p.y < GOAL.height + pr) {
      for (const pz of [-GOAL.halfWidth, GOAL.halfWidth]) {
        const dx = p.x - lineX;
        const dz = p.z - pz;
        const d = Math.hypot(dx, dz);
        if (d < r + pr && d > 1e-4) {
          const nx = dx / d;
          const nz = dz / d;
          const vn = v.x * nx + v.z * nz;
          if (vn < 0) {
            v.x -= 1.75 * vn * nx;
            v.z -= 1.75 * vn * nz;
            events.push({ type: 'woodwork', x: p.x, z: p.z, y: p.y });
          }
          p.x = lineX + nx * (r + pr);
          p.z = pz + nz * (r + pr);
        }
      }
    }
    // Crossbar: horizontal cylinder along z.
    if (Math.abs(p.z) < GOAL.halfWidth) {
      const dx = p.x - lineX;
      const dy = p.y - GOAL.height;
      const d = Math.hypot(dx, dy);
      if (d < r + pr && d > 1e-4) {
        const nx = dx / d;
        const ny = dy / d;
        const vn = v.x * nx + v.y * ny;
        if (vn < 0) {
          v.x -= 1.7 * vn * nx;
          v.y -= 1.7 * vn * ny;
          events.push({ type: 'woodwork', x: p.x, z: p.z, y: p.y });
        }
        p.x = lineX + nx * (r + pr);
        p.y = GOAL.height + ny * (r + pr);
      }
    }
    // Inside the goal frame: the net stops it.
    const depthIn = (p.x - lineX) * end;
    if (depthIn > 0 && Math.abs(p.z) < GOAL.halfWidth + 0.05 && p.y < GOAL.height) {
      const backDepth = GOAL.depth - r;
      if (depthIn > backDepth) {
        p.x = lineX + backDepth * end;
        if (v.x * end > 0) {
          events.push({ type: 'net', end, strength: Math.min(1, Math.abs(v.x) / 20), z: p.z, y: p.y });
          v.x *= -0.15;
          v.z *= 0.4;
          v.y *= 0.3;
        }
      }
      const side = GOAL.halfWidth - r;
      if (Math.abs(p.z) > side && depthIn > r) {
        p.z = Math.sign(p.z) * side;
        v.z *= -0.2;
      }
      if (p.y > GOAL.height - r && depthIn > r) {
        p.y = GOAL.height - r;
        v.y = Math.min(0, v.y) * 0.2;
      }
    }
  }
}
