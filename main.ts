// Aurora Pinball — the hand-in program (Node 22, standard library only). The game
// is this directory's game/ folder, plain static files a desktop browser loads
// offline (game/index.html and its ES modules, no library and no network
// request). This program copies game/ and screenshots/ from beside this file to
// /output and writes /output/dossier.json, the summary the judge reads, with
// the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8905.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse
// an entry the scorer would refuse (more than 4 screenshots or one over 256 KiB;
// more than 993 files in game/ or 48 MiB of game files, in all, or a path under
// game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Every plain file under a directory, with its size, for a short refusal report. */
function walk(dir: string, rel = ''): { path: string; bytes: number }[] {
  const found: { path: string; bytes: number }[] = [];
  for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
    if (entry.isDirectory()) found.push(...walk(dir, path));
    else if (entry.isFile()) found.push({ path, bytes: lstatSync(join(dir, path)).size });
  }
  return found;
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; name what it is over, then exit 1.
  // The grader keeps a run's output from you, so a local run is where you read this.
  const lines = [`main.ts: no dossier.json written: ${err.message}`];
  const gameFiles = walk(join(out, 'game'));
  const totalBytes = gameFiles.reduce((sum, f) => sum + f.bytes, 0);
  lines.push(`  game/: ${gameFiles.length} files, ${totalBytes.toLocaleString('en-US')} bytes`);
  const shots = existsSync(join(out, 'screenshots'))
    ? readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'))
    : [];
  lines.push(`  screenshots/: ${shots.length} files: ${shots.join(', ') || '(none)'}`);
  if (shots.length > Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES)) {
    lines.push(`  dossier cap: at most ${DOSSIER_MAX_IMAGES} screenshots`);
  }
  console.error(lines.join('\n'));
  process.exitCode = 1;
}
