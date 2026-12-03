// Play-test Serpent GP in headless Chromium: load the game, watch the
// title screen, start the race, drive with the autopilot's keys, and assert
// the race actually progresses (speed, lap counter, positions). Screenshots
// go to the run dir for a visual check. Usage: node tools/playtest.mjs [port]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/qyro-dogfight-bot/node_modules/playwright-core');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = process.argv[2] || '8091';
const shotDir = join(root, '..', 'playtest-shots');

const server = spawn('node', ['serve.ts', '--port', port], {
  cwd: root, stdio: 'pipe',
});
await new Promise((r) => setTimeout(r, 800));

const browser = await chromium.launch({
  executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [];
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') problems.push('console: ' + m.text());
});

async function readStateAndInput() {
  return page.evaluate(() => {
    const r = window.__serpent.race;
    const me = r.cars[0].state;
    return {
      state: {
        screen: r.state.screen,
        lap: me.lap,
        speed: Math.round(me.speed),
        kmh: Math.round(Math.abs(me.speed) * 0.45),
        pos: r.state.playerPos,
        progress: Math.round(me.totalProgress),
        raceTime: +r.state.raceTime.toFixed(1),
        offRoad: me.offRoad,
        drifting: me.drifting,
      },
      input: r.autopilot.drive(),
    };
  });
}

async function readState() {
  const { state } = await readStateAndInput();
  return state;
}

async function setKeys(inp) {
  const set = (key, want) => (want
    ? page.keyboard.down(key)
    : page.keyboard.up(key));
  await Promise.all([
    set('ArrowRight', inp.steer > 0.2),
    set('ArrowLeft', inp.steer < -0.2),
    set('ArrowUp', Boolean(inp.throttle)),
    set('ArrowDown', Boolean(inp.brake)),
  ]);
}

async function releaseKeys() {
  for (const key of ['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown']) {
    await page.keyboard.up(key);
  }
}

try {
  // A fixed seed, so the run is reproducible and matches the Node sim.
  await page.goto(`http://localhost:${port}/?seed=7`, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  console.log('title:', JSON.stringify(await readState()));
  await page.screenshot({ path: join(shotDir, 't-title.png') });

  // Start the race and drive with the autopilot's keys, translated to real
  // key presses every 25 ms. One evaluate per tick returns both the state
  // and the autopilot's input, so the keys track the driver with as little
  // lag as the round-trip allows. The autopilot is the game's own skilled
  // driver (it also drives the rivals), so this models a good keyboard
  // player and exercises the real input path (input.js -> race).
  await page.keyboard.press('Space');
  await page.waitForTimeout(3600); // countdown 3.2 s
  console.log('after countdown:', JSON.stringify(await readState()));

  const started = Date.now();
  let lastLog = 0;
  let maxKmh = 0;
  let sawDrift = false;
  while (Date.now() - started < 120000) {
    const { state: s, input: inp } = await readStateAndInput();
    maxKmh = Math.max(maxKmh, s.kmh);
    if (s.drifting) sawDrift = true;
    await setKeys(inp);
    if (Date.now() - lastLog > 5000) {
      lastLog = Date.now();
      console.log('drive:', JSON.stringify(s), 'input:', JSON.stringify(inp));
    }
    if (s.screen === 'finished') break;
    await page.waitForTimeout(25);
  }
  await releaseKeys();
  const fin = await readState();
  console.log('final:', JSON.stringify(fin), 'maxKmh:', maxKmh, 'sawDrift:', sawDrift);
  await page.screenshot({ path: join(shotDir, 't-drive.png') });
  const ok = fin.screen === 'finished' && fin.lap >= 2 && maxKmh > 150;
  const clean = problems.length === 0;
  console.log(ok
    ? 'PLAYTEST PASS: race finished via real keyboard input'
    : 'PLAYTEST FAIL: race did not finish');
  console.log('errors:', clean ? 'none' : problems.join(' | '));
  process.exitCode = ok && clean ? 0 : 1;
} finally {
  await browser.close();
  server.kill();
}
