// Takes the entry's screenshots from the running game: for each scene in shots.json it opens
// game/index.html?shot=<scene>, waits for the scene to signal ready, and saves a JPEG under
// screenshots/ at the highest quality that stays under the 256 KiB cap.
// Usage: node tools/captureShots.mjs [baseUrl] [only-name]   (serve game/ first: node serve.ts)

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const base = process.argv[2] ?? 'http://localhost:8080/';
const only = process.argv[3];
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
const outDir = process.env.SHOT_DIR ?? join(root, 'screenshots');
mkdirSync(outDir, { recursive: true });

const b = await launch();
try {
  for (const s of shots) {
    if (only && !s.name.includes(only)) continue;
    b.logs.length = 0;
    await b.goto(base + s.query);
    const ok = await b.waitFor('window.__shotReady === true', 90000);
    let q = 90;
    let img = await b.screenshot(q);
    while (img.length > 250 * 1024 && q > 40) {
      q -= 5;
      img = await b.screenshot(q);
    }
    writeFileSync(join(outDir, s.name), img);
    console.log(`${s.name}: ready=${ok} quality=${q} bytes=${img.length}${b.logs.length ? '\n  ' + b.logs.join('\n  ') : ''}`);
  }
} finally {
  b.close();
}
