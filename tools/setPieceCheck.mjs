// Checks the dead-ball rules in the real simulation, in Node, over whole computer-v-computer
// matches: while a throw-in, corner or goal kick waits nobody wins the ball and the other team
// keeps its distance (outside the box at a goal kick); a keeper with the ball in hand is never
// tackled; a kickoff is not challenged before the ball moves. Prints each restart's outcome.
// Usage: node tools/setPieceCheck.mjs [matches] [firstSeed]

import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

const three = pathToFileURL(new URL('../game/vendor/three.module.min.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')).href;
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) { if (s === 'three') return { url: ${JSON.stringify(three)}, shortCircuit: true }; return next(s, c); }`),
);

const { createWorld } = await import('../game/src/match/world.js');
const { setupKickoff, stepMatch } = await import('../game/src/match/matchFlow.js');
const { ballInHands } = await import('../game/src/players/playerActions.js');
const { SIM_STEP, PITCH } = await import('../game/src/config.js');

const HALF_L = PITCH.length / 2;
const BOX_X = HALF_L - PITCH.penaltyDepth;
const STAND_OFF = { throw: 3.2, corner: 6, goalkick: 6 };

const matches = Number(process.argv[2] ?? 3);
const first = Number(process.argv[3] ?? 1);
let problems = 0;
const tally = {};
for (let s = first; s < first + matches; s++) {
  const w = createWorld({ seed: s });
  setupKickoff(w, 'home');
  let steps = 0;
  let open = null; // the restart being watched
  while (w.match.phase !== 'fulltime' && steps < 60 * 60 * 12) {
    const phaseBefore = w.match.phase;
    const r = w.match.restart;
    const handsBefore = ballInHands(w);
    stepMatch(w, null, SIM_STEP);
    steps++;
    for (const e of w.events) {
      if (e.type === 'restart') open = { kind: e.kind, team: e.team, t: w.time, firstTouch: null, taken: null };
      if (e.type === 'tackleWin' && (phaseBefore === 'restart' || handsBefore)) {
        problems++;
        console.log(`  PROBLEM seed ${s}: ${e.player.name} won the ball during a ${phaseBefore === 'restart' ? 'dead ball' : "keeper's hold"}`);
      }
      if (e.type === 'restartTaken' && open) open.taken = w.time - open.t;
    }
    w.events = [];
    if (phaseBefore === 'restart' && r && w.match.phase === 'restart') {
      if (w.ball.owner) {
        problems++;
        console.log(`  PROBLEM seed ${s}: ${w.ball.owner.name} has the ball during a ${r.kind}`);
      }
      if (r.ready && w.match.phaseTime > 1.6) {
        for (const p of w.teams[r.team].opponent.players) {
          const d = Math.hypot(p.pos.x - r.x, p.pos.z - r.z);
          const inBox = r.kind === 'goalkick' && !p.isKeeper && p.pos.x * Math.sign(r.x) > BOX_X && Math.abs(p.pos.z) < PITCH.penaltyWidth / 2;
          if (d < STAND_OFF[r.kind] - 0.05 || inBox) {
            problems++;
            console.log(`  PROBLEM seed ${s}: ${p.name} at ${d.toFixed(1)} from a ${r.kind}${inBox ? ' inside the box' : ''}`);
          }
        }
      }
    }
    if (open && open.taken !== null && !open.firstTouch && w.ball.owner) {
      open.firstTouch = w.ball.owner.team.id === open.team ? 'kept' : 'lost';
      const key = `${open.kind} ${open.firstTouch}`;
      tally[key] = (tally[key] ?? 0) + 1;
      open = null;
    }
  }
  console.log(`seed ${s}: ${w.match.score.home}-${w.match.score.away} at ${w.match.clock.toFixed(0)}'`);
}
console.log('first touch after each restart:', tally);
console.log(problems ? `${problems} problems` : 'no problems');
process.exitCode = problems ? 1 : 0;
