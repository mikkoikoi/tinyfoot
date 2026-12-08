// The pitch: mown stripes, worn goalmouths and every marking (halfway line, centre circle
// and spot, penalty and goal areas, penalty spots and arcs, corner arcs) painted to one large
// canvas; the two goals with posts, crossbar and a net that billows when the ball hits it;
// and the corner flags.

import * as THREE from 'three';
import { GOAL, PITCH } from '../config.js';

const PX = 32; // canvas pixels per metre
const APRON_X = 7;
const APRON_Z = 6;

export function buildPitch(scene) {
  const W = PITCH.length + APRON_X * 2;
  const H = PITCH.width + APRON_Z * 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * PX;
  canvas.height = H * PX;
  paintGrass(canvas.getContext('2d'), W, H);
  paintMarkings(canvas.getContext('2d'));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // A wider surround of darker turf under the stands.
  const outer = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 200),
    new THREE.MeshStandardMaterial({ color: 0x4f8a3a, roughness: 1 }),
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.02;
  outer.receiveShadow = true;
  scene.add(outer);

  const goals = [buildGoal(scene, 1), buildGoal(scene, -1)];
  buildCornerFlags(scene);
  return { goals };
}

function paintGrass(g, W, H) {
  const cw = W * PX;
  const ch = H * PX;
  g.fillStyle = '#4f9a3c';
  g.fillRect(0, 0, cw, ch);
  // Pitch area: mown stripes across the length, with a faint cross-mow.
  const x0 = APRON_X * PX;
  const z0 = APRON_Z * PX;
  const pw = PITCH.length * PX;
  const ph = PITCH.width * PX;
  const stripes = 14;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? '#5fb446' : '#6cc24f';
    g.fillRect(x0 + (pw / stripes) * i, z0, pw / stripes + 1, ph);
  }
  for (let j = 0; j < 8; j++) {
    g.fillStyle = j % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.03)';
    g.fillRect(x0, z0 + (ph / 8) * j, pw, ph / 8 + 1);
  }
  // Speckle so the grass has grain up close.
  const rand = mulberry(11);
  for (let i = 0; i < 70000; i++) {
    const x = rand() * cw;
    const y = rand() * ch;
    g.fillStyle = rand() < 0.5 ? 'rgba(20,70,20,0.16)' : 'rgba(210,255,160,0.12)';
    g.fillRect(x, y, 2, 2 + rand() * 3);
  }
  // Worn goalmouths and centre.
  const wear = (cx, cy, rx, ry, a) => {
    const rg = g.createRadialGradient(cx, cy, 0, cx, cy, rx);
    rg.addColorStop(0, `rgba(160,140,80,${a})`);
    rg.addColorStop(1, 'rgba(160,140,80,0)');
    g.save();
    g.translate(cx, cy);
    g.scale(1, ry / rx);
    g.translate(-cx, -cy);
    g.fillStyle = rg;
    g.beginPath();
    g.arc(cx, cy, rx, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  wear(x0 + 2.2 * PX, z0 + ph / 2, 3.2 * PX, 4.5 * PX, 0.35);
  wear(x0 + pw - 2.2 * PX, z0 + ph / 2, 3.2 * PX, 4.5 * PX, 0.35);
  wear(x0 + pw / 2, z0 + ph / 2, 2.2 * PX, 2.2 * PX, 0.18);
  // A soft darker edge at the touchline.
  g.strokeStyle = 'rgba(0,40,0,0.12)';
  g.lineWidth = 14;
  g.strokeRect(x0 - 10, z0 - 10, pw + 20, ph + 20);
}

function paintMarkings(g) {
  const toX = (x) => (x + PITCH.length / 2 + APRON_X) * PX;
  const toY = (z) => (z + PITCH.width / 2 + APRON_Z) * PX;
  const L = PITCH.length / 2;
  const Wd = PITCH.width / 2;
  g.strokeStyle = 'rgba(255,255,255,0.93)';
  g.fillStyle = 'rgba(255,255,255,0.93)';
  g.lineWidth = PITCH.lineWidth * PX;
  g.lineJoin = 'round';
  const rect = (x1, z1, x2, z2) => g.strokeRect(toX(x1), toY(z1), toX(x2) - toX(x1), toY(z2) - toY(z1));
  rect(-L, -Wd, L, Wd);
  g.beginPath();
  g.moveTo(toX(0), toY(-Wd));
  g.lineTo(toX(0), toY(Wd));
  g.stroke();
  g.beginPath();
  g.arc(toX(0), toY(0), PITCH.circleRadius * PX, 0, Math.PI * 2);
  g.stroke();
  const dot = (x, z, r) => {
    g.beginPath();
    g.arc(toX(x), toY(z), r * PX, 0, Math.PI * 2);
    g.fill();
  };
  dot(0, 0, 0.3);
  for (const s of [-1, 1]) {
    const line = s * L;
    const pd = PITCH.penaltyDepth;
    const pw = PITCH.penaltyWidth / 2;
    const gd = PITCH.goalAreaDepth;
    const gw = PITCH.goalAreaWidth / 2;
    rect(Math.min(line, line - s * pd), -pw, Math.max(line, line - s * pd), pw);
    rect(Math.min(line, line - s * gd), -gw, Math.max(line, line - s * gd), gw);
    const spot = line - s * PITCH.spotDistance;
    dot(spot, 0, 0.22);
    // The arc of the penalty area, outside the box only.
    const r = 5.2;
    const edge = pd - PITCH.spotDistance;
    const a = Math.acos(edge / r);
    g.beginPath();
    if (s > 0) g.arc(toX(spot), toY(0), r * PX, Math.PI - a, Math.PI + a);
    else g.arc(toX(spot), toY(0), r * PX, -a, a);
    g.stroke();
    // Corner arcs.
    for (const zc of [-1, 1]) {
      g.beginPath();
      const start = s > 0 ? (zc > 0 ? Math.PI : Math.PI / 2) : zc > 0 ? -Math.PI / 2 : 0;
      g.arc(toX(line), toY(zc * Wd), PITCH.cornerRadius * PX, start, start + Math.PI / 2);
      g.stroke();
    }
  }
  // A small painted crest inside the centre circle.
  g.save();
  g.globalAlpha = 0.16;
  g.font = `900 ${1.5 * PX}px "Trebuchet MS", "Segoe UI", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('TINYFOOT', toX(0), toY(-2.3));
  g.fillText('CUP', toX(0), toY(2.3));
  g.restore();
}

function netTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 3;
  for (let i = 0; i <= 128; i += 16) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 128);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(128, i);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function buildGoal(scene, end) {
  const group = new THREE.Group();
  const x = (PITCH.length / 2) * end;
  group.position.x = x;
  scene.add(group);
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.1 });
  const r = GOAL.postRadius;
  const postGeo = new THREE.CylinderGeometry(r, r, GOAL.height + r, 16);
  for (const z of [-GOAL.halfWidth, GOAL.halfWidth]) {
    const post = new THREE.Mesh(postGeo, white);
    post.position.set(0, (GOAL.height + r) / 2, z);
    post.castShadow = true;
    group.add(post);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, GOAL.halfWidth * 2 + r * 2, 16), white);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(0, GOAL.height, 0);
  bar.castShadow = true;
  group.add(bar);
  // Back frame.
  const thin = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, roughness: 0.5 });
  const d = GOAL.depth * end;
  for (const z of [-GOAL.halfWidth, GOAL.halfWidth]) {
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, GOAL.height * 0.75, 8), thin);
    back.position.set(d, GOAL.height * 0.375, z);
    group.add(back);
  }

  const tex = netTexture();
  const netMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.8, depthWrite: true });
  // Back net: a grid of vertices that the ball can push out.
  const backGeo = new THREE.PlaneGeometry(GOAL.halfWidth * 2, GOAL.height, 14, 8);
  backGeo.rotateY(Math.PI / 2);
  const bt = tex.clone();
  bt.needsUpdate = true;
  bt.repeat.set(GOAL.halfWidth * 2 * 2.2, GOAL.height * 2.2);
  const backMat = netMat.clone();
  backMat.map = bt;
  // Lean the back net: its top meets the roof net, its foot sits at full depth.
  const pos = backGeo.attributes.position;
  const rest = new Float32Array(pos.array.length);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + GOAL.height / 2;
    const lean = GOAL.depth - (y / GOAL.height) * GOAL.depth * 0.45;
    pos.setX(i, lean * end);
    pos.setY(i, y);
  }
  rest.set(pos.array);
  const backNet = new THREE.Mesh(backGeo, backMat);
  group.add(backNet);

  const roofGeo = new THREE.PlaneGeometry(GOAL.depth * 0.55, GOAL.halfWidth * 2);
  const rt = tex.clone();
  rt.needsUpdate = true;
  rt.repeat.set(GOAL.depth * 0.55 * 2.2, GOAL.halfWidth * 2 * 2.2);
  const roofMat = netMat.clone();
  roofMat.map = rt;
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.rotation.x = -Math.PI / 2;
  roof.position.set(end * GOAL.depth * 0.275, GOAL.height, 0);
  group.add(roof);

  for (const z of [-GOAL.halfWidth, GOAL.halfWidth]) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(GOAL.depth, 0);
    shape.lineTo(GOAL.depth * 0.55, GOAL.height);
    shape.lineTo(0, GOAL.height);
    shape.closePath();
    const sg = new THREE.ShapeGeometry(shape);
    const st = tex.clone();
    st.needsUpdate = true;
    st.repeat.set(2.2, 2.2);
    const sm = netMat.clone();
    sm.map = st;
    const side = new THREE.Mesh(sg, sm);
    side.scale.x = end;
    side.position.z = z;
    group.add(side);
  }

  return {
    end,
    group,
    backNet,
    rest,
    ripple: 0,
    hitZ: 0,
    hitY: 1,
    /** Push the back net out around where the ball struck it, then let it settle. */
    hit(z, y, strength) {
      this.ripple = Math.max(this.ripple, 0.35 + strength * 0.8);
      this.hitZ = z;
      this.hitY = y;
    },
    update(dt, time) {
      if (this.ripple <= 0.001) return;
      this.ripple *= Math.exp(-dt * 2.4);
      const p = this.backNet.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i);
        const y = p.getY(i);
        const fall = Math.exp(-((z - this.hitZ) ** 2 + (y - this.hitY) ** 2) / 1.6);
        const wobble = Math.cos(time * 14) * 0.3 + 0.7;
        p.setX(i, this.rest[i * 3] + end * this.ripple * fall * wobble * 0.9);
      }
      p.needsUpdate = true;
    },
  };
}

function buildCornerFlags(scene) {
  const pole = new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, side: THREE.DoubleSide });
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(0.55, -0.18);
  flagShape.lineTo(0, -0.38);
  const flagGeo = new THREE.ShapeGeometry(flagShape);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set((PITCH.length / 2) * sx, 0, (PITCH.width / 2) * sz);
      const p = new THREE.Mesh(pole, poleMat);
      p.position.y = 0.8;
      p.castShadow = true;
      g.add(p);
      const f = new THREE.Mesh(flagGeo, flagMat);
      f.position.y = 1.58;
      f.rotation.y = sx > 0 ? Math.PI : 0;
      g.add(f);
      scene.add(g);
    }
  }
}

function mulberry(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
