// On-pitch readouts: a stamina bar over every player, the controlled player's ring, arrow
// and name tag, the pass receiver's ring, the aim line and shot power arc, and little speech
// bubbles: "PRESS!" over pressers, "huff..." over tired legs.

import * as THREE from 'three';

function labelTexture(text, bg, fg, w = 256, h = 72) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  const r = h / 2.4;
  g.beginPath();
  g.moveTo(r, 4);
  g.arcTo(w - 4, 4, w - 4, h - 4, r);
  g.arcTo(w - 4, h - 4, 4, h - 4, r);
  g.arcTo(4, h - 4, 4, 4, r);
  g.arcTo(4, 4, w - 4, 4, r);
  g.fill();
  g.fillStyle = fg;
  g.font = `900 ${h * 0.55}px "Trebuchet MS", "Arial Black", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function sprite(tex, w, h) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(w, h, 1);
  s.renderOrder = 10;
  return s;
}

export class Markers {
  constructor(scene, players) {
    this.scene = scene;
    this.items = new Map();
    const pressTex = labelTexture('PRESS!', '#ff3a5c', '#ffffff', 200, 64);
    const tiredTex = labelTexture('huff…', '#8fd3ff', '#13305c', 200, 64);
    for (const p of players) {
      const g = new THREE.Group();
      // Stamina bar: a dark back and a coloured fill, as camera-facing sprites.
      const back = sprite(labelTexture('', 'rgba(15,20,40,0.75)', '#fff', 128, 24), 1.25, 0.24);
      const fillMat = new THREE.SpriteMaterial({ color: 0x5cff7a, depthTest: false });
      const fill = new THREE.Sprite(fillMat);
      fill.scale.set(1.12, 0.13, 1);
      fill.center.set(0, 0.5);
      fill.position.x = -0.56;
      fill.renderOrder = 11;
      const bar = new THREE.Group();
      bar.add(back, fill);
      bar.position.y = 3.55;
      g.add(bar);
      const press = sprite(pressTex, 1.6, 0.52);
      press.position.y = 4.1;
      press.visible = false;
      g.add(press);
      const tired = sprite(tiredTex, 1.45, 0.47);
      tired.position.y = 4.1;
      tired.visible = false;
      g.add(tired);
      const tag = sprite(labelTexture(`${p.name.toUpperCase()} ${p.number}`, p.team.kit.shirt, '#ffffff', 256, 64), 2.0, 0.5);
      tag.position.y = 4.05;
      tag.visible = false;
      g.add(tag);
      scene.add(g);
      this.items.set(p, { g, fill, fillMat, press, tired, tag, bar });
    }

    // Controlled-player ring with a direction notch, and a floating arrow.
    const ringShape = new THREE.Shape();
    ringShape.absarc(0, 0, 0.95, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, 0.72, 0, Math.PI * 2, true);
    ringShape.holes.push(hole);
    this.ctrlRing = new THREE.Mesh(new THREE.ShapeGeometry(ringShape, 40), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.95, depthWrite: false }));
    this.ctrlRing.rotation.x = -Math.PI / 2;
    scene.add(this.ctrlRing);
    const notch = new THREE.Shape();
    notch.moveTo(-0.28, 1.0);
    notch.lineTo(0.28, 1.0);
    notch.lineTo(0, 1.45);
    this.notch = new THREE.Mesh(new THREE.ShapeGeometry(notch), this.ctrlRing.material);
    this.notch.rotation.x = -Math.PI / 2;
    scene.add(this.notch);
    this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 4), new THREE.MeshBasicMaterial({ color: 0xffe14a }));
    this.arrow.rotation.x = Math.PI;
    scene.add(this.arrow);

    this.recvRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 36), new THREE.MeshBasicMaterial({ color: 0x7dfcff, transparent: true, opacity: 0.9, depthWrite: false }));
    this.recvRing.rotation.x = -Math.PI / 2;
    scene.add(this.recvRing);

    // Aim line: a strip of dashes on the grass.
    const dashC = document.createElement('canvas');
    dashC.width = 64;
    dashC.height = 8;
    const dg = dashC.getContext('2d');
    dg.fillStyle = '#ffffff';
    dg.fillRect(0, 0, 40, 8);
    const dashTex = new THREE.CanvasTexture(dashC);
    dashTex.wrapS = THREE.RepeatWrapping;
    this.aimMat = new THREE.MeshBasicMaterial({ map: dashTex, transparent: true, opacity: 0.8, depthWrite: false, color: 0xffffff });
    this.aim = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.14), this.aimMat);
    this.aim.rotation.x = -Math.PI / 2;
    scene.add(this.aim);
    this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false }));
    this.reticle.rotation.x = -Math.PI / 2;
    scene.add(this.reticle);
  }

  update(world, controller, time) {
    const ball = world.ball;
    const phase = world.match.phase;
    const live = phase === 'play' || phase === 'restart';
    for (const [p, it] of this.items) {
      it.g.position.set(p.pos.x, it.g.position.y, p.pos.z);
      it.g.position.y = p.action?.name === 'slide' ? -1.0 : 0;
      const st = p.stamina;
      it.fill.scale.x = 1.12 * Math.max(0.02, st);
      it.fillMat.color.setHSL(0.33 * Math.min(1, st / 0.75), 0.95, 0.55);
      it.bar.visible = phase !== 'title' && !(p.mood && phase !== 'play');
      it.press.visible = live && p.assignment === 'press' && p !== world.controlled && ball.owner && ball.owner.team !== p.team && Math.hypot(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z) < 7;
      it.tired.visible = live && !it.press.visible && p.tired && p !== world.controlled;
      it.tag.visible = p === world.controlled && phase !== 'title';
      const bob = Math.sin(time * 5) * 0.05;
      it.press.position.y = 4.15 + bob;
      it.tired.position.y = 4.15 + bob;
    }
    const c = world.controlled;
    const show = c && phase !== 'title' && phase !== 'fulltime';
    this.ctrlRing.visible = this.notch.visible = this.arrow.visible = !!show;
    if (show) {
      this.ctrlRing.position.set(c.pos.x, 0.04, c.pos.z);
      this.notch.position.copy(this.ctrlRing.position);
      this.notch.scale.setScalar(1.35);
      this.notch.rotation.z = c.heading + Math.PI;
      this.notch.rotation.set(-Math.PI / 2, 0, c.heading + Math.PI);
      this.arrow.position.set(c.pos.x, 4.75 + Math.sin(time * 6) * 0.1, c.pos.z);
      const s = 1.35 + Math.sin(time * 5) * 0.06;
      this.ctrlRing.scale.setScalar(s);
    }
    const pass = world.pendingPass;
    this.recvRing.visible = !!(pass && pass.to && pass.from.team.humanControlled);
    if (this.recvRing.visible) {
      this.recvRing.position.set(pass.point.x, 0.05, pass.point.z);
      this.recvRing.scale.setScalar(1 + Math.sin(time * 10) * 0.12);
    }

    // Aim line from the controlled ball carrier.
    const aim = controller?.lastAim;
    const r = world.match.restart;
    const takingSetPiece = phase === 'restart' && r && r.human && r.ready && r.taker === c;
    const carrying = show && (ball.owner === c || takingSetPiece) && aim && live;
    this.aim.visible = this.reticle.visible = !!carrying;
    if (carrying) {
      const charge = controller.charge;
      const len = charge ? 4 + Math.min(1, charge.t) * 10 : 4.5;
      const ax = c.pos.x + aim.x * (len / 2 + 0.8);
      const az = c.pos.z + aim.z * (len / 2 + 0.8);
      this.aim.position.set(ax, 0.06, az);
      this.aim.scale.set(len, 1, 1);
      this.aim.rotation.set(-Math.PI / 2, 0, Math.atan2(-aim.z, aim.x));
      this.aimMat.map.repeat.set(len / 0.7, 1);
      this.aimMat.map.offset.x = -time * 2;
      this.aimMat.color.set(charge?.kind === 'shot' ? 0xffb02e : 0xffffff);
      this.reticle.position.set(c.pos.x + aim.x * (len + 1), 0.06, c.pos.z + aim.z * (len + 1));
      this.reticle.material.color.set(charge?.kind === 'shot' ? 0xffb02e : 0xffffff);
    }
  }
}
