// Team shape: where each outfielder should stand given the ball and who has it. It names one
// presser (two on a called double press or a touchline trap), the receiver of a pass, a chaser
// for a loose ball, and marks the rest goal-side of the nearest attacker.
// A presser whose stamina is low only jockeys: tired teams stop pressing, so moving the ball
// quickly wears a press out and opens space.

import { PITCH } from '../config.js';
import { clamp, flatDist } from '../core/mathUtil.js';
import { possessionTeam } from '../match/world.js';

const HALF_L = PITCH.length / 2;
const HALF_W = PITCH.width / 2;

/** Sets player.assignment and player.target for every outfielder of `team`. */
export function planTeam(world, team, dt) {
  const ball = world.ball;
  const opp = team.opponent;
  team.pressCall = Math.max(0, team.pressCall - dt);
  team.keeperCall = Math.max(0, (team.keeperCall ?? 0) - dt);
  const poss = possessionTeam(world);
  const s = team.side;
  const lx = ball.pos.x * s; // ball along the team's attack direction
  const lz = ball.pos.z * s;
  const outfield = team.players.filter((p) => !p.isKeeper);
  const pass = world.pendingPass;
  const t = world.time;

  // Default: shape.
  for (const p of outfield) {
    let x;
    let z;
    const slot = p.slot;
    if (poss === team.id) {
      // In possession: push up and stretch wide.
      if (slot.role === 'DEF') {
        x = clamp(lx * 0.5 - 6, -17, 6);
        z = lz * 0.3;
      } else if (slot.role === 'FW') {
        x = clamp(Math.max(lx + 8, 7), 7, HALF_L - 4);
        z = clamp(lz * 0.35 + Math.sin(t * 0.5 + 1.3) * 5, -9, 9);
      } else {
        x = clamp(lx + 1.5 + Math.sin(t * 0.4 + slot.z) * 2.5, -9, HALF_L - 6);
        z = slot.z * 1.25;
      }
    } else {
      // Out of possession: drop and narrow around the ball.
      if (slot.role === 'DEF') {
        x = clamp(lx - 8, -HALF_L + 5, -4);
        z = lz * 0.55;
      } else if (slot.role === 'FW') {
        x = clamp(lx + 3, -6, 10);
        z = lz * 0.5;
      } else {
        x = clamp(lx - 3, -HALF_L + 7, 8);
        z = slot.z * 0.7 + lz * 0.35;
      }
    }
    p.assignment = 'shape';
    p.target.set(x * s, 0, clamp(z * s, -HALF_W + 1.5, HALF_W - 1.5));
  }

  const carrier = ball.owner;
  if (poss === opp.id && carrier) {
    // Pressing: the nearest, then marking.
    const byDist = [...outfield].sort((a, b) => flatDist(a.pos, carrier.pos) - flatDist(b.pos, carrier.pos));
    const presser = byDist[0];
    const trap = Math.abs(carrier.pos.z) > HALF_W - 4.5 || Math.abs(carrier.pos.x) > HALF_L - 5;
    const pressers = [presser];
    if (team.pressCall > 0 || (trap && byDist[1] && byDist[1].stamina > 0.55 && !team.humanControlled)) pressers.push(byDist[1]);
    for (const p of pressers) {
      if (!p) continue;
      if (p.stamina < 0.22 && !p.controlled) {
        // Too tired to press: jockey goal-side instead.
        const gx = -HALF_L * s;
        const dx = gx - carrier.pos.x;
        const dz = -carrier.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        p.assignment = 'jockey';
        p.target.set(carrier.pos.x + (dx / d) * 2.8, 0, carrier.pos.z + (dz / d) * 2.8);
      } else if (carrier.isKeeper || world.deadBall) {
        // The ball is in the keeper's hands or on the kickoff spot: stand off and wait.
        const dx = p.pos.x - carrier.pos.x;
        const dz = p.pos.z - carrier.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        const keep = world.deadBall ? world.deadBall.r + 0.5 : 6;
        p.assignment = 'jockey';
        p.target.set(carrier.pos.x + (dx / d) * keep, 0, carrier.pos.z + (dz / d) * keep);
      } else {
        p.assignment = 'press';
        p.target.set(ball.pos.x + carrier.vel.x * 0.25, 0, ball.pos.z + carrier.vel.z * 0.25);
      }
    }
    // Marking: each other outfielder stands goal-side of the nearest unmarked attacker.
    const attackers = opp.players.filter((a) => !a.isKeeper && a !== carrier);
    const taken = new Set();
    for (const p of outfield) {
      if (pressers.includes(p)) continue;
      let best = null;
      let bd = Infinity;
      for (const a of attackers) {
        if (taken.has(a)) continue;
        const d = flatDist(a.pos, p.target);
        if (d < bd) {
          bd = d;
          best = a;
        }
      }
      if (best && bd < 14) {
        taken.add(best);
        const gx = -HALF_L * s;
        const dx = gx - best.pos.x;
        const dz = -best.pos.z * 0.3;
        const d = Math.hypot(dx, dz) || 1;
        const mx = best.pos.x + (dx / d) * 1.6;
        const mz = best.pos.z + (dz / d) * 1.6;
        p.assignment = 'mark';
        p.target.set((mx + p.target.x) / 2 + (mx - p.target.x) * 0.25, 0, (mz + p.target.z) / 2 + (mz - p.target.z) * 0.25);
      }
    }
  } else if (!carrier) {
    if (world.match.phase === 'restart') return; // set pieces place their own players
    if (pass && pass.from.team === team && pass.to && pass.to.team === team) {
      pass.to.assignment = 'receive';
      pass.to.target.set(pass.point.x, 0, pass.point.z);
    } else {
      // Loose ball (or an opponent's pass): the quickest to its landing spot goes for it.
      const look = ballLanding(ball);
      let best = null;
      let bd = Infinity;
      for (const p of outfield) {
        const d = flatDist(p.pos, look) / p.topSpeed(true, false);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      if (best) {
        best.assignment = 'chase';
        best.target.set(look.x, 0, look.z);
      }
    }
  } else if (carrier.team === team) {
    // Support: the nearest teammate offers a short angle.
    let best = null;
    let bd = Infinity;
    for (const p of outfield) {
      if (p === carrier) continue;
      const d = flatDist(p.pos, carrier.pos);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    if (best && bd < 14) {
      const sideZ = Math.sign(best.pos.z - carrier.pos.z) || 1;
      best.assignment = 'support';
      best.target.set(
        clamp(carrier.pos.x - 2.5 * s, -HALF_L + 2, HALF_L - 2),
        0,
        clamp(carrier.pos.z + sideZ * 6, -HALF_W + 1.5, HALF_W - 1.5),
      );
    }
  }
}

/** Where a loose ball will be worth meeting: where it lands, or a little ahead of a rolling one. */
export function ballLanding(ball) {
  const v = ball.vel;
  if (ball.airborne && v.y > -50) {
    const g = 22;
    const tUp = Math.max(0, v.y / g);
    const h = ball.pos.y + (v.y * v.y) / (2 * g);
    const tDown = Math.sqrt(Math.max(0, (2 * (h - 0.3)) / g));
    const tt = tUp + tDown;
    return { x: clamp(ball.pos.x + v.x * tt, -HALF_L, HALF_L), z: clamp(ball.pos.z + v.z * tt, -HALF_W, HALF_W) };
  }
  return { x: clamp(ball.pos.x + v.x * 0.45, -HALF_L, HALF_L), z: clamp(ball.pos.z + v.z * 0.45, -HALF_W, HALF_W) };
}
