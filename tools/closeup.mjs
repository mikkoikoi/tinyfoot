// Renders a close look at the chibi players (development check of the models), from a
// camera placed by hand. Usage: node tools/closeup.mjs out.jpg [x y z tx ty tz]
import { writeFileSync } from 'node:fs';
import { launch } from './browser.mjs';
const [out, ...nums] = process.argv.slice(2);
const [x, y, z, tx, ty, tz] = nums.length ? nums.map(Number) : [-3, 3.2, 9, -3, 1.8, 0];
const b = await launch();
try {
  await b.goto('http://localhost:8080/?shot=kickoff&seed=7');
  await b.waitFor('window.__shotReady === true', 60000);
  await b.eval(`(() => { const c = window.__tinyfoot.camera; c.update = () => {}; c.camera.position.set(${x},${y},${z}); c.camera.lookAt(${tx},${ty},${tz}); c.camera.fov = 35; c.camera.updateProjectionMatrix();
    const w = window.__tinyfoot.world; w.players.forEach((p, i) => { p.pos.set(-12 + (i % 5) * 3, 0, i < 5 ? 0 : 3); p.heading = 0.25; p.vel.set(0,0,0); });
    document.getElementById('hud').style.display = 'none'; })()`);
  await new Promise((r) => setTimeout(r, 1500));
  writeFileSync(out, await b.screenshot(90));
  console.log(b.logs.join('\n'));
} finally { b.close(); }
