// Every tuning number, colour and car in one place. The world is a fixed
// 2600x1800-unit coast; the renderer follows the player with a camera, so no
// rule below depends on the screen size. One world unit is a decimetre and the
// cars are about 4.6 m long, so speeds read like real km/h.

export const STEP = 1 / 60;
export const LAPS_TO_WIN = 3;

/** Logical viewport the renderer fits the window into. */
export const VIEW = { width: 1280, height: 720 };

/** The circuit: control points of the closed Catmull-Rom loop, in world units.
 *  A crescent around the bay: a long beach straight along the sand, a fast
 *  kink out east, a tight cliff hairpin on the west side. The loop never
 *  crosses itself, so the racing line is always unambiguous. */
export const TRACK_POINTS = [
  [360, 1100], [580, 1420], [1000, 1530], [1420, 1450], [1720, 1220],
  [1880, 940], [1780, 660], [1450, 560], [1050, 580], [760, 720],
  [620, 950],
];
export const TRACK_WIDTH = 150;
export const CHECKPOINT_S = [0.25, 0.5, 0.75];
/** Nitro pads sit at these fractions of the lap, on the racing line. */
export const BOOST_S = [0.12, 0.47, 0.83];

export const CAR = {
  length: 46,
  width: 22,
  accel: 520,
  brake: 900,
  reverseAccel: 300,
  maxSpeed: 430,
  maxReverse: 180,
  steerRate: 2.6,
  grip: 6.0,
  driftGrip: 2.2,
  offTrackDrag: 1.6,
  offTrackMax: 0.45,
  boostAccel: 700,
  boostMax: 580,
  boostDrain: 55,
  boostRefill: 7,
};

export const RIVALS = [
  { name: 'Mara', colour: '#e5484d', top: 0.97, skill: 0.92, shape: 'coupe' },
  { name: 'Juno', colour: '#f5a524', top: 0.94, skill: 0.88, shape: 'hatch' },
  { name: 'Theo', colour: '#46a758', top: 0.91, skill: 0.84, shape: 'pickup' },
];
export const PLAYER = { name: 'You', colour: '#2f7de1', top: 1.0, skill: 1.0, shape: 'formula' };

export const PALETTE = {
  sea: '#1b7f8e',
  seaDeep: '#14606e',
  sand: '#e8cf9a',
  grass: '#5da24a',
  grassDark: '#4c8a3d',
  cliff: '#8a6f5c',
  tarmac: '#3a3f47',
  tarmacEdge: '#f2f2f2',
  kerbRed: '#d64541',
  kerbWhite: '#f5f5f0',
  startLine: '#ffffff',
  hudPanel: 'rgba(12, 18, 28, 0.78)',
  hudText: '#f4f6f8',
  hudMuted: '#aab4c0',
  hudAccent: '#ffc53d',
  smoke: 'rgba(220, 220, 220, 0.55)',
  skid: 'rgba(20, 20, 24, 0.55)',
  boostPad: '#37e0c8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'sunset-coast-grand-prix.best-lap-ms';
export const BEST_POS_KEY = 'sunset-coast-grand-prix.best-finish';
