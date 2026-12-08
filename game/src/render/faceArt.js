// Chibi faces painted to canvases, one texture per expression for each player: big glossy
// eyes in the player's own eye colour, brows, blush, and a mouth that shows the moment.
// Expressions: neutral, blink, focus, shout, joy, sad, tired.

import * as THREE from 'three';

export const EXPRESSIONS = ['neutral', 'blink', 'focus', 'shout', 'joy', 'sad', 'tired'];
const S = 256;

export function createFaceTextures(spec, index) {
  const out = {};
  for (const e of EXPRESSIONS) {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    paintFace(c.getContext('2d'), spec, index, e);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    out[e] = t;
  }
  return out;
}

function paintFace(g, spec, index, expr) {
  g.clearRect(0, 0, S, S);
  const lashes = spec.hair === 'ponytail' || spec.hair === 'bob' || index % 3 === 1;
  const browStyle = index % 3; // 0 straight, 1 arched, 2 thick
  const ex = [S * 0.305, S * 0.695];
  const ey = S * 0.56;

  // Blush.
  for (const x of [S * 0.2, S * 0.8]) {
    const rg = g.createRadialGradient(x, S * 0.68, 0, x, S * 0.68, 26);
    const strong = expr === 'joy' || expr === 'tired' || expr === 'shout';
    rg.addColorStop(0, strong ? 'rgba(255,95,110,0.6)' : 'rgba(255,120,130,0.35)');
    rg.addColorStop(1, 'rgba(255,120,130,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, S * 0.68, 26, 0, Math.PI * 2);
    g.fill();
  }
  if (index % 4 === 2) {
    // Freckles.
    g.fillStyle = 'rgba(140,80,40,0.45)';
    for (const [x, y] of [[0.17, 0.62], [0.22, 0.66], [0.19, 0.7], [0.83, 0.62], [0.78, 0.66], [0.81, 0.7]]) {
      g.beginPath();
      g.arc(x * S, y * S, 2.4, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Eyes.
  for (let i = 0; i < 2; i++) {
    const x = ex[i];
    const side = i === 0 ? -1 : 1;
    if (expr === 'blink' || expr === 'joy') {
      g.strokeStyle = '#2a1a14';
      g.lineWidth = 7;
      g.lineCap = 'round';
      g.beginPath();
      if (expr === 'joy') g.arc(x, ey + 10, 28, Math.PI * 1.12, Math.PI * 1.88);
      else g.arc(x, ey - 8, 30, Math.PI * 0.15, Math.PI * 0.85);
      g.stroke();
      continue;
    }
    const lid = expr === 'tired' ? 0.45 : expr === 'focus' ? 0.18 : 0;
    const w = expr === 'shout' ? 33 : 31;
    const h = expr === 'shout' ? 43 : 40;
    g.save();
    g.beginPath();
    g.ellipse(x, ey, w, h, 0, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = '#ffffff';
    g.fillRect(x - w, ey - h, w * 2, h * 2);
    // Iris with a darker rim and a lighter lower crescent.
    const ir = g.createRadialGradient(x, ey + 8, 4, x, ey + 2, 30);
    ir.addColorStop(0, lighten(spec.eyes, 0.35));
    ir.addColorStop(0.7, spec.eyes);
    ir.addColorStop(1, darken(spec.eyes, 0.5));
    g.fillStyle = ir;
    g.beginPath();
    g.ellipse(x + side * 2, ey + 4, 26, 34, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#120a08';
    g.beginPath();
    g.ellipse(x + side * 2, ey + 6, 12, 16, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath();
    g.ellipse(x - 9, ey - 12, 10, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(x + 9, ey + 16, 5, 0, Math.PI * 2);
    g.fill();
    if (lid > 0) {
      g.fillStyle = spec.skin;
      g.fillRect(x - w, ey - h, w * 2, h * 2 * lid);
    }
    g.restore();
    // Upper lash line.
    g.strokeStyle = '#2a1a14';
    g.lineWidth = lashes ? 6 : 4.5;
    g.lineCap = 'round';
    g.beginPath();
    const top = ey - h + h * 2 * lid;
    g.moveTo(x - w - 1, lid > 0 ? top : ey - 4);
    if (lid > 0) g.lineTo(x + w + 1, top);
    else g.quadraticCurveTo(x, ey - h * 1.25, x + w + 1, ey - 4);
    g.stroke();
    if (lashes) {
      g.beginPath();
      const ox = x + side * (w - 2);
      g.moveTo(ox, ey - h * 0.6);
      g.lineTo(ox + side * 9, ey - h * 0.85);
      g.stroke();
    }
  }

  // Brows.
  g.strokeStyle = darken(spec.hairColor, 0.15);
  g.lineCap = 'round';
  g.lineWidth = browStyle === 2 ? 9 : 6;
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const x = ex[i];
    const y = S * 0.28;
    let inner = 0;
    let outer = 0;
    if (expr === 'focus' || expr === 'shout') {
      inner = 9;
      outer = -4;
    } else if (expr === 'sad' || expr === 'tired') {
      inner = -9;
      outer = 6;
    } else if (expr === 'joy') {
      inner = -5;
      outer = -5;
    }
    g.beginPath();
    g.moveTo(x - side * 18, y + inner);
    if (browStyle === 1) g.quadraticCurveTo(x, y - 10 + (inner + outer) / 2, x + side * 20, y + outer);
    else g.lineTo(x + side * 20, y + outer);
    g.stroke();
  }

  // Mouth.
  const mx = S * 0.5;
  const my = S * 0.83;
  g.lineCap = 'round';
  g.strokeStyle = '#4a1f1a';
  g.lineWidth = 5;
  if (expr === 'joy' || expr === 'shout') {
    g.fillStyle = '#5a1d22';
    g.beginPath();
    if (expr === 'joy') {
      g.moveTo(mx - 24, my - 8);
      g.quadraticCurveTo(mx, my + 34, mx + 24, my - 8);
      g.closePath();
    } else g.ellipse(mx, my + 4, 14, 18, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ff7b8b';
    g.beginPath();
    g.ellipse(mx, my + (expr === 'joy' ? 12 : 14), 10, 6, 0, 0, Math.PI * 2);
    g.fill();
    if (expr === 'joy') {
      g.fillStyle = '#ffffff';
      g.fillRect(mx - 16, my - 7, 32, 6);
    }
  } else if (expr === 'sad') {
    g.beginPath();
    g.arc(mx, my + 14, 13, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
    // A tear.
    g.fillStyle = 'rgba(120,200,255,0.9)';
    g.beginPath();
    g.ellipse(ex[0] - 4, ey + 36, 5, 8, 0, 0, Math.PI * 2);
    g.fill();
  } else if (expr === 'tired') {
    g.beginPath();
    g.moveTo(mx - 12, my);
    g.quadraticCurveTo(mx - 6, my - 6, mx, my);
    g.quadraticCurveTo(mx + 6, my + 6, mx + 12, my);
    g.stroke();
    // Sweat drop.
    g.fillStyle = 'rgba(130,210,255,0.95)';
    g.beginPath();
    g.moveTo(S * 0.86, S * 0.3);
    g.quadraticCurveTo(S * 0.9, S * 0.4, S * 0.86, S * 0.42);
    g.quadraticCurveTo(S * 0.82, S * 0.4, S * 0.86, S * 0.3);
    g.fill();
  } else if (expr === 'focus') {
    g.beginPath();
    g.moveTo(mx - 10, my + 2);
    g.lineTo(mx + 10, my + 2);
    g.stroke();
  } else {
    g.beginPath();
    g.arc(mx, my - 6, 11, Math.PI * 0.2, Math.PI * 0.8);
    g.stroke();
  }
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let gg = (n >> 8) & 255;
  let b = n & 255;
  if (f > 0) {
    r += (255 - r) * f;
    gg += (255 - gg) * f;
    b += (255 - b) * f;
  } else {
    r *= 1 + f;
    gg *= 1 + f;
    b *= 1 + f;
  }
  return `rgb(${r | 0},${gg | 0},${b | 0})`;
}
export const lighten = (hex, f) => shade(hex, f);
export const darken = (hex, f) => shade(hex, -f);
