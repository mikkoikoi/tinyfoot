// Screenshot scenes, staged from real matches: ?shot=kickoff | attack | defend | goal | fulltime.
// A first pass plays the seeded match (computer on both sides) to find the step where the
// moment happens; the shown match then replays the same seed to just before it and runs live
// for the last fraction of a second, so trails, confetti and poses are the game's own.
// When the frame is ready, window.__shotReady is set for the capture tool.

import { SIM_STEP } from './config.js';
import { setupKickoff, stepMatch } from './match/matchFlow.js';
import { createWorld } from './match/world.js';
import { showFulltime } from './ui/screens.js';

export const shotState = { live: 0, frozenFrames: 0, onFrozen: null };

const SCENES = {
  kickoff: { find: null, lead: 0, live: 1.2 },
  // Home strikes a rising shot: catch the ball in flight.
  attack: {
    find: (w, ev) => ev.some((e) => e.type === 'shot' && e.player.team.id === 'home' && e.power > 0.5 && 30 - e.player.pos.x > 12),
    lead: -0.3,
    live: 0.5,
  },
  // The opponents attack our goal and our side presses.
  defend: {
    find: (w) =>
      w.match.phase === 'play' && w.ball.owner && w.ball.owner.team.id === 'away' && w.ball.pos.x < -10 &&
      w.teams.away.players.some((p) => !p.isKeeper && p !== w.ball.owner && p.pos.x < -5) &&
      w.teams.home.players.every((p) => Math.hypot(p.pos.x - w.ball.owner.pos.x, p.pos.z - w.ball.owner.pos.z) > 2.2) &&
      w.teams.home.players.some((p) => p.assignment === 'press' && Math.hypot(p.pos.x - w.ball.pos.x, p.pos.z - w.ball.pos.z) < 6),
    lead: -0.25,
    live: 0.25,
  },
  goal: { find: (w, ev) => ev.some((e) => e.type === 'goal'), lead: 0.9, live: 0.9 },
  fulltime: { find: (w) => w.match.phase === 'fulltime' && w.match.phaseTime > 1.2, lead: 0, live: 0.8 },
};

function findStep(seed, cond, max = 25000) {
  const w = createWorld({ seed });
  setupKickoff(w, 'home');
  for (let i = 0; i < max; i++) {
    stepMatch(w, null, SIM_STEP);
    const ev = w.events;
    w.events = [];
    if (cond(w, ev)) return i;
  }
  return -1;
}

export function stageShot(name, ctx) {
  const { world, camera, followBall } = ctx;
  const scene = SCENES[name] ?? SCENES.kickoff;
  const seed = Number(new URLSearchParams(location.search).get('seed') ?? 7);
  setupKickoff(world, 'home');
  let target = 0;
  if (scene.find) {
    const at = findStep(seed, scene.find);
    target = Math.max(0, at + Math.round(scene.lead / SIM_STEP));
    if (at < 0) console.warn('shot moment not found', name);
  }
  for (let i = 0; i < target; i++) {
    stepMatch(world, null, SIM_STEP);
    if (i > target - 90) followBall();
    else world.events = [];
  }
  followBall();
  camera.snap(world);
  shotState.live = scene.live;
  document.body.classList.add(`shot-${name}`);
  if (name === 'fulltime') shotState.onFrozen = () => showFulltime(world, () => {});
}
