// Senja Circuit — every number the game runs on lives here, in one place.
// The circuit is a closed loop in a 2400x1600 world, drawn at dusk: warm asphalt,
// red-white kerbs, palm silhouettes and grandstands around a golden-hour sky.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const WORLD = { width: 2400, height: 1600 };

// 15 control points of the closed Catmull-Rom loop, in world coordinates.
// The shape: a long bottom straight, a fast right-hand sweeper, a tight top
// hairpin section, then an S-kink back down the left side to the start line.
export const TRACK_POINTS = [
  [300, 1180],
  [700, 1330],
  [1150, 1370],
  [1600, 1300],
  [1950, 1150],
  [2120, 850],
  [2050, 550],
  [1800, 350],
  [1400, 300],
  [1000, 380],
  [650, 330],
  [380, 480],
  [300, 780],
  [450, 1000],
  [250, 1080],
];
export const TRACK_SAMPLES = 720;
export const HALF_WIDTH = 78;
export const LAPS = 3;
export const SECTORS = 4;

// Car physics, in pixels and seconds. maxSpeed 600 px/s reads as ~270 km/h.
export const CAR = {
  length: 46,
  width: 24,
  radius: 17,
  maxSpeed: 600,
  accel: 470,
  brake: 780,
  reverseMax: 170,
  turnRate: 3.0,
  offTrackDrag: 1.35,
  boostMax: 810,
};

// The four drivers. You are #7; the rivals each drive a little differently.
export const DRIVERS = [
  { name: 'Kamu', number: 7, color: '#ff7a1a', dark: '#c85a08', skill: 1.0, player: true },
  { name: 'Rani', number: 12, color: '#2f7bff', dark: '#1d55c4', skill: 0.985, player: false },
  { name: 'Bimo', number: 23, color: '#22b14c', dark: '#157a32', skill: 0.94, player: false },
  { name: 'Sari', number: 41, color: '#ff5fa2', dark: '#d12e78', skill: 0.965, player: false },
];

// Boost pads sit on the two long straights, by spline-sample index.
export const BOOST_PADS = [
  { sample: 150, length: 90 },
  { sample: 480, length: 90 },
];

// Grid slots behind the start line (sample 0), staggered two-by-two.
export const GRID_OFFSETS = [30, 52, 74, 96];

export const PALETTE = {
  grassLight: '#7fae4e',
  grassDark: '#6f9c42',
  asphalt: '#3b3f47',
  asphaltEdge: '#2e323a',
  kerbRed: '#d23b2e',
  kerbWhite: '#f2ead8',
  line: '#e8e4d2',
  boost: '#27e0ff',
  sky: '#1c1430',
  hudBg: 'rgba(12, 10, 24, 0.72)',
  hudLine: 'rgba(255, 255, 255, 0.16)',
  text: '#ffffff',
  accent: '#ffb03a',
};
