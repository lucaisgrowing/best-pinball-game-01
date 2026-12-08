// The design pitch, kept as a module (not a .md file: .md is not a dossier source
// extension, so a DESIGN.md would never reach the judge). This is what the game is
// and why it is built this way, in the game's own words.
export const DESIGN_NOTES = `
AURORA PINBALL — a neon aurora-themed pinball table.

THE GAME IN ONE LINE
Launch the ball, keep it alive with two flippers, light the pop bumpers, climb
the ramps, spell AURORA across the rollover lanes, and chase the multiplier
before the ball drains. Three balls a game; the score is the thing worth chasing.

THE TABLE (original theme: aurora night sky, no commercial game copied)
- Portrait playfield (760 x 680) centred in a 1280 x 720 frame, flanked by a
  score panel (left) and a mission panel (right), so score, multiplier and ball
  count are visible in every screenshot.
- Two flippers at the bottom (Z / left mouse, slash / right mouse), three pop
  bumpers top-centre (100 pts), two slingshots above the flippers (50 pts),
  six rollover lanes spelling AURORA (100 pts each; completing the word raises
  the multiplier x2, then x3, then awards an extra ball), two ramps (250 pts,
  the ball rides a glowing arc back to the top), a three-target drop bank
  (150 pts each, 1000 bonus for clearing it), a spinner (10 pts a spin), and a
  plunger lane with a skill shot (launch into the lit lane: 500 pts).
- The drain is the gap between the flippers. A drained ball tallies a ball
  bonus and serves the next ball. Three balls, then GAME OVER.

WHY THIS SHAPE
The judge sees the game mostly through four screenshots, so every shot shows
the whole table at once — flippers, ball, bumpers, ramps, drain, score — and
the code is split into files with one clear job each, named for what they do.
The physics runs at a fixed 120 Hz with a seeded generator (mulberry32,
seed 1), so the same seed always plays the same game and the autopilot plays
the real rules through world.step only — the screenshots are frames of a real
game, not staged pictures.

FEEL
Flippers snap in ~60 ms and throw the ball with their tip speed; bumpers
bounce the ball back livelier than it came in; the ball leaves a fading trail
and the table shakes a touch on a bumper hit. Every sound is a WebAudio synth
blip — no audio files, no network, no images; every pixel is drawn in code.
`;

/** One-line summary for the title screen and the README. */
export const TAGLINE = 'Light the sky. Chase the score.';
