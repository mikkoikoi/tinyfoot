// Goalkeepers: hold the angle between ball and goal, read a shot's line, dive to catch or
// parry it (or dive and miss), claim loose balls in the box and play it out again.

import { BALL, BODY, GOAL, PITCH } from '../config.js';
import { clamp, flatDist } from '../core/mathUtil.js';
import { ownGoalX } from '../match/world.js';
import { giveBall, passTo } from './playerActions.js';

const HALF_L = PITCH.length / 2;

export function updateKeeper(world, k, dt) {
  const ball = world.ball;
  const gx = ownGoalX(k.team);
  const out = -Math.sign(gx); // direction from the goal line into the pitch

  if (ball.owner === k) {
    k.turnToward(out > 0 ? Math.PI / 2 : -Math.PI / 2, dt);
    k.vel.multiplyScalar(0.8);
    if (k.holdTime > 1.1) distribute(world, k);
    return;
  }

  // A dive in progress: does the ball meet the gloves?
  if (k.action && k.action.name === 'dive') {
    const a = k.action;
    if (a.save && !ball.owner && ball.pos.y < GOAL.height + 0.4 && flatDist(k.pos, ball.pos) < 2.5) {
      a.save = false;
      if (ball.speed < 27 || world.rng.next() < 0.35) {
        giveBall(world, k);
        world.events.push({ type: 'save', player: k, kind: 'catch' });
      } else {
        // Parried wide, toward the corner, not back into the six-yard box.
        ball.vel.set(-ball.vel.x * 0.15 + out * 2, 5.5, (Math.sign(ball.pos.z - k.pos.z) || 1) * 13);
        ball.lastTouch = k;
        ball.lastKickKind = 'parry';
        world.pendingPass = null;
        k.kickLock = 0.5;
        world.events.push({ type: 'save', player: k, kind: 'parry' });
      }
    }
    return;
  }
  if (k.busy) return;

  // Read a shot coming at goal.
  const vx = ball.vel.x;
  if (!ball.owner && vx * Math.sign(gx) > 7 && k.readShot !== ball.lastTouch) {
    const t = (gx - ball.pos.x) / vx;
    if (t > 0 && t < 1.4) {
      k.readShot = ball.lastTouch;
      const zAt = ball.pos.z + ball.vel.z * t;
      const yAt = Math.max(BALL.radius, ball.pos.y + ball.vel.y * t - 0.5 * BALL.gravity * t * t);
      if (Math.abs(zAt) < GOAL.halfWidth + 0.7 && yAt < GOAL.height + 0.5) {
        const reach = Math.abs(zAt - k.pos.z);
        const sp = Math.hypot(vx, ball.vel.z, ball.vel.y);
        const skill = k.team.humanControlled ? 1 : world.difficulty;
        const corner = (Math.abs(zAt) > GOAL.halfWidth - 1 ? 0.15 : 0) + (yAt > GOAL.height - 0.9 ? 0.15 : 0);
        const chance = clamp((1.85 - sp / 45 - reach / 10 - corner) * skill, 0.15, 0.9);
        const save = Math.abs(zAt) > GOAL.halfWidth ? false : world.rng.next() < chance;
        const need = zAt - k.pos.z;
        const vz = clamp((need / 0.225) * (save ? 1 : 0.55), -22, 22);
        const toLine = (gx + out * 0.4 - k.pos.x) / 0.225;
        if (Math.abs(need) > 0.9 || yAt > 2.3) {
          k.startAction('dive', 1.0, { vx: toLine * 0.3, vz, save, side: Math.sign(need) || 1, high: yAt > 1.9 });
          world.events.push({ type: 'dive', player: k, save });
        } else if (save) {
          k.startAction('dive', 0.6, { vx: 0, vz: 0, save: true, side: 0, high: yAt > 1.9 });
        }
        return;
      }
    }
  }
  if (!ball.owner && Math.abs(vx) < 3) k.readShot = null;

  // Sent out by the human (Y / I): race to the ball while the call lasts, up to 22 from goal.
  const called = k.team.keeperCall > 0 && Math.hypot(ball.pos.x - gx, ball.pos.z) < 22;
  // Close down a carrier bearing down on goal, and smother the ball at its feet.
  const car = ball.owner && ball.owner.team !== k.team ? ball.owner : null;
  if (called && !ball.owner) {
    k.moveToward(ball.pos.x, ball.pos.z, true, dt);
    return;
  }
  if (car && (called || (Math.hypot(car.pos.x - gx, car.pos.z) < 10 && Math.abs(car.pos.z) < PITCH.penaltyWidth / 2))) {
    const dx = ball.pos.x - gx;
    const dz = ball.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    const rush = Math.max(1.2, l - 1.2);
    k.moveToward(gx + (dx / l) * rush, (dz / l) * rush, true, dt);
    if (flatDist(k.pos, ball.pos) < BODY.tackleRange && k.tackleLock <= 0) {
      k.tackleLock = 1.1;
      k.startAction('dive', 0.7, { vx: 0, vz: 0, save: false, side: Math.sign(dz - k.pos.z) || 1, high: false });
      if (world.rng.next() < 0.5 + 0.3 * (k.stamina - car.stamina)) {
        giveBall(world, k);
        car.startAction('stumble', 0.5);
        world.events.push({ type: 'save', player: k, kind: 'smother' });
      }
    }
    return;
  }

  // Claim a loose, slow ball in the box.
  const inBox = Math.abs(ball.pos.x - gx) < PITCH.penaltyDepth && Math.abs(ball.pos.z) < PITCH.penaltyWidth / 2;
  if (!ball.owner && inBox && ball.speed < 12) {
    const mates = k.team.players.filter((p) => !p.isKeeper);
    const nearest = Math.min(...mates.map((p) => flatDist(p.pos, ball.pos)));
    if (flatDist(k.pos, ball.pos) < nearest + 1) {
      k.moveToward(ball.pos.x, ball.pos.z, true, dt);
      return;
    }
  }

  // Positioning: on the line from goal centre to the ball, coming out as the ball nears.
  const dBall = Math.hypot(ball.pos.x - gx, ball.pos.z);
  const outBy = clamp(0.9 + ((34 - dBall) / 34) * 2.8, 0.7, 3.6);
  const dx = ball.pos.x - gx;
  const dz = ball.pos.z;
  const l = Math.hypot(dx, dz) || 1;
  const tx = gx + (dx / l) * outBy;
  const tz = clamp((dz / l) * outBy * 1.6, -GOAL.halfWidth + 0.4, GOAL.halfWidth - 0.4);
  k.moveToward(tx, tz, flatDist(k.pos, { x: tx, z: tz }) > 3, dt);
  if (k.speed < 1) k.turnToward(Math.atan2(ball.pos.x - k.pos.x, ball.pos.z - k.pos.z), dt);
}

function distribute(world, k) {
  let best = null;
  let bestScore = -Infinity;
  for (const t of k.team.players) {
    if (t === k) continue;
    let open = Infinity;
    for (const o of k.team.opponent.players) open = Math.min(open, flatDist(o.pos, t.pos));
    const dist = flatDist(t.pos, k.pos);
    const score = Math.min(open, 8) - dist * 0.05 + world.rng.next();
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  if (best) passTo(world, k, best, 0.7, flatDist(best.pos, k.pos) > 16);
}

/** Where the keeper of a team stands for a kickoff. */
export const keeperHome = (team) => ({ x: (-HALF_L + 1.2) * team.side, z: 0 });
