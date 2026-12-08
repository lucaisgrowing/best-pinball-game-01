// The screenshot scenes behind ?shot=title|play|ramp|gameover. Each one plays the
// real rules forward from a fresh world, steered by the autopilot through
// world.step only, so the frame is what a short game really looks like and the
// same seed always gives the same frame.
import { EVENT_BUMPER, EVENT_RAMP } from './world.js';
import { autopilotCtl } from './autopilot.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { STEP } from './config.js';

const PLAY_CAP_SECONDS = 30;
const RAMP_CAP_SECONDS = 120;
const GAMEOVER_CAP_SECONDS = 600;

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best score to show. Any other name stages the title.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'ramp' && name !== 'gameover') {
    // Title: the table at rest, ball in the plunger lane, bumpers lit for the cover.
    for (let i = 0; i < world.state.bumpers.length; i += 1) {
      world.state.bumpers[i].lit = true;
      world.state.bumpers[i].timer = 99;
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'play') {
    for (let step = 0; step < PLAY_CAP_SECONDS / STEP; step += 1) {
      const events = world.step(STEP, autopilotCtl(world.state));
      if (events & EVENT_BUMPER) {
        for (let extra = 0; extra < 0.5 / STEP; extra += 1) world.step(STEP, autopilotCtl(world.state));
        break;
      }
      if (world.state.phase === 'gameover') break;
    }
    return { screen: world.state.phase === 'gameover' ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }

  if (name === 'ramp') {
    for (let step = 0; step < RAMP_CAP_SECONDS / STEP; step += 1) {
      const events = world.step(STEP, autopilotCtl(world.state));
      if (events & EVENT_RAMP) {
        // Step 0.3 s into the ride so the ball is visibly on the ramp track.
        for (let extra = 0; extra < 0.3 / STEP; extra += 1) world.step(STEP, autopilotCtl(world.state));
        break;
      }
      if (world.state.phase === 'gameover') break;
    }
    return { screen: world.state.phase === 'gameover' ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }

  // gameover: play the whole three-ball game through.
  for (let step = 0; step < GAMEOVER_CAP_SECONDS / STEP; step += 1) {
    world.step(STEP, autopilotCtl(world.state));
    if (world.state.phase === 'gameover') break;
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}
