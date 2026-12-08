// Drives headless Edge (or Chrome) over the DevTools protocol with Node's own WebSocket:
// opens a page of the game, reports console errors and page exceptions, evaluates
// expressions and captures JPEG screenshots. Development tooling only; not part of game/.

import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
];

export async function launch({ width = 1280, height = 720, port = 9333 } = {}) {
  const { existsSync } = await import('node:fs');
  const exe = process.env.BROWSER ?? CANDIDATES.find((p) => existsSync(p));
  const profile = mkdtempSync(join(tmpdir(), 'tinyfoot-'));
  const proc = spawn(exe, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`, '--hide-scrollbars', '--mute-audio', '--enable-unsafe-swiftshader',
    '--use-angle=d3d11', '--ignore-gpu-blocklist', 'about:blank',
  ], { stdio: 'ignore' });
  let ws;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = j;
  });
  let id = 0;
  const waiting = new Map();
  const logs = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) {
      waiting.get(msg.id)(msg);
      waiting.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      logs.push('EXCEPTION ' + (msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text));
    } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
      logs.push(msg.params.type.toUpperCase() + ' ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      logs.push('LOG ' + msg.params.entry.text + ' ' + (msg.params.entry.url ?? ''));
    }
  };
  const send = (method, params = {}) =>
    new Promise((r) => {
      const n = ++id;
      waiting.set(n, r);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  return {
    logs,
    send,
    async goto(url) {
      await send('Page.navigate', { url });
    },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      return r.result?.result?.value;
    },
    async waitFor(expr, timeoutMs = 30000) {
      const end = Date.now() + timeoutMs;
      while (Date.now() < end) {
        if (await this.eval(expr)) return true;
        await new Promise((r) => setTimeout(r, 200));
      }
      return false;
    },
    async screenshot(quality = 85) {
      const r = await send('Page.captureScreenshot', { format: 'jpeg', quality });
      return Buffer.from(r.result.data, 'base64');
    },
    async key(code, type) {
      const key = code.startsWith('Key') ? code.slice(3).toLowerCase() : code;
      await send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: code.startsWith('Key') ? code.charCodeAt(3) : code === 'Enter' ? 13 : code === 'Space' ? 32 : 0 });
    },
    close() {
      try {
        ws.close();
      } catch {}
      proc.kill();
    },
  };
}
