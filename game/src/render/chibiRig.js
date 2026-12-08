// Builds one chibi footballer: an oversized sculpted head with a painted face, ears, nose and
// one of six hairstyles; a lathe-turned torso in the team shirt; shorts; limbs with sleeves,
// striped socks and moulded boots; keeper gloves. Every part hangs from a bone hierarchy
// (hips, spine, neck, head, shoulders, elbows, thighs, knees, feet) that chibiAnimator poses.

import * as THREE from 'three';
import { BODY } from '../config.js';
import { createFaceTextures, darken, lighten } from './faceArt.js';
import { createShirtTexture, createSockTexture } from './kitArt.js';

const HEAD_R = 0.42;

/** Sculpts a sphere into a chibi head: rounder cranium, softer cheeks, a tapered chin. */
function sculptHead(geo, r) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ny = v.y / r;
    let sx = 1.04;
    let sz = 0.97;
    if (ny < 0) {
      const k = ny * ny;
      sx *= 1 - 0.2 * k;
      sz *= 1 - 0.1 * k;
    }
    // Cheeks: a little fullness low on the front.
    const front = Math.max(0, v.z / r);
    const cheek = Math.max(0, -ny + 0.1) * front * 0.06;
    v.x *= sx + cheek;
    v.z *= sz;
    v.y *= ny < 0 ? 0.9 : 0.97;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function mat(color, rough = 0.6, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
}
function cloth(color, map = null) {
  return new THREE.MeshPhysicalMaterial({ color: map ? 0xffffff : color, map, roughness: 0.78, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffffff) });
}

function mesh(geo, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function bone(name, parent, x, y, z) {
  const b = new THREE.Bone();
  b.name = name;
  b.position.set(x, y, z);
  parent.add(b);
  return b;
}

/** spec: player spec from config; kit: shirt colours; index: a per-player number for variety. */
export function buildChibi(spec, kit, teamShort, index, isKeeper) {
  const root = new THREE.Group();
  const body = new THREE.Group(); // tilted and lifted for slides, dives and jumps
  root.add(body);

  const skin = mat(spec.skin, 0.55);
  const skinDark = mat(darken(spec.skin, 0.12), 0.6);
  const hairMat = mat(spec.hairColor, 0.42, { emissive: new THREE.Color(spec.hairColor).multiplyScalar(0.05) });
  const shirt = cloth(kit.shirt, createShirtTexture(kit, spec.number, teamShort));
  const sleeve = cloth(kit.shirt);
  const trim = cloth(kit.trim);
  const shorts = cloth(kit.shorts);
  const sockTex = createSockTexture(kit);
  const socks = cloth(kit.socks, sockTex);
  const boots = mat(spec.boots, 0.32, { metalness: 0.15 });
  const soles = mat('#1d1d22', 0.7);

  // Skeleton.
  const hips = bone('hips', body, 0, 0.64, 0);
  const spine = bone('spine', hips, 0, 0.04, 0);
  const neck = bone('neck', spine, 0, 0.42, 0);
  const head = bone('head', neck, 0, 0.05, 0);
  const shoulderL = bone('shoulderL', spine, 0.2, 0.35, 0);
  const shoulderR = bone('shoulderR', spine, -0.2, 0.35, 0);
  const elbowL = bone('elbowL', shoulderL, 0, -0.19, 0);
  const elbowR = bone('elbowR', shoulderR, 0, -0.19, 0);
  const thighL = bone('thighL', hips, 0.1, -0.1, 0);
  const thighR = bone('thighR', hips, -0.1, -0.1, 0);
  const kneeL = bone('kneeL', thighL, 0, -0.23, 0);
  const kneeR = bone('kneeR', thighR, 0, -0.23, 0);
  const footL = bone('footL', kneeL, 0, -0.22, 0);
  const footR = bone('footR', kneeR, 0, -0.22, 0);

  // Torso: a turned profile from waist to neck.
  const torsoProfile = [
    [0.001, -0.03], [0.18, -0.03], [0.2, 0.06], [0.212, 0.18], [0.222, 0.29], [0.205, 0.36], [0.15, 0.41], [0.085, 0.44], [0.001, 0.445],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = mesh(new THREE.LatheGeometry(torsoProfile, 32, Math.PI / 2), shirt, spine);
  torso.scale.set(1, 1, 0.82);
  // Collar ring.
  const collar = mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 20), trim, spine, 0, 0.425, 0.005);
  collar.rotation.x = Math.PI / 2;
  // Shorts.
  const shortsProfile = [[0.001, -0.2], [0.2, -0.2], [0.215, -0.12], [0.21, -0.02], [0.19, 0.06], [0.001, 0.06]].map(([r, y]) => new THREE.Vector2(r, y));
  const sh = mesh(new THREE.LatheGeometry(shortsProfile, 28), shorts, hips, 0, 0, 0);
  sh.scale.set(1, 1, 0.8);
  // Waistband trim.
  const band = mesh(new THREE.TorusGeometry(0.195, 0.018, 6, 28), trim, hips, 0, 0.04, 0);
  band.rotation.x = Math.PI / 2;
  band.scale.set(1, 0.82, 1);

  // Neck.
  mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 12), skinDark, neck, 0, 0.02, 0);

  // Head, face, ears, nose.
  const headGeo = sculptHead(new THREE.SphereGeometry(HEAD_R, 44, 34), HEAD_R);
  const headMesh = mesh(headGeo, skin, head, 0, 0.4, 0);
  const faces = createFaceTextures(spec, index);
  const faceGeo = sculptHead(new THREE.SphereGeometry(HEAD_R * 1.012, 40, 30, Math.PI / 2 - 0.78, 1.56, Math.PI / 2 - 0.56, 1.16), HEAD_R * 1.012);
  const faceMat = new THREE.MeshStandardMaterial({ map: faces.neutral, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.position.set(0, 0.4, 0);
  faceMesh.renderOrder = 2;
  head.add(faceMesh);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.075, 14, 10), skin, headMesh, s * HEAD_R * 1.0, -0.04, -0.02);
    ear.scale.set(0.55, 1, 0.85);
  }
  const nose = mesh(new THREE.SphereGeometry(0.034, 12, 8), skinDark, headMesh, 0, -0.07, HEAD_R * 0.96);
  nose.scale.set(1.2, 0.8, 0.8);
  buildHair(spec.hair, hairMat, headMesh, index);

  // Arms: sleeve, arm, forearm, hand (or keeper glove).
  const hands = [];
  for (const [sh2, el, s] of [[shoulderL, elbowL, 1], [shoulderR, elbowR, -1]]) {
    mesh(new THREE.SphereGeometry(0.085, 14, 10), sleeve, sh2, 0, -0.02, 0);
    const sl = mesh(new THREE.CylinderGeometry(0.08, 0.072, 0.13, 14), sleeve, sh2, 0, -0.08, 0);
    sl.scale.z = 0.95;
    mesh(new THREE.TorusGeometry(0.07, 0.014, 6, 16), trim, sh2, 0, -0.145, 0).rotation.x = Math.PI / 2;
    mesh(new THREE.CapsuleGeometry(0.052, 0.07, 6, 12), skin, sh2, 0, -0.15, 0);
    mesh(new THREE.CapsuleGeometry(0.048, 0.1, 6, 12), skin, el, 0, -0.07, 0);
    const hand = isKeeper
      ? mesh(new THREE.SphereGeometry(0.088, 14, 10), mat(kit.trim === '#2c4a06' ? '#ffe14a' : '#ffffff', 0.5), el, 0, -0.17, 0)
      : mesh(new THREE.SphereGeometry(0.06, 14, 10), skin, el, 0, -0.165, 0);
    hand.scale.set(0.9, 1.1, 0.8);
    hands.push(hand);
    void s;
  }

  // Legs: thigh, shin with sock, boot.
  for (const [th, kn, ft] of [[thighL, kneeL, footL], [thighR, kneeR, footR]]) {
    mesh(new THREE.CapsuleGeometry(0.075, 0.11, 6, 12), skin, th, 0, -0.12, 0);
    mesh(new THREE.CapsuleGeometry(0.066, 0.12, 6, 12), socks, kn, 0, -0.1, 0);
    const boot = mesh(bootGeometry(), boots, ft, 0, -0.02, 0);
    boot.scale.set(1, 1, 1);
    const sole = mesh(new THREE.BoxGeometry(0.11, 0.02, 0.24), soles, ft, 0, -0.07, 0.04);
    sole.castShadow = false;
  }

  addInkOutline(root, faceMesh);
  root.scale.setScalar(BODY.scale);
  return {
    root,
    body,
    bones: { hips, spine, neck, head, shoulderL, shoulderR, elbowL, elbowR, thighL, thighR, kneeL, kneeR, footL, footR },
    faces,
    faceMat,
    expression: 'neutral',
    setExpression(name) {
      if (name === this.expression) return;
      this.expression = name;
      this.faceMat.map = this.faces[name] || this.faces.neutral;
      this.faceMat.needsUpdate = true;
    },
  };
}

/** A moulded boot: a rounded side profile extruded across the foot. */
function bootGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.07, -0.05);
  s.lineTo(0.13, -0.05);
  s.quadraticCurveTo(0.19, -0.05, 0.18, 0.0);
  s.quadraticCurveTo(0.16, 0.04, 0.06, 0.035);
  s.lineTo(0.03, 0.07);
  s.lineTo(-0.07, 0.07);
  s.quadraticCurveTo(-0.095, 0.01, -0.07, -0.05);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 3, curveSegments: 8 });
  g.translate(0, 0, -0.04);
  g.rotateY(-Math.PI / 2);
  return g;
}

/** Six hairstyles, each from a shared cap plus its own shapes. */
function buildHair(style, hm, headMesh, index) {
  const r = HEAD_R;
  const cap = (thetaLen = 1.2, tilt = -0.35, scale = 1.07) => {
    const g = sculptHead(new THREE.SphereGeometry(r * scale, 36, 18, 0, Math.PI * 2, 0, thetaLen), r * scale);
    const m = mesh(g, hm, headMesh, 0, 0.01, -0.01);
    m.rotation.x = tilt;
    return m;
  };
  const lock = (x, y, z, sx, sy, sz, rx = 0, rz = 0) => {
    const m = mesh(new THREE.SphereGeometry(1, 14, 10), hm, headMesh, x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set(rx, 0, rz);
    return m;
  };
  const fringe = (n = 4, drop = 0) => {
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 1.5;
      lock(Math.sin(a) * r * 0.8, r * (0.52 - drop) - Math.abs(a) * 0.05, Math.cos(a) * r * 0.78, 0.13, 0.09, 0.07, 0.4, -a * 0.6);
    }
  };

  switch (style) {
    case 'spiky': {
      cap(1.15, -0.3);
      const cone = new THREE.ConeGeometry(0.085, 0.3, 10);
      const dirs = 11;
      for (let i = 0; i < dirs; i++) {
        const a = (i / dirs) * Math.PI * 2;
        const tilt = 0.75 + (i % 2) * 0.25;
        const m = mesh(cone, hm, headMesh, 0, 0, 0);
        const dir = new THREE.Vector3(Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt) - 0.35).normalize();
        m.position.copy(dir.clone().multiplyScalar(r * 1.02));
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      }
      const top = mesh(cone, hm, headMesh, 0, r * 1.05, -0.05);
      top.scale.set(1.2, 1.2, 1.2);
      fringe(4);
      break;
    }
    case 'bun': {
      cap(1.25, -0.2);
      lock(0, r * 1.02, -r * 0.35, 0.17, 0.16, 0.17);
      const tie = mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 16), mat('#ff4f7b', 0.5), headMesh, 0, r * 0.93, -r * 0.3);
      tie.rotation.x = Math.PI / 2 - 0.6;
      fringe(5, 0.02);
      break;
    }
    case 'ponytail': {
      cap(1.3, -0.25);
      const tail = lock(0, r * 0.25, -r * 1.12, 0.13, 0.3, 0.13, -0.7);
      tail.position.y = r * 0.2;
      lock(0, r * -0.05, -r * 1.22, 0.1, 0.22, 0.1, -0.2);
      const tie = mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 14), mat('#46e0c1', 0.5), headMesh, 0, r * 0.45, -r * 1.0);
      tie.rotation.x = 0.9;
      fringe(5, 0.03);
      for (const s of [-1, 1]) lock(s * r * 0.86, r * 0.05, r * 0.25, 0.07, 0.2, 0.09, 0, s * 0.15);
      break;
    }
    case 'curly': {
      cap(1.2, -0.3, 1.05);
      const n = 72;
      const ball = new THREE.SphereGeometry(0.078, 10, 7);
      for (let i = 0; i < n; i++) {
        const y = 1 - (i / (n - 1)) * 1.15;
        const rad = Math.sqrt(1 - y * y);
        const a = i * 2.399963;
        const dir = new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad);
        if (dir.z > 0.55 && dir.y < 0.55) continue; // keep the face clear
        mesh(ball, hm, headMesh, dir.x * r * 1.06, dir.y * r * 1.02 + 0.02, dir.z * r * 1.04 - 0.02);
      }
      break;
    }
    case 'bob': {
      cap(1.2, -0.15, 1.08);
      const sides = sculptHead(new THREE.SphereGeometry(r * 1.09, 36, 18, Math.PI * 0.5 + 0.85, Math.PI * 2 - 1.7, 0.6, 1.25), r * 1.09);
      mesh(sides, hm, headMesh, 0, 0, 0);
      lock(0, r * 0.62, r * 0.7, 0.33, 0.12, 0.12, 0.55);
      for (const s of [-1, 1]) lock(s * r * 0.92, r * -0.18, r * 0.42, 0.09, 0.2, 0.1, 0, s * 0.1);
      break;
    }
    case 'crest':
    default: {
      const short = cap(1.25, -0.3, 1.03);
      short.material = mat(lighten(hm.color.getHexString ? '#' + hm.color.getHexString() : '#222222', 0.25), 0.8);
      for (let i = 0; i < 7; i++) {
        const a = -0.9 + i * 0.36;
        lock(0, Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05 - 0.02, 0.06, 0.15 + (i === 2 ? 0.03 : 0), 0.11, a);
      }
      break;
    }
  }
  void index;
}

let inkMaterial = null;
/**
 * The ink line: every body part gets a back-face shell pushed out along its normals by a
 * width that grows with distance, so the outline stays about the same on screen near or far.
 */
function inkOutlineMaterial() {
  if (inkMaterial) return inkMaterial;
  inkMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { color: { value: new THREE.Color(0x231a3a) }, width: { value: 0.0026 } },
    vertexShader: `
      uniform float width;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        mv.xyz += n * width * clamp(-mv.z, 4.0, 60.0) * (0.75 + 0.25 * clamp(-mv.z / 60.0, 0.0, 1.0));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 color;
      void main() { gl_FragColor = vec4(color, 1.0); }`,
  });
  return inkMaterial;
}

function addInkOutline(root, skip) {
  const parts = [];
  root.traverse((o) => {
    if (o.isMesh && o !== skip && o.castShadow) parts.push(o);
  });
  const ink = inkOutlineMaterial();
  for (const m of parts) {
    const shell = new THREE.Mesh(m.geometry, ink);
    shell.castShadow = false;
    shell.receiveShadow = false;
    m.add(shell);
  }
}
