import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const manifest = JSON.parse(readFileSync(path.join(root, 'hosting', 'manifest.json'), 'utf8'));
const only = process.argv.find((arg) => arg.startsWith('--only='))?.split('=')[1]?.split(',');
const targets = Object.entries(manifest).filter(([id]) => !only || only.includes(id));
// partial runs (--only) merge into the existing verification.json instead of clobbering it
const resultsPath = path.join(root, 'hosting', 'verification.json');
const previous = existsSync(resultsPath) ? JSON.parse(readFileSync(resultsPath, 'utf8')).filter((r) => !targets.some(([id]) => id === r.id)) : [];
const edge = process.env.EDGE_PATH || (process.platform === 'win32' && existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe') ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined);
const browser = await chromium.launch({ executablePath: edge, headless: true, args: ['--mute-audio', '--no-first-run'] });
const outputDirectory = path.join(root, 'qa', 'online');
mkdirSync(outputDirectory, { recursive: true });
const results = [];

try {
  for (const [id, entry] of targets) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [], failed = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (response) => { if (response.status() >= 400) failed.push({ url: response.url(), status: response.status() }); });
    try {
      // one retry: a workers.dev URL can be slow right after a deploy
      for (let attempt = 0; attempt < 2; attempt++) {
        try { await page.goto(entry.url, { waitUntil: 'domcontentloaded', timeout: 60000 + attempt * 60000 }); break; }
        catch (e) { if (attempt === 1) throw e; }
      }
      // chunked service-worker builds (sw.js) need the worker active, then a reload, before their assets resolve
      const sw = await page.evaluate(() => navigator.serviceWorker?.getRegistration?.() || null).catch(() => null);
      if (sw) { await page.waitForTimeout(1200); await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }); }
      await page.waitForTimeout(2000);
      await page.screenshot({ path: path.join(outputDirectory, `${id}.png`) });
      const title = await page.title();
      const canvas = await page.locator('canvas').count();
      const text = (await page.locator('body').innerText()).trim();
      // a rendered canvas is a live game even when the DOM has no text (canvas-only builds)
      const result = { id, url: entry.url, title, canvas, textLength: text.length, errors, failed, pass: errors.length === 0 && failed.length === 0 && (text.length > 20 || canvas > 0) };
      results.push(result);
      console.log(`${result.pass ? 'PASS' : 'FAIL'} ${id}: ${title} | canvas ${canvas} | errors ${errors.length} | failed ${failed.length}`);
    } catch (error) {
      results.push({ id, url: entry.url, pass: false, errors: [String(error.message || error)], failed });
      console.log(`FAIL ${id}: ${error.message || error}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

writeFileSync(resultsPath, JSON.stringify([...previous, ...results], null, 2));
const failed = results.filter((result) => !result.pass);
console.log(JSON.stringify({ checked: results.length, failed: failed.length }, null, 2));
if (failed.length) process.exitCode = 1;
