// Serpent GP's hand-in program. The game itself is plain static files under
// game/ (index.html, ES modules, no build step). This program checks that the
// game is complete, copies game/ and screenshots/ into the output directory,
// and writes dossier.json with make.fun's own library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const SOURCE_ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const OUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const GAME_DIR = join(SOURCE_ROOT, 'game');
const SHOT_DIR = join(SOURCE_ROOT, 'screenshots');

// The screenshots the hand-in expects; the verify tool names them exactly.
const WANTED_SHOTS = ['1-start.jpg', '2-drift.jpg', '3-bridge.jpg', '4-finish.jpg'];

// Every file the browser game needs, relative to game/.
const WANTED_FILES = [
  'index.html',
  'src/main.js',
  'src/config.js',
  'src/random.js',
  'src/track.js',
  'src/car.js',
  'src/driver.js',
  'src/race.js',
  'src/effects.js',
  'src/audio.js',
  'src/input.js',
  'src/render.js',
  'src/shots.js',
];

function fail(message) {
  console.error(`Serpent GP hand-in stopped: ${message}`);
  process.exit(1);
}

// Copying game/ into itself would clobber the sources, and so would any directory inside game/.
if (OUT_DIR === SOURCE_ROOT || OUT_DIR === GAME_DIR || OUT_DIR.startsWith(GAME_DIR + sep)) {
  fail(`output directory ${OUT_DIR} is inside the source tree`);
}

// The game must be complete before it is handed in; a missing module would be a silent 404 in play.
const missing = [];
for (const file of WANTED_FILES) {
  if (!existsSync(join(GAME_DIR, file))) missing.push(file);
}
if (missing.length > 0) fail(`game/ is missing: ${missing.join(', ')}`);
for (const shot of WANTED_SHOTS) {
  if (!existsSync(join(SHOT_DIR, shot))) missing.push(`screenshots/${shot}`);
}
if (missing.length > 0) fail(`screenshots/ is missing: ${missing.join(', ')}`);

// A screenshot over the gate's cap would fail the entry; refuse it here instead.
for (const shot of WANTED_SHOTS) {
  const bytes = statSync(join(SHOT_DIR, shot)).size;
  if (bytes > 262144) fail(`screenshots/${shot} is ${bytes} bytes, over the 256 KiB cap`);
}

// Copy game/ and screenshots/ whole, then write the dossier from them.
// The dossier must be byte for byte what buildDossier writes: the same
// caps the gate uses, and the same files, so the scorer agrees.
mkdirSync(OUT_DIR, { recursive: true });
cpSync(GAME_DIR, join(OUT_DIR, 'game'), { recursive: true });
cpSync(SHOT_DIR, join(OUT_DIR, 'screenshots'), { recursive: true });
const dossier = buildDossier(OUT_DIR, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(OUT_DIR, 'dossier.json'), dossier);

// Say what went in, so a human can see the hand-in is whole.
const gameFiles = [];
(function walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else gameFiles.push(relative(GAME_DIR, path));
  }
})(GAME_DIR);
console.log(`Serpent GP hand-in: ${gameFiles.length} game files, ${WANTED_SHOTS.length} screenshots, dossier ${dossier.length} bytes -> ${OUT_DIR}`);
