// Fixed table content: the wall outline, the word the lanes spell, and the lines
// the event log can show. Nothing here changes during a game.
import { TABLE } from './config.js';

export const LETTERS = ['A', 'U', 'R', 'O', 'R', 'A'];

/**
 * The table outline as line segments, in play order: left wall, the arc over the
 * top (which the plunger lane feeds into), the plunger lane's outer wall and
 * floor, the divider between lane and table, and the two lower guides that
 * roll the ball onto the flippers. The ball collides with these as a circle.
 * The gap between the flipper tips is the drain on purpose — there is no wall
 * across it.
 */
export const WALLS = [
  // Left wall, from the lower guide up to the top arc.
  [272, 560, 272, 150],
  // Top arc, left to right.
  [272, 150, 320, 80],
  [320, 80, 430, 42],
  [430, 42, 640, 30],
  [640, 30, 850, 42],
  [850, 42, 950, 60],
  [950, 60, 995, 95],
  [995, 95, 1010, 150],
  // Plunger lane: outer wall and floor (the ball rests on the floor at y 620).
  [1010, 150, 1010, 631],
  [1010, 631, 978, 631],
  // Divider between the plunger lane and the table.
  [978, 150, 978, 631],
  // Lower guides: roll the ball down onto each flipper's top surface — each
  // guide ends exactly on its flipper's rest line, so the ball lands on the
  // flipper instead of slipping underneath the pivot into the drain.
  [272, 560, 480, 634],
  [978, 560, 800, 634],
];

/** The playfield rectangle, for the renderer and for bounds checks. */
export const PLAYFIELD = { x: TABLE.x, y: TABLE.y, width: TABLE.width, height: TABLE.height };

export const LOG_TEMPLATES = {
  bumper: 'Bumper +100',
  sling: 'Slingshot +50',
  lane: (letter) => `Lane ${letter} lit`,
  ramp: 'Ramp +250',
  target: 'Target down +150',
  bankClear: 'Bank clear +1000',
  skillShot: 'SKILL SHOT +500',
  drain: 'Ball lost',
  extraBall: 'EXTRA BALL',
  aurora: (times) => (times === 1 ? 'AURORA complete — x2!' : times === 2 ? 'AURORA complete — x3!' : 'AURORA complete — extra ball!'),
  tilt: 'TILT! Flippers dead',
  relaunch: 'Back in the lane — relaunch',
};
