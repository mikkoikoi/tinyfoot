// The crowd: hundreds of tiny instanced fans in their team's colours, with flags. They sway
// while play is calm, rise as the ball nears a goal, jump with arms up when their team
// scores (the other end slumps), groan at a near miss and roll a wave round the stands at
// stoppages.

import * as THREE from 'three';
import { TEAMS } from '../config.js';
import { mergeGeometries, placed } from './geometryUtil.js';

const SKINS = ['#f2c7a5', '#8d5a3b', '#ffd9bd', '#c98e64', '#6b4430', '#f5c9a0', '#e8b48c'];
const HAIRS = ['#3a2618', '#1b1210', '#e8572a', '#ffcf4a', '#2c1d3d', '#b8862e', '#202020'];

export function buildCrowd(scene, seats, rng) {
  const fans = seats.filter(() => rng() < 0.88);
  const n = fans.length;
  const bodyGeo = new THREE.LatheGeometry(
    [[0.001, 0], [0.2, 0], [0.22, 0.2], [0.18, 0.42], [0.08, 0.5], [0.001, 0.5]].map(([r, y]) => new THREE.Vector2(r, y)),
    10,
  );
  const headGeo = mergeGeometries([
    placed(new THREE.SphereGeometry(0.25, 12, 9), 0, 0.72, 0),
  ]);
  const hairGeo = placed(new THREE.SphereGeometry(0.265, 12, 6, 0, Math.PI * 2, 0, 1.3), 0, 0.74, -0.02, -0.3, 0, 0);
  const armsGeo = mergeGeometries([
    placed(new THREE.CapsuleGeometry(0.05, 0.3, 3, 6), 0.2, 0.62, 0, 0, 0, -0.45),
    placed(new THREE.CapsuleGeometry(0.05, 0.3, 3, 6), -0.2, 0.62, 0, 0, 0, 0.45),
  ]);
  const std = (rough = 0.7) => new THREE.MeshStandardMaterial({ roughness: rough });
  const bodies = new THREE.InstancedMesh(bodyGeo, std(), n);
  const heads = new THREE.InstancedMesh(headGeo, std(0.55), n);
  const hair = new THREE.InstancedMesh(hairGeo, std(0.5), n);
  const arms = new THREE.InstancedMesh(armsGeo, std(), n);
  for (const m of [bodies, heads, hair, arms]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = false;
    m.receiveShadow = true;
    scene.add(m);
  }
  const color = new THREE.Color();
  const data = fans.map((s, i) => {
    const palette = TEAMS[s.team].crowd;
    const shirt = rng() < 0.82 ? palette[Math.floor(rng() * palette.length)] : ['#ffffff', '#ffd23f', '#9ad1ff'][i % 3];
    bodies.setColorAt(i, color.set(shirt));
    heads.setColorAt(i, color.set(SKINS[Math.floor(rng() * SKINS.length)]));
    hair.setColorAt(i, color.set(HAIRS[Math.floor(rng() * HAIRS.length)]));
    arms.setColorAt(i, color.set(shirt));
    return { ...s, ph: rng() * Math.PI * 2, sc: 0.85 + rng() * 0.3, y0: s.y, cheer: 0, slump: 0, rise: 0 };
  });
  for (const m of [bodies, heads, hair, arms]) m.instanceColor.needsUpdate = true;

  // Flags held up by some fans.
  const flagFans = data.filter((_, i) => i % 23 === 5);
  const flagGeo = mergeGeometries([
    placed(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 5), 0, 0.8, 0),
    placed(new THREE.PlaneGeometry(1.0, 0.65, 4, 1), 0.52, 1.3, 0),
  ]);
  const flags = new THREE.InstancedMesh(flagGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), flagFans.length);
  flags.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flagFans.forEach((f, i) => flags.setColorAt(i, color.set(TEAMS[f.team].kit.shirt)));
  flags.instanceColor.needsUpdate = true;
  scene.add(flags);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const hidden = new THREE.Vector3(0.0001, 0.0001, 0.0001);

  return {
    /** mood: { excite 0..1, celebrate: team id or null, groan 0..1, wave: bool } */
    update(t, dt, mood) {
      for (let i = 0; i < n; i++) {
        const f = data[i];
        const mine = mood.celebrate === f.team;
        const theirs = mood.celebrate && !mine;
        f.cheer += ((mine ? 1 : 0) - f.cheer) * Math.min(1, dt * 6);
        f.slump += ((theirs || mood.groan > 0.3 ? 1 : 0) - f.slump) * Math.min(1, dt * 3);
        const near = mood.excite * (mood.attackingEnd !== 0 && Math.sign(f.x) === mood.attackingEnd ? 1 : 0.4);
        f.rise += (near - f.rise) * Math.min(1, dt * 2);
        let y = f.y0 + Math.sin(t * 2 + f.ph) * 0.015;
        let armsUp = false;
        let lean = 0;
        let yaw = f.face + Math.sin(t * 0.7 + f.ph) * 0.15;
        y += f.rise * (0.12 + Math.abs(Math.sin(t * 5 + f.ph)) * 0.12);
        if (f.cheer > 0.05) {
          y += Math.abs(Math.sin(t * 9 + f.ph)) * 0.5 * f.cheer;
          armsUp = true;
          yaw += Math.sin(t * 6 + f.ph) * 0.3 * f.cheer;
        }
        if (mood.wave) {
          const w = Math.max(0, Math.sin(t * 3.2 - (f.x * 0.18 + f.z * 0.18)));
          y += w * 0.45;
          if (w > 0.6) armsUp = true;
        }
        if (f.slump > 0.05) {
          lean = 0.35 * f.slump;
          if (mood.groan > 0.3) armsUp = (i % 3 === 0);
        }
        e.set(lean, yaw, 0);
        q.setFromEuler(e);
        v.set(f.x, y, f.z);
        s.setScalar(f.sc);
        m4.compose(v, q, s);
        bodies.setMatrixAt(i, m4);
        heads.setMatrixAt(i, m4);
        hair.setMatrixAt(i, m4);
        m4.compose(v, q, armsUp ? s : hidden);
        arms.setMatrixAt(i, m4);
      }
      flagFans.forEach((f, i) => {
        const waveAmp = 0.25 + f.cheer * 0.6 + f.rise * 0.3;
        e.set(0, f.face + Math.PI / 2 + Math.sin(t * 4 + f.ph) * waveAmp, Math.sin(t * 3 + f.ph) * 0.2 * (1 + f.cheer));
        q.setFromEuler(e);
        v.set(f.x, f.y0 + 0.4 + Math.abs(Math.sin(t * 9 + f.ph)) * 0.4 * f.cheer, f.z);
        s.setScalar(1.1);
        m4.compose(v, q, s);
        flags.setMatrixAt(i, m4);
      });
      bodies.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
      hair.instanceMatrix.needsUpdate = true;
      arms.instanceMatrix.needsUpdate = true;
      flags.instanceMatrix.needsUpdate = true;
    },
  };
}
