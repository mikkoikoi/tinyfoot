// Decisions of computer-run outfielders. Off the ball they follow the team plan (press,
// mark, support, receive, chase). On the ball they weigh a shot, every pass (lane safety,
// progress, how open the receiver is) and a dribble into space, then commit for a moment.

import { BODY, GOAL, PITCH } from '../config.js';
import { clamp, flatDist, pointSegment } from '../core/mathUtil.js';
import { attackGoalX } from '../match/world.js';
import { canChallenge, passTo, shoot, tackle, throughBall } from './playerActions.js';

const HALF_L = PITCH.length / 2;
const HALF_W = PITCH.width / 2;

export function updateOutfieldAI(world, p, dt) {
  if (p.busy) return;
  const ball = world.ball;
  if (ball.owner === p) {
    carrierThink(world, p, dt);
    return;
  }
  const a = p.assignment;
  const tgt = p.target;
  const far = flatDist(p.pos, tgt);
  const urgent = a === 'press' || a === 'chase' || a === 'receive';
  const sprint = (urgent && p.stamina > 0.2 && far > 1.2) || far > 9;
  p.moveToward(tgt.x, tgt.z, sprint, dt);
  if (p.speed < 0.6) p.turnToward(Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), dt);

  // Tackle when a pressing defender is in reach of an opposing carrier.
  const car = ball.owner;
  if (car && car.team !== p.team && (a === 'press' || a === 'jockey' || a === 'mark') && p.tackleLock <= 0 && canChallenge(world)) {
    const d = flatDist(p.pos, ball.pos);
    // Against the human's dribbler the computer is a little more patient, so skill on the ball pays.
    const eager = (a === 'press' ? 3.2 : 1.2) * (p.team.humanControlled ? 0.8 : world.difficulty) * (car.controlled ? 0.5 : 1);
    if (d < BODY.tackleRange * 0.85 && world.rng.next() < eager * dt) tackle(world, p);
  }
}

function carrierThink(world, p, dt) {
  const ball = world.ball;
  const s = p.side;
  const team = p.team;
  const opp = team.opponent;
  const gx = attackGoalX(team);
  const rng = world.rng;
  p.thinkTimer -= dt;

  let pressure = Infinity;
  for (const o of opp.players) pressure = Math.min(pressure, flatDist(o.pos, p.pos));

  if (p.thinkTimer <= 0 && p.holdTime > 0.18) {
    p.thinkTimer = 0.16 + rng.next() * 0.14;
    const options = [];

    // Shot.
    const dGoal = Math.hypot(gx - ball.pos.x, ball.pos.z);
    if (dGoal < 21) {
      const keeper = opp.players.find((o) => o.isKeeper);
      const aimZ = clamp((keeper && keeper.pos.z > 0 ? -1 : 1) * (GOAL.halfWidth - 0.75) + (rng.next() - 0.5), -3, 3);
      let blocked = 0;
      for (const o of opp.players) {
        if (o.isKeeper) continue;
        if (pointSegment(o.pos, ball.pos, { x: gx, z: aimZ }).dist < 1.1) blocked++;
      }
      const angle = Math.abs(ball.pos.z) / Math.max(1, Math.abs(gx - ball.pos.x));
      const score = 1.45 * (1 - dGoal / 22) - blocked * 0.3 - Math.max(0, angle - 0.9) * 0.8 + (dGoal < 16 ? 0.35 : 0) + (dGoal < 11 ? 0.45 : 0);
      options.push({ score, run: () => shoot(world, p, aimZ, clamp(0.42 + dGoal / 32, 0.4, 0.95), (rng.next() - 0.5) * 0.6) });
    }

    // Passes.
    for (const t of team.players) {
      if (t === p) continue;
      const dist = flatDist(t.pos, p.pos);
      if (dist < 3.5) continue;
      if (t.isKeeper && (pressure > 2.5 || p.pos.x * s > -8)) continue;
      let lane = Infinity;
      let open = Infinity;
      for (const o of opp.players) {
        const ps = pointSegment(o.pos, p.pos, t.pos);
        if (ps.t > 0.08) lane = Math.min(lane, ps.dist);
        open = Math.min(open, flatDist(o.pos, t.pos));
      }
      const progress = (t.pos.x - p.pos.x) * s;
      const tGoal = Math.hypot(gx - t.pos.x, t.pos.z);
      const lofted = lane < 1.3;
      if (lofted && dist < 10) continue;
      let score = 0.055 * progress + 0.11 * Math.min(open, 6) + 0.14 * Math.min(lane, 4) - 0.01 * dist + (tGoal < 17 ? 0.25 : 0);
      if (lofted) score -= 0.3;
      if (pressure < 2) score += 0.25;
      options.push({ score, run: () => passTo(world, p, t, clamp(dist / 25, 0.2, 0.9), lofted) });
      // Through ball for a runner with grass ahead.
      if (t.role === 'FW' || t.role === 'WL' || t.role === 'WR') {
        const behind = opp.players.every((o) => o.isKeeper || (o.pos.x - t.pos.x) * s < 1 || Math.abs(o.pos.z - t.pos.z) > 6);
        if (behind && progress > 2 && (t.pos.x * s) < HALF_L - 8) {
          options.push({ score: score + 0.3, run: () => throughBall(world, p, t) });
        }
      }
    }

    // Dribble into space.
    let space = 8;
    for (const o of opp.players) {
      const ahead = (o.pos.x - p.pos.x) * s;
      if (ahead > -0.5 && ahead < 8 && Math.abs(o.pos.z - p.pos.z) < 3.5) space = Math.min(space, flatDist(o.pos, p.pos));
    }
    const dribbleScore = 0.3 + 0.06 * space - (pressure < 1.8 ? 0.5 : 0) - (p.holdTime > 2.5 ? 0.3 : 0);
    options.push({ score: dribbleScore, run: null });

    const noise = 0.18 / world.difficulty;
    let best = null;
    let bestScore = -Infinity;
    for (const o of options) {
      const sc = o.score + (rng.next() - 0.5) * noise;
      if (sc > bestScore) {
        bestScore = sc;
        best = o;
      }
    }
    if (best && best.run) {
      best.run();
      return;
    }
  }

  // Dribble: toward goal, bending away from the nearest defender in front and off the touchline.
  let dx = gx - p.pos.x;
  let dz = -p.pos.z * 0.4;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len;
  dz /= len;
  for (const o of opp.players) {
    const ox = o.pos.x - p.pos.x;
    const oz = o.pos.z - p.pos.z;
    const d = Math.hypot(ox, oz);
    if (d < 4.5 && ox * s > -1) {
      const push = (4.5 - d) / 4.5;
      dz -= Math.sign(oz || 1) * push * 1.4;
      dx -= (ox / d) * push * 0.3;
    }
  }
  if (Math.abs(p.pos.z) > HALF_W - 3) dz -= Math.sign(p.pos.z) * 0.8;
  const l2 = Math.hypot(dx, dz) || 1;
  const sprint = p.stamina > 0.45 && pressure > 2.5;
  p.moveWithInput(dx / l2, dz / l2, sprint, dt, true);
}
