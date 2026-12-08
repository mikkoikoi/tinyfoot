// The scoreline, the clock, the phase of play and the match statistics.

import { MATCH } from '../config.js';

/** Phases: title, kickoff, play, restart, goal, halftime, fulltime. */
export class MatchState {
  constructor() {
    this.score = { home: 0, away: 0 };
    this.half = 1;
    this.clock = 0; // match minutes, 0..90
    this.phase = 'title';
    this.phaseTime = 0;
    this.kickoffTeam = 'home';
    this.restart = null; // { kind, team, x, z }
    this.lastGoal = null; // { team, scorer, minute }
    this.goals = []; // every goal: { team, scorer, minute }
    this.banner = null; // { text, sub, t }
    this.stats = {
      home: { shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0, possession: 0 },
      away: { shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0, possession: 0 },
    };
  }

  get minuteLabel() {
    const m = Math.floor(this.clock);
    const cap = this.half === 1 ? 45 : 90;
    if (m >= cap) return `${cap}+${Math.min(9, m - cap + 1)}'`;
    return `${m}'`;
  }

  /** Real seconds to match minutes: a half is MATCH.halfSeconds long. */
  advanceClock(dt) {
    this.clock += (45 / MATCH.halfSeconds) * dt;
  }

  halfOver() {
    return this.half === 1 ? this.clock >= 45 : this.clock >= 90;
  }

  setPhase(phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  showBanner(text, sub = '', life = 2.2) {
    this.banner = { text, sub, t: 0, life };
  }

  possessionShare(team) {
    const h = this.stats.home.possession;
    const a = this.stats.away.possession;
    const total = h + a;
    if (total < 0.5) return 50;
    return Math.round(((team === 'home' ? h : a) / total) * 100);
  }

  winnerName(teams) {
    if (this.score.home === this.score.away) return null;
    return this.score.home > this.score.away ? teams.home.name : teams.away.name;
  }
}
