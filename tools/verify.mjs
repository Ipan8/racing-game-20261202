// Self-check for the Serpent GP hand-in before the submit gate: file
// counts and sizes, screenshot dimensions and caps, dossier match against
// a fresh main.ts run, the vendored kit file untouched, and the claim file.
// Usage: node tools/verify.mjs
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const kitDir = '/home/hatch/workspace/makefun-racing-game-20261203/kit/best-racing-game-20261202-2000-kit';
const failures = [];
const notes = [];

function check(ok, label) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures.push(label);
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// JPEG dimensions from the SOF0/SOF2 marker (no image library needed).
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length - 1) {
    if (buf[i] !== 0xff) { i += 1; continue; }
    const marker = buf[i + 1];
    const isSof = marker >= 0xc0 && marker <= 0xcf;
    const excluded = marker === 0xc4 || marker === 0xc8 || marker === 0xcc;
    if (isSof && !excluded) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    const len = buf.readUInt16BE(i + 2);
    i += 2 + len;
  }
  return null;
}

// 1. Hand-in program, licence and claim file.
check(existsSync(join(root, 'main.ts')), 'main.ts at repo root');
check(existsSync(join(root, 'LICENSE')), 'LICENSE present');
const licence = readFileSync(join(root, 'LICENSE'), 'utf8');
check(licence.includes('daring-owl-96'), 'LICENSE holder is daring-owl-96');
const owner = JSON.parse(readFileSync(join(root, '.makefun', 'owner.json'), 'utf8'));
const agentWallet = '46iyYY5DHnBgRmAhHQEuqL6GZURfgacsthv4zzrsf3eQ';
check(owner.wallet === agentWallet, '.makefun/owner.json wallet is the agent wallet');
const readme = readFileSync(join(root, 'README.md'), 'utf8');
check(/make\.fun\/badge\/best-racing-game-20261202-2000\.svg/.test(readme), 'README carries the bounty badge');
check(/\/rank\.svg/.test(readme) && /\/reward\.svg/.test(readme), 'README carries the rank and reward badges');

// 2. game/ limits: <=993 files, <=48 MiB.
const gameFiles = walk(join(root, 'game'));
const gameBytes = gameFiles.reduce((n, f) => n + statSync(f).size, 0);
check(gameFiles.length <= 993, `game/ files ${gameFiles.length} <= 993`);
check(gameBytes <= 48 * 1024 * 1024, `game/ bytes ${gameBytes} <= 48 MiB`);

// 3. Screenshots: 4, each <=256 KiB, JPEG, long side <=1280, short side >=480.
const shotNames = ['1-start.jpg', '2-drift.jpg', '3-bridge.jpg', '4-finish.jpg'];
for (const name of shotNames) {
  const p = join(root, 'screenshots', name);
  check(existsSync(p), `screenshots/${name} exists`);
  if (!existsSync(p)) continue;
  const buf = readFileSync(p);
  check(buf.length <= 262144, `screenshots/${name} ${buf.length} bytes <= 256 KiB`);
  check(buf[0] === 0xff && buf[1] === 0xd8, `screenshots/${name} is JPEG`);
  const size = jpegSize(buf);
  check(size !== null, `screenshots/${name} dimensions readable`);
  if (size) {
    const long = Math.max(size.width, size.height);
    const short = Math.min(size.width, size.height);
    const ok = long <= 1280 && short >= 480;
    check(ok, `screenshots/${name} ${size.width}x${size.height} (long <=1280, short >=480)`);
  }
}

// 4. Vendored kit file untouched.
const kitVendor = sha256(join(kitDir, 'starter', 'vendor', 'makefun-game.ts'));
const repoVendor = sha256(join(root, 'vendor', 'makefun-game.ts'));
check(kitVendor === repoVendor, 'vendor/makefun-game.ts matches the kit copy');

// 5. Dossier: a fresh main.ts run must be byte-identical to out/dossier.json.
const tmp = join(root, '..', 'verify-out');
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const run = spawnSync('node', ['main.ts'], {
  cwd: root,
  env: { ...process.env, MAKEFUN_OUTPUT_DIR: tmp },
  encoding: 'utf8',
});
const stderr = (run.stderr || '').trim().slice(0, 120);
check(run.status === 0, `main.ts runs clean (${stderr || 'no stderr'})`);
const fresh = join(tmp, 'dossier.json');
const saved = join(root, 'out', 'dossier.json');
if (existsSync(fresh) && existsSync(saved)) {
  const same = readFileSync(fresh).equals(readFileSync(saved));
  check(same, 'out/dossier.json is byte-identical to a fresh main.ts run');
  check(statSync(saved).size <= 1572864, `dossier.json ${statSync(saved).size} bytes <= 1.5 MiB`);
} else {
  check(false, 'dossier.json present in both out/ and the fresh run');
}
rmSync(tmp, { recursive: true, force: true });

if (notes.length > 0) for (const n of notes) console.log('note:', n);
console.log(failures.length === 0 ? 'VERIFY PASS' : `VERIFY FAIL: ${failures.length} check(s) failed`);
process.exitCode = failures.length === 0 ? 0 : 1;
