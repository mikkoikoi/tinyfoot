// Poses a chibi rig every frame from what its player is doing: idle breathing, jog and
// sprint cycles, kicks with a wind-up and follow-through, tackles, slides, keeper dives,
// stumbles, a celebration of the player's own (jump, airplane, spin, knee slide, flex),
// slumped defeat and hands-on-knees tiredness. Joints ease toward each target pose, and the
// face changes with the moment (focus, shout, joy, sad, tired, blinking).

import { clamp, damp, angleDelta } from '../core/mathUtil.js';

const JOINTS = ['hipsY', 'bodyX', 'bodyZ', 'bodyY', 'spineX', 'spineZ', 'spineY', 'neckX', 'headY', 'headZ',
  'thighLX', 'thighRX', 'thighLZ', 'thighRZ', 'kneeLX', 'kneeRX', 'footLX', 'footRX',
  'shoulderLX', 'shoulderRX', 'shoulderLZ', 'shoulderRZ', 'elbowLX', 'elbowRX', 'squash'];

export class ChibiAnimator {
  constructor(rig, seed) {
    this.rig = rig;
    this.phase = seed * 1.7;
    this.cur = Object.fromEntries(JOINTS.map((j) => [j, 0]));
    this.cur.squash = 1;
    this.blinkIn = 1 + (seed % 5) * 0.7;
    this.blinking = 0;
    this.spin = 0;
    this.seed = seed;
  }

  update(p, world, dt) {
    const t = world.time;
    const pose = Object.fromEntries(JOINTS.map((j) => [j, 0]));
    pose.squash = 1;
    const sp = p.speed;
    const ball = world.ball;
    let expr = 'neutral';
    let snap = 0.07; // joint time constant
    let lift = 0;

    // Locomotion base.
    const run = clamp(sp / 8, 0, 1);
    this.phase += dt * (4 + sp * 1.55);
    const ph = this.phase;
    if (sp > 0.35) {
      const A = 0.35 + 0.65 * run;
      pose.thighLX = -Math.sin(ph) * A;
      pose.thighRX = Math.sin(ph) * A;
      pose.kneeLX = Math.max(0, Math.sin(ph + 1.4)) * A * 1.6;
      pose.kneeRX = Math.max(0, Math.sin(ph + 1.4 + Math.PI)) * A * 1.6;
      pose.shoulderLX = Math.sin(ph) * A * 1.1;
      pose.shoulderRX = -Math.sin(ph) * A * 1.1;
      pose.elbowLX = -0.9 - run * 0.5;
      pose.elbowRX = -0.9 - run * 0.5;
      pose.shoulderLZ = 0.12;
      pose.shoulderRZ = -0.12;
      pose.spineX = 0.08 + run * 0.22 + (p.sprinting ? 0.1 : 0);
      pose.spineY = Math.sin(ph) * 0.12 * run;
      pose.hipsY = Math.abs(Math.cos(ph)) * 0.06 * (0.4 + run);
      pose.neckX = -pose.spineX * 0.6;
      if (ball.owner === p) expr = 'focus';
    } else {
      // Idle: breathing, ready stance for keepers, hands on knees when tired.
      const br = Math.sin(t * 2.2 + this.seed);
      pose.spineX = 0.03 + br * 0.015;
      pose.shoulderLZ = 0.16 + br * 0.02;
      pose.shoulderRZ = -0.16 - br * 0.02;
      pose.elbowLX = -0.2;
      pose.elbowRX = -0.2;
      pose.hipsY = br * 0.008;
      if (p.isKeeper && Math.abs(ball.pos.x - p.pos.x) < 26) {
        pose.thighLX = pose.thighRX = -0.35;
        pose.kneeLX = pose.kneeRX = 0.6;
        pose.thighLZ = 0.15;
        pose.thighRZ = -0.15;
        pose.hipsY = -0.07;
        pose.spineX = 0.3;
        pose.shoulderLX = pose.shoulderRX = -0.6;
        pose.shoulderLZ = 0.6;
        pose.shoulderRZ = -0.6;
        pose.elbowLX = pose.elbowRX = -0.6;
        expr = 'focus';
      } else if (p.tired && world.match.phase !== 'title') {
        pose.spineX = 0.75;
        pose.neckX = -0.55;
        pose.shoulderLX = pose.shoulderRX = -0.75;
        pose.elbowLX = pose.elbowRX = -0.15;
        pose.thighLX = pose.thighRX = -0.25;
        pose.kneeLX = pose.kneeRX = 0.45;
        pose.hipsY = -0.06 + Math.sin(t * 7) * 0.01;
      }
    }
    if (p.tired) expr = 'tired';
    if (p.assignment === 'press' && sp > 3) expr = 'focus';

    // Head turns toward the ball.
    const toBall = Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z);
    pose.headY = clamp(angleDelta(p.heading, toBall), -1.0, 1.0) * 0.8;

    // Actions override.
    const a = p.action;
    if (a) {
      const k = a.t / a.dur;
      snap = 0.035;
      if (a.name === 'shoot' || a.name === 'pass' || a.name === 'loft') {
        const big = a.name === 'shoot' ? 1 : a.name === 'loft' ? 0.8 : 0.55;
        const wind = k < 0.35 ? k / 0.35 : 1;
        const strike = k < 0.35 ? 0 : clamp((k - 0.35) / 0.3, 0, 1);
        pose.thighRX = 0.9 * big * wind - (1.3 * big + 0.9) * strike;
        pose.kneeRX = 1.4 * big * (1 - strike) * wind;
        pose.thighLX = -0.15;
        pose.kneeLX = 0.25;
        pose.shoulderLZ = 0.9 * big + 0.1;
        pose.shoulderRZ = -0.5 * big;
        pose.shoulderLX = -0.5 * strike;
        pose.spineX = 0.1 - 0.25 * strike * big;
        pose.spineY = -0.3 * strike * big;
        if (a.name === 'shoot') expr = 'shout';
      } else if (a.name === 'tackle') {
        pose.thighRX = -1.2;
        pose.kneeRX = 0.15;
        pose.thighLX = 0.3;
        pose.kneeLX = 0.8;
        pose.spineX = 0.35;
        pose.hipsY = -0.12;
        pose.shoulderLZ = 0.7;
        pose.shoulderRZ = -0.7;
        expr = 'shout';
      } else if (a.name === 'slide') {
        pose.bodyX = -1.15;
        pose.hipsY = -0.36;
        pose.thighRX = -0.35;
        pose.thighLX = 0.25;
        pose.kneeLX = 1.3;
        pose.spineX = 0.75;
        pose.shoulderLX = pose.shoulderRX = 0.6;
        pose.shoulderLZ = 1.0;
        pose.shoulderRZ = -1.0;
        pose.neckX = 0.4;
        expr = 'shout';
      } else if (a.name === 'dive') {
        const side = a.side || 0;
        const arc = Math.sin(clamp(k * 1.6, 0, 1) * Math.PI);
        if (side !== 0) {
          // Roll toward the world side of the dive, whichever way the keeper faces.
          pose.bodyZ = side * (Math.sign(Math.sin(p.heading)) || 1) * clamp(k * 3, 0, 1) * 1.35;
          lift = arc * (a.high ? 1.0 : 0.45);
          pose.shoulderLZ = 2.7;
          pose.shoulderRZ = -2.7;
          pose.thighLZ = 0.3;
          pose.thighRZ = -0.3;
        } else {
          pose.shoulderLX = pose.shoulderRX = a.high ? -2.8 : -1.3;
          pose.hipsY = -0.15;
          pose.kneeLX = pose.kneeRX = 0.8;
          pose.thighLX = pose.thighRX = -0.5;
        }
        pose.elbowLX = pose.elbowRX = -0.1;
        expr = 'shout';
      } else if (a.name === 'throwHold' || a.name === 'throw') {
        // Both hands up in front of the face, then a two-handed swing forward.
        const swing = a.name === 'throw' ? clamp(k / 0.45, 0, 1) : 0;
        const breathe = a.name === 'throwHold' ? Math.sin(t * 3) * 0.06 : 0;
        pose.shoulderLX = pose.shoulderRX = -2.05 + swing * 1.0 + breathe;
        pose.shoulderLZ = 0.32 - swing * 0.15;
        pose.shoulderRZ = -0.32 + swing * 0.15;
        pose.elbowLX = pose.elbowRX = -0.35 * (1 - swing);
        pose.spineX = -0.16 + swing * 0.42;
        pose.neckX = -0.1 + swing * 0.15;
        pose.thighLX = -0.25;
        pose.kneeLX = 0.3;
        pose.thighRX = 0.2;
        if (a.name === 'throw') expr = 'shout';
      } else if (a.name === 'stumble') {
        pose.bodyX = Math.sin(k * Math.PI) * 0.45;
        pose.shoulderLX = -1.8 + Math.sin(t * 20) * 0.6;
        pose.shoulderRX = -1.5 + Math.cos(t * 20) * 0.6;
        pose.shoulderLZ = 1.0;
        pose.shoulderRZ = -1.0;
        expr = 'shout';
      }
    }

    // Moods: celebrating, slumped, cheering.
    const mood = p.mood;
    if (mood && !a) {
      const mt = mood.t;
      snap = 0.06;
      if (mood.name === 'celebrate') {
        expr = 'joy';
        const style = p.spec.celebrate;
        const moving = sp > 2;
        if (moving && style !== 'airplane') {
          pose.shoulderLX = pose.shoulderRX = -2.6;
          pose.shoulderLZ = 0.4;
          pose.shoulderRZ = -0.4;
        } else if (style === 'airplane') {
          pose.shoulderLZ = 1.55;
          pose.shoulderRZ = -1.55;
          pose.shoulderLX = pose.shoulderRX = 0;
          pose.elbowLX = pose.elbowRX = 0;
          pose.bodyZ = Math.sin(mt * 3) * 0.3;
        } else if (style === 'jump') {
          lift = Math.max(0, Math.sin(mt * 7)) * 0.55;
          pose.shoulderLX = pose.shoulderRX = -2.9;
          pose.shoulderLZ = 0.3;
          pose.shoulderRZ = -0.3;
          pose.kneeLX = pose.kneeRX = lift * 1.6;
          pose.thighLX = pose.thighRX = -lift * 0.9;
          pose.squash = lift < 0.02 ? 0.9 : 1.06;
        } else if (style === 'spin') {
          this.spin += dt * 9;
          pose.bodyY = this.spin;
          pose.shoulderLZ = 2.4;
          pose.shoulderRZ = -2.4;
          lift = Math.abs(Math.sin(mt * 4.5)) * 0.2;
        } else if (style === 'kneeslide') {
          pose.thighLX = pose.thighRX = 0.25;
          pose.kneeLX = pose.kneeRX = 1.9;
          pose.hipsY = -0.36;
          pose.spineX = -0.45;
          pose.neckX = 0.35;
          pose.shoulderLX = pose.shoulderRX = -2.7;
          pose.shoulderLZ = 0.6;
          pose.shoulderRZ = -0.6;
        } else {
          // flex
          pose.shoulderLZ = 1.45;
          pose.shoulderRZ = -1.45;
          pose.elbowLX = pose.elbowRX = -2.0;
          pose.shoulderLX = pose.shoulderRX = -0.2;
          lift = Math.abs(Math.sin(mt * 5)) * 0.12;
          pose.spineX = -0.15;
        }
      } else if (mood.name === 'sad') {
        expr = 'sad';
        if (sp < 1) {
          if (p.number % 2) {
            pose.shoulderLX = pose.shoulderRX = -2.5;
            pose.shoulderLZ = 0.9;
            pose.shoulderRZ = -0.9;
            pose.elbowLX = pose.elbowRX = -2.2;
            pose.neckX = 0.45;
          } else {
            pose.spineX = 0.7;
            pose.neckX = 0.3;
            pose.shoulderLX = pose.shoulderRX = -0.75;
            pose.thighLX = pose.thighRX = -0.25;
            pose.kneeLX = pose.kneeRX = 0.45;
            pose.hipsY = -0.06;
          }
        }
      } else if (mood.name === 'cheer') {
        expr = 'joy';
        const clap = Math.sin(mt * 12);
        pose.shoulderLX = pose.shoulderRX = -1.3;
        pose.shoulderLZ = 0.3 + clap * 0.25;
        pose.shoulderRZ = -0.3 - clap * 0.25;
        pose.elbowLX = pose.elbowRX = -0.6;
      }
    }

    // Blinking.
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinking = 0.12;
      this.blinkIn = 2.4 + ((this.seed * 7.3 + t) % 3);
    }
    if (this.blinking > 0) {
      this.blinking -= dt;
      if (expr === 'neutral' || expr === 'focus') expr = 'blink';
    }

    // Ease joints toward the pose.
    const c = this.cur;
    for (const j of JOINTS) {
      if (j === 'bodyY') continue;
      c[j] = damp(c[j], pose[j], snap, dt);
    }
    if (!mood || mood.name !== 'celebrate' || p.spec.celebrate !== 'spin') {
      this.spin = 0;
      c.bodyY = damp(c.bodyY, 0, 0.1, dt);
    } else c.bodyY = pose.bodyY;
    this.lift = damp(this.lift ?? 0, lift, 0.05, dt);

    const b = this.rig.bones;
    const body = this.rig.body;
    b.hips.position.y = 0.64 + c.hipsY;
    body.rotation.set(c.bodyX, c.bodyY, c.bodyZ);
    body.position.y = this.lift + (c.bodyZ !== 0 ? Math.abs(Math.sin(c.bodyZ)) * 0.45 : 0) + Math.max(0, -Math.sin(c.bodyX)) * 0.25;
    body.scale.set(1 / Math.sqrt(c.squash), c.squash, 1 / Math.sqrt(c.squash));
    b.spine.rotation.set(c.spineX, c.spineY, c.spineZ);
    b.neck.rotation.set(c.neckX, 0, 0);
    b.head.rotation.set(0, c.headY, c.headZ);
    b.thighL.rotation.set(c.thighLX, 0, c.thighLZ);
    b.thighR.rotation.set(c.thighRX, 0, c.thighRZ);
    b.kneeL.rotation.x = c.kneeLX;
    b.kneeR.rotation.x = c.kneeRX;
    b.footL.rotation.x = -c.kneeLX * 0.3 - c.thighLX * 0.2;
    b.footR.rotation.x = -c.kneeRX * 0.3 - c.thighRX * 0.2;
    b.shoulderL.rotation.set(c.shoulderLX, 0, c.shoulderLZ);
    b.shoulderR.rotation.set(c.shoulderRX, 0, c.shoulderRZ);
    b.elbowL.rotation.x = c.elbowLX;
    b.elbowR.rotation.x = c.elbowRX;

    this.rig.setExpression(expr);
  }
}
