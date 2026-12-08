// The whole match in one object: both teams and their players, the ball, the match state,
// the seeded random source and the queue of events that the renderer and the sound read.

import { FORMATION, TEAMS, PITCH } from '../config.js';
import { createRandom } from '../core/random.js';
import { Player } from '../players/player.js';
import { Ball } from './ball.js';
import { MatchState } from './matchState.js';

export function createWorld({ seed = 7, humanTeam = 'home', difficulty = 0.85 } = {}) {
  const teams = {};
  for (const id of ['home', 'away']) {
    const def = TEAMS[id];
    teams[id] = {
      ...def,
      players: [],
      pressCall: 0, // seconds left on a called double press
      humanControlled: id === humanTeam,
    };
    def.players.forEach((spec, i) => teams[id].players.push(new Player(spec, teams[id], FORMATION[i])));
  }
  teams.home.opponent = teams.away;
  teams.away.opponent = teams.home;

  const world = {
    teams,
    players: [...teams.home.players, ...teams.away.players],
    ball: new Ball(),
    match: new MatchState(),
    rng: createRandom(seed),
    events: [],
    controlled: null,
    pendingPass: null, // { from, to, point, t }
    deadBall: null, // { x, z, r, team, taker } while a kickoff waits to be taken
    difficulty,
    humanTeam,
    time: 0,
  };
  return world;
}

/** A formation slot in world coordinates for a team (mirrored for the side attacking -x). */
export function slotPosition(team, slot, out = { x: 0, z: 0 }) {
  out.x = slot.x * team.side;
  out.z = slot.z * team.side;
  return out;
}

/** The x of the goal line a team attacks. */
export const attackGoalX = (team) => (PITCH.length / 2) * team.side;
/** The x of the goal line a team defends. */
export const ownGoalX = (team) => (-PITCH.length / 2) * team.side;

/** Which team holds the ball now, or whose pass is travelling: 'home', 'away' or null. */
export function possessionTeam(world) {
  const b = world.ball;
  if (b.owner) return b.owner.team.id;
  if (world.match.phase === 'restart' && world.match.restart) return world.match.restart.team;
  if (world.pendingPass) return world.pendingPass.from.team.id;
  return null;
}
