// Mashes random keys and mouse buttons at the game for a while (fast-forwarded) and reports
// page errors and how far the match got: a robustness check of every control path.
// Usage: node tools/fuzzInput.mjs [seconds] [speed]

import { launch } from './browser.mjs';

const seconds = Number(process.argv[2] ?? 45);
const speed = process.argv[3] ?? '4';
const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'KeyJ', 'KeyK', 'KeyL', 'Space', 'KeyQ', 'Tab', 'ArrowUp', 'ArrowRight'];
const b = await launch();
try {
  await b.goto(`http://localhost:8080/?speed=${speed}&seed=11`);
  await new Promise((r) => setTimeout(r, 2000));
  await b.key('Enter', 'keyDown');
  await b.key('Enter', 'keyUp');
  const held = new Set();
  const end = Date.now() + seconds * 1000;
  let n = 0;
  while (Date.now() < end) {
    const k = KEYS[Math.floor(Math.random() * KEYS.length)];
    if (held.has(k)) {
      await b.key(k, 'keyUp');
      held.delete(k);
    } else {
      await b.key(k, 'keyDown');
      held.add(k);
    }
    if (Math.random() < 0.2) {
      const x = 200 + Math.random() * 880;
      const y = 150 + Math.random() * 450;
      await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      const button = Math.random() < 0.5 ? 'left' : 'right';
      await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, clickCount: 1 });
      await new Promise((r) => setTimeout(r, 60 + Math.random() * 400));
      await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, clickCount: 1 });
    }
    await new Promise((r) => setTimeout(r, 30 + Math.random() * 250));
    n++;
  }
  for (const k of held) await b.key(k, 'keyUp');
  const s = await b.eval(`(() => { const m = window.__tinyfoot.world.match; return JSON.stringify({ phase: m.phase, half: m.half, clock: m.clock.toFixed(1), score: m.score, home: m.stats.home, away: m.stats.away }); })()`);
  console.log(`inputs=${n}`, s);
  const errs = b.logs.filter((l) => !l.includes('favicon'));
  console.log(errs.length ? errs.join('\n') : 'no page errors');
} finally {
  b.close();
}
