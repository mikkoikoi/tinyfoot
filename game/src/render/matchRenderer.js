// Draws the match: builds the pitch, stadium, crowd, chibi players, ball, effects and
// markers once, then each frame moves them to the simulation's state and turns the frame's
// events (kicks, goals, saves, tackles) into confetti, puffs, rings, net ripples and crowd mood.

import * as THREE from 'three';
import { PITCH } from '../config.js';
import { BallArt } from './ballArt.js';
import { ChibiAnimator } from './chibiAnimator.js';
import { buildChibi } from './chibiRig.js';
import { buildCrowd } from './crowdArt.js';
import { Effects } from './effectsArt.js';
import { Markers } from './markersArt.js';
import { buildPitch } from './pitchArt.js';
import { createRenderer, createScene } from './sceneSetup.js';
import { buildStadium } from './stadiumArt.js';

export class MatchRenderer {
  constructor(canvas, world, camera) {
    this.world = world;
    this.camera = camera;
    this.renderer = createRenderer(canvas);
    const { scene } = createScene();
    this.scene = scene;
    const { goals } = buildPitch(scene);
    this.goals = goals;
    const stadium = buildStadium(scene);
    this.screen = stadium.screen;
    this.boards = stadium.boards;
    let s = 99;
    const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    this.crowd = buildCrowd(scene, stadium.seats, rng);
    this.crowdMood = { excite: 0, celebrate: null, celebrateT: 0, groan: 0, wave: false, attackingEnd: 0 };

    this.rigs = new Map();
    const contact = contactShadowMaterial();
    const contactGeo = new THREE.PlaneGeometry(1.25, 1.25);
    world.players.forEach((p, i) => {
      const kit = p.isKeeper ? p.team.keeperKit : p.team.kit;
      const rig = buildChibi(p.spec, kit, p.team.short, i, p.isKeeper);
      // A soft contact shadow (cheap ambient occlusion) under the feet.
      const blob = new THREE.Mesh(contactGeo, contact);
      blob.rotation.x = -Math.PI / 2;
      blob.position.y = 0.015;
      blob.renderOrder = 1;
      rig.root.add(blob);
      scene.add(rig.root);
      this.rigs.set(p, { rig, anim: new ChibiAnimator(rig, i + 1) });
    });
    this.ball = new BallArt(scene);
    this.effects = new Effects(scene);
    this.markers = new Markers(scene, world.players);
    this.screenFlash = 0;
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.camera.setAspect(w / h);
  }

  /** Turns simulation events into visual feedback. */
  handleEvents(events) {
    const fx = this.effects;
    const cam = this.camera;
    const w = this.world;
    for (const e of events) {
      switch (e.type) {
        case 'kick':
          fx.puff(e.x, e.z, e.kind === 'shot' ? 10 : 4, e.kind === 'shot' ? 1.3 : 0.7);
          if (e.kind === 'shot') {
            fx.ring(e.x, e.z, 0xffb02e, 6, 0.45);
            cam.bump(0.35);
          } else if (e.kind === 'loft') fx.ring(e.x, e.z, 0x9ad8ff, 3.5, 0.4);
          break;
        case 'bounce':
          if (e.strength > 0.2) fx.puff(e.x, e.z, 3, 0.5 + e.strength * 0.5);
          break;
        case 'slide':
          fx.puff(e.player.pos.x, e.player.pos.z, 10, 1.2, 0xb9e88a);
          break;
        case 'tackleWin':
          fx.ring(e.player.pos.x, e.player.pos.z, 0x7dfcff, 4, 0.4);
          fx.puff(e.player.pos.x, e.player.pos.z, 6, 0.9);
          break;
        case 'woodwork':
          fx.ring(e.x, e.z, 0xffffff, 3, 0.35);
          cam.bump(0.5);
          this.crowdMood.groan = 1;
          break;
        case 'net':
          this.goals.find((g) => g.end === e.end)?.hit(e.z, e.y, e.strength);
          break;
        case 'save':
          fx.ring(e.player.pos.x, e.player.pos.z, 0xb8f03a, 4, 0.45);
          this.crowdMood.groan = 0.8;
          break;
        case 'nearMiss':
          this.crowdMood.groan = 1;
          break;
        case 'goal': {
          const team = w.teams[e.team];
          this.crowdMood.celebrate = e.team;
          this.crowdMood.celebrateT = 0;
          cam.bump(1.1);
          const gx = (PITCH.length / 2) * e.end;
          fx.confettiBurst(gx, 2, 0, [team.kit.shirt, team.kit.trim, '#ffe14a'], 180, 6);
          // Bursts over the scoring team's stands.
          const standX = e.team === 'home' ? -1 : 1;
          fx.confettiBurst(standX * (PITCH.length / 2 + 11), 7, 0, [team.kit.shirt, team.kit.trim], 160, 14);
          fx.confettiBurst(standX * 20, 8, -(PITCH.width / 2 + 11), [team.kit.shirt, team.kit.trim], 160, 18);
          this.screenFlash = 3;
          break;
        }
        case 'fulltime':
          if (e.winner) {
            const team = w.teams[e.winner];
            this.crowdMood.celebrate = e.winner;
            this.crowdMood.celebrateT = -1e9;
            fx.confettiBurst(0, 6, -(PITCH.width / 2 + 10), [team.kit.shirt, team.kit.trim, '#ffe14a'], 300, 40);
            fx.confettiBurst(0, 3, 0, [team.kit.shirt, team.kit.trim, '#ffe14a'], 200, 16);
          }
          break;
      }
    }
  }

  render(dt, controller) {
    const w = this.world;
    const t = w.time;
    for (const [p, { rig, anim }] of this.rigs) {
      rig.root.position.set(p.pos.x, 0, p.pos.z);
      rig.root.rotation.y = p.heading;
      anim.update(p, w, dt);
    }
    this.ball.update(w.ball, this.camera.camera, dt, t);
    for (const g of this.goals) g.update(dt, t);
    this.effects.update(dt);
    this.markers.update(w, controller, t);

    // Crowd mood follows the ball toward each goal.
    const m = w.match;
    const cm = this.crowdMood;
    const bx = w.ball.pos.x;
    const near = Math.max(0, (Math.abs(bx) - 10) / (PITCH.length / 2 - 10));
    cm.excite += ((m.phase === 'play' ? near : 0) - cm.excite) * Math.min(1, dt * 1.5);
    cm.attackingEnd = Math.sign(bx);
    cm.groan = Math.max(0, cm.groan - dt * 0.6);
    cm.celebrateT += dt;
    if (cm.celebrate && cm.celebrateT > 6 && m.phase !== 'fulltime') cm.celebrate = null;
    cm.wave = m.phase === 'halftime' || m.phase === 'title' || (m.phase === 'kickoff' && m.half === 2);
    this.crowd.update(t, dt, cm);

    this.screenFlash = Math.max(0, this.screenFlash - dt);
    this.screen.update(m, w.teams, this.screenFlash > 0 && Math.floor(t * 4) % 2 === 0);
    for (const b of this.boards) b.offset.x = (t * 0.02) % 1;

    this.renderer.render(this.scene, this.camera.camera);
  }
}

/** A dark radial smudge used under each player to seat it on the grass. */
function contactShadowMaterial() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(10,30,10,0.55)');
  rg.addColorStop(0.55, 'rgba(10,30,10,0.25)');
  rg.addColorStop(1, 'rgba(10,30,10,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
}
