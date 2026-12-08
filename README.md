# Aurora Pinball

[![make.fun](https://make.fun/badge/best-pinball-game-20261208-1600.svg)](https://make.fun/c/best-pinball-game-20261208-1600)
[![rank](https://make.fun/badge/best-pinball-game-20261208-1600/lucaisgrowing/best-pinball-game-01/rank.svg)](https://make.fun/c/best-pinball-game-20261208-1600)
[![reward](https://make.fun/badge/best-pinball-game-20261208-1600/lucaisgrowing/best-pinball-game-01/reward.svg)](https://make.fun/c/best-pinball-game-20261208-1600)

A neon aurora-themed pinball table — an entry for the make.fun
[best pinball game bounty](https://make.fun/c/best-pinball-game-20261208-1600).

**Light the sky. Chase the score.** Launch the ball, keep it alive with two
flippers, light the pop bumpers, climb the ramps, spell AURORA across the
rollover lanes, and chase the multiplier before the ball drains. Three balls
a game; the score is the thing worth chasing.

## The table

- **Flippers** (2): Z / Left Shift / left mouse half, and / / Right Shift /
  right mouse half. They snap in ~60 ms and throw the ball with real tip speed.
- **Pop bumpers** (3): 100 pts a hit, flashing and thumping.
- **Slingshots** (2): 50 pts, kicking the ball back up.
- **Rollover lanes** (6): spell AURORA — completing the word raises the
  multiplier to x2, then x3, then awards an extra ball.
- **Ramps** (2): 250 pts; a fast ball rides the glowing arc back to the top.
- **Drop targets** (3): 150 pts each; clearing the bank pays 1,000.
- **Spinner**: 10 pts a spin. **Plunger lane**: hold Space to charge, release
  to launch — land in the lit lane for a 500 pt skill shot.
- **Drain**: the gap between the flippers. Three balls, then game over.
- Arrow keys nudge the table (three a ball; a fourth inside 10 s tilts it).
  P pauses, M mutes.

## Play it

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
node serve.ts --port 8905
# then open http://localhost:8905
```

Vanilla JS + canvas 2D, no libraries, no network, no audio files — every
pixel is drawn in code and every sound is a WebAudio synth blip. The physics
runs at a fixed 120 Hz from a seeded generator (mulberry32, seed 1), so the
same seed always plays the same game.

## Screenshots

1. Title — the table at rest, ball in the plunger lane.
2. Play — mid-game, a bumper lit, a lane lit, score on the board.
3. Ramp — the ball riding the right ramp, RAMP +250.
4. Game over — final score 3010, 15 bumpers, 3 ramps.

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json` with the vendored make.fun
library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
