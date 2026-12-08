// The broadcast overlay: scoreboard with both scores, half and match clock, possession bar,
// the camera's state, the controlled player's card with its stamina, the pass and shot power
// meter, live match stats, a feed of the latest moments and the big centre banners.

import { CAMERA_MODES } from '../camera/broadcastCamera.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor(world) {
    this.world = world;
    this.cache = new Map();
    this.feed = [];
    const t = world.teams;
    $('sb-home-name').textContent = t.home.short;
    $('sb-away-name').textContent = t.away.short;
    $('sb-home').style.setProperty('--team', t.home.kit.shirt);
    $('sb-away').style.setProperty('--team', t.away.kit.shirt);
    $('poss-home').style.background = t.home.kit.shirt;
    $('poss-away').style.background = t.away.kit.shirt;
  }

  set(id, value, prop = 'textContent') {
    const key = id + prop;
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    const el = $(id);
    if (prop === 'textContent') el.textContent = value;
    else if (prop === 'width') el.style.width = value;
    else if (prop === 'class') el.className = value;
    else if (prop === 'display') el.style.display = value;
    else if (prop === 'html') el.innerHTML = value;
  }

  pushFeed(text, color) {
    this.feed.unshift({ text, color, t: 0 });
    this.feed.length = Math.min(this.feed.length, 4);
  }

  handleEvents(events) {
    const w = this.world;
    for (const e of events) {
      switch (e.type) {
        case 'passDone':
          if (e.from.team.humanControlled || Math.random() < 0.5) this.pushFeed(`${e.from.name} → ${e.to.name}  pass`, e.from.team.kit.shirt);
          break;
        case 'tackleWin':
          this.pushFeed(`${e.player.name} wins it${e.slide ? ' (slide)' : ''}!`, e.player.team.kit.shirt);
          break;
        case 'intercept':
          this.pushFeed(`${e.player.name} intercepts`, e.player.team.kit.shirt);
          break;
        case 'save':
          this.pushFeed(`${e.kind === 'catch' ? 'Caught' : 'Saved'} by ${e.player.name}!`, e.player.team.kit.shirt);
          break;
        case 'shot':
          this.pushFeed(`${e.player.name} shoots${e.onTarget ? ' (on target)' : ''}`, e.player.team.kit.shirt);
          break;
        case 'woodwork':
          this.pushFeed('Off the woodwork!', '#ffffff');
          break;
        case 'restartTaken': {
          const label = { throw: 'throw-in', corner: 'corner', goalkick: 'goal kick' }[e.kind];
          this.pushFeed(`${w.teams[e.team].short} take the ${label}`, w.teams[e.team].kit.shirt);
          break;
        }
        case 'keeperCall':
          this.pushFeed('Keeper, come out!', w.teams[e.team].kit.shirt);
          break;
        case 'pressCall':
          this.pushFeed('Double press called!', w.teams[e.team].kit.shirt);
          break;
        case 'goal':
          this.pushFeed(`GOAL ${w.teams[e.team].short}! ${e.scorer ? e.scorer.name : ''}`, w.teams[e.team].kit.shirt);
          break;
      }
    }
  }

  update(dt, camera, controller) {
    const w = this.world;
    const m = w.match;
    this.set('sb-home-score', String(m.score.home));
    this.set('sb-away-score', String(m.score.away));
    this.set('sb-clock', m.minuteLabel);
    const halfLabel = m.phase === 'fulltime' ? 'FULL TIME' : m.phase === 'halftime' ? 'HALF TIME' : m.half === 1 ? '1ST HALF' : '2ND HALF';
    this.set('sb-half', halfLabel);
    const ph = m.possessionShare('home');
    this.set('poss-home', `${ph}%`, 'width');
    this.set('poss-away', `${100 - ph}%`, 'width');
    this.set('poss-home-label', `${ph}%`);
    this.set('poss-away-label', `${100 - ph}%`);

    // Camera state.
    this.set('cam-mode', CAMERA_MODES[camera.mode] ?? '');
    $('cam-frame').style.left = `${50 + camera.center.x * 1.15}%`;
    this.set('cam-tag', `cam ${camera.mode}`, 'class');

    // Stats.
    const s = m.stats;
    this.set('st-shots', `${s.home.shots} (${s.home.onTarget})  SHOTS  ${s.away.shots} (${s.away.onTarget})`);
    this.set('st-passes', `${s.home.passesDone}/${s.home.passes}  PASSES  ${s.away.passesDone}/${s.away.passes}`);
    this.set('st-tackles', `${s.home.tackles}  TACKLES  ${s.away.tackles}`);

    // Player card.
    const p = w.controlled;
    if (p) {
      this.set('pc-num', String(p.number));
      this.set('pc-name', p.name.toUpperCase());
      this.set('pc-role', { DEF: 'Defender', WL: 'Left wing', WR: 'Right wing', FW: 'Striker', GK: 'Keeper' }[p.role]);
      this.set('pc-stamina-fill', `${Math.round(p.stamina * 100)}%`, 'width');
      this.set('pc-stamina-fill', p.stamina < 0.3 ? 'fill low' : p.stamina < 0.6 ? 'fill mid' : 'fill', 'class');
      this.set('pc-stamina-val', `${Math.round(p.stamina * 100)}`);
      this.set('pc-sprint', p.sprinting ? 'tag on' : 'tag', 'class');
      const team = p.team.players.filter((q) => !q.isKeeper);
      const avg = team.reduce((a, q) => a + q.stamina, 0) / team.length;
      this.set('pc-team', `Team legs ${Math.round(avg * 100)}%`);
      const opp = p.team.opponent.players.filter((q) => !q.isKeeper);
      const oavg = opp.reduce((a, q) => a + q.stamina, 0) / opp.length;
      this.set('pc-opp', `${p.team.opponent.short} legs ${Math.round(oavg * 100)}%`);
    }

    // What to press at the human side's own throw-in, corner or goal kick.
    const r = m.restart;
    const hint = m.phase === 'restart' && r && r.human && r.ready ? r.hint : '';
    this.set('setpiece', hint ? 'show' : '', 'class');
    this.set('setpiece', hint);

    // Power meter.
    const ch = controller?.charge;
    this.set('meter', ch ? 'show' : '', 'class');
    if (ch) {
      const full = ch.kind === 'shot' ? 1.0 : 0.9;
      const k = Math.min(1, ch.t / full);
      this.set('meter-fill', `${Math.round(k * 100)}%`, 'width');
      this.set('meter-label', ch.kind === 'shot' ? (k > 0.85 ? 'SHOT · ROCKET (may fly over)' : k > 0.5 ? 'SHOT · RISING' : 'SHOT · LOW DRIVE') : k > 0.6 ? 'PASS · DRIVEN' : 'PASS · SHORT');
    }

    // Banner.
    const b = m.banner;
    const cardOpen = document.getElementById('fulltime').classList.contains('show');
    this.set('banner', b && !cardOpen ? `banner show ${b.text === 'GOAL!' ? 'goal' : ''} ${b.sub ? '' : 'nosub'}` : 'banner', 'class');
    if (b) {
      this.set('banner-text', b.text);
      this.set('banner-sub', b.sub);
    }

    // Feed.
    for (const f of this.feed) f.t += dt;
    this.feed = this.feed.filter((f) => f.t < 5);
    const html = this.feed.map((f) => `<div class="feed-item" style="--c:${f.color}">${f.text}</div>`).join('');
    this.set('feed', html, 'html');
  }
}
