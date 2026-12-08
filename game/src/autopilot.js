// The autopilot: plays the real game through the same ctl the human uses, so a
// seeded game is deterministic and the screenshot scenes are frames of a real
// game. It flips a flipper when the ball is falling toward it, launches the
// plunger at a fixed charge, and never nudges.
import { PLUNGER } from './config.js';

/** The all-zero control: flippers down, plunger idle, no nudge. */
export function idleCtl() {
  return { leftFlipper: false, rightFlipper: false, plunge: 0, nudgeX: 0, nudgeY: 0, start: false };
}

export function autopilotCtl(state) {
  const ctl = idleCtl();
  const ball = state.ball;

  if (state.phase === 'plunge') {
    // Hold to charge, release at ~0.75 for a full trip over the top arc.
    ctl.plunge = state.plunger.charge < 0.75 ? 1 : -1;
    return ctl;
  }
  if (state.phase !== 'play' || ball.riding !== null) return ctl;

  // Flip when the ball is falling toward a flipper and is solidly over its
  // surface. A ball dropping just outside a tip is left to the resting
  // flipper (or the slingshot above it): flipping would sweep the tip away
  // from it and open the drain.
  const falling = ball.vy > -60;
  const nearFlipperHeight = ball.y > 480 && ball.y < 645;
  if (falling && nearFlipperHeight) {
    if (ball.x > 450 && ball.x < 545) ctl.leftFlipper = true;
    if (ball.x > 735 && ball.x < 830) ctl.rightFlipper = true;
  }
  // A slow ball sitting on a flipper gets a tap to throw it back up. Tap, do
  // not hold: the flip only fires while the flipper is (nearly) at rest, so a
  // cradled ball is flipped, not parked under a raised flipper forever.
  if (ball.y > 600 && Math.abs(ball.vy) < 120) {
    if (ball.x > 430 && ball.x < 580 && state.flippers.left.angle < 0.55) ctl.leftFlipper = true;
    if (ball.x > 700 && ball.x < 850 && state.flippers.right.angle < 0.55) ctl.rightFlipper = true;
  }
  return ctl;
}
