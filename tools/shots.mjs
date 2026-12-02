// Capture the four staged screenshots for Serpent GP: load each
// ?shot=...&seed=7 scene in headless Chromium at 1280x720 and save it as
// JPEG (quality 85) into repo/screenshots/. Usage: node tools/shots.mjs [port]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/qyro-dogfight-bot/node_modules/playwright-core');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = process.argv[2] || '8092';
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));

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

try {
  for (const shot of shots) {
    await page.goto(`http://localhost:${port}/${shot.query}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(root, 'screenshots', shot.name), type: 'jpeg', quality: 85 });
    console.log('captured', shot.name);
  }
  console.log('errors:', errors.length ? errors.join(' | ') : 'none');
  process.exitCode = errors.length === 0 ? 0 : 1;
} finally {
  await browser.close();
  server.kill();
}
