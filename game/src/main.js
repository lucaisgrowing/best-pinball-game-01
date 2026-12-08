// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/120 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and game over.
//
// ?seed=N fixes the game. ?shot=title|play|ramp|gameover (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?selftest=1 stages all four scenes on
// fresh seeded worlds, checks determinism, and writes the result into
// <pre id="selftest">.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUMPER, EVENT_DRAIN, EVENT_GAMEOVER, EVENT_LANE, EVENT_RAMP, EVENT_SKILLSHOT, EVENT_SLING, EVENT_SPINNER, EVENT_TARGET, EVENT_TILT } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { autopilotCtl, idleCtl } from './autopilot.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function freshWorld() {
  return createWorld(createRandom(1));
}

function runShot(name) {
  const world = freshWorld();
  const scene = stageShot(name, world);
  const renderer = createRenderer(canvas);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runSelftest() {
  const started = performance.now();
  const renderer = createRenderer(canvas);
  const results = {};
  for (const name of ['title', 'play', 'ramp', 'gameover']) {
    const world = freshWorld();
    const t0 = performance.now();
    const scene = stageShot(name, world);
    renderer.draw(world.state, scene.screen, scene.best);
    results[name] = {
      screen: scene.screen,
      score: world.state.score,
      ballsLeft: world.state.ballsLeft,
      ballsPlayed: world.state.ballsPlayed,
      bumpers: world.state.stats.bumpers,
      ramps: world.state.stats.ramps,
      lanes: world.state.stats.lanes,
      skillShots: world.state.stats.skillShots,
      stageMs: Math.round(performance.now() - t0),
    };
  }
  // Determinism: the full game staged twice from seed 1 must agree exactly.
  const first = freshWorld();
  stageShot('gameover', first);
  const second = freshWorld();
  stageShot('gameover', second);
  const deterministic =
    first.state.score === second.state.score &&
    first.state.stats.bumpers === second.state.stats.bumpers &&
    first.state.stats.ramps === second.state.stats.ramps &&
    first.state.stats.lanes === second.state.stats.lanes &&
    first.state.ballsPlayed === second.state.ballsPlayed;
  const report = {
    deterministic,
    gameoverScore: results.gameover.score,
    playScore: results.play.score,
    playBumpers: results.play.bumpers,
    rampRamps: results.ramp.ramps,
    shots: results,
    totalMs: Math.round(performance.now() - started),
    passed:
      deterministic &&
      results.gameover.score > 0 &&
      results.play.score > 0 &&
      results.play.bumpers > 0 &&
      results.ramp.ramps > 0,
  };
  let pre = document.getElementById('selftest');
  if (!pre) {
    pre = document.createElement('pre');
    pre.id = 'selftest';
    document.body.appendChild(pre);
  }
  pre.textContent = JSON.stringify(report, null, 2);
  window.__shotReady = true;
}

function runGame() {
  const world = createWorld(createRandom(seed));
  const renderer = createRenderer(canvas);
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.click();
    announce('Playing. Three balls. Spell AURORA.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    audio.gameOver();
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function playEvents(events) {
    if (events & EVENT_BUMPER) audio.bumper();
    else if (events & EVENT_SLING) audio.sling();
    if (events & EVENT_LANE) audio.chime();
    if (events & EVENT_RAMP) audio.ramp();
    if (events & EVENT_SPINNER) audio.spinner();
    if (events & EVENT_SKILLSHOT) audio.skill();
    if (events & EVENT_DRAIN) audio.drain();
    if (events & EVENT_TILT) audio.drain();
    if (events & EVENT_TARGET) audio.chime();
  }

  function step() {
    const flippers = input.flippers();
    const nudge = input.takeNudge();
    const plunge = world.state.phase === 'plunge' ? input.takePlunge() : 0;
    const events = world.step(STEP, {
      leftFlipper: flippers.left,
      rightFlipper: flippers.right,
      plunge,
      nudgeX: nudge.x,
      nudgeY: nudge.y,
      start: false,
    });
    if (events & EVENT_GAMEOVER) {
      playEvents(events);
      endGame();
      return;
    }
    playEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title screen idles: the skill lane marker keeps sweeping, but the
      // ball stays in the plunger lane until the player starts.
      world.step(STEP, idleCtl());
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the ball drain unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Aurora Pinball. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (selftest) runSelftest();
else if (shot) runShot(shot);
else runGame();
