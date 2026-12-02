// Senja Circuit — tuning constants for the whole game. One place for every number a
// designer would tweak: the field, the cars, the race and the staged screenshots.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const WORLD = { width: 2600, height: 1700 };

// The circuit: control points of the closed centreline (world coordinates). The loop has
// a long start straight, a fast right kink, a hairpin, an S-curve and a sweeping last
// corner back onto the straight, so the track reads at a glance.
export const TRACK_POINTS = [
  [420, 620], [820, 520], [1250, 500], [1700, 540], [2050, 660], [2220, 900],
  [2140, 1180], [1850, 1330], [1480, 1290], [1240, 1420], [950, 1450], [700, 1300],
  [560, 1080], [380, 1020], [300, 820],
];
export const TRACK = {
  halfWidth: 78,
  shoulder: 26,
  samples: 720,
  sectors: 4,
  laps: 3,
  boostPads: [0.16, 0.58],
  boostLength: 0.012,
};

export const CAR = {
  length: 46,
  width: 24,
  maxSpeed: 560,
  reverseMax: 170,
  accel: 420,
  brake: 720,
  reverseAccel: 300,
  drag: 0.35,
  offTrackDrag: 2.6,
  grip: 2.9,
  steerRate: 2.35,
  boostAccel: 900,
  boostMax: 780,
};

// Four cars: the player (sunset orange) and three rivals with their own colours,
// names and a little speed character each.
export const DRIVERS = [
  { name: 'Kamu', color: '#ff7a1a', dark: '#c24e00', number: 7, skill: 1.0, human: true },
  { name: 'Rani', color: '#2f9dff', dark: '#0b5cb8', number: 12, skill: 0.985, human: false },
  { name: 'Bimo', color: '#37c978', dark: '#157a3d', number: 23, skill: 0.965, human: false },
  { name: 'Sari', color: '#e548c8', dark: '#96217f', number: 41, skill: 0.945, human: false },
];

export const AUDIO = { engineBase: 55, engineTop: 240, master: 0.5 };
