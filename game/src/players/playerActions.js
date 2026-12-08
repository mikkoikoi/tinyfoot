// What a footballer can do to the ball: take it, dribble it, pass it (along the ground or
// lofted), shoot it, and win it with a standing or a sliding tackle.

import { BALL, BODY, GOAL, KICK, PITCH, STAMINA } from '../config.js';
import { clamp, flatDist } from '../core/mathUtil.js';
import { attackGoalX } from '../match/world.js';

const dirOf = (p) => ({ x: Math.sin(p.heading), z: Math.cos(p.heading) });

/** The player takes the ball under control. */
export function giveBall(world, player) {
  const ball = world.ball;
  const before = ball.lastTouch;
  const pass = world.pendingPass;
  if (pass) {
    if (pass.from.team === player.team && pass.from !== player) {
      world.match.stats[player.team.id].passesDone++;
      pass.from.stats.passes++;
      world.events.push({ type: 'passDone', from: pass.from, to: player });
    } else if (pass.from.team !== player.team) {
      world.events.push({ type: 'intercept', player });
    }
    world.pendingPass = null;
  }
  ball.owner = player;
  ball.lastTouch = player;
  ball.vel.set(0, 0, 0);
  ball.curl = 0;
  player.holdTime = 0;
  player.thinkTimer = 0.2 + world.rng.next() * 0.25;
  if (before && before.team !== player.team) world.events.push({ type: 'turnover', team: player.team.id, player });
  world.events.push({ type: 'control', player });
}

/** A keeper holding the ball in their own penalty area has it in their hands. */
export function ballInHands(world) {
  const k = world.ball.owner;
  if (!k || !k.isKeeper) return false;
  const gx = -k.side * (PITCH.length / 2);
  return Math.abs(k.pos.x - gx) < PITCH.penaltyDepth && Math.abs(k.pos.z) < PITCH.penaltyWidth / 2;
}

/** Whether the ball may be challenged for: not at a kickoff still on the spot, not in a keeper's hands. */
export function canChallenge(world) {
  return !world.deadBall && !ballInHands(world);
}

/** Keep the ball at the dribbler's feet, a touch ahead, further when sprinting. */
export function updateDribble(world, dt) {
  const ball = world.ball;
  const p = ball.owner;
  if (!p) return;
  const d = dirOf(p);
  const sp = p.speed;
  const touch = BODY.touch + 0.4 * clamp(sp / 8, 0, 1) + (p.sprinting ? 0.3 : 0);
  const pulse = sp > 1 ? Math.max(0, Math.sin(world.time * (6 + sp))) * 0.18 : 0;
  const tx = p.pos.x + d.x * (touch + pulse);
  const tz = p.pos.z + d.z * (touch + pulse);
  const k = 1 - Math.exp(-dt * 22);
  const ox = ball.pos.x;
  const oz = ball.pos.z;
  ball.pos.x += (tx - ball.pos.x) * k;
  ball.pos.z += (tz - ball.pos.z) * k;
  ball.pos.y = BALL.radius;
  ball.vel.set((ball.pos.x - ox) / dt, 0, (ball.pos.z - oz) / dt);
  ball.spinAngle += (Math.hypot(ball.vel.x, ball.vel.z) / BALL.radius) * dt;
  p.holdTime += dt;
}

function release(world, player, vx, vy, vz, kind, curl = 0) {
  const ball = world.ball;
  ball.owner = null;
  const d = dirOf(player);
  ball.pos.x = player.pos.x + d.x * BODY.touch;
  ball.pos.z = player.pos.z + d.z * BODY.touch;
  ball.pos.y = BALL.radius;
  ball.vel.set(vx, vy, vz);
  ball.curl = curl;
  ball.lastTouch = player;
  ball.lastKickKind = kind;
  ball.flightTime = 0;
  player.kickLock = 0.32;
  player.heading = Math.atan2(vx, vz);
  const anim = kind === 'shot' ? 'shoot' : kind === 'loft' ? 'loft' : kind === 'throw' ? 'throw' : 'pass';
  player.startAction(anim, kind === 'shot' ? 0.42 : kind === 'throw' ? 0.45 : 0.3, { lockMove: kind === 'throw' });
  world.events.push({ type: 'kick', kind, player, power: Math.hypot(vx, vz) / 30, x: ball.pos.x, z: ball.pos.z });
}

function insidePitch(pt) {
  pt.x = clamp(pt.x, -PITCH.length / 2 + 1, PITCH.length / 2 - 1);
  pt.z = clamp(pt.z, -PITCH.width / 2 + 1, PITCH.width / 2 - 1);
  return pt;
}

/** Ground or lofted pass toward a point. */
function passToPoint(world, from, point, power, lofted) {
  const ball = world.ball;
  const dx = point.x - ball.pos.x;
  const dz = point.z - ball.pos.z;
  const dist = Math.max(0.5, Math.hypot(dx, dz));
  // A tired passer is less exact.
  const err = (world.rng.next() - 0.5) * (0.02 + (from.tired ? 0.09 : 0) + (lofted ? 0.04 : 0));
  const ang = Math.atan2(dx, dz) + err;
  const ux = Math.sin(ang);
  const uz = Math.cos(ang);
  if (lofted) {
    const h = clamp(KICK.loftSpeed * 0.6 + dist * 0.42, 10, 21);
    const T = dist / h;
    const vy = (BALL.gravity * T) / 2;
    release(world, from, ux * h, vy, uz * h, 'loft');
  } else {
    const sp = clamp(dist * 0.95 + 5 + power * 6, KICK.passMin, KICK.passMax);
    release(world, from, ux * sp, 0.6, uz * sp, 'pass');
  }
  world.match.stats[from.team.id].passes++;
}

/** Pass to a teammate, leading a runner by where it will be. */
export function passTo(world, from, to, power = 0.5, lofted = false) {
  const dist = flatDist(from.pos, to.pos);
  const travel = lofted ? dist / 14 : dist / 16;
  const lead = insidePitch({ x: to.pos.x + to.vel.x * travel * 0.85, z: to.pos.z + to.vel.z * travel * 0.85 });
  passToPoint(world, from, lead, power, lofted);
  world.pendingPass = { from, to, point: lead, t: 0, lofted };
}

/**
 * A throw-in: both hands, from in front of the face, landing at the receiver's feet (or at
 * `point` when there is no receiver). power 0..1 makes it a longer, flatter throw.
 */
export function throwBall(world, from, to, point, power = 0.5) {
  const ball = world.ball;
  const aim = to ? insidePitch({ x: to.pos.x + to.vel.x * 0.5, z: to.pos.z + to.vel.z * 0.5 }) : insidePitch({ x: point.x, z: point.z });
  const h0 = 1.95;
  const sx = from.pos.x + Math.sin(from.heading) * 0.95;
  const sz = from.pos.z + Math.cos(from.heading) * 0.95;
  const dx = aim.x - sx;
  const dz = aim.z - sz;
  const dist = Math.max(1, Math.hypot(dx, dz));
  const err = (world.rng.next() - 0.5) * 0.05;
  const ang = Math.atan2(dx, dz) + err;
  const sp = clamp(dist * 0.85 + 4 + power * 3, 7, 16);
  const T = dist / sp;
  const vy = (0.7 - h0 + 0.5 * BALL.gravity * T * T) / T;
  release(world, from, Math.sin(ang) * sp, vy, Math.cos(ang) * sp, 'throw');
  ball.pos.set(sx, h0, sz);
  world.match.stats[from.team.id].passes++;
  world.pendingPass = to ? { from, to, point: aim, t: 0, lofted: true } : null;
}

/** Through ball into the space ahead of a runner. */
export function throughBall(world, from, to) {
  const ahead = 5.5;
  const pt = insidePitch({ x: to.pos.x + to.side * ahead + to.vel.x * 0.6, z: to.pos.z + to.vel.z * 0.6 });
  passToPoint(world, from, pt, 0.7, flatDist(from.pos, pt) > 13);
  world.pendingPass = { from, to, point: pt, t: 0, lofted: true };
}

/**
 * Shoot at the goal `from` attacks. aimZ picks the spot across the goal mouth; power (0..1)
 * makes it faster and makes it rise. Returns whether it was on target as struck.
 */
export function shoot(world, from, aimZ, power, curlInput = 0) {
  const ball = world.ball;
  const gx = attackGoalX(from.team);
  const dx = gx - ball.pos.x;
  const dz = aimZ - ball.pos.z;
  const dist = Math.hypot(dx, dz);
  const s = from.spec;
  const speed = (KICK.shotBase + KICK.shotBoost * power) * s.power * (from.tired ? 0.86 : 1);
  // Error grows when tired, when over-hit, from far out, and with a defender in the shooter's face.
  let pressure = 0;
  for (const o of from.team.opponent.players) {
    if (!o.isKeeper && flatDist(o.pos, from.pos) < 2.6) pressure = 0.05;
  }
  const spread = 0.05 + (from.tired ? 0.06 : 0) + Math.max(0, power - 0.85) * 0.3 + dist * 0.0032 + pressure;
  const err = (world.rng.next() + world.rng.next() - 1) * spread * 1.4;
  const ang = Math.atan2(dx, dz) + err;
  const T = dist / speed;
  const heightAtGoal = (0.35 + 2.3 * Math.pow(power, 1.6) + (world.rng.next() - 0.5) * 0.4 * power) * (GOAL.height / 2.5);
  const vy = (heightAtGoal - BALL.radius + 0.5 * BALL.gravity * T * T) / T;
  release(world, from, Math.sin(ang) * speed, clamp(vy, KICK.shotLiftBase, 14), Math.cos(ang) * speed, 'shot', curlInput * 6);
  from.spend(STAMINA.shotCost);
  const zAtLine = ball.pos.z + Math.cos(ang) * speed * T;
  const onTarget = Math.abs(zAtLine) < GOAL.halfWidth - 0.1 && heightAtGoal < GOAL.height;
  const st = world.match.stats[from.team.id];
  st.shots++;
  if (onTarget) st.onTarget++;
  world.pendingPass = null;
  world.events.push({ type: 'shot', player: from, power, onTarget });
  return onTarget;
}

/** Standing tackle on the ball carrier in reach. Returns true when it wins the ball. */
export function tackle(world, def) {
  const ball = world.ball;
  const car = ball.owner;
  if (def.tackleLock > 0 || def.busy) return false;
  def.spend(STAMINA.tackleCost);
  def.startAction('tackle', 0.38);
  def.tackleLock = 0.85;
  if (!car || car.team === def.team || flatDist(def.pos, ball.pos) > BODY.tackleRange || !canChallenge(world)) {
    return false;
  }
  // From behind is harder; a sprinting dribbler has the ball further from its feet.
  const toBallX = ball.pos.x - car.pos.x;
  const toBallZ = ball.pos.z - car.pos.z;
  const fromFront = (def.pos.x - car.pos.x) * toBallX + (def.pos.z - car.pos.z) * toBallZ > 0;
  let chance = 0.52 + 0.4 * (def.stamina - car.stamina) + (car.sprinting ? 0.15 : 0) + (fromFront ? 0.08 : -0.18);
  if (car.isKeeper) chance -= 0.3;
  if (world.rng.next() < clamp(chance, 0.12, 0.9)) {
    pokeLoose(world, def, car, 5.5);
    world.match.stats[def.team.id].tackles++;
    def.stats.tackles++;
    world.events.push({ type: 'tackleWin', player: def, victim: car });
    return true;
  }
  world.events.push({ type: 'tackleMiss', player: def });
  return false;
}

/** Sliding tackle in the heading direction: fast and far, but it costs and leaves the slider on the grass. */
export function slideTackle(world, def) {
  if (def.tackleLock > 0 || def.busy) return;
  def.spend(STAMINA.slideCost);
  def.startAction('slide', 0.8, { dirX: Math.sin(def.heading), dirZ: Math.cos(def.heading), hit: false });
  def.tackleLock = 1.3;
  world.events.push({ type: 'slide', player: def });
}

function pokeLoose(world, def, victim, speed) {
  const ball = world.ball;
  ball.owner = null;
  const ang = def.heading + (world.rng.next() - 0.5) * 0.8;
  ball.vel.set(Math.sin(ang) * speed, 1.2, Math.cos(ang) * speed);
  ball.lastTouch = def;
  ball.flightTime = 0;
  world.pendingPass = null;
  if (victim) {
    victim.startAction('stumble', 0.55);
    victim.kickLock = 0.6;
  }
  def.kickLock = 0.05;
}

/** Moves bodies that are locked into an action: slides and keeper dives. */
export function updateActions(world, dt) {
  const ball = world.ball;
  for (const p of world.players) {
    const a = p.action;
    if (!a) continue;
    if (a.name === 'slide') {
      const k = Math.max(0, 1 - a.t / 0.55);
      const sp = 10.5 * k;
      p.vel.set(a.dirX * sp, 0, a.dirZ * sp);
      p.pos.x += p.vel.x * dt;
      p.pos.z += p.vel.z * dt;
      if (!a.hit && ball.pos.y < 1.0 && flatDist(p.pos, ball.pos) < BODY.tackleRange * 0.75 && canChallenge(world)) {
        a.hit = true;
        const car = ball.owner;
        if (!car || car.team !== p.team) {
          pokeLoose(world, p, car && car.team !== p.team ? car : null, 7);
          ball.vel.set(a.dirX * 7, 1.5, a.dirZ * 7);
          if (car) {
            world.match.stats[p.team.id].tackles++;
            p.stats.tackles++;
            world.events.push({ type: 'tackleWin', player: p, victim: car, slide: true });
          }
        }
      }
    } else if (a.name === 'dive') {
      const k = Math.max(0, 1 - a.t / 0.45);
      p.pos.x += a.vx * k * dt;
      p.pos.z += a.vz * k * dt;
      p.vel.set(0, 0, 0);
    } else if (a.name === 'stumble' || a.name === 'tackle') {
      p.vel.multiplyScalar(Math.exp(-dt * 6));
      p.pos.x += p.vel.x * dt;
      p.pos.z += p.vel.z * dt;
    }
  }
}

/**
 * A loose ball goes to the nearest player who can reach it: low enough, close enough, not
 * just kicked by them. Keepers reach further and higher in their own box.
 */
export function resolvePickups(world) {
  const ball = world.ball;
  if (ball.owner || ball.inNet) return;
  let best = null;
  let bestD = Infinity;
  const fast = ball.speed;
  for (const p of world.players) {
    if (p.kickLock > 0 || (p.action && (p.action.name === 'stumble' || p.action.name === 'slide'))) continue;
    const inBox = p.isKeeper && Math.abs(ball.pos.x - -p.side * (PITCH.length / 2)) < 10 && Math.abs(ball.pos.z) < 11.5;
    const keeperReach = p.isKeeper && inBox;
    if (p.isKeeper && p.action?.name === 'dive') continue; // keeperBrain decides a diving keeper's touch
    const maxY = keeperReach ? GOAL.height + 0.2 : 1.3;
    if (ball.pos.y > maxY) continue;
    const reach = keeperReach ? BODY.reach * 1.5 : fast > 17 ? BODY.reach * 0.7 : BODY.reach;
    if (keeperReach && fast > 15) continue;
    const d = flatDist(p.pos, ball.pos);
    if (d < reach && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (best) giveBall(world, best);
}

/** A pass into open grass along `dir` (unit vector), longer with power: for when no teammate is in the aim. */
export function passIntoSpace(world, from, dir, power) {
  const len = 6 + power * 14;
  const pt = insidePitch({ x: from.pos.x + dir.x * len, z: from.pos.z + dir.z * len });
  passToPoint(world, from, pt, power, len > 15);
  world.pendingPass = null;
}
