// The miniature stadium around the pitch: a tiered main stand under a cantilever roof on the
// far side, end stands behind both goals, LED advertising boards with made-up sponsors,
// dugouts, four floodlight towers, a giant score screen and a ring of rounded trees.
// It returns the seats, which crowdArt fills with fans.

import * as THREE from 'three';
import { PITCH, TEAMS } from '../config.js';
import { mergeGeometries, placed } from './geometryUtil.js';

const HALF_L = PITCH.length / 2;
const HALF_W = PITCH.width / 2;

export function buildStadium(scene) {
  const seats = [];
  const concrete = new THREE.MeshStandardMaterial({ color: 0xe9e1d3, roughness: 0.85 });
  const riserGeos = [];
  const seatGeosByColor = new Map();
  const addSeatRow = (color, geo) => {
    if (!seatGeosByColor.has(color)) seatGeosByColor.set(color, []);
    seatGeosByColor.get(color).push(geo);
  };

  // Far main stand: rows rise away from the pitch (toward -z).
  const farFront = -(HALF_W + 6.8);
  const farTiers = 9;
  const farLen = 84;
  for (let i = 0; i < farTiers; i++) {
    const y = 1.0 + i * 0.85;
    const z = farFront - i * 1.55;
    riserGeos.push(placed(new THREE.BoxGeometry(farLen, y, 1.55), 0, y / 2, z - 0.775));
    // Seat strips in three sections: home left, neutral middle, away right.
    for (const [x0, x1, team] of [[-42, -12, 'home'], [-12, 12, 'mid'], [12, 42, 'away']]) {
      const color = team === 'home' ? TEAMS.home.kit.shirt : team === 'away' ? TEAMS.away.kit.shirt : '#ffd23f';
      addSeatRow(color, placed(new THREE.BoxGeometry(x1 - x0 - 0.4, 0.22, 0.5), (x0 + x1) / 2, y + 0.11, z - 1.2));
      for (let x = x0 + 0.8; x < x1 - 0.4; x += 1.35) {
        seats.push({ x: x + (i % 2) * 0.5, y, z: z - 0.75, face: 0, team: team === 'mid' ? (x < 0 ? 'home' : 'away') : team, row: i });
      }
    }
  }
  // End stands: rows rise away from each goal line.
  for (const end of [-1, 1]) {
    const front = HALF_L + 8;
    for (let i = 0; i < 7; i++) {
      const y = 0.9 + i * 0.85;
      const x = (front + i * 1.55 + 0.775) * end;
      riserGeos.push(placed(new THREE.BoxGeometry(1.55, y, 44), x, y / 2, -1));
      const team = end < 0 ? 'home' : 'away';
      addSeatRow(TEAMS[team].kit.shirt, placed(new THREE.BoxGeometry(0.5, 0.22, 43), x + end * 0.45, y + 0.11, -1));
      for (let z = -22; z < 20; z += 1.35) {
        seats.push({ x: x, y, z: z + (i % 2) * 0.5, face: end > 0 ? -Math.PI / 2 : Math.PI / 2, team, row: i });
      }
    }
  }
  const risers = new THREE.Mesh(mergeGeometries(riserGeos), concrete);
  risers.receiveShadow = true;
  risers.castShadow = true;
  scene.add(risers);
  for (const [color, geos] of seatGeosByColor) {
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
    m.receiveShadow = true;
    scene.add(m);
  }

  // Cantilever roof over the main stand.
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xf7f3ec, roughness: 0.6, side: THREE.DoubleSide });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(86, 0.35, 15), roofMat);
  roof.position.set(0, 13.6, farFront - 7.5);
  roof.rotation.x = -0.12;
  roof.castShadow = true;
  scene.add(roof);
  const trussMat = new THREE.MeshStandardMaterial({ color: 0xff7a2c, roughness: 0.45, metalness: 0.3 });
  for (let x = -40; x <= 40; x += 10) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 14, 10), trussMat);
    col.position.set(x, 7, farFront - 14.8);
    col.castShadow = true;
    scene.add(col);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 15), trussMat);
    brace.position.set(x, 14.1, farFront - 7.5);
    brace.rotation.x = -0.12;
    scene.add(brace);
  }
  // Back wall of the main stand with round windows.
  const wall = new THREE.Mesh(new THREE.BoxGeometry(86, 9, 0.6), new THREE.MeshStandardMaterial({ color: 0x3b4a8c, roughness: 0.7 }));
  wall.position.set(0, 4.5, farFront - farTiers * 1.55 - 0.4);
  scene.add(wall);

  const boards = buildBoards(scene);
  buildDugouts(scene);
  buildFloodlights(scene);
  const screen = buildScreen(scene);
  buildTrees(scene);
  return { seats, screen, boards };
}

const SPONSORS = [
  ['PUFFIN POPS', '#ff7a2c', '#fff3d1'],
  ['MOSSY MILK', '#2fbf71', '#ffffff'],
  ['TINYFOOT CUP', '#7a5cff', '#ffe14a'],
  ['OTTER OATS', '#2f66ff', '#ffffff'],
  ['PEBBLE PIES', '#ffd23f', '#3b1d0c'],
  ['BUBBLE BUS', '#ff4fa3', '#ffffff'],
];

function boardTexture() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 64;
  const g = c.getContext('2d');
  const seg = 2048 / SPONSORS.length;
  SPONSORS.forEach(([name, bg, fg], i) => {
    g.fillStyle = bg;
    g.fillRect(i * seg, 0, seg, 64);
    g.fillStyle = fg;
    g.font = '900 40px "Trebuchet MS", "Arial Black", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name, i * seg + seg / 2, 34);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function buildBoards(scene) {
  const tex = boardTexture();
  const boards = [];
  const mk = (len, x, z, ry, repeat) => {
    const t = tex.clone();
    t.needsUpdate = true;
    t.repeat.set(repeat, 1);
    const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.4 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.9, 0.15), [null, null, null, null, m, m].map((x) => x || new THREE.MeshStandardMaterial({ color: 0x222233 })));
    b.position.set(x, 0.45, z);
    b.rotation.y = ry;
    b.castShadow = true;
    scene.add(b);
    boards.push(t);
  };
  mk(72, 0, -(HALF_W + 3), 0, 2);
  for (const end of [-1, 1]) {
    mk(17, end * (HALF_L + 4.2), -12.5, end * -Math.PI / 2 + Math.PI, 0.5);
    mk(17, end * (HALF_L + 4.2), 12.5, end * -Math.PI / 2 + Math.PI, 0.5);
  }
  return boards;
}

function buildDugouts(scene) {
  const shell = new THREE.MeshStandardMaterial({ color: 0xdfe8f2, roughness: 0.3, transparent: true, opacity: 0.55 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x3b4a8c, roughness: 0.6 });
  for (const [x, team] of [[-9, 'home'], [9, 'away']]) {
    const g = new THREE.Group();
    g.position.set(x, 0, -(HALF_W + 4.6));
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 6, 18, 1, true, -Math.PI / 2, Math.PI), shell);
    roof.rotation.z = Math.PI / 2;
    roof.position.y = 0.6;
    g.add(roof);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.4, 0.7), new THREE.MeshStandardMaterial({ color: TEAMS[team].kit.shirt }));
    bench.position.set(0, 0.3, -0.4);
    g.add(bench);
    const back = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.4, 0.15), benchMat);
    back.position.set(0, 0.7, -1.1);
    g.add(back);
    scene.add(g);
  }
}

function buildFloodlights(scene) {
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, roughness: 0.4, metalness: 0.6 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4c8, emissiveIntensity: 1.6 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(sx * (HALF_L + 15), 0, sz * (HALF_W + 13));
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.55, 22, 10), steel);
      mast.position.y = 11;
      mast.castShadow = true;
      g.add(mast);
      const head = new THREE.Group();
      head.position.y = 22.5;
      head.lookAt(new THREE.Vector3(-sx * 20, -10, -sz * 20));
      const frame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.6, 0.4), steel);
      head.add(frame);
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 3; j++) {
          const l = new THREE.Mesh(new THREE.CircleGeometry(0.42, 12), lamp);
          l.position.set(-1.6 + i * 1.07, -0.8 + j * 0.8, 0.21);
          head.add(l);
        }
      }
      g.add(head);
      scene.add(g);
    }
  }
}

/** The giant screen above the home end: shows the live score and clock. */
function buildScreen(scene) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 200;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.9 });
  const g = new THREE.Group();
  g.position.set(-(HALF_L + 15), 11.5, -14);
  g.rotation.y = Math.PI / 2 - 0.55;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 4.1), m);
  panel.position.z = 0.26;
  g.add(panel);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(11.2, 4.8, 0.5), new THREE.MeshStandardMaterial({ color: 0x1b2340 }));
  g.add(frame);
  for (const x of [-3.5, 3.5]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 11.5, 8), new THREE.MeshStandardMaterial({ color: 0x1b2340 }));
    leg.position.set(x, -5.8, -0.2);
    g.add(leg);
  }
  scene.add(g);
  let last = '';
  return {
    update(match, teams, flash) {
      const key = `${match.score.home}-${match.score.away}-${match.minuteLabel}-${flash ? 1 : 0}`;
      if (key === last) return;
      last = key;
      const x = c.getContext('2d');
      x.fillStyle = flash ? '#ffd23f' : '#0f1630';
      x.fillRect(0, 0, 512, 200);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      if (flash) {
        x.fillStyle = '#3b1d0c';
        x.font = '900 110px "Arial Black", sans-serif';
        x.fillText('GOAL!', 256, 104);
      } else {
        x.fillStyle = teams.home.kit.shirt;
        x.fillRect(16, 20, 150, 90);
        x.fillStyle = teams.away.kit.shirt;
        x.fillRect(346, 20, 150, 90);
        x.fillStyle = '#ffffff';
        x.font = '900 52px "Arial Black", sans-serif';
        x.fillText(teams.home.short, 91, 66);
        x.fillText(teams.away.short, 421, 66);
        x.font = '900 84px "Arial Black", sans-serif';
        x.fillText(`${match.score.home}-${match.score.away}`, 256, 68);
        x.font = '700 44px "Trebuchet MS", sans-serif';
        x.fillStyle = '#ffd23f';
        x.fillText(match.minuteLabel, 256, 160);
      }
      tex.needsUpdate = true;
    },
  };
}

function buildTrees(scene) {
  const leaves = [];
  const trunks = [];
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2;
    const rx = 92 + rnd() * 20;
    const rz = 66 + rnd() * 16;
    const x = Math.cos(a) * rx;
    const z = Math.sin(a) * rz;
    if (z > 30) continue; // keep the camera's foreground clear
    const s = 3 + rnd() * 3;
    leaves.push(placed(new THREE.IcosahedronGeometry(1, 1), x, s * 1.6, z, 0, 0, 0, s, s * 1.15, s));
    trunks.push(placed(new THREE.CylinderGeometry(0.4, 0.6, s * 1.4, 6), x, s * 0.7, z));
  }
  const lm = new THREE.Mesh(mergeGeometries(leaves), new THREE.MeshStandardMaterial({ color: 0x3f9a4a, roughness: 0.9, flatShading: true }));
  const tm = new THREE.Mesh(mergeGeometries(trunks), new THREE.MeshStandardMaterial({ color: 0x7a5236 }));
  scene.add(lm, tm);
}
