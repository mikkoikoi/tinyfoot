// Tinyfoot Cup: every tuning number of the match in one place.
// World axes: x runs along the pitch (the home side attacks +x), z runs across it
// (+z is the near touchline, where the broadcast camera sits), y points up.

export const PITCH = {
  length: 60,
  width: 38,
  penaltyDepth: 10,
  penaltyWidth: 25,
  goalAreaDepth: 3.6,
  goalAreaWidth: 13.5,
  circleRadius: 5.6,
  spotDistance: 7,
  cornerRadius: 1.1,
  lineWidth: 0.16,
};

export const GOAL = {
  halfWidth: 4.4,
  height: 3.3,
  depth: 2.6,
  postRadius: 0.16,
};

/** Chibi body size: the models are scaled up so they read on a full pitch; reaches follow. */
export const BODY = {
  scale: 1.6,
  reach: 1.15, // how close the feet must be to take a loose ball
  touch: 0.85, // dribble distance ahead of the feet
  tackleRange: 1.9,
  personal: 1.15, // players are kept at least this far apart
};

export const MATCH = {
  halfSeconds: 150, // real seconds for 45 match minutes
  goalPause: 4.8,
  kickoffPause: 1.8,
  restartPause: 1.1,
  halftimePause: 5.5,
};

export const BALL = {
  radius: 0.45,
  gravity: 22,
  bounce: 0.52,
  rollFriction: 1.05,
  airDrag: 0.08,
};

export const MOVE = {
  jog: 5.3,
  sprint: 7.9,
  dribbleFactor: 0.9,
  accel: 26,
  turnRate: 11,
};

export const STAMINA = {
  sprintDrain: 0.115,
  regenJog: 0.03,
  regenRest: 0.085,
  tackleCost: 0.07,
  slideCost: 0.13,
  shotCost: 0.04,
  tiredBelow: 0.3,
  sprintMin: 0.06,
  halftimeBoost: 0.35,
};

export const KICK = {
  passMin: 9,
  passMax: 23,
  shotBase: 15.5,
  shotBoost: 13,
  shotLiftBase: 1.6,
  shotLift: 7.5,
  loftSpeed: 14,
};

/** Formation slots in the attacking-+x frame of a team. */
export const FORMATION = [
  { role: 'GK', x: -27.4, z: 0 },
  { role: 'DEF', x: -14, z: 0 },
  { role: 'WL', x: -4.5, z: -9.5 },
  { role: 'WR', x: -4.5, z: 9.5 },
  { role: 'FW', x: 5, z: 0 },
];

export const TEAMS = {
  home: {
    id: 'home',
    name: 'Tangerine Puffins',
    short: 'PUF',
    side: 1,
    kit: { shirt: '#ff7a2c', trim: '#fff3d1', shorts: '#fff3d1', socks: '#ff7a2c', number: '#3b1d0c' },
    keeperKit: { shirt: '#b8f03a', trim: '#2c4a06', shorts: '#2c4a06', socks: '#b8f03a', number: '#20330a' },
    crowd: ['#ff7a2c', '#fff3d1', '#ffb347'],
    players: [
      { name: 'Bo', number: 1, skin: '#f2c7a5', hair: 'bun', hairColor: '#3a2618', eyes: '#3d6b35', boots: '#2b2b2b', pace: 0.95, power: 1.0, engine: 1.0, celebrate: 'flex' },
      { name: 'Pip', number: 4, skin: '#8d5a3b', hair: 'curly', hairColor: '#1b1210', eyes: '#4a2c1a', boots: '#ffd23f', pace: 0.97, power: 1.05, engine: 1.1, celebrate: 'jump' },
      { name: 'Kiki', number: 7, skin: '#ffd9bd', hair: 'ponytail', hairColor: '#e8572a', eyes: '#2f6db5', boots: '#ff4fa3', pace: 1.06, power: 0.92, engine: 1.0, celebrate: 'airplane' },
      { name: 'Juno', number: 8, skin: '#c98e64', hair: 'bob', hairColor: '#2c1d3d', eyes: '#5a3b20', boots: '#46e0c1', pace: 1.02, power: 0.96, engine: 1.12, celebrate: 'spin' },
      { name: 'Momo', number: 9, skin: '#f0b98f', hair: 'spiky', hairColor: '#ffcf4a', eyes: '#2a2a6a', boots: '#7a5cff', pace: 1.04, power: 1.12, engine: 0.92, celebrate: 'kneeslide' },
    ],
  },
  away: {
    id: 'away',
    name: 'Cobalt Otters',
    short: 'OTT',
    side: -1,
    kit: { shirt: '#2f66ff', trim: '#ffffff', shorts: '#10225e', socks: '#ffffff', number: '#ffffff' },
    keeperKit: { shirt: '#ff4fa3', trim: '#4a0f2c', shorts: '#4a0f2c', socks: '#ff4fa3', number: '#ffffff' },
    crowd: ['#2f66ff', '#ffffff', '#10225e'],
    players: [
      { name: 'Taro', number: 1, skin: '#e8b48c', hair: 'crest', hairColor: '#202020', eyes: '#3a2a1a', boots: '#ff8a00', pace: 0.95, power: 1.0, engine: 1.0, celebrate: 'flex' },
      { name: 'Nell', number: 5, skin: '#fbd3b8', hair: 'bob', hairColor: '#b8862e', eyes: '#3b7a8a', boots: '#e8ff3a', pace: 0.98, power: 1.02, engine: 1.08, celebrate: 'jump' },
      { name: 'Ziggy', number: 10, skin: '#6b4430', hair: 'curly', hairColor: '#3d2457', eyes: '#2b1a10', boots: '#ff3a5c', pace: 1.05, power: 0.95, engine: 0.98, celebrate: 'spin' },
      { name: 'Rui', number: 11, skin: '#f5c9a0', hair: 'spiky', hairColor: '#1d2a4a', eyes: '#202020', boots: '#33e07a', pace: 1.03, power: 0.98, engine: 1.04, celebrate: 'airplane' },
      { name: 'Ozzie', number: 9, skin: '#d69a6e', hair: 'bun', hairColor: '#e04a2a', eyes: '#3d6b35', boots: '#ffffff', pace: 1.0, power: 1.1, engine: 0.95, celebrate: 'kneeslide' },
    ],
  },
};

export const SIM_STEP = 1 / 60;
