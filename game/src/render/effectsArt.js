// Particle feedback: confetti storms for goals, grass puffs for kicks, slides and bounces,
// expanding shock rings under shots, and a star burst when a tackle wins the ball.

import * as THREE from 'three';

const CONFETTI_MAX = 700;
const PUFF_MAX = 160;
const RING_MAX = 10;

export class Effects {
  constructor(scene) {
    this.confetti = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.22, 0.13),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      CONFETTI_MAX,
    );
    this.confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.confetti.frustumCulled = false;
    scene.add(this.confetti);
    this.cParts = [];
    const c = new THREE.Color();
    for (let i = 0; i < CONFETTI_MAX; i++) {
      this.cParts.push({ alive: false, p: new THREE.Vector3(), v: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), life: 0 });
      this.confetti.setColorAt(i, c.set(0xffffff));
    }
    this.cNext = 0;

    this.puffs = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.16, 0),
      new THREE.MeshStandardMaterial({ color: 0xc8f0a0, roughness: 1, transparent: true, opacity: 0.85 }),
      PUFF_MAX,
    );
    this.puffs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.puffs.frustumCulled = false;
    scene.add(this.puffs);
    this.pParts = Array.from({ length: PUFF_MAX }, () => ({ alive: false, p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, size: 1 }));
    this.pNext = 0;

    this.rings = [];
    for (let i = 0; i < RING_MAX; i++) {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.8, 1, 40),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      this.rings.push({ m, life: 0, max: 0.5, grow: 4 });
    }
    this.rNext = 0;
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.s = new THREE.Vector3();
    this.hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < CONFETTI_MAX; i++) this.confetti.setMatrixAt(i, this.hide);
    for (let i = 0; i < PUFF_MAX; i++) this.puffs.setMatrixAt(i, this.hide);
  }

  /** A confetti storm in a team's colours from a point (over a stand or around a scorer). */
  confettiBurst(x, y, z, colors, count = 160, spread = 6) {
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const k = this.cNext++ % CONFETTI_MAX;
      const part = this.cParts[k];
      part.alive = true;
      part.life = 3.5 + Math.random() * 2;
      part.p.set(x + (Math.random() - 0.5) * spread, y + Math.random() * 2, z + (Math.random() - 0.5) * spread);
      part.v.set((Math.random() - 0.5) * 6, 4 + Math.random() * 7, (Math.random() - 0.5) * 6);
      part.spin.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
      this.confetti.setColorAt(k, c.set(colors[i % colors.length]));
    }
    this.confetti.instanceColor.needsUpdate = true;
  }

  puff(x, z, n = 6, power = 1, color = null) {
    for (let i = 0; i < n; i++) {
      const k = this.pNext++ % PUFF_MAX;
      const part = this.pParts[k];
      part.alive = true;
      part.max = part.life = 0.45 + Math.random() * 0.35;
      part.size = (0.6 + Math.random() * 0.8) * power;
      part.p.set(x + (Math.random() - 0.5) * 0.4, 0.1, z + (Math.random() - 0.5) * 0.4);
      part.v.set((Math.random() - 0.5) * 3 * power, 1.5 + Math.random() * 2.5 * power, (Math.random() - 0.5) * 3 * power);
    }
    if (color) this.puffs.material.color.set(color);
  }

  ring(x, z, color = 0xffffff, grow = 5, life = 0.5) {
    const r = this.rings[this.rNext++ % RING_MAX];
    r.m.position.set(x, 0.05, z);
    r.m.material.color.set(color);
    r.m.visible = true;
    r.life = r.max = life;
    r.grow = grow;
  }

  update(dt) {
    const m4 = this.m4;
    for (let i = 0; i < CONFETTI_MAX; i++) {
      const p = this.cParts[i];
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0 || p.p.y < 0) {
        p.alive = false;
        this.confetti.setMatrixAt(i, this.hide);
        continue;
      }
      p.v.y -= 6 * dt;
      p.v.multiplyScalar(Math.exp(-dt * 1.4));
      p.v.x += Math.sin(p.life * 5 + i) * dt * 2;
      p.p.addScaledVector(p.v, dt);
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      p.rot.z += p.spin.z * dt;
      this.q.setFromEuler(p.rot);
      this.s.setScalar(1.4);
      m4.compose(p.p, this.q, this.s);
      this.confetti.setMatrixAt(i, m4);
    }
    this.confetti.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < PUFF_MAX; i++) {
      const p = this.pParts[i];
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        this.puffs.setMatrixAt(i, this.hide);
        continue;
      }
      p.v.y -= 7 * dt;
      p.p.addScaledVector(p.v, dt);
      if (p.p.y < 0.05) p.p.y = 0.05;
      const k = p.life / p.max;
      this.q.identity();
      this.s.setScalar(p.size * (0.4 + k * 0.8));
      m4.compose(p.p, this.q, this.s);
      this.puffs.setMatrixAt(i, m4);
    }
    this.puffs.instanceMatrix.needsUpdate = true;

    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.m.visible = false;
        continue;
      }
      const k = 1 - r.life / r.max;
      r.m.scale.setScalar(0.4 + k * r.grow);
      r.m.material.opacity = (1 - k) * 0.85;
    }
  }
}
