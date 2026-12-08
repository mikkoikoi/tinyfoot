// Plays the game through real key presses in the browser: starts from the title card with
// Enter, runs with D, passes with J, charges a shot with K, presses with J, and prints what
// the match recorded after each step, plus screenshots of the title and of a charged shot.
// Usage: node tools/humanTest.mjs [outDir]

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from './browser.mjs';

const out = process.argv[2] ?? '.';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
const state = () =>
  b.eval(`(() => { const w = window.__tinyfoot.world; const c = w.controlled; return JSON.stringify({ phase: w.match.phase, clock: w.match.clock.toFixed(1),
    stats: w.match.stats.home, ctrl: c && c.name, pos: c && [c.pos.x.toFixed(1), c.pos.z.toFixed(1)], stamina: c && c.stamina.toFixed(2), owner: w.ball.owner && w.ball.owner.name }); })()`);
try {
  await b.goto('http://localhost:8080/');
  await wait(2500);
  writeFileSync(join(out, 'title.jpg'), await b.screenshot(85));
  await b.key('Enter', 'keyDown');
  await b.key('Enter', 'keyUp');
  await b.waitFor("window.__tinyfoot.world.match.phase === 'play'", 10000);
  console.log('after kickoff', await state());
  await b.key('KeyD', 'keyDown');
  await b.key('ShiftLeft', 'keyDown');
  await wait(1200);
  await b.key('ShiftLeft', 'keyUp');
  await b.key('KeyD', 'keyUp');
  console.log('after sprint right', await state());
  await b.key('KeyJ', 'keyDown');
  await wait(120);
  await b.key('KeyJ', 'keyUp');
  await wait(1200);
  console.log('after pass', await state());
  for (let i = 0; i < 3; i++) {
    await b.key('KeyD', 'keyDown');
    await wait(700);
    await b.key('KeyD', 'keyUp');
    await b.key('KeyK', 'keyDown');
    await wait(650);
    writeFileSync(join(out, `charge${i}.jpg`), await b.screenshot(85));
    await b.key('KeyK', 'keyUp');
    await wait(900);
    console.log('after shot try', i, await state());
  }
  // Defending: hold J to press.
  await b.key('KeyJ', 'keyDown');
  await wait(2000);
  await b.key('KeyJ', 'keyUp');
  console.log('after press', await state());
  if (b.logs.length) console.log(b.logs.filter((l) => !l.includes('favicon')).join('\n'));
} finally {
  b.close();
}
