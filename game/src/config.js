// Serpent GP — every tuning number, colour and track point in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in one race. */
export const LAPS = 3;

/** Checkpoints (sectors) around the track; a lap only counts when they are
 *  passed in order, so cutting a corner cannot skip the lap. */
export const SECTORS = 8;

/** Road half-width in pixels; the ribbon is 92 px wide. */
export const ROAD_HALF = 46;

/** px/s shown as km/h: 520 px/s reads as 234 km/h. */
export const KMH_PER_PX = 0.45;

export const CAR = {
  length: 34,
  width: 18,
  /** px/s^2 of throttle. */
  accel: 470,
  /** px/s^2 of braking. */
  brake: 760,
  /** Top speed on tarmac, px/s. */
  maxSpeed: 540,
  /** Top speed off the road. */
  offRoadMax: 210,
  /** Steering, radians per second at full speed. */
  steerRate: 3.1,
  /** Off-road drag multiplier on top of the normal drag. */
  offRoadDrag: 1.9,
  /** Normal rolling drag, per second. */
  drag: 0.22,
  /** Seconds of boost earned by finishing a drift. */
  boostTime: 1.2,
  /** How much boost multiplies acceleration and top speed. */
  boostAccel: 1.6,
  boostTop: 1.28,
};

/** Drift: entered by braking while steering hard at speed. */
export const DRIFT = {
  minSpeed: 170,
  minSteer: 0.5,
  /** Seconds of drift that earn a boost when the drift ends. */
  minTimeForBoost: 0.45,
  /** Lateral grip while drifting (lower = more slide). */
  grip: 2.2,
  /** Lateral grip while gripping. */
  gripNormal: 9,
};

/** The four cars: the player plus three rivals, told apart by silhouette
 *  (nose length) and colour. */
export const CARS = [
  { name: 'Comet', color: '#f5a623', dark: '#c47f0e', nose: 1.15, number: '7' },
  { name: 'Marlin', color: '#2ec4b6', dark: '#1d8a80', nose: 1.0, number: '12' },
  { name: 'Orchid', color: '#9b5de5', dark: '#6d34b0', nose: 0.9, number: '23' },
  { name: 'Mantis', color: '#43aa4b', dark: '#2c7a33', nose: 1.05, number: '4' },
];

/**
 * The Viper Coast circuit: a serpent coil. Lap order: bottom straight (+x),
 * right hairpin up, middle straight (-x), left hairpin up, top straight (+x),
 * then the diagonal down-left back to the start — crossing the middle straight
 * on a flyover bridge at about (653, 380). The spline passes through every
 * point below; the bridge is found numerically in track.js.
 */
export const TRACK_POINTS = [
  [180, 600], // start / finish
  [650, 600],
  [1100, 600],
  [1168, 540], // right hairpin
  [1168, 440],
  [1100, 380],
  [650, 380], // middle straight
  [220, 380],
  [152, 320], // left hairpin
  [152, 240],
  [220, 180],
  [650, 180], // top straight
  [1080, 180],
  [760, 330], // flyover diagonal
  [460, 470],
];

export const PALETTE = {
  backdrop: '#20242e',
  sand: '#e9d6a4',
  sandDark: '#dcc78d',
  sea: '#2fa8a0',
  seaDeep: '#1f8a84',
  grass: '#7fb069',
  grassDark: '#6a9a58',
  asphalt: '#3b404c',
  asphaltLight: '#4a5060',
  edgeLine: '#e8e8e8',
  centreDash: '#f6d743',
  kerbRed: '#d64545',
  kerbWhite: '#f2f2f2',
  bridgeRail: '#f6d743',
  tyre: '#22242a',
  tree: '#3e7a3a',
  treeDark: '#2f5e2c',
  grandstand: '#c96f4a',
  text: '#f4f1e6',
  muted: '#b9b2a0',
  panel: 'rgba(24, 26, 34, 0.88)',
  gold: '#f6c945',
  checkDark: '#191b22',
  checkLight: '#f4f1e6',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'serpent-gp.best-ms';
