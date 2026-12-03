// Serpent GP's hand-in program. The game itself is plain static files
// under game/ — index.html plus ES modules, no build step. This program
// checks the game is complete, copies game/ and screenshots/ into the
// output directory, and writes dossier.json with make.fun's own library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import {
  cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync,
} from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const OUT = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const GAME = join(ROOT, 'game');
const SHOTS = join(ROOT, 'screenshots');

// The screenshots the hand-in expects; the verify tool names them exactly.
const SHOT_NAMES = ['1-start.jpg', '2-drift.jpg', '3-bridge.jpg', '4-finish.jpg'];

// Every file the browser game needs, relative to game/.
const GAME_FILES = [
  'index.html',
  'src/main.js', 'src/config.js', 'src/random.js', 'src/track.js',
  'src/car.js', 'src/driver.js', 'src/race.js', 'src/effects.js',
  'src/audio.js', 'src/input.js', 'src/render.js', 'src/shots.js',
];

function stop(message) {
  console.error(`Serpent GP hand-in stopped: ${message}`);
  process.exit(1);
}

function listFiles(dir) {
  const found = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const path = join(d, name);
      if (statSync(path).isDirectory()) walk(path);
      else found.push(relative(GAME, path));
    }
  };
  walk(dir);
  return found;
}

// Copying game/ into itself would clobber the sources, and so would any
// directory inside game/.
const insideGame = OUT === ROOT || OUT === GAME || OUT.startsWith(GAME + sep);
if (insideGame) stop(`output directory ${OUT} is inside the source tree`);

// The game must be complete before it is handed in; a missing module would
// be a silent 404 in play.
const missing = GAME_FILES.filter((f) => !existsSync(join(GAME, f)));
for (const shot of SHOT_NAMES) {
  if (!existsSync(join(SHOTS, shot))) missing.push(`screenshots/${shot}`);
}
if (missing.length > 0) stop(`hand-in is missing: ${missing.join(', ')}`);

// A screenshot over the gate's cap would fail the entry; refuse it here.
for (const shot of SHOT_NAMES) {
  const bytes = statSync(join(SHOTS, shot)).size;
  if (bytes > 262144) {
    stop(`screenshots/${shot} is ${bytes} bytes, over the 256 KiB cap`);
  }
}

// Copy game/ and screenshots/ whole, then write the dossier from them.
// The dossier must be byte for byte what buildDossier writes: the same
// caps the gate uses, and the same files, so the scorer agrees.
mkdirSync(OUT, { recursive: true });
cpSync(GAME, join(OUT, 'game'), { recursive: true });
cpSync(SHOTS, join(OUT, 'screenshots'), { recursive: true });
const dossier = buildDossier(OUT, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(OUT, 'dossier.json'), dossier);

// Say what went in, so a human can see the hand-in is whole.
const gameFiles = listFiles(GAME);
console.log(
  `Serpent GP hand-in: ${gameFiles.length} game files, `
  + `${SHOT_NAMES.length} screenshots, dossier ${dossier.length} bytes -> ${OUT}`,
);
