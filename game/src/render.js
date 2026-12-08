// Aurora Pinball — all drawing. The canvas is a fixed 1280x720 backing store;
// CSS scales it to the window. Screens: title, play, paused, game over. The
// table is drawn the same on every screen, so the title and game-over shots
// show the real table behind their overlays.
import { BALL, BUMPERS, FLIPPER, FONT, LANES, PALETTE, PLUNGER, RAMPS, SLINGS, SPINNER, STEP, TABLE, TARGETS, VIEW } from './config.js';
import { LETTERS, WALLS } from './data.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL_LEFT = { x: 16, y: 20, w: 228, h: 680 };
const PANEL_RIGHT = { x: 1036, y: 20, w: 228, h: 680 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bezierPoint(p0, p1, p2, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');

  // The star field is seeded once, so every frame draws the same sky.
  const starRandom = createRandom(7);
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({
      x: TABLE.x + starRandom() * TABLE.width,
      y: TABLE.y + starRandom() * TABLE.height,
      r: 0.6 + starRandom() * 1.4,
      a: 0.25 + starRandom() * 0.6,
    });
  }

  function drawBackground(state) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    for (const star of stars) {
      ctx.globalAlpha = star.a;
      ctx.fillStyle = '#dbeafe';
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Aurora ribbons: three translucent bezier bands across the table.
    const ribbons = [
      { color: PALETTE.auroraTeal, y0: 180, y1: 300, alpha: 0.16 },
      { color: PALETTE.auroraGreen, y0: 320, y1: 430, alpha: 0.13 },
      { color: PALETTE.auroraViolet, y0: 90, y1: 190, alpha: 0.14 },
    ];
    for (const ribbon of ribbons) {
      const wobble = Math.sin(state.time * 0.7 + ribbon.y0) * 8;
      ctx.beginPath();
      ctx.moveTo(TABLE.x, ribbon.y0 + wobble);
      ctx.bezierCurveTo(480, ribbon.y0 - 60 + wobble, 800, ribbon.y1 + 40 + wobble, TABLE.x + TABLE.width, ribbon.y0 + wobble);
      ctx.bezierCurveTo(800, ribbon.y1 + 90 + wobble, 480, ribbon.y0 + 30 + wobble, TABLE.x, ribbon.y0 + wobble);
      ctx.closePath();
      ctx.globalAlpha = ribbon.alpha;
      ctx.fillStyle = ribbon.color;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function drawWalls() {
    ctx.save();
    ctx.strokeStyle = PALETTE.rail;
    ctx.lineWidth = 4;
    ctx.shadowColor = PALETTE.rail;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    for (let i = 0; i < WALLS.length; i += 1) {
      const [ax, ay, bx, by] = WALLS[i];
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawRamps(state) {
    const defs = [RAMPS.left, RAMPS.right];
    for (let i = 0; i < defs.length; i += 1) {
      const ramp = defs[i];
      const riding = state.ball.riding === i;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ramp.entry.x, ramp.entry.y);
      ctx.quadraticCurveTo(ramp.ctrl.x, ramp.ctrl.y, ramp.exit.x, ramp.exit.y);
      ctx.strokeStyle = riding ? PALETTE.auroraTeal : 'rgba(45, 212, 191, 0.35)';
      ctx.lineWidth = riding ? 20 : 14;
      ctx.shadowColor = PALETTE.auroraTeal;
      ctx.shadowBlur = riding ? 18 : 6;
      ctx.stroke();
      ctx.restore();
      // Chevrons along the track, pointing up the ramp.
      for (const t of [0.3, 0.55, 0.8]) {
        const p = bezierPoint(ramp.entry, ramp.ctrl, ramp.exit, t);
        const p2 = bezierPoint(ramp.entry, ramp.ctrl, ramp.exit, Math.min(1, t + 0.06));
        const angle = Math.atan2(p2.y - p.y, p2.x - p.x);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(angle);
        ctx.fillStyle = riding ? '#ffffff' : 'rgba(232, 241, 255, 0.65)';
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-5, -6);
        ctx.lineTo(-5, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('RAMP', ramp.entry.x, ramp.entry.y + 34);
    }
  }

  function drawLanes(state) {
    for (let i = 0; i < LANES.length; i += 1) {
      const lane = LANES[i];
      const lit = state.lanes[i];
      const isSkill = state.phase === 'plunge' && i === state.skillLane;
      ctx.save();
      if (isSkill) {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 2;
        ctx.shadowColor = PALETTE.gold;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(lane.x, lane.y, 16 + Math.sin(state.time * 6) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(lane.x, lane.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = lit ? PALETTE.auroraGreen : 'rgba(74, 222, 128, 0.18)';
      ctx.shadowColor = PALETTE.auroraGreen;
      ctx.shadowBlur = lit ? 14 : 0;
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = lit ? '#ffffff' : PALETTE.muted;
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(lane.letter, lane.x, lane.y + 26);
    }
  }

  function drawTargets(state) {
    for (let i = 0; i < TARGETS.positions.length; i += 1) {
      const t = TARGETS.positions[i];
      const down = state.targets[i];
      ctx.save();
      if (down) {
        ctx.strokeStyle = 'rgba(143, 163, 192, 0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(t.x - TARGETS.width / 2, t.y - TARGETS.height / 2, TARGETS.width, TARGETS.height);
      } else {
        ctx.fillStyle = '#22d3ee';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 10;
        roundRect(ctx, t.x - TARGETS.width / 2, t.y - TARGETS.height / 2, TARGETS.width, TARGETS.height, 3);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('DROP TARGETS', 420, 306);
  }

  function drawSpinner(state) {
    ctx.save();
    ctx.translate(SPINNER.x, SPINNER.y);
    ctx.rotate(state.spinner.angle);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(-SPINNER.radius, 0);
    ctx.lineTo(SPINNER.radius, 0);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(SPINNER.x, SPINNER.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SPINNER', SPINNER.x, SPINNER.y + 44);
  }

  function drawSlings(state) {
    const defs = [SLINGS.left, SLINGS.right];
    for (let i = 0; i < defs.length; i += 1) {
      const s = defs[i];
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(s.a.x, s.a.y);
      ctx.lineTo(s.b.x, s.b.y);
      ctx.lineTo(s.c.x, s.c.y);
      ctx.closePath();
      ctx.fillStyle = state.slings[i].flash > 0 ? '#fdba74' : 'rgba(251, 146, 60, 0.55)';
      ctx.shadowColor = PALETTE.flipper;
      ctx.shadowBlur = state.slings[i].flash > 0 ? 16 : 4;
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBumpers(state) {
    for (let i = 0; i < BUMPERS.centres.length; i += 1) {
      const c = BUMPERS.centres[i];
      const lit = state.bumpers[i].lit;
      ctx.save();
      ctx.beginPath();
      ctx.arc(c.x, c.y, BUMPERS.radius, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#5eead4' : 'rgba(45, 212, 191, 0.14)';
      ctx.shadowColor = PALETTE.auroraTeal;
      ctx.shadowBlur = lit ? 22 : 6;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = lit ? '#ffffff' : PALETTE.auroraTeal;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c.x, c.y, BUMPERS.radius - 13, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#ccfbf1' : 'rgba(232, 241, 255, 0.25)';
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = lit ? '#0b1030' : PALETTE.muted;
      ctx.font = `700 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('100', c.x, c.y + 4);
    }
  }

  function drawPlunger(state) {
    // Charge meter inside the lane, rising from the ball's rest position.
    if (state.phase === 'plunge') {
      const charge = state.plunger.charge;
      ctx.save();
      ctx.fillStyle = 'rgba(125, 211, 252, 0.2)';
      ctx.fillRect(PLUNGER.laneX0 + 2, 220, 12, 400);
      const h = charge * 400;
      const g = ctx.createLinearGradient(0, 620, 0, 220);
      g.addColorStop(0, PALETTE.auroraGreen);
      g.addColorStop(1, PALETTE.gold);
      ctx.fillStyle = g;
      ctx.fillRect(PLUNGER.laneX0 + 2, 620 - h, 12, h);
      ctx.restore();
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `700 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('SKILL SHOT', 1000, 200);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('PLUNGER', 1000, 668);
  }

  function drawFlipper(pivot, angle, side) {
    const a = side < 0 ? -angle : angle;
    const tipX = pivot.x + FLIPPER.length * Math.cos(a);
    const tipY = pivot.y + FLIPPER.length * Math.sin(a);
    ctx.save();
    ctx.strokeStyle = PALETTE.flipper;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.shadowColor = PALETTE.flipper;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(pivot.x, pivot.y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pivot.x, pivot.y - 3);
    ctx.lineTo(tipX, tipY - 3);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath();
    ctx.arc(pivot.x, pivot.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDrain() {
    ctx.save();
    for (let x = 566; x <= 714; x += 24) {
      ctx.fillStyle = (x / 24) % 2 === 0 ? PALETTE.gold : 'rgba(251, 191, 36, 0.25)';
      ctx.beginPath();
      ctx.moveTo(x, 668);
      ctx.lineTo(x + 12, 668);
      ctx.lineTo(x + 6, 682);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = PALETTE.danger;
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('DRAIN', 640, 698);
  }

  function drawBall(state) {
    const ball = state.ball;
    for (let i = 0; i < ball.trail.length; i += 1) {
      const p = ball.trail[i];
      const alpha = (i / ball.trail.length) * 0.35;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = PALETTE.ball;
      ctx.beginPath();
      ctx.arc(p.x, p.y, BALL.radius * (0.5 + (i / ball.trail.length) * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.ball;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#94a3b8';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ball.x - 3.5, ball.y - 3.5, 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fill();
    ctx.restore();
  }

  function drawPopups(state) {
    for (const popup of state.popups) {
      const alpha = 1 - popup.t / popup.ttl;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = popup.big ? `800 26px ${FONT}` : `800 19px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = popup.big ? PALETTE.gold : '#ffffff';
      ctx.shadowColor = popup.big ? PALETTE.gold : '#ffffff';
      ctx.shadowBlur = 8;
      ctx.fillText(popup.text, popup.x, popup.y);
      ctx.restore();
    }
  }

  function drawPanel(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawLeftPanel(state, best) {
    drawPanel(PANEL_LEFT.x, PANEL_LEFT.y, PANEL_LEFT.w, PANEL_LEFT.h);
    const x = PANEL_LEFT.x + 18;
    let y = PANEL_LEFT.y + 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('SCORE', x, y);
    y += 46;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText(String(state.score).padStart(6, '0'), x, y);
    y += 44;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('MULTIPLIER', x, y);
    y += 34;
    ctx.fillStyle = state.multiplier > 1 ? PALETTE.gold : PALETTE.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(`x${state.multiplier}`, x, y);
    y += 44;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('BALL', x, y);
    y += 30;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 24px ${FONT}`;
    const ballNo = state.phase === 'gameover' ? 3 : Math.min(3, state.ballsPlayed + 1);
    ctx.fillText(`${ballNo} / 3`, x, y);
    y += 40;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('BEST', x, y);
    y += 30;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 24px ${FONT}`;
    ctx.fillText(String(Math.max(best, state.score)).padStart(6, '0'), x, y);
    y += 52;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('EVENT LOG', x, y);
    y += 26;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 14px ${FONT}`;
    const lines = state.log.slice(-4);
    for (const line of lines) {
      ctx.fillText(line.slice(0, 26), x, y);
      y += 22;
    }
  }

  function drawRightPanel(state) {
    drawPanel(PANEL_RIGHT.x, PANEL_RIGHT.y, PANEL_RIGHT.w, PANEL_RIGHT.h);
    const x = PANEL_RIGHT.x + 18;
    let y = PANEL_RIGHT.y + 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('SPELL AURORA', x, y);
    y += 44;
    for (let i = 0; i < LETTERS.length; i += 1) {
      const lx = x + i * 34;
      const lit = state.lanes[i];
      ctx.save();
      ctx.fillStyle = lit ? PALETTE.auroraGreen : 'rgba(74, 222, 128, 0.12)';
      ctx.shadowColor = PALETTE.auroraGreen;
      ctx.shadowBlur = lit ? 12 : 0;
      roundRect(ctx, lx, y - 24, 28, 32, 6);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = lit ? '#0b1030' : PALETTE.muted;
      ctx.font = `800 20px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(LETTERS[i], lx + 14, y);
    }
    ctx.textAlign = 'left';
    y += 56;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('TARGETS', x, y);
    y += 30;
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = state.targets[i] ? '#22d3ee' : 'rgba(34, 211, 238, 0.2)';
      ctx.beginPath();
      ctx.arc(x + 10 + i * 30, y - 6, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    y += 44;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(`RAMPS  ${state.stats.ramps}`, x, y);
    y += 30;
    ctx.fillText(`BUMPERS  ${state.stats.bumpers}`, x, y);
    y += 30;
    ctx.fillText(`SPINS  ${state.stats.spins}`, x, y);
    y += 30;
    ctx.fillText(`SKILL SHOTS  ${state.stats.skillShots}`, x, y);
    y += 56;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('CONTROLS', x, y);
    y += 26;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 14px ${FONT}`;
    const hints = ['Z / Left Shift — left flipper', '/ / Right Shift — right flipper', 'Space — hold, release to launch', 'Arrows — nudge (3 a ball)', 'P pause · M mute'];
    for (const hint of hints) {
      ctx.fillText(hint, x, y);
      y += 22;
    }
    y += 26;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 13px ${FONT}`;
    ctx.fillText('Complete AURORA for x2,', x, y);
    y += 20;
    ctx.fillText('then x3, then an extra ball.', x, y);
    y += 20;
    ctx.fillText('Extra ball at 25,000.', x, y);
  }

  function drawOverlay(alpha) {
    ctx.fillStyle = `rgba(4, 8, 20, ${alpha})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function drawTitle(state, best) {
    drawOverlay(0.55);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 64px ${FONT}`;
    ctx.shadowColor = PALETTE.auroraTeal;
    ctx.shadowBlur = 24;
    ctx.fillText('AURORA PINBALL', 640, 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.auroraTeal;
    ctx.font = `400 24px ${FONT}`;
    ctx.fillText('Light the sky. Chase the score.', 640, 296);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('PRESS SPACE OR CLICK TO LAUNCH', 640, 380);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 16px ${FONT}`;
    ctx.fillText('Z / Left Shift and / / Right Shift flip · Space launches · Arrows nudge', 640, 420);
    if (best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(`BEST  ${String(best).padStart(6, '0')}`, 640, 462);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText('Three balls. Spell AURORA. Ride the ramps. Mind the drain.', 640, 660);
  }

  function drawPaused() {
    drawOverlay(0.6);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 52px ${FONT}`;
    ctx.fillText('PAUSED', 640, 340);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 20px ${FONT}`;
    ctx.fillText('Press P or Esc to resume', 640, 384);
  }

  function drawGameOver(state, best) {
    drawOverlay(0.82);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 56px ${FONT}`;
    ctx.fillText('GAME OVER', 640, 250);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText(String(state.score).padStart(6, '0'), 640, 340);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 20px ${FONT}`;
    const stats = `Balls ${state.ballsPlayed}  ·  Bumpers ${state.stats.bumpers}  ·  Ramps ${state.stats.ramps}  ·  Best ${Math.max(best, state.score)}`;
    ctx.fillText(stats, 640, 396);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('PRESS SPACE TO PLAY AGAIN', 640, 470);
  }

  function draw(state, screen, best) {
    ctx.save();
    // Screen shake: a deterministic wobble while the shake timer runs.
    if (state.shake > 0) {
      const dx = state.shake * Math.sin(state.time * 90);
      const dy = state.shake * Math.cos(state.time * 77);
      ctx.translate(dx, dy);
    }
    drawBackground(state);
    drawWalls();
    drawRamps(state);
    drawLanes(state);
    drawTargets(state);
    drawSpinner(state);
    drawSlings(state);
    drawBumpers(state);
    drawPlunger(state);
    drawDrain();
    drawFlipper(FLIPPER.leftPivot, state.flippers.left.angle, -1);
    drawFlipper(FLIPPER.rightPivot, state.flippers.right.angle, 1);
    if (state.phase !== 'gameover' || true) drawBall(state);
    // No popups over the game-over screen: a ball-bonus popup would sit on
    // top of the final-score stats line.
    if (screen !== SCREEN_OVER) drawPopups(state);
    ctx.restore();

    drawLeftPanel(state, best);
    drawRightPanel(state);

    if (state.phase === 'ballLost' && screen === SCREEN_PLAY) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `800 44px ${FONT}`;
      ctx.shadowColor = PALETTE.danger;
      ctx.shadowBlur = 18;
      ctx.fillText('BALL LOST', 640, 330);
      ctx.shadowBlur = 0;
    }
    if (state.tiltTimer > 0 && screen === SCREEN_PLAY) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `800 30px ${FONT}`;
      ctx.fillText('TILT!', 640, 300);
    }

    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawGameOver(state, best);
  }

  return { draw };
}
