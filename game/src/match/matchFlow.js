// The referee: runs one simulation step in whatever phase the match is in. Kickoffs, goals
// and celebrations, throw-ins, corners and goal kicks, half time, full time.

import { BALL, BODY, GOAL, MATCH, PITCH, STAMINA } from '../config.js';
import { clamp, flatDist } from '../core/mathUtil.js';
import { updateOutfieldAI } from '../players/aiBrain.js';
import { keeperHome, updateKeeper } from '../players/keeperBrain.js';
import { giveBall, passTo, resolvePickups, updateActions, updateDribble } from '../players/playerActions.js';
import { planTeam } from '../players/teamTactics.js';
import { beginRestart, restartStep } from './setPieces.js';
import { slotPosition } from './world.js';

const HALF_L = PITCH.length / 2;
const HALF_W = PITCH.width / 2;

/** Puts both teams in their halves and the ball on the spot for a kickoff by `teamId`. */
export function setupKickoff(world, teamId) {
  const m = world.match;
  m.kickoffTeam = teamId;
  world.deadBall = null;
  world.ball.placeAt(0, 0);
  world.ball.lastTouch = null;
  world.pendingPass = null;
  for (const p of world.players) {
    const at = slotPosition(p.team, p.slot);
    let x = Math.min(at.x * p.side, -1.2) * p.side; // stay in own half
    let z = at.z;
    if (!p.isKeeper && Math.hypot(x, z) < PITCH.circleRadius + 0.6 && p.team.id !== teamId) {
      x = -(PITCH.circleRadius + 1) * p.side;
    }
    if (p.team.id === teamId && p.role === 'FW') {
      x = -0.75 * p.side;
      z = 0;
    }
    if (p.isKeeper) ({ x, z } = keeperHome(p.team));
    p.pos.set(x, 0, z);
    p.vel.set(0, 0, 0);
    p.heading = p.side > 0 ? Math.PI / 2 : -Math.PI / 2;
    p.action = null;
    p.mood = null;
    p.target.set(x, 0, z);
  }
  m.setPhase('kickoff');
  m.showBanner('KICK OFF', `${world.teams[teamId].name} to start`, MATCH.kickoffPause + 0.4);
}

function startPlayFromKickoff(world) {
  const team = world.teams[world.match.kickoffTeam];
  const taker = team.players.find((p) => p.role === 'FW');
  giveBall(world, taker);
  world.ball.lastTouch = taker;
  // Until the ball moves off the spot, the other team stays outside the centre circle.
  world.deadBall = { x: 0, z: 0, r: PITCH.circleRadius, team: team.id, taker };
  world.match.setPhase('play');
  world.events.push({ type: 'whistle', kind: 'start' });
  // The computer side plays it back to start.
  if (!team.humanControlled) {
    const back = team.players.find((p) => p.role === 'DEF');
    taker.holdTime = 0;
    setTimeout0(world, () => passTo(world, taker, back, 0.4, false), 0.35);
  }
}

/** Runs fn after `delay` seconds of simulation time. */
function setTimeout0(world, fn, delay) {
  (world.timers ??= []).push({ at: world.time + delay, fn });
}

function runTimers(world) {
  if (!world.timers) return;
  const due = world.timers.filter((t) => t.at <= world.time);
  world.timers = world.timers.filter((t) => t.at > world.time);
  for (const t of due) t.fn();
}

/** One fixed simulation step. `human` is the HumanController or null when the computer runs both sides. */
export function stepMatch(world, human, dt) {
  const m = world.match;
  world.time += dt;
  m.phaseTime += dt;
  if (m.banner) {
    m.banner.t += dt;
    if (m.banner.t > m.banner.life) m.banner = null;
  }
  for (const p of world.players) p.tickTimers(dt);
  runTimers(world);

  switch (m.phase) {
    case 'title':
      idleBodies(world, dt);
      break;
    case 'kickoff':
      idleBodies(world, dt);
      if (m.phaseTime > MATCH.kickoffPause) startPlayFromKickoff(world);
      break;
    case 'play':
      m.advanceClock(dt);
      playStep(world, human, dt);
      checkBall(world);
      checkHalfEnd(world);
      break;
    case 'restart':
      restartStep(world, human, dt);
      break;
    case 'goal':
      celebrateStep(world, dt);
      if (m.phaseTime > MATCH.goalPause) {
        if (m.halfOver()) endHalf(world);
        else setupKickoff(world, m.lastGoal.team === 'home' ? 'away' : 'home');
      }
      break;
    case 'halftime':
      idleBodies(world, dt);
      if (m.phaseTime > MATCH.halftimePause) {
        m.half = 2;
        m.clock = 45;
        for (const p of world.players) p.stamina = Math.min(1, p.stamina + STAMINA.halftimeBoost);
        setupKickoff(world, 'away');
      }
      break;
    case 'fulltime':
      celebrateStep(world, dt);
      break;
  }
}

function playStep(world, human, dt) {
  const ball = world.ball;
  const m = world.match;
  updateDeadBall(world);
  if (world.pendingPass) {
    world.pendingPass.t += dt;
    if (world.pendingPass.t > 3) world.pendingPass = null;
  }
  planTeam(world, world.teams.home, dt);
  planTeam(world, world.teams.away, dt);
  if (human) human.update(dt);
  for (const p of world.players) {
    if (p.controlled && human) continue;
    if (p.isKeeper) updateKeeper(world, p, dt);
    else updateOutfieldAI(world, p, dt);
  }
  updateActions(world, dt);
  separatePlayers(world);
  if (ball.owner) {
    updateDribble(world, dt);
    m.stats[ball.owner.team.id].possession += dt;
  } else {
    ball.integrate(dt, world.events);
    resolvePickups(world);
  }
}

/** The kickoff's dead ball: ends once the ball leaves the spot; until then opponents stay out of the circle. */
function updateDeadBall(world) {
  const dead = world.deadBall;
  if (!dead) return;
  const ball = world.ball;
  if (ball.owner !== dead.taker || Math.hypot(ball.pos.x - dead.x, ball.pos.z - dead.z) > 0.9) {
    world.deadBall = null;
    return;
  }
  for (const p of world.players) {
    if (p.team.id === dead.team) continue;
    const dx = p.pos.x - dead.x;
    const dz = p.pos.z - dead.z;
    const d = Math.hypot(dx, dz);
    if (d < dead.r && d > 1e-3) {
      p.pos.x = dead.x + (dx / d) * dead.r;
      p.pos.z = dead.z + (dz / d) * dead.r;
    }
  }
}

/** Bodies do not overlap: any two players closer than BODY.personal are pushed apart. */
function separatePlayers(world) {
  const ps = world.players;
  const min = BODY.personal;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < min && d > 1e-4) {
        const push = (min - d) / 2;
        a.pos.x -= (dx / d) * push;
        a.pos.z -= (dz / d) * push;
        b.pos.x += (dx / d) * push;
        b.pos.z += (dz / d) * push;
      }
    }
  }
}

/** Goal, or out of play for a throw-in, a corner or a goal kick. */
function checkBall(world) {
  const ball = world.ball;
  const m = world.match;
  const p = ball.pos;
  const r = BALL.radius;
  const end = Math.sign(p.x) || 1;
  if (Math.abs(p.x) > HALF_L + r && Math.abs(p.z) < GOAL.halfWidth && p.y < GOAL.height && !ball.inNet) {
    ball.inNet = end;
    const scoringTeam = end > 0 ? 'home' : 'away';
    const toucher = ball.lastTouch;
    const ownGoal = toucher && toucher.team.id !== scoringTeam;
    m.score[scoringTeam]++;
    const minute = m.minuteLabel;
    m.lastGoal = { team: scoringTeam, scorer: toucher, ownGoal, minute };
    m.goals.push(m.lastGoal);
    if (toucher && !ownGoal) toucher.stats.goals++;
    world.pendingPass = null;
    for (const pl of world.players) pl.mood = { name: pl.team.id === scoringTeam ? 'celebrate' : 'sad', t: 0 };
    m.setPhase('goal');
    const who = toucher ? (ownGoal ? `${toucher.name} (own goal)` : `${toucher.name} #${toucher.number}`) : '';
    m.showBanner('GOAL!', `${world.teams[scoringTeam].name} · ${who} · ${minute}`, MATCH.goalPause);
    world.events.push({ type: 'goal', team: scoringTeam, scorer: toucher, end });
    return;
  }
  if (ball.owner) return;
  if (Math.abs(p.z) > HALF_W + r) {
    const team = ball.lastTouch?.team.id === 'home' ? 'away' : 'home';
    beginRestart(world, 'throw', team, clamp(p.x, -HALF_L + 1, HALF_L - 1), Math.sign(p.z) * (HALF_W - 0.1));
  } else if (Math.abs(p.x) > HALF_L + r) {
    const defending = end > 0 ? 'away' : 'home';
    const attacking = defending === 'home' ? 'away' : 'home';
    if (ball.lastTouch?.team.id === defending) {
      beginRestart(world, 'corner', attacking, end * (HALF_L - 0.5), (Math.sign(p.z) || 1) * (HALF_W - 0.5));
      world.events.push({ type: 'nearMiss' });
    } else {
      beginRestart(world, 'goalkick', defending, end * (HALF_L - 4.5), 0);
      if (Math.abs(p.z) < GOAL.halfWidth + 3) world.events.push({ type: 'nearMiss' });
    }
  }
}

function checkHalfEnd(world) {
  const m = world.match;
  if (!m.halfOver()) return;
  const ball = world.ball;
  // Let an attack in flight finish.
  const danger = !ball.owner && ball.speed > 9 && Math.abs(ball.pos.x) > HALF_L - 16;
  if (danger && m.clock < (m.half === 1 ? 47 : 92)) return;
  endHalf(world);
}

function endHalf(world) {
  const m = world.match;
  world.pendingPass = null;
  if (world.ball.owner) world.ball.owner = null;
  if (m.half === 1) {
    m.setPhase('halftime');
    m.showBanner('HALF TIME', `${world.teams.home.short} ${m.score.home} - ${m.score.away} ${world.teams.away.short}`, MATCH.halftimePause);
    world.events.push({ type: 'whistle', kind: 'half' });
  } else {
    m.setPhase('fulltime');
    const win = m.score.home === m.score.away ? null : m.score.home > m.score.away ? 'home' : 'away';
    for (const p of world.players) p.mood = { name: win === null ? 'cheer' : p.team.id === win ? 'celebrate' : 'sad', t: 0 };
    m.showBanner('FULL TIME', '', 1e9);
    world.events.push({ type: 'whistle', kind: 'full' });
    world.events.push({ type: 'fulltime', winner: win });
  }
}

/** Bodies settle and turn to the ball during stoppages. */
function idleBodies(world, dt) {
  const ball = world.ball;
  for (const p of world.players) {
    p.moveToward(p.target.x, p.target.z, false, dt);
    if (p.speed < 0.5) p.turnToward(Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), dt);
  }
  if (!ball.owner) ball.integrate(dt, world.events);
}

/** After a goal or at full time: the scorer runs to the crowd, teammates chase it, the others slump. */
function celebrateStep(world, dt) {
  const m = world.match;
  const ball = world.ball;
  if (!ball.owner) ball.integrate(dt, world.events);
  const goal = m.lastGoal;
  const scorer = m.phase === 'goal' && goal && !goal.ownGoal ? goal.scorer : null;
  const corner = { x: (goal?.team === 'away' ? -1 : 1) * (HALF_L - 6), z: HALF_W - 2.5 };
  for (const p of world.players) {
    const mood = p.mood?.name;
    if (mood === 'celebrate') {
      if (p === scorer || (!scorer && p.role === 'FW')) {
        p.moveToward(corner.x, corner.z, m.phaseTime < 2.4, dt);
      } else if (!p.isKeeper) {
        const lead = scorer ?? p.team.players.find((q) => q.role === 'FW');
        const ang = (p.slot.z + p.slot.x) * 0.3;
        p.moveToward(lead.pos.x + Math.sin(ang) * 1.8, lead.pos.z + Math.cos(ang) * 1.6 - 0.4, true, dt);
      } else p.moveToward(p.pos.x, p.pos.z, false, dt);
      if (p.speed < 0.8) p.turnToward(0, dt); // face the camera and the crowd
    } else {
      p.vel.multiplyScalar(Math.exp(-dt * 3));
      p.pos.x += p.vel.x * dt;
      p.pos.z += p.vel.z * dt;
    }
  }
}
