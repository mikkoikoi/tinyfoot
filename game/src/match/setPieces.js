// Dead balls: throw-ins, corners and goal kicks. The ball is out of play from the whistle until
// the taker throws or kicks it. Nobody can tackle or touch it in that time: the other team has
// to stand off (a few metres at a throw-in, further at a corner, outside the penalty area at a
// goal kick) and marks the receivers instead, while the taking team moves into its routine:
// a short and a long option at a throw-in, runners to the near post, far post and box edge at a
// corner, the defenders split wide at a goal kick. The computer picks the safest good option;
// the human aims and chooses short, long or a cross, or the computer takes it after a while.

import { MATCH, PITCH } from '../config.js';
import { clamp, flatDist } from '../core/mathUtil.js';
import { updateKeeper } from '../players/keeperBrain.js';
import { passIntoSpace, passTo, throwBall } from '../players/playerActions.js';
import { planTeam } from '../players/teamTactics.js';

const HALF_L = PITCH.length / 2;
const HALF_W = PITCH.width / 2;
const BOX_X = HALF_L - PITCH.penaltyDepth;
const BOX_Z = PITCH.penaltyWidth / 2;

/** How far the other team must stand from the ball, by kind of restart. */
const STAND_OFF = { throw: 3.2, corner: 6, goalkick: 6 };
/** How long a human may hold a restart before the computer takes it for them. */
const HUMAN_TIMEOUT = 9;

const LABELS = { throw: 'THROW-IN', corner: 'CORNER', goalkick: 'GOAL KICK' };
const HINTS = {
  throw: 'Aim · J / A throw short · U / B throw long',
  corner: 'Aim · J / A play it short · U / B or K / X cross it in',
  goalkick: 'Aim · J / A pass out short · U / B kick it long',
};

/** Whistles a dead ball: places it and names the taker. */
export function beginRestart(world, kind, teamId, x, z) {
  const m = world.match;
  const team = world.teams[teamId];
  world.ball.placeAt(x, z);
  world.ball.lastTouch = null;
  world.pendingPass = null;
  for (const p of world.players) {
    if (p.action && p.action.name !== 'dive') p.action = null;
  }
  let taker = null;
  if (kind === 'goalkick') taker = team.players.find((p) => p.isKeeper);
  else {
    let bd = Infinity;
    for (const p of team.players) {
      if (p.isKeeper) continue;
      const d = flatDist(p.pos, world.ball.pos);
      if (d < bd) {
        bd = d;
        taker = p;
      }
    }
  }
  const human = team.humanControlled;
  m.restart = { kind, team: teamId, x, z, taker, ready: false, readyAt: 0, human, hint: human ? HINTS[kind] : null };
  m.setPhase('restart');
  m.showBanner(LABELS[kind], team.name, MATCH.restartPause + 0.3);
  world.events.push({ type: 'whistle', kind: 'short' });
  world.events.push({ type: 'restart', kind, team: teamId });
}

/** Where the taker stands for the restart, and which way it faces. */
function takerSpot(r) {
  if (r.kind === 'throw') {
    const out = Math.sign(r.z) || 1;
    return { x: r.x, z: out * (HALF_W + 0.35), face: out > 0 ? Math.PI : 0 };
  }
  // Corner and goal kick: a step behind the ball on the side away from the pitch's middle.
  const bx = -Math.sign(r.x) * 0.9;
  const bz = r.kind === 'corner' ? -Math.sign(r.z) * 0.9 : 0;
  const len = Math.hypot(bx, bz) || 1;
  return { x: r.x - (bx / len) * 1.1, z: r.z - (bz / len) * 1.1, face: Math.atan2(bx, bz) };
}

/** The ball held up in front of the thrower's face. */
function holdBallForThrow(world, taker) {
  const ball = world.ball;
  ball.pos.set(taker.pos.x + Math.sin(taker.heading) * 0.95, 1.95, taker.pos.z + Math.cos(taker.heading) * 0.95);
  ball.vel.set(0, 0, 0);
}

/** One simulation step of a dead ball. */
export function restartStep(world, human, dt) {
  const m = world.match;
  const r = m.restart;
  const ball = world.ball;
  const taking = world.teams[r.team];
  const defending = taking.opponent;
  const taker = r.taker;

  planTeam(world, world.teams.home, dt);
  planTeam(world, world.teams.away, dt);
  arrangeTakingTeam(world, r, taking);
  arrangeDefendingTeam(world, r, defending);

  // The taker goes to the ball.
  const spot = takerSpot(r);
  if (!r.ready) {
    const d = flatDist(taker.pos, spot);
    if (m.phaseTime > 2.2) {
      taker.pos.x += (spot.x - taker.pos.x) * Math.min(1, dt * 6);
      taker.pos.z += (spot.z - taker.pos.z) * Math.min(1, dt * 6);
      taker.vel.set(0, 0, 0);
    } else taker.moveToward(spot.x, spot.z, true, dt);
    if (d < 0.3) {
      r.ready = true;
      r.readyAt = m.phaseTime;
      taker.pos.set(spot.x, 0, spot.z);
      taker.vel.set(0, 0, 0);
      taker.heading = spot.face;
      if (r.kind === 'throw') taker.startAction('throwHold', 1e6, { lockMove: true });
      if (r.human && human) human.setControlled(taker);
    }
  } else {
    taker.vel.set(0, 0, 0);
    taker.pos.set(spot.x, 0, spot.z);
  }
  if (r.ready && r.kind === 'throw') holdBallForThrow(world, taker);

  // Everyone else takes up position; the human may move their own player when defending.
  for (const p of world.players) {
    if (p === taker) continue;
    if (p.isKeeper) updateKeeper(world, p, dt);
    else if (human && p.controlled && !r.human) human.moveOnly(p, dt);
    else {
      p.moveToward(p.target.x, p.target.z, flatDist(p.pos, p.target) > 14, dt);
      if (p.speed < 0.6) p.turnToward(Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), dt);
    }
    if (p.team === defending) keepOut(p.pos, r);
  }

  if (!r.ready || m.phaseTime < MATCH.restartPause) return;
  const waited = m.phaseTime - r.readyAt;
  let choice = null;
  if (r.human && human && waited < HUMAN_TIMEOUT) choice = human.setPieceInput(r, dt);
  else if (waited > 0.55) choice = chooseDelivery(world, r);
  if (choice) deliver(world, r, choice);
}

/** Pushes a point of the defending team out of the zone it may not enter. */
function keepOut(pt, r) {
  const min = STAND_OFF[r.kind];
  const dx = pt.x - r.x;
  const dz = pt.z - r.z;
  const d = Math.hypot(dx, dz);
  if (d < min) {
    const ux = d > 1e-3 ? dx / d : -Math.sign(r.x) || 1;
    const uz = d > 1e-3 ? dz / d : 0;
    pt.x = r.x + ux * min;
    pt.z = r.z + uz * min;
  }
  if (r.kind === 'goalkick') {
    const end = Math.sign(r.x);
    if (pt.x * end > BOX_X - 0.4 && Math.abs(pt.z) < BOX_Z + 0.4) pt.x = end * (BOX_X - 0.4);
  }
  pt.z = clamp(pt.z, -HALF_W + 0.6, HALF_W - 0.6);
}

/** The taking team's routine: who shows for the ball and where. */
function arrangeTakingTeam(world, r, team) {
  const s = team.side;
  const free = team.players.filter((p) => !p.isKeeper && p !== r.taker);
  const into = -(Math.sign(r.z) || 1); // from the touchline into the pitch
  const byDist = [...free].sort((a, b) => flatDist(a.pos, r) - flatDist(b.pos, r));
  const put = (p, x, z, name) => {
    if (!p) return;
    p.assignment = name;
    p.target.set(clamp(x, -HALF_L + 1.5, HALF_L - 1.5), 0, clamp(z, -HALF_W + 1.5, HALF_W - 1.5));
  };
  if (r.kind === 'throw') {
    put(byDist[0], r.x - s * 4.5, r.z + into * 5.5, 'support');
    put(byDist[1], r.x + s * 8, r.z + into * 3, 'support');
  } else if (r.kind === 'corner') {
    const end = Math.sign(r.x);
    const gx = end * HALF_L;
    const near = Math.sign(r.z) || 1;
    const fw = free.find((p) => p.role === 'FW');
    const wings = free.filter((p) => p.role === 'WL' || p.role === 'WR');
    put(fw, gx - end * 3.2, near * 1.6, 'box');
    put(wings[0], gx - end * 5, -near * 2.4, 'box');
    put(wings[1], gx - end * 9.5, near * 4.5, 'support');
    const def = free.find((p) => p.role === 'DEF');
    put(def, end * 3, 0, 'shape');
  } else {
    const end = Math.sign(r.x);
    for (const p of free) {
      if (p.role === 'DEF') put(p, end * (HALF_L - 6.5), (p.slot.z >= 0 ? 1 : -1) * (BOX_Z + 1.5), 'support');
      else if (p.role === 'FW') put(p, end * 2, 0, 'shape');
      else put(p, end * (BOX_X - 6), Math.sign(p.slot.z || 1) * (HALF_W - 4), 'support');
    }
  }
}

/** The defending team marks the receivers goal-side and one player blocks the straight line. */
function arrangeDefendingTeam(world, r, team) {
  const gx = -team.side * HALF_L;
  const outfield = team.players.filter((p) => !p.isKeeper);
  const attackers = team.opponent.players.filter((a) => !a.isKeeper && a !== r.taker);
  const taken = new Set();
  // The blocker: nearest to the ball, between it and goal, at the stand-off distance.
  const byDist = [...outfield].sort((a, b) => flatDist(a.pos, r) - flatDist(b.pos, r));
  const blocker = r.kind === 'goalkick' ? null : byDist[0];
  if (blocker) {
    const dx = gx - r.x;
    const dz = -r.z;
    const d = Math.hypot(dx, dz) || 1;
    blocker.assignment = 'jockey';
    blocker.target.set(r.x + (dx / d) * (STAND_OFF[r.kind] + 0.3), 0, r.z + (dz / d) * (STAND_OFF[r.kind] + 0.3));
  }
  for (const p of outfield) {
    if (p === blocker) continue;
    let best = null;
    let bd = Infinity;
    for (const a of attackers) {
      if (taken.has(a)) continue;
      const d = flatDist(a.target, p.pos);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    if (best) {
      taken.add(best);
      const dx = gx - best.target.x;
      const dz = -best.target.z * 0.3;
      const d = Math.hypot(dx, dz) || 1;
      p.assignment = 'mark';
      p.target.set(best.target.x + (dx / d) * 1.5, 0, best.target.z + (dz / d) * 1.5);
    }
    if (r.kind === 'goalkick') p.target.x = clamp(p.target.x, -HALF_L + 2, HALF_L - 2);
  }
  for (const p of outfield) keepOut(p.target, r);
}

/** The computer's pick: the most open teammate at a sensible range for this restart. */
export function chooseDelivery(world, r) {
  const team = world.teams[r.team];
  const opp = team.opponent;
  const s = team.side;
  const rng = world.rng;
  let best = null;
  let bestScore = -Infinity;
  for (const t of team.players) {
    if (t === r.taker || t.isKeeper) continue;
    let open = Infinity;
    for (const o of opp.players) open = Math.min(open, flatDist(o.pos, t.pos));
    const dist = flatDist(t.pos, r);
    const progress = (t.pos.x - r.x) * s;
    let score;
    let type;
    if (r.kind === 'throw') {
      if (dist > 15) continue;
      score = 0.3 * Math.min(open, 5) - 0.03 * dist + 0.04 * progress;
      type = dist > 8 ? 'throwLong' : 'throw';
    } else if (r.kind === 'corner') {
      const inBox = Math.abs(t.pos.x) > BOX_X && Math.abs(t.pos.z) < BOX_Z;
      score = inBox ? 0.9 + 0.12 * Math.min(open, 4) : 0.25 * Math.min(open, 5) - 0.02 * dist;
      type = inBox ? 'loft' : 'pass';
    } else {
      const short = t.role === 'DEF' && open > 4.5;
      score = short ? 0.6 + 0.1 * open : 0.2 * Math.min(open, 7) + 0.02 * progress;
      type = short ? 'pass' : 'loft';
    }
    score += (rng.next() - 0.5) * 0.35;
    if (score > bestScore) {
      bestScore = score;
      best = { type, to: t, power: 0.55 };
    }
  }
  return best ?? { type: r.kind === 'throw' ? 'throw' : 'loft', to: null, dir: { x: s, z: -Math.sign(r.z) * 0.3 }, power: 0.7 };
}

/**
 * Puts the ball back in play. choice: { type: 'pass' | 'loft' | 'throw' | 'throwLong', to, point, dir, power }.
 * `to` is a teammate or null; without one the ball goes to `point`, or along `dir`.
 */
export function deliver(world, r, choice) {
  const m = world.match;
  const ball = world.ball;
  const t = r.taker;
  const target = choice.to ? choice.to.pos : choice.point ?? { x: t.pos.x + (choice.dir?.x ?? 1) * 10, z: t.pos.z + (choice.dir?.z ?? 0) * 10 };
  t.heading = Math.atan2(target.x - ball.pos.x, target.z - ball.pos.z);
  if (t.action?.name === 'throwHold') t.action = null;
  ball.owner = t;
  ball.lastTouch = t;
  if (choice.type === 'throw' || choice.type === 'throwLong') {
    throwBall(world, t, choice.to ?? null, target, choice.type === 'throwLong' ? 1 : choice.power ?? 0.5);
  } else if (choice.to) {
    passTo(world, t, choice.to, choice.power ?? 0.55, choice.type === 'loft');
  } else {
    const dx = target.x - t.pos.x;
    const dz = target.z - t.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    passIntoSpace(world, t, { x: dx / d, z: dz / d }, choice.type === 'loft' ? 1 : choice.power ?? 0.6);
  }
  t.kickLock = Math.max(t.kickLock, 0.6); // the taker may not play it twice in a row
  m.restart = null;
  m.setPhase('play');
  world.events.push({ type: 'restartTaken', kind: r.kind, team: r.team });
}

