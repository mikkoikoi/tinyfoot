// Boots Tinyfoot Cup: builds the world, the broadcast camera, the renderer, the HUD and the
// sound, then runs the simulation at a fixed 60 steps a second and draws every frame.
// URL options: ?shot=<name> stages a screenshot scene (see shots.js), ?auto=1 lets the
// computer play both sides, ?speed=N fast-forwards, ?seed=N picks the match seed.

import { BroadcastCamera } from './camera/broadcastCamera.js';
import { SIM_STEP } from './config.js';
import { GamepadInput } from './core/gamepadInput.js';
import { Input } from './core/input.js';
import { setupKickoff, stepMatch } from './match/matchFlow.js';
import { MatchState } from './match/matchState.js';
import { createWorld } from './match/world.js';
import { HumanController } from './players/humanController.js';
import { MatchRenderer } from './render/matchRenderer.js';
import { SoundBoard } from './audio/soundBoard.js';
import { shotState, stageShot } from './shots.js';
import { Hud } from './ui/hud.js';
import { hideTitle, showFulltime, showTitle } from './ui/screens.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 7);
const shot = params.get('shot');
const auto = params.get('auto') === '1';
const speed = Math.max(0.25, Number(params.get('speed') ?? 1));

const canvas = document.getElementById('view');
const world = createWorld({ seed });
const camera = new BroadcastCamera(innerWidth / innerHeight);
const input = new Input(canvas);
const gamepad = new GamepadInput(input);
const controller = new HumanController(world, input, () => camera.pickGround(input.mouse.ndcX, input.mouse.ndcY));
const renderer = new MatchRenderer(canvas, world, camera);
const hud = new Hud(world);
const sound = new SoundBoard();

let paused = false;
let fulltimeShown = false;

function resize() {
  renderer.resize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();

function kickOff() {
  sound.start();
  fulltimeShown = false;
  setupKickoff(world, 'home');
}

/** Resets the same world for a rematch. */
function rematch() {
  world.match = new MatchState();
  world.pendingPass = null;
  world.timers = [];
  for (const p of world.players) {
    p.stamina = 1;
    p.mood = null;
    p.action = null;
    p.stats = { goals: 0, passes: 0, tackles: 0 };
  }
  hud.feed = [];
  kickOff();
}

function togglePause() {
  if (world.match.phase === 'title' || fulltimeShown) return;
  paused = !paused;
  if (!paused) input.pressed.clear(); // a button pressed while paused does not act on resume
  document.getElementById('paused').classList.toggle('show', paused);
}

addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') sound.toggleMute();
  if (e.code === 'KeyP') togglePause();
});

gamepad.onChange = (name) => hud.pushFeed(name ? 'Controller connected · A pass/press · B lob/slide · X shoot · Y through ball' : 'Controller disconnected', '#ffffff');

/** Controller buttons that work outside play: A or Menu starts and restarts, Menu pauses, View mutes. */
function padMenus() {
  const f = gamepad.fresh;
  if (!f.size) return;
  const onCard = world.match.phase === 'title' || fulltimeShown;
  if (onCard && (f.has('PadA') || f.has('PadMenu'))) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
  else if (f.has('PadMenu')) togglePause();
  if (f.has('PadView')) sound.toggleMute();
}

/** Rumble on the human side's big moments. */
function padRumble(events) {
  for (const e of events) {
    const mine = e.player?.team.humanControlled;
    if (e.type === 'goal') gamepad.rumble(world.teams[e.team].humanControlled ? 1 : 0.5, 0.6, world.teams[e.team].humanControlled ? 650 : 300);
    else if (e.type === 'shot' && mine) gamepad.rumble(0.35 + 0.5 * e.power, 0.4, 160);
    else if (e.type === 'kick' && mine && e.kind !== 'shot') gamepad.rumble(0, 0.35, 70);
    else if (e.type === 'tackleWin' && (mine || e.victim?.team.humanControlled)) gamepad.rumble(0.6, 0.5, 180);
    else if (e.type === 'woodwork') gamepad.rumble(0.7, 0.3, 220);
  }
}

window.__tinyfoot = { world, camera, renderer };

let acc = 0;
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  gamepad.poll();
  padMenus();
  if (!paused && !shot) {
    acc += dt * speed;
    let steps = 0;
    while (acc >= SIM_STEP && steps < 40) {
      stepMatch(world, auto ? null : controller, SIM_STEP);
      input.endFrame(SIM_STEP);
      acc -= SIM_STEP;
      steps++;
    }
    if (auto) followBall();
  } else if (shot) {
    // Screenshot scene: run live for its last moments, then hold still and signal ready.
    if (shotState.live > 0) {
      const step = Math.min(dt, shotState.live);
      shotState.live -= step;
      acc += step;
      while (acc >= SIM_STEP) {
        stepMatch(world, null, SIM_STEP);
        acc -= SIM_STEP;
      }
      followBall();
    } else if (++shotState.frozenFrames === 3 && shotState.onFrozen) shotState.onFrozen();
    else if (shotState.frozenFrames === 30) window.__shotReady = true;
  }
  camera.update(world, dt);
  const events = world.events;
  world.events = [];
  renderer.handleEvents(events);
  sound.handleEvents(events);
  hud.handleEvents(events);
  padRumble(events);
  sound.setExcitement(renderer.crowdMood.excite);
  if (world.match.phase === 'fulltime' && !fulltimeShown && world.match.phaseTime > 2.5 && !shot) {
    fulltimeShown = true;
    showFulltime(world, rematch);
  }
  renderer.render(dt, controller);
  hud.update(dt, camera, controller);
  requestAnimationFrame(frame);
}

/** In auto mode the HUD follows the home player nearest the ball. */
function followBall() {
  const ball = world.ball;
  let best = null;
  let bd = Infinity;
  for (const p of world.teams.home.players) {
    if (p.isKeeper) continue;
    const d = Math.hypot(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  // Display only: no controlled flag, so the computer's play is not changed by who the HUD follows.
  world.controlled = best;
}

if (shot) {
  hideTitle();
  document.body.classList.add('shot');
  stageShot(shot, { world, camera, controller, renderer, hud, followBall });
} else if (auto) {
  kickOff();
} else {
  showTitle(world, kickOff);
}
requestAnimationFrame(frame);
