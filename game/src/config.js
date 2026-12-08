// Aurora Pinball — every tuning number and colour in one place.
// The table is a fixed 1280x720 logical area; the renderer scales it to the window.
export const VIEW = { width: 1280, height: 720 };
export const TABLE = { x: 260, y: 20, width: 760, height: 680 };

/** The simulation's fixed step, in seconds: 120 updates a second whatever the display's rate. */
export const STEP = 1 / 120;

export const BALL = {
  radius: 11,
  gravity: 1500,
  maxSpeed: 1650,
  wallRestitution: 0.55,
  bumperRestitution: 1.05,
  flipperRestitution: 0.4,
};

export const FLIPPER = {
  length: 92,
  /** Rest angle from horizontal, in radians: the tip sits up and toward the middle. */
  restAngle: (30 * Math.PI) / 180,
  /** Angle while held: swept a further 28 degrees upward. */
  activeAngle: (58 * Math.PI) / 180,
  snapTime: 0.06,
  returnTime: 0.12,
  leftPivot: { x: 470, y: 640 },
  rightPivot: { x: 810, y: 640 },
};

export const BUMPERS = {
  radius: 34,
  points: 100,
  centres: [
    { x: 560, y: 210 },
    { x: 700, y: 180 },
    { x: 840, y: 210 },
  ],
};

export const SLINGS = {
  points: 50,
  // Each slingshot sits directly above its flipper, spanning the flipper's
  // reach, so a ball dropping toward the flipper tips is kicked back up
  // instead of threading the gap. Raised clear of the flipper surface so a
  // ball resting on a flipper never grazes them.
  left: {
    a: { x: 565, y: 510 },
    b: { x: 465, y: 538 },
    c: { x: 565, y: 575 },
    kick: { x: -260, y: -520 },
  },
  right: {
    a: { x: 715, y: 510 },
    b: { x: 815, y: 538 },
    c: { x: 715, y: 575 },
    kick: { x: 260, y: -520 },
  },
};

/** Six rollover lanes spelling AURORA: four across the top, one per orbit. */
export const LANES = [
  { letter: 'A', x: 400, y: 90 },
  { letter: 'U', x: 520, y: 80 },
  { letter: 'R', x: 640, y: 80 },
  { letter: 'O', x: 760, y: 90 },
  { letter: 'R', x: 330, y: 320 },
  { letter: 'A', x: 950, y: 320 },
];

export const RAMPS = {
  points: 250,
  minSpeed: 500,
  rideTime: 0.5,
  left: {
    entry: { x: 340, y: 420 },
    exit: { x: 420, y: 110 },
    ctrl: { x: 270, y: 210 },
  },
  right: {
    entry: { x: 940, y: 420 },
    exit: { x: 860, y: 110 },
    ctrl: { x: 1010, y: 210 },
  },
};

export const TARGETS = {
  points: 150,
  width: 26,
  height: 14,
  positions: [
    { x: 380, y: 330 },
    { x: 420, y: 330 },
    { x: 460, y: 330 },
  ],
};

export const SPINNER = { x: 880, y: 330, radius: 26, points: 10 };

export const PLUNGER = {
  laneX0: 985,
  laneX1: 1015,
  restX: 1000,
  restY: 620,
  chargeTime: 1.2,
  // A 0.75 launch must clear the top arc over the lane (apex near y 0) so the
  // ball deflects off the ceiling into the table; 500 + charge*900 topped out
  // at an apex of y 155, just under the divider, and the ball fell back down
  // the lane every time.
  minSpeed: 600,
  maxSpeed: 1650,
  skillCycle: 0.9,
  skillWindow: 2.5,
};

export const SCORING = {
  bumper: 100,
  sling: 50,
  spinner: 10,
  target: 150,
  ramp: 250,
  lane: 100,
  skillShot: 500,
  bankClear: 1000,
  extraBallAt: 25000,
};

export const PALETTE = {
  skyTop: '#0b1030',
  skyBottom: '#131a4a',
  auroraTeal: '#2dd4bf',
  auroraGreen: '#4ade80',
  auroraViolet: '#a78bfa',
  rail: '#7dd3fc',
  flipper: '#fb923c',
  ball: '#f8fafc',
  panel: 'rgba(8, 14, 28, 0.82)',
  panelBorder: 'rgba(125, 211, 252, 0.35)',
  text: '#e8f1ff',
  muted: '#8fa3c0',
  gold: '#fbbf24',
  danger: '#f87171',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'aurora-pinball.best';
