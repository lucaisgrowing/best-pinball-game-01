// Aurora Pinball — the pure simulation. No browser APIs, no clocks, no drawing:
// given a seeded random generator and a fixed step, the same inputs always play
// the same game. The autopilot, the screenshot scenes and the self-test all drive
// the game through step() only, exactly like a human player does.
import { BALL, BUMPERS, FLIPPER, LANES, PLUNGER, RAMPS, SCORING, SLINGS, SPINNER, STEP, TARGETS } from './config.js';
import { LOG_TEMPLATES, WALLS } from './data.js';

export const EVENT_BUMPER = 1;
export const EVENT_SLING = 2;
export const EVENT_LANE = 4;
export const EVENT_RAMP = 8;
export const EVENT_TARGET = 16;
export const EVENT_SPINNER = 32;
export const EVENT_DRAIN = 64;
export const EVENT_SKILLSHOT = 128;
export const EVENT_EXTRABALL = 256;
export const EVENT_GAMEOVER = 512;
export const EVENT_TILT = 1024;

const DRAIN_Y = 690;
const TRAIL_LENGTH = 8;

/** Closest point on segment ab to point p, and the distance. */
function closestOnSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t;
  const cy = ay + dy * t;
  return { x: cx, y: cy, dist: Math.hypot(px - cx, py - cy), t };
}

/** Reflect velocity (vx, vy) about a unit normal (nx, ny) with restitution e. */
function reflect(vx, vy, nx, ny, e) {
  const vn = vx * nx + vy * ny;
  if (vn >= 0) return [vx, vy];
  const f = (1 + e) * vn;
  return [vx - f * nx, vy - f * ny];
}

function flipperTip(flipper, pivot, side) {
  const a = side < 0 ? -flipper.angle : flipper.angle;
  return {
    x: pivot.x + FLIPPER.length * Math.cos(a),
    y: pivot.y + FLIPPER.length * Math.sin(a),
  };
}

export function createWorld(random) {
  const state = {
    ball: { x: PLUNGER.restX, y: PLUNGER.restY, vx: 0, vy: 0, riding: null, rideT: 0, trail: [] },
    flippers: {
      left: { angle: FLIPPER.restAngle, omega: 0, held: false },
      right: { angle: FLIPPER.restAngle, omega: 0, held: false },
    },
    bumpers: BUMPERS.centres.map(() => ({ lit: false, timer: 0 })),
    slings: [{ flash: 0 }, { flash: 0 }],
    lanes: LANES.map(() => false),
    targets: TARGETS.positions.map(() => false),
    spinner: { angle: 0, spin: 0, cooldown: 0 },
    multiplier: 1,
    auroraCount: 0,
    score: 0,
    ballsLeft: 3,
    ballsPlayed: 0,
    plunger: { charge: 0 },
    phase: 'plunge',
    phaseTimer: 0,
    skillLane: 0,
    skillTimer: 0,
    pendingSkill: -1,
    pendingSkillTimer: 0,
    log: [],
    popups: [],
    events: 0,
    stats: { bumpers: 0, ramps: 0, lanes: 0, targets: 0, spins: 0, skillShots: 0 },
    nudges: 0,
    lastNudge: -99,
    tiltTimer: 0,
    time: 0,
    shake: 0,
    stallTimer: 0,
    extraBallAwarded: false,
    best: 0,
  };

  function pushLog(text) {
    state.log.push(text);
    if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
  }

  function addPopup(text, x, y, big) {
    state.popups.push({ text, x, y, t: 0, ttl: big ? 1.6 : 1.2, big: !!big });
    if (state.popups.length > 8) state.popups.shift();
  }

  /** Score that the multiplier applies to (bumpers, slings, spinner, targets, lanes). */
  function addScore(base, x, y) {
    const pts = base * state.multiplier;
    state.score += pts;
    addPopup(`+${pts}`, x, y, false);
    if (!state.extraBallAwarded && state.score >= SCORING.extraBallAt) {
      state.extraBallAwarded = true;
      state.ballsLeft += 1;
      state.events |= EVENT_EXTRABALL;
      pushLog(LOG_TEMPLATES.extraBall);
      addPopup('EXTRA BALL', 640, 300, true);
    }
    return pts;
  }

  /** Score that never multiplies (ramp, skill shot, bank clear). */
  function addFlatScore(base, text, x, y) {
    state.score += base;
    addPopup(text, x, y, true);
    if (!state.extraBallAwarded && state.score >= SCORING.extraBallAt) {
      state.extraBallAwarded = true;
      state.ballsLeft += 1;
      state.events |= EVENT_EXTRABALL;
      pushLog(LOG_TEMPLATES.extraBall);
    }
    return base;
  }

  function checkAurora() {
    if (!state.lanes.every(Boolean)) return;
    state.auroraCount += 1;
    state.lanes = state.lanes.map(() => false);
    if (state.auroraCount === 1) {
      state.multiplier = 2;
      pushLog(LOG_TEMPLATES.aurora(1));
      addPopup('AURORA x2!', 640, 260, true);
    } else if (state.auroraCount === 2) {
      state.multiplier = 3;
      pushLog(LOG_TEMPLATES.aurora(2));
      addPopup('AURORA x3!', 640, 260, true);
    } else if (state.auroraCount === 3) {
      state.ballsLeft += 1;
      state.events |= EVENT_EXTRABALL;
      pushLog(LOG_TEMPLATES.aurora(3));
      addPopup('AURORA — EXTRA BALL', 640, 260, true);
    } else {
      state.score += 5000;
      pushLog('AURORA again +5000');
      addPopup('AURORA +5000', 640, 260, true);
    }
  }

  function serveBall() {
    const ball = state.ball;
    ball.x = PLUNGER.restX;
    ball.y = PLUNGER.restY;
    ball.vx = 0;
    ball.vy = 0;
    ball.riding = null;
    ball.rideT = 0;
    ball.trail = [];
    state.plunger.charge = 0;
    state.nudges = 0;
    state.tiltTimer = 0;
    state.pendingSkill = -1;
    state.pendingSkillTimer = 0;
    state.phase = 'plunge';
    state.phaseTimer = 0;
  }

  function launchBall(charge) {
    const speed = PLUNGER.minSpeed + charge * (PLUNGER.maxSpeed - PLUNGER.minSpeed);
    const ball = state.ball;
    ball.x = PLUNGER.restX;
    ball.y = PLUNGER.restY - 5;
    ball.vx = 0;
    ball.vy = -speed;
    ball.riding = null;
    state.pendingSkill = state.skillLane;
    state.pendingSkillTimer = PLUNGER.skillWindow;
    state.phase = 'play';
  }

  function ballLost() {
    const litCount = state.lanes.filter(Boolean).length;
    const downCount = state.targets.filter(Boolean).length;
    const bonus = litCount * 100 + downCount * 50;
    if (bonus > 0) {
      state.score += bonus;
      addPopup(`BALL BONUS +${bonus}`, 640, 380, true);
    }
    pushLog(LOG_TEMPLATES.drain);
    state.events |= EVENT_DRAIN;
    state.ballsLeft -= 1;
    state.ballsPlayed += 1;
    if (state.ballsLeft <= 0) {
      state.phase = 'gameover';
      state.phaseTimer = 0;
      state.events |= EVENT_GAMEOVER;
      pushLog('Game over');
    } else {
      state.phase = 'ballLost';
      state.phaseTimer = 1.2;
    }
  }

  function reset() {
    state.score = 0;
    state.ballsLeft = 3;
    state.ballsPlayed = 0;
    state.multiplier = 1;
    state.auroraCount = 0;
    state.lanes = LANES.map(() => false);
    state.targets = TARGETS.positions.map(() => false);
    state.bumpers = BUMPERS.centres.map(() => ({ lit: false, timer: 0 }));
    state.slings = [{ flash: 0 }, { flash: 0 }];
    state.spinner = { angle: 0, spin: 0, cooldown: 0 };
    state.stats = { bumpers: 0, ramps: 0, lanes: 0, targets: 0, spins: 0, skillShots: 0 };
    state.log = [];
    state.popups = [];
    state.time = 0;
    state.shake = 0;
    state.stallTimer = 0;
    state.extraBallAwarded = false;
    state.tiltTimer = 0;
    serveBall();
  }

  function collideWalls(ball) {
    for (let i = 0; i < WALLS.length; i += 1) {
      const [ax, ay, bx, by] = WALLS[i];
      const c = closestOnSegment(ball.x, ball.y, ax, ay, bx, by);
      if (c.dist >= BALL.radius || c.dist === 0) continue;
      const nx = (ball.x - c.x) / c.dist;
      const ny = (ball.y - c.y) / c.dist;
      ball.x += nx * (BALL.radius - c.dist);
      ball.y += ny * (BALL.radius - c.dist);
      const [vx, vy] = reflect(ball.vx, ball.vy, nx, ny, BALL.wallRestitution);
      ball.vx = vx;
      ball.vy = vy;
    }
  }

  function collideBumpers(ball) {
    for (let i = 0; i < BUMPERS.centres.length; i += 1) {
      const centre = BUMPERS.centres[i];
      const dx = ball.x - centre.x;
      const dy = ball.y - centre.y;
      const dist = Math.hypot(dx, dy);
      const minDist = BUMPERS.radius + BALL.radius;
      if (dist >= minDist || dist === 0) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = centre.x + nx * minDist;
      ball.y = centre.y + ny * minDist;
      // A pop bumper is lively but not a motor: it returns most of the
      // ball's speed and only lifts a slow ball to a gentle minimum, so a
      // ball that keeps hitting bumpers still loses energy over time and
      // eventually comes down to the flippers instead of farming forever.
      let [vx, vy] = reflect(ball.vx, ball.vy, nx, ny, 0.9);
      const speed = Math.hypot(vx, vy);
      if (speed < 300 && speed > 0) {
        vx = (vx / speed) * 300;
        vy = (vy / speed) * 300;
      }
      ball.vx = vx;
      ball.vy = vy;
      state.bumpers[i].lit = true;
      state.bumpers[i].timer = 1;
      state.stats.bumpers += 1;
      state.shake = 4;
      state.events |= EVENT_BUMPER;
      pushLog(LOG_TEMPLATES.bumper);
      addScore(SCORING.bumper, centre.x, centre.y - BUMPERS.radius - 8);
    }
  }

  function collideFlipper(ball, flipper, pivot, side) {
    const tip = flipperTip(flipper, pivot, side);
    const c = closestOnSegment(ball.x, ball.y, pivot.x, pivot.y, tip.x, tip.y);
    const minDist = BALL.radius + 7;
    if (c.dist >= minDist || c.dist === 0) return;
    const nx = (ball.x - c.x) / c.dist;
    const ny = (ball.y - c.y) / c.dist;
    ball.x += nx * (minDist - c.dist);
    ball.y += ny * (minDist - c.dist);
    // Surface velocity at the contact point: omega cross r.
    const rx = c.x - pivot.x;
    const ry = c.y - pivot.y;
    const svx = -flipper.omega * ry;
    const svy = flipper.omega * rx;
    const rvx = ball.vx - svx;
    const rvy = ball.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const f = (1 + BALL.flipperRestitution) * vn;
      ball.vx -= f * nx;
      ball.vy -= f * ny;
      // A snapping flipper throws the ball: add the tip speed along the normal.
      if (Math.abs(flipper.omega) > 1) {
        ball.vx += nx * Math.abs(flipper.omega) * 22;
        ball.vy += ny * Math.abs(flipper.omega) * 22;
        // And drag the ball outward along the flipper toward the tip, the way
        // a real flipper's surface carries a cradled ball out as it sweeps
        // up: without this a ball near the pivot only ever gets a weak tap.
        const ux = (tip.x - pivot.x) / FLIPPER.length;
        const uy = (tip.y - pivot.y) / FLIPPER.length;
        const drag = Math.abs(flipper.omega) * FLIPPER.length * 0.06;
        ball.vx += ux * drag;
        ball.vy += uy * drag;
        // A flip is a flip: a ball the flipper catches leaves fast, wherever
        // on the flipper it was caught. Without a floor, a ball flipped from
        // the pivot hops a few pixels and falls straight back onto the guide.
        const launchSpeed = Math.hypot(ball.vx, ball.vy);
        if (launchSpeed < 750 && launchSpeed > 0) {
          ball.vx = (ball.vx / launchSpeed) * 750;
          ball.vy = (ball.vy / launchSpeed) * 750;
        }
      }
    }
  }

  function collideSlings(ball) {
    const defs = [SLINGS.left, SLINGS.right];
    for (let i = 0; i < defs.length; i += 1) {
      const s = defs[i];
      const edges = [
        [s.a, s.b],
        [s.b, s.c],
        [s.a, s.c],
      ];
      for (let e = 0; e < edges.length; e += 1) {
        const [p, q] = edges[e];
        const c = closestOnSegment(ball.x, ball.y, p.x, p.y, q.x, q.y);
        if (c.dist >= BALL.radius + 4 || c.dist === 0) continue;
        const nx = (ball.x - c.x) / c.dist;
        const ny = (ball.y - c.y) / c.dist;
        ball.x += nx * (BALL.radius + 4 - c.dist);
        ball.y += ny * (BALL.radius + 4 - c.dist);
        if (state.slings[i].flash > 0) break;
        const [vx, vy] = reflect(ball.vx, ball.vy, nx, ny, 0.6);
        ball.vx = vx + s.kick.x;
        ball.vy = vy + s.kick.y;
        // A slingshot always throws the ball back up, hard: a ball dropping
        // at full speed would otherwise keep falling straight through the kick.
        if (ball.vy > -450) ball.vy = -450;
        const kickSpeed = Math.hypot(ball.vx, ball.vy);
        if (kickSpeed > BALL.maxSpeed) {
          ball.vx = (ball.vx / kickSpeed) * BALL.maxSpeed;
          ball.vy = (ball.vy / kickSpeed) * BALL.maxSpeed;
        }
        state.slings[i].flash = 0.25;
        state.events |= EVENT_SLING;
        pushLog(LOG_TEMPLATES.sling);
        addScore(SCORING.sling, (p.x + q.x) / 2, (p.y + q.y) / 2 - 10);
        break;
      }
    }
  }

  function checkLanes(ball) {
    for (let i = 0; i < LANES.length; i += 1) {
      if (state.lanes[i]) continue;
      const lane = LANES[i];
      if (Math.hypot(ball.x - lane.x, ball.y - lane.y) > 30) continue;
      state.lanes[i] = true;
      state.stats.lanes += 1;
      state.events |= EVENT_LANE;
      pushLog(LOG_TEMPLATES.lane(lane.letter));
      addScore(SCORING.lane, lane.x, lane.y - 18);
      if (state.pendingSkill === i && i < 4 && state.pendingSkillTimer > 0) {
        state.pendingSkill = -1;
        state.stats.skillShots += 1;
        state.events |= EVENT_SKILLSHOT;
        pushLog(LOG_TEMPLATES.skillShot);
        addFlatScore(SCORING.skillShot, 'SKILL SHOT +500', lane.x, lane.y - 40);
      }
      checkAurora();
    }
  }

  function checkRamps(ball) {
    if (ball.riding) return;
    const defs = [RAMPS.left, RAMPS.right];
    for (let i = 0; i < defs.length; i += 1) {
      const ramp = defs[i];
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed < RAMPS.minSpeed) continue;
      if (Math.hypot(ball.x - ramp.entry.x, ball.y - ramp.entry.y) > 45) continue;
      ball.riding = i;
      ball.rideT = 0;
      state.stats.ramps += 1;
      state.events |= EVENT_RAMP;
      pushLog(LOG_TEMPLATES.ramp);
      addFlatScore(SCORING.ramp, 'RAMP +250', ramp.entry.x, ramp.entry.y - 24);
      break;
    }
  }

  function rideRamp(ball, dt) {
    const ramp = ball.riding === 0 ? RAMPS.left : RAMPS.right;
    ball.rideT += dt / RAMPS.rideTime;
    const t = Math.min(1, ball.rideT);
    const u = 1 - t;
    const x = u * u * ramp.entry.x + 2 * u * t * ramp.ctrl.x + t * t * ramp.exit.x;
    const y = u * u * ramp.entry.y + 2 * u * t * ramp.ctrl.y + t * t * ramp.exit.y;
    ball.x = x;
    ball.y = y;
    ball.vx = 0;
    ball.vy = 0;
    if (ball.rideT >= 1) {
      ball.riding = null;
      ball.vx = ramp === RAMPS.left ? 120 : -120;
      ball.vy = 260;
    }
  }

  function checkTargets(ball) {
    for (let i = 0; i < TARGETS.positions.length; i += 1) {
      if (state.targets[i]) continue;
      const t = TARGETS.positions[i];
      const hw = TARGETS.width / 2;
      const hh = TARGETS.height / 2;
      const cx = Math.max(t.x - hw, Math.min(ball.x, t.x + hw));
      const cy = Math.max(t.y - hh, Math.min(ball.y, t.y + hh));
      if (Math.hypot(ball.x - cx, ball.y - cy) >= BALL.radius) continue;
      state.targets[i] = true;
      state.stats.targets += 1;
      state.events |= EVENT_TARGET;
      pushLog(LOG_TEMPLATES.target);
      addScore(SCORING.target, t.x, t.y - 16);
      // Push the ball back out of the target face.
      const dx = ball.x - t.x;
      const dy = ball.y - t.y;
      const d = Math.hypot(dx, dy) || 1;
      ball.x = t.x + (dx / d) * (BALL.radius + hw);
      ball.y = t.y + (dy / d) * (BALL.radius + hh);
      if (state.targets.every(Boolean)) {
        state.targets = state.targets.map(() => false);
        pushLog(LOG_TEMPLATES.bankClear);
        addFlatScore(SCORING.bankClear, 'BANK CLEAR +1000', 420, 300);
      }
      break;
    }
  }

  function checkSpinner(ball) {
    if (state.spinner.cooldown > 0) return;
    if (Math.hypot(ball.x - SPINNER.x, ball.y - SPINNER.y) > SPINNER.radius + BALL.radius) return;
    state.spinner.cooldown = 0.15;
    state.spinner.spin += Math.PI;
    state.stats.spins += 1;
    state.events |= EVENT_SPINNER;
    addScore(SCORING.spinner, SPINNER.x, SPINNER.y - SPINNER.radius - 8);
  }

  function stepFlipper(flipper, held, side, dt) {
    const target = state.tiltTimer > 0 ? FLIPPER.restAngle : held ? FLIPPER.activeAngle : FLIPPER.restAngle;
    const rate = target === FLIPPER.activeAngle ? (FLIPPER.activeAngle - FLIPPER.restAngle) / FLIPPER.snapTime : (FLIPPER.activeAngle - FLIPPER.restAngle) / FLIPPER.returnTime;
    const prev = flipper.angle;
    if (flipper.angle < target) flipper.angle = Math.min(target, flipper.angle + rate * dt);
    else if (flipper.angle > target) flipper.angle = Math.max(target, flipper.angle - rate * dt);
    flipper.omega = (flipper.angle - prev) / dt;
    if (side < 0) flipper.omega = -flipper.omega;
  }

  /**
   * One fixed step. ctl: { leftFlipper, rightFlipper, plunge (0..1 hold, -1 release),
   * nudgeX, nudgeY, start }. Returns the EVENT_* bitmask for this step.
   * The ball integrates in two half-steps so a ball at full speed (11.7 px a
   * step) can never jump clean through a wall's 11 px collision band.
   */
  function step(dt, ctl) {
    state.events = 0;
    state.time += dt;
    const ball = state.ball;

    // Timers advance once a step.
    if (state.phase === 'plunge') {
      state.skillTimer += dt;
      state.skillLane = Math.floor(state.skillTimer / PLUNGER.skillCycle) % 4;
    }
    if (state.pendingSkillTimer > 0) state.pendingSkillTimer -= dt;
    if (state.spinner.cooldown > 0) state.spinner.cooldown -= dt;
    if (state.tiltTimer > 0) state.tiltTimer -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 20);
    for (let i = 0; i < state.bumpers.length; i += 1) {
      if (state.bumpers[i].timer > 0) {
        state.bumpers[i].timer -= dt;
        if (state.bumpers[i].timer <= 0) state.bumpers[i].lit = false;
      }
    }
    for (let i = 0; i < state.slings.length; i += 1) {
      if (state.slings[i].flash > 0) state.slings[i].flash -= dt;
    }
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      state.popups[i].t += dt;
      state.popups[i].y -= dt * 34;
      if (state.popups[i].t >= state.popups[i].ttl) state.popups.splice(i, 1);
    }
    state.spinner.angle += state.spinner.spin * dt * 4;
    state.spinner.spin *= Math.pow(0.2, dt);

    // The plunger lane: the ball waits here until it is launched.
    if (state.phase === 'plunge') {
      ball.x = PLUNGER.restX;
      ball.y = PLUNGER.restY;
      ball.vx = 0;
      ball.vy = 0;
      if (ctl.plunge === -1) {
        launchBall(state.plunger.charge);
        state.plunger.charge = 0;
      } else if (ctl.plunge > 0) {
        state.plunger.charge = Math.min(1, state.plunger.charge + dt / PLUNGER.chargeTime);
      }
      return state.events;
    }

    if (state.phase === 'ballLost') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) serveBall();
      return state.events;
    }

    if (state.phase === 'gameover') return state.events;

    // Nudge: at most 3 a ball; a 4th within 10 s tilts the table.
    if ((ctl.nudgeX || ctl.nudgeY) && state.tiltTimer <= 0) {
      if (state.nudges >= 3 && state.time - state.lastNudge < 10) {
        state.tiltTimer = 3;
        state.events |= EVENT_TILT;
        pushLog(LOG_TEMPLATES.tilt);
      } else {
        ball.vx += (ctl.nudgeX || 0) * 160;
        ball.vy += (ctl.nudgeY || 0) * 120;
        state.nudges += 1;
        state.lastNudge = state.time;
      }
    }

    const h = dt / 2;
    for (let sub = 0; sub < 2; sub += 1) {
      // Flippers move every substep, whatever the phase.
      state.flippers.left.held = !!ctl.leftFlipper;
      state.flippers.right.held = !!ctl.rightFlipper;
      stepFlipper(state.flippers.left, !!ctl.leftFlipper, -1, h);
      stepFlipper(state.flippers.right, !!ctl.rightFlipper, 1, h);

      if (ball.riding !== null) {
        rideRamp(ball, h);
      } else {
        ball.vy += BALL.gravity * h;
        const speed = Math.hypot(ball.vx, ball.vy);
        if (speed > BALL.maxSpeed) {
          ball.vx = (ball.vx / speed) * BALL.maxSpeed;
          ball.vy = (ball.vy / speed) * BALL.maxSpeed;
        }
        ball.x += ball.vx * h;
        ball.y += ball.vy * h;
        collideWalls(ball);
        collideBumpers(ball);
        collideFlipper(ball, state.flippers.left, FLIPPER.leftPivot, -1);
        collideFlipper(ball, state.flippers.right, FLIPPER.rightPivot, 1);
        collideSlings(ball);
        checkLanes(ball);
        checkRamps(ball);
        checkTargets(ball);
        checkSpinner(ball);
      }

      // A ball that fell back into the shooter lane is served again as a plunge.
      if (state.phase === 'play' && ball.x > PLUNGER.laneX0 - 3 && ball.y > 450 && ball.vy > 0 && ball.riding === null) {
        pushLog(LOG_TEMPLATES.relaunch);
        serveBall();
        return state.events;
      }

      // Drain: below the flippers, or through an outlane.
      if (state.phase === 'play' && ball.riding === null) {
        const inGap = ball.y > DRAIN_Y;
        const inOutlane = ball.y > 600 && (ball.x < 300 || ball.x > PLUNGER.laneX1);
        if (inGap || inOutlane) {
          ballLost();
          return state.events;
        }
      }
    }

    // Trail for the renderer.
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > TRAIL_LENGTH) ball.trail.shift();

    // The ball should never stall: a slow ball on a flat spot (or wedged in
    // the pocket between a guide and a flipper pivot) gets a firm,
    // deterministic shove up and toward the middle of the table.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (state.phase === 'play' && ball.riding === null && speed < 30) {
      state.stallTimer += dt;
      if (state.stallTimer > 1.5) {
        ball.vx = (ball.x < 640 ? 1 : -1) * 350;
        ball.vy = -450;
        state.stallTimer = 0;
      }
    } else {
      state.stallTimer = 0;
    }

    return state.events;
  }

  reset();

  return { state, reset, step, launchBall, serveBall };
}
