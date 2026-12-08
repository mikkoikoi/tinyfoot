// The broadcast camera. It stands high on the near touchline near halfway and pans and zooms
// like a TV gantry camera rather than riding behind a player:
// - kickoff, half time: centred, wide, the whole pitch and both goals in frame;
// - our attack (the human side going right): framing slides right, ahead of the ball, so the
//   goal being attacked comes into view;
// - defending (the opponent going left at our goal): framing slides left;
// - goals and full time: a closer shot on the celebration.
// Every target is eased with time constants, so it never snaps.

import * as THREE from 'three';
import { PITCH } from '../config.js';
import { clamp, damp, flatDist } from '../core/mathUtil.js';
import { possessionTeam } from '../match/world.js';

const HALF_L = PITCH.length / 2;

export const CAMERA_MODES = {
  wide: 'WIDE · KICK-OFF',
  attack: 'ATTACK CAM  ▶',
  defend: '◀  DEFEND CAM',
  follow: 'FOLLOW CAM',
  goal: 'GOAL CAM',
  final: 'FULL-TIME CAM',
};

export class BroadcastCamera {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(30, aspect, 0.5, 600);
    this.center = new THREE.Vector3(0, 0, 0);
    this.dist = 74;
    this.elev = 0.7;
    this.mode = 'wide';
    this.lean = 0; // -1 defend .. +1 attack, eased, for the HUD indicator
    this.shake = 0;
    this.lastTeam = null;
    this.orbit = 0;
    this.raycaster = new THREE.Raycaster();
    this.ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.apply();
  }

  /** Jump straight to the current targets (used when a screenshot or a new match starts). */
  snap(world) {
    this.update(world, 10, true);
  }

  update(world, dt, snap = false) {
    const m = world.match;
    const ball = world.ball;
    const phase = m.phase;
    let cx = 0;
    let cz = 0.5;
    let dist = 74;
    let elev = 0.72;
    let mode = 'wide';
    let lean = 0;

    if (phase === 'title') {
      this.orbit += dt * 0.08;
      cx = Math.sin(this.orbit) * 6;
      dist = 66;
      elev = 0.62;
    } else if (phase === 'kickoff' || phase === 'halftime') {
      mode = 'wide';
    } else if (phase === 'goal' || phase === 'fulltime') {
      mode = phase === 'goal' ? 'goal' : 'final';
      const scorer = m.lastGoal?.scorer;
      const focus = phase === 'goal' && scorer ? scorer.pos : ball.pos;
      const k = clamp(m.phaseTime / 1.2, 0, 1);
      cx = clamp(focus.x * (0.4 + 0.45 * k), -HALF_L + 8, HALF_L - 8);
      cz = clamp(focus.z * 0.6, -6, 8);
      dist = phase === 'goal' ? 52 - 20 * k : 46;
      elev = 0.6;
      if (phase === 'fulltime') {
        // Frame the winners' celebration left of centre, leaving room for the result card.
        const s = m.score;
        const win = s.home === s.away ? null : world.teams[s.home > s.away ? 'home' : 'away'];
        const lead = win ? win.players.find((p) => p.role === 'FW') : null;
        const fx = lead ? lead.pos.x : 0;
        const fz = lead ? lead.pos.z : 0;
        cx = clamp(fx + 8, -HALF_L + 6, HALF_L - 2);
        cz = clamp(fz * 0.7, -6, 9);
        dist = 33;
        elev = 0.5;
      }
    } else {
      const poss = possessionTeam(world) ?? ball.lastTouch?.team.id ?? this.lastTeam;
      if (poss) this.lastTeam = poss;
      const humanSide = world.teams[world.humanTeam].side;
      const bx = ball.pos.x;
      if (poss === world.humanTeam) {
        mode = 'attack';
        lean = humanSide;
        cx = clamp(bx + 9 * humanSide, -HALF_L + 15, HALF_L - 15);
      } else if (poss) {
        mode = 'defend';
        lean = -humanSide;
        cx = clamp(bx - 9 * humanSide, -HALF_L + 15, HALF_L - 15);
      } else {
        mode = 'follow';
        cx = clamp(bx, -HALF_L + 15, HALF_L - 15);
      }
      // Smart framing: widen to keep the ball, the controlled player and the nearest threat in shot.
      let spread = 0;
      const ctrl = world.controlled;
      if (ctrl) spread = Math.max(spread, flatDist(ctrl.pos, ball.pos));
      spread = Math.min(spread, 22);
      dist = clamp(41 + spread * 0.65 + ball.pos.y * 1.5, 41, 56);
      cz = clamp(ball.pos.z * 0.42, -6, 6.5);
      elev = 0.63;
      // A throw-in or corner on the near touchline: come down to keep the taker in shot.
      const r = world.match.phase === 'restart' ? world.match.restart : null;
      if (r && r.taker.pos.z > 8) {
        cz = clamp(r.taker.pos.z * 0.62, -6, 12);
        dist = Math.max(dist, 45);
      }
    }
    this.mode = mode;

    if (snap) {
      this.center.set(cx, 0, cz);
      this.dist = dist;
      this.elev = elev;
      this.lean = lean;
    } else {
      this.center.x = damp(this.center.x, cx, mode === 'goal' ? 0.5 : 0.85, dt);
      this.center.z = damp(this.center.z, cz, 1.0, dt);
      this.dist = damp(this.dist, dist, 1.1, dt);
      this.elev = damp(this.elev, elev, 1.2, dt);
      this.lean = damp(this.lean, lean, 0.6, dt);
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.apply(world.time ?? 0);
  }

  apply(time = 0) {
    const c = this.center;
    // A gantry camera near halfway: it moves along the touchline less than it pans.
    const camX = c.x * 0.62;
    const sx = this.shake > 0 ? Math.sin(time * 53) * this.shake * 0.35 : 0;
    const sy = this.shake > 0 ? Math.cos(time * 47) * this.shake * 0.25 : 0;
    this.camera.position.set(camX + sx, Math.sin(this.elev) * this.dist + sy, c.z + Math.cos(this.elev) * this.dist);
    this.camera.lookAt(c.x, 0, c.z - 1.5);
  }

  bump(amount) {
    this.shake = Math.max(this.shake, amount);
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** The point on the grass under normalised screen coordinates, or null. */
  pickGround(ndcX, ndcY) {
    this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.ground, hit) ? { x: hit.x, z: hit.z } : null;
  }
}
