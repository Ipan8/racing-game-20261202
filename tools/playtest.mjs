// Play-test Serpent GP in headless Chromium: load the game, watch the title
// screen, start the race, drive with the autopilot's keys, and assert the
// race actually progresses (speed, lap counter, positions). Screenshots go
// to the run dir for a visual check. Usage: node tools/playtest.mjs [port]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/qyro-dogfight-bot/node_modules/playwright-core');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = process.argv[2] || '8091';
const shotDir = join(root, '..', 'playtest-shots');

const server = spawn('node', ['serve.ts', '--port', port], { cwd: root, stdio: 'pipe' });
await new Promise((r) => setTimeout(r, 800));

const browser = await chromium.launch({
  executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

const state = () => page.evaluate(() => {
  const r = window.__serpent.race;
  const me = r.cars[0].state;
  return {
    screen: r.state.screen,
    lap: me.lap,
    speed: Math.round(me.speed),
    kmh: Math.round(Math.abs(me.speed) * 0.45),
    pos: r.state.playerPos,
    progress: Math.round(me.totalProgress),
    raceTime: +r.state.raceTime.toFixed(1),
    offRoad: me.offRoad,
    drifting: me.drifting,
  };
});

try {
  await page.goto(`http://localhost:${port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  console.log('title:', JSON.stringify(await state()));
  await page.screenshot({ path: join(shotDir, 't-title.png') });

  // Start the race and hold the throttle; steer with the autopilot's keys,
  // translated to real key presses each 50 ms. The autopilot is the game's
  // own skilled driver (it also drives the rivals), so this models a good
  // keyboard player and exercises the real input path (input.js -> race).
  await page.keyboard.press('Space');
  await page.waitForTimeout(3600); // countdown 3.2 s
  console.log('after countdown:', JSON.stringify(await state()));

  const t0 = Date.now();
  let lastLog = 0;
  let maxKmh = 0;
  let sawDrift = false;
  while (Date.now() - t0 < 60000) {
    const s = await state();
    maxKmh = Math.max(maxKmh, s.kmh);
    if (s.drifting) sawDrift = true;
    const inp = await page.evaluate(() => {
      const { race } = window.__serpent;
      return race.autopilot.drive();
    });
    if (inp.steer > 0.2) await page.keyboard.down('ArrowRight');
    else await page.keyboard.up('ArrowRight');
    if (inp.steer < -0.2) await page.keyboard.down('ArrowLeft');
    else await page.keyboard.up('ArrowLeft');
    if (inp.throttle) await page.keyboard.down('ArrowUp');
    else await page.keyboard.up('ArrowUp');
    if (inp.brake) await page.keyboard.down('ArrowDown');
    else await page.keyboard.up('ArrowDown');
    if (Date.now() - lastLog > 5000) {
      lastLog = Date.now();
      console.log('drive:', JSON.stringify(s), 'input:', JSON.stringify(inp));
    }
    const s2 = await state();
    if (s2.screen === 'finished') break;
    await page.waitForTimeout(50);
  }
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowDown');
  const fin = await state();
  console.log('final:', JSON.stringify(fin), 'maxKmh:', maxKmh, 'sawDrift:', sawDrift);
  await page.screenshot({ path: join(shotDir, 't-drive.png') });
  const ok = fin.lap >= 2 && maxKmh > 150;
  console.log(ok ? 'PLAYTEST PASS: lap 1 completed, speed seen' : 'PLAYTEST FAIL: lap 1 not completed');
  console.log('errors:', errors.length ? errors.join(' | ') : 'none');
  process.exitCode = ok && errors.length === 0 ? 0 : 1;
} finally {
  await browser.close();
  server.kill();
}
