// Tuning for Sunset Ridge Grand Prix: the circuit, the cars and the race.
// Every number here is an arcade choice, not a simulation: the car should
// feel quick on the straights, playful in the corners and forgiving off the
// racing line, so a first-time player can finish three laps.

export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// The ridge circuit: a closed loop of control points (world units, y down).
// Start/finish sits on the long bottom straight, sample 0 of the spline.
export const TRACK_POINTS = [
  [330, 1180], [760, 1240], [1180, 1210], [1560, 1120], [1900, 980],
  [2080, 760], [2010, 520], [1760, 360], [1420, 300], [1080, 330],
  [820, 420], [640, 620], [560, 860], [420, 1020],
];
export const TRACK_SAMPLES = 720;
export const TRACK_HALF_WIDTH = 72;
export const BEST_KEY = 'sunset-ridge-best-ms';

// Car physics (world units, seconds).
export const CAR = {
  length: 34,
  width: 18,
  accel: 300,
  brake: 460,
  reverseAccel: 200,
  maxSpeed: 540,
  maxReverse: 130,
  // Steering: full lock turns this fast at low speed, less as speed rises.
  steerRate: 2.35,
  steerFalloff: 0.55,
  grip: 8.5,
  offTrackDrag: 1.3,
  offTrackCap: 0.55,
};

export const RACE_LAPS = 3;
export const AI_COUNT = 3;
export const COUNTDOWN_MS = 3000;

// Colours for the four cars: the player is always orange, car 7.
export const CAR_COLORS = ['#ff7a1a', '#2f7fe0', '#37b24d', '#9b5de5'];
export const CAR_NUMBERS = [7, 12, 23, 44];
