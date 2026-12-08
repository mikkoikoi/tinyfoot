// Runs matches of the real simulation in Node, without a browser, to tune the balance:
// goals, shots, saves, passes and stamina per match over several seeds.
// Usage: node tools/simNode.mjs [matches] [firstSeed]

import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

const three = pathToFileURL(new URL('../game/vendor/three.module.min.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')).href;
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) { if (s === 'three') return { url: ${JSON.stringify(three)}, shortCircuit: true }; return next(s, c); }`),
);

const { createWorld } = await import('../game/src/match/world.js');
const { setupKickoff, stepMatch } = await import('../game/src/match/matchFlow.js');
const { SIM_STEP } = await import('../game/src/config.js');

const matches = Number(process.argv[2] ?? 4);
const first = Number(process.argv[3] ?? 1);
const totals = { goals: 0, shots: 0, onTarget: 0, saves: 0, dives: 0, passes: 0, passesDone: 0, tackles: 0, restarts: 0 };
for (let s = first; s < first + matches; s++) {
  const w = createWorld({ seed: s });
  setupKickoff(w, 'home');
  const count = { saves: 0, dives: 0, restarts: 0, shotDist: [] };
  let steps = 0;
  while (w.match.phase !== 'fulltime' && steps < 60 * 60 * 12) {
    stepMatch(w, null, SIM_STEP);
    for (const e of w.events) {
      if (e.type === 'save') count.saves++;
      if (e.type === 'dive') count.dives++;
      if (e.type === 'restart') count.restarts++;
      if (e.type === 'shot') count.shotDist.push(Math.round(Math.hypot(30 * e.player.side - w.ball.pos.x, w.ball.pos.z)));
    }
    w.events = [];
    steps++;
  }
  const m = w.match;
  const st = m.stats;
  console.log(`seed ${s}: ${m.score.home}-${m.score.away} (${m.phase} ${m.clock.toFixed(0)}') shots ${st.home.shots}/${st.away.shots} on ${st.home.onTarget}/${st.away.onTarget} saves ${count.saves} dives ${count.dives} passes ${st.home.passesDone}/${st.home.passes} ${st.away.passesDone}/${st.away.passes} tackles ${st.home.tackles}/${st.away.tackles} restarts ${count.restarts} poss ${m.possessionShare('home')}% shotDist ${count.shotDist.join(',')}`);
  totals.goals += m.score.home + m.score.away;
  totals.shots += st.home.shots + st.away.shots;
  totals.saves += count.saves;
}
console.log(totals);
