// Plays the human side's set pieces in the browser and checks the controller path:
// whistles a throw-in, a corner and a goal kick for the human side, takes each with a real key
// press, then fakes an Xbox pad (navigator.getGamepads) to run with the left stick and take a
// throw-in with A. Saves a screenshot of each set piece waiting to be taken.
// Usage: node tools/setPieceTest.mjs [outDir]

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from './browser.mjs';

const out = process.argv[2] ?? '.';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
const state = () =>
  b.eval(`(() => { const w = window.__tinyfoot.world; const r = w.match.restart; const c = w.controlled; return JSON.stringify({ phase: w.match.phase,
    restart: r && { kind: r.kind, ready: r.ready, taker: r.taker.name }, owner: w.ball.owner && w.ball.owner.name, ball: [w.ball.pos.x.toFixed(1), w.ball.pos.y.toFixed(1), w.ball.pos.z.toFixed(1)],
    ctrl: c && c.name, ctrlPos: c && [c.pos.x.toFixed(1), c.pos.z.toFixed(1)], hint: document.getElementById('setpiece').textContent }); })()`);
const whistle = (kind, team, x, z) =>
  b.eval(`import('/src/match/setPieces.js').then((m) => { const w = window.__tinyfoot.world; w.ball.owner = null; w.pendingPass = null; m.beginRestart(w, '${kind}', '${team}', ${x}, ${z}); return 'ok'; })`);
const tap = async (code, ms = 120) => {
  await b.key(code, 'keyDown');
  await wait(ms);
  await b.key(code, 'keyUp');
};

try {
  await b.goto('http://localhost:8080/');
  await wait(2000);
  await tap('Enter');
  await b.waitFor("window.__tinyfoot.world.match.phase === 'play'", 10000);
  await wait(1500);

  const cases = [
    ['throw', 'home', 4, 18.9, 'KeyJ', 'throw'],
    ['corner', 'home', 29.5, -18.5, 'KeyK', 'corner'],
    ['goalkick', 'home', -25.5, 0, 'KeyL', 'goalkick'],
    ['throw', 'away', -6, -18.9, null, 'away-throw'],
  ];
  for (const [kind, team, x, z, key, name] of cases) {
    await whistle(kind, team, x, z);
    await b.waitFor('(() => { const r = window.__tinyfoot.world.match.restart; return r && r.ready && window.__tinyfoot.world.match.phaseTime > 1.3; })()', 8000);
    await wait(400);
    console.log(`${name} waiting`, await state());
    writeFileSync(join(out, `sp-${name}.jpg`), await b.screenshot(85));
    if (key) await tap(key, key === 'KeyJ' ? 300 : 120);
    await b.waitFor("window.__tinyfoot.world.match.phase !== 'restart'", 12000);
    await wait(250);
    console.log(`${name} taken`, await state());
    writeFileSync(join(out, `sp-${name}-taken.jpg`), await b.screenshot(85));
    await wait(1200);
  }

  // A fake Xbox pad: left stick right for a second, then A at a throw-in.
  await b.eval(`(() => { const pad = { id: 'Fake Xbox pad', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad; navigator.getGamepads = () => [pad]; return 'ok'; })()`);
  const before = await state();
  await b.eval('window.__pad.axes[0] = 1; 1');
  await wait(1000);
  await b.eval('window.__pad.axes[0] = 0; 1');
  console.log('pad run: before', before, 'after', await state());
  await whistle('throw', 'home', -2, -18.9);
  await b.waitFor('(() => { const r = window.__tinyfoot.world.match.restart; return r && r.ready && window.__tinyfoot.world.match.phaseTime > 1.3; })()', 8000);
  await b.eval('window.__pad.buttons[0].pressed = true; 1');
  await wait(250);
  await b.eval('window.__pad.buttons[0].pressed = false; 1');
  await b.waitFor("window.__tinyfoot.world.match.phase !== 'restart'", 5000);
  console.log('pad throw taken', await state());
  if (b.logs.length) console.log(b.logs.filter((l) => !l.includes('favicon')).join('\n'));
} finally {
  b.close();
}
