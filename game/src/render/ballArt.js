// The ball as seen: a bright panelled ball that reads at speed, a ground shadow that shrinks
// as it rises, a glowing ring under it, a dotted height line while it flies, and a ribbon
// trail behind passes and shots (hotter for shots).

import * as THREE from 'three';
import { BALL } from '../config.js';

function ballTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 512, 256);
  const star = (cx, cy, r, color) => {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9);
    }
    g.closePath();
    g.fill();
  };
  const cols = ['#ff4f7b', '#2f3a8f'];
  let k = 0;
  for (let y = 40; y < 256; y += 88) {
    for (let x = (y / 88) % 2 ? 0 : 64; x < 560; x += 128) star(x, y, 30, cols[k++ % 2]);
  }
  g.strokeStyle = 'rgba(40,40,60,0.35)';
  g.lineWidth = 3;
  for (let x = 0; x < 512; x += 64) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 32, 256);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class BallArt {
  constructor(scene) {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL.radius, 32, 20),
      new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.12 }),
    );
    this.mesh.castShadow = true;
    scene.add(this.mesh);

    const sc = document.createElement('canvas');
    sc.width = sc.height = 64;
    const g = sc.getContext('2d');
    const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(0,0,0,0.55)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 64, 64);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    scene.add(this.shadow);

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.62, 32),
      new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    scene.add(this.ring);

    // Height line: a thin dashed pole from the grass to the ball while it is in the air.
    this.pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 1, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }),
    );
    scene.add(this.pole);

    // Trail ribbon.
    this.trailLen = 22;
    this.points = [];
    const geo = new THREE.BufferGeometry();
    this.trailPos = new Float32Array(this.trailLen * 2 * 3);
    this.trailAlpha = new Float32Array(this.trailLen * 2);
    geo.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.trailAlpha, 1));
    const idx = [];
    for (let i = 0; i < this.trailLen - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(idx);
    this.trailMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { color: { value: new THREE.Color(0xffffff) } },
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 color; varying float vA; void main(){ gl_FragColor = vec4(color, vA); }',
    });
    this.trail = new THREE.Mesh(geo, this.trailMat);
    this.trail.frustumCulled = false;
    scene.add(this.trail);
    this.heat = 0;
  }

  update(ball, camera, dt, time) {
    const p = ball.pos;
    this.mesh.position.copy(p);
    // Roll about the axis perpendicular to travel.
    const sp = Math.hypot(ball.vel.x, ball.vel.z);
    if (sp > 0.05) {
      const axis = new THREE.Vector3(ball.vel.z, 0, -ball.vel.x).normalize();
      this.mesh.rotateOnWorldAxis(axis, (sp / BALL.radius) * dt);
    }
    const h = Math.max(0, p.y - BALL.radius);
    const s = 0.85 + h * 0.12;
    this.shadow.scale.set(s, s, s);
    this.shadow.position.set(p.x, 0.02, p.z);
    this.shadow.material.opacity = Math.max(0.25, 1 - h * 0.12);
    this.ring.position.set(p.x, 0.03, p.z);
    const pulse = 1 + Math.sin(time * 6) * 0.08;
    this.ring.scale.setScalar(pulse * (ball.owner ? 0.8 : 1.05 + h * 0.05));
    this.ring.material.opacity = ball.owner ? 0.45 : 0.9;
    this.pole.visible = h > 0.4;
    if (this.pole.visible) {
      this.pole.position.set(p.x, h / 2, p.z);
      this.pole.scale.y = h;
    }

    // Trail: only while the ball is loose and quick.
    const kind = ball.lastKickKind;
    const hot = !ball.owner && sp > 9;
    this.heat += ((hot ? 1 : 0) - this.heat) * Math.min(1, dt * (hot ? 12 : 4));
    this.trailMat.uniforms.color.value.set(kind === 'shot' ? 0xffb02e : kind === 'loft' ? 0x9ad8ff : 0xffffff);
    // Only a moving ball adds trail points, so a paused frame keeps its trail.
    if (!this.points.length || this.points[0].distanceToSquared(p) > 1e-4) this.points.unshift(p.clone());
    if (this.points.length > this.trailLen) this.points.pop();
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    const width = kind === 'shot' ? 0.26 : 0.16;
    for (let i = 0; i < this.trailLen; i++) {
      const a = this.points[Math.min(i, this.points.length - 1)];
      const b = this.points[Math.min(i + 1, this.points.length - 1)];
      const dir = new THREE.Vector3().subVectors(a, b);
      if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0);
      const side = new THREE.Vector3().crossVectors(dir, camDir).normalize().multiplyScalar(width * (1 - i / this.trailLen));
      this.trailPos.set([a.x + side.x, a.y + side.y, a.z + side.z], i * 6);
      this.trailPos.set([a.x - side.x, a.y - side.y, a.z - side.z], i * 6 + 3);
      const al = this.heat * (1 - i / this.trailLen) * 0.8;
      this.trailAlpha[i * 2] = al;
      this.trailAlpha[i * 2 + 1] = al;
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
    this.trail.geometry.attributes.alpha.needsUpdate = true;
  }
}
