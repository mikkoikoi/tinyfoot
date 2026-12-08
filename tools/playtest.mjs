// Plays whole matches in the browser with the computer on both sides, fast-forwarded, and
// reports the result, the statistics and any page error: proof that a match runs from
// kick-off to the final whistle. Usage: node tools/playtest.mjs [seed] [speed]

import { launch } from './browser.mjs';

const seed = process.argv[2] ?? '7';
const speed = process.argv[3] ?? '10';
const b = await launch();
try {
  await b.goto(`http://localhost:8080/?auto=1&speed=${speed}&seed=${seed}`);
  const start = Date.now();
  const done = await b.waitFor("window.__tinyfoot && window.__tinyfoot.world.match.phase === 'fulltime'", 240000);
  const report = await b.eval(`(() => {
    const m = window.__tinyfoot.world.match;
    return JSON.stringify({ phase: m.phase, clock: m.clock.toFixed(1), score: m.score, goals: m.goals.map(g => g.minute + ' ' + g.team + ' ' + (g.scorer && g.scorer.name)), stats: m.stats,
      stamina: window.__tinyfoot.world.players.map(p => p.name + ':' + p.stamina.toFixed(2)).join(' ') });
  })()`);
  console.log(`finished=${done} in ${((Date.now() - start) / 1000).toFixed(0)}s`);
  console.log(report);
  if (b.logs.length) console.log(b.logs.slice(0, 20).join('\n'));
} finally {
  b.close();
}
