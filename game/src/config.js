// Serpent GP — every number the game tunes by, in one place.
// The playfield is a fixed 1280 by 720 logical space. The renderer scales
// that space to whatever window it gets, so nothing in here knows about the
// screen at all.
export const FIELD = { width: 1280, height: 720 };

// One simulation tick, in seconds. Sixty ticks make one second of racing,
// no matter how fast or slow the display refreshes.
export const STEP = 1 / 60;

// Laps that make up a race.
export const LAPS = 3;

// Sectors split the lap into equal parts. A lap is only banked after every
// sector has been visited in order, which is what stops corner cutting.
export const SECTORS = 8;

// Half the road width: the ribbon is 92 px across.
export const ROAD_HALF = 46;

// Speed readout: multiply px/s by this to get the km/h on the HUD, so
// 520 px/s reads as 234 km/h.
export const KMH_PER_PX = 0.45;

export const CAR = {
  // Body size, in pixels.
  length: 34, width: 18,
  // Throttle acceleration, px/s^2.
  accel: 470,
  // Braking deceleration, px/s^2.
  brake: 760,
  // Fastest the car goes on tarmac, px/s; fastest off the road, px/s.
  maxSpeed: 540, offRoadMax: 210,
  // Steering speed at full lock, radians per second.
  steerRate: 3.1,
  // Extra drag multiplier off the road; ordinary rolling drag, per second.
  offRoadDrag: 1.9, drag: 0.22,
  // Boost earned for finishing a drift, in seconds, and what boost does
  // to acceleration and to top speed.
  boostTime: 1.2, boostAccel: 1.6, boostTop: 1.28,
};

// Drift: brake while steering hard at speed, and the car slides.
export const DRIFT = {
  // Slowest speed a drift can start at; least steering that counts as hard.
  minSpeed: 170, minSteer: 0.5,
  // Drift this long and the exit earns a boost.
  minTimeForBoost: 0.45,
  // How fast the slide decays mid-drift (low = slides longer) and while gripping.
  grip: 2.2, gripNormal: 9,
};

// The field. The player is first; the other three are the rivals. Each car
// is told apart by colour and by nose length — its silhouette.
export const CARS = [
  { name: 'Comet', color: '#f5a623', dark: '#c47f0e', nose: 1.15, number: '7' },
  { name: 'Marlin', color: '#2ec4b6', dark: '#1d8a80', nose: 1.0, number: '12' },
  { name: 'Orchid', color: '#9b5de5', dark: '#6d34b0', nose: 0.9, number: '23' },
  { name: 'Mantis', color: '#43aa4b', dark: '#2c7a33', nose: 1.05, number: '4' },
];

// The Viper Coast circuit, as a closed loop of control points. Lap order:
// bottom straight east, right hairpin up, middle straight west, left
// hairpin up, top straight east, then the diagonal back down-left to the
// start — crossing the middle straight on a flyover bridge near (653, 380).
// The spline runs through every point here; track.js works out where the
// crossing is by measuring the samples.
export const TRACK_POINTS = [
  [180, 600], [650, 600], [1100, 600],
  [1168, 540], [1168, 440], [1100, 380],
  [650, 380], [220, 380],
  [152, 320], [152, 240], [220, 180],
  [650, 180], [1080, 180],
  [760, 330], [460, 470],
];

export const PALETTE = {
  backdrop: '#20242e',
  sand: '#e9d6a4', sandDark: '#dcc78d',
  sea: '#2fa8a0', seaDeep: '#1f8a84',
  grass: '#7fb069', grassDark: '#6a9a58',
  asphalt: '#3b404c', asphaltLight: '#4a5060',
  edgeLine: '#e8e8e8', centreDash: '#f6d743',
  kerbRed: '#d64545', kerbWhite: '#f2f2f2',
  bridgeRail: '#f6d743', tyre: '#22242a',
  tree: '#3e7a3a', treeDark: '#2f5e2c',
  grandstand: '#c96f4a',
  text: '#f4f1e6', muted: '#b9b2a0',
  panel: 'rgba(24, 26, 34, 0.88)',
  gold: '#f6c945',
  checkDark: '#191b22', checkLight: '#f4f1e6',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

// localStorage key for the best total race time (this browser only).
export const BEST_KEY = 'serpent-gp.best-ms';
