// Kit textures: a shirt wrapped round the chibi torso with the player's number on the back
// and chest, a crest, a collar and side panels; plus striped socks.
// The torso is a lathe that starts at the left hip (u = 0), so the back is centred at
// u = 0.25 and the chest at u = 0.75.

import * as THREE from 'three';
import { darken } from './faceArt.js';

export function createShirtTexture(kit, number, teamShort) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = kit.shirt;
  g.fillRect(0, 0, 512, 256);
  // Fabric shading: faint vertical weave.
  for (let x = 0; x < 512; x += 4) {
    g.fillStyle = x % 8 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.035)';
    g.fillRect(x, 0, 2, 256);
  }
  // Side panels at the left and right flanks (u = 0 / 0.5).
  g.fillStyle = kit.trim;
  for (const u of [0, 0.5, 1]) g.fillRect(u * 512 - 18, 30, 36, 226);
  g.fillStyle = darken(kit.shirt, 0.25);
  for (const u of [0, 0.5, 1]) g.fillRect(u * 512 - 6, 30, 12, 226);
  // Collar band at the top (v near the neck is the top of the canvas).
  g.fillStyle = kit.trim;
  g.fillRect(0, 0, 512, 26);
  // Hem.
  g.fillStyle = darken(kit.shirt, 0.18);
  g.fillRect(0, 238, 512, 18);

  // Back: big number and a nameplate stripe.
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 120px "Arial Black", "Trebuchet MS", sans-serif';
  g.lineWidth = 10;
  g.strokeStyle = kit.trim === kit.number ? darken(kit.shirt, 0.4) : kit.trim;
  g.strokeText(String(number), 128, 150);
  g.fillStyle = kit.number;
  g.fillText(String(number), 128, 150);
  // Front: crest on the left chest, small number on the right.
  g.fillStyle = kit.trim;
  g.beginPath();
  g.moveTo(410, 70);
  g.lineTo(440, 70);
  g.lineTo(440, 100);
  g.quadraticCurveTo(425, 118, 410, 100);
  g.closePath();
  g.fill();
  g.fillStyle = kit.shirt;
  g.font = '900 16px "Trebuchet MS", sans-serif';
  g.fillText(teamShort[0], 425, 88);
  g.fillStyle = kit.number;
  g.font = '900 46px "Arial Black", sans-serif';
  g.fillText(String(number), 340, 100);
  // A chevron across the chest.
  g.strokeStyle = kit.trim;
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(300, 150);
  g.lineTo(384, 186);
  g.lineTo(468, 150);
  g.stroke();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createSockTexture(kit) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = kit.socks;
  g.fillRect(0, 0, 32, 64);
  g.fillStyle = kit.trim === kit.socks ? darken(kit.socks, 0.4) : kit.trim;
  g.fillRect(0, 8, 32, 7);
  g.fillRect(0, 19, 32, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
