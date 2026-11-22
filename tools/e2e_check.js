const puppeteer = require('puppeteer-core');
const OUT = 'C:\\Users\\young\\SAGE-ARCADE\\qa\\';
(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: 'new',
    args: ['--mute-audio', '--window-size=1760,1100', '--no-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1760, height: 1100 });
  page.setDefaultTimeout(25000);
  await page.goto('http://127.0.0.1:8123/', { waitUntil: 'networkidle2', timeout: 40000 });
  await new Promise(r => setTimeout(r, 1200));

  async function openCard(substr) {
    for (const c of await page.$$('.card')) {
      const t = await c.$eval('h3', el => el.textContent).catch(() => null);
      if (t && t.includes(substr)) { await c.click(); return t; }
    }
    return null;
  }
  const clicked = await openCard('NYX');
  await new Promise(r => setTimeout(r, 1000));
  await page.screenshot({ path: OUT + 'modal-nyx.png' });
  await page.$$eval('#modalRating .stars span', els => els[3].click());
  await new Promise(r => setTimeout(r, 300));
  const rating = await page.evaluate(() => JSON.parse(localStorage.getItem('sage-arcade-ratings-v1') || '{}'));
  console.log('modal opened:', clicked, '| rating stored:', JSON.stringify(rating));
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, 400));

  const mon = await openCard('MON DEFENSE');
  await new Promise(r => setTimeout(r, 900));
  await page.click('#mPlay');
  await new Promise(r => setTimeout(r, 7000));
  await page.screenshot({ path: OUT + 'cabinet-overlay.png' });
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, 400));
  const bodyText = await page.evaluate(() => document.body.innerText.slice(0, 300));
  console.log('MON DEFENSE clicked:', mon, '| cabinet escaped, page text sample ok:', bodyText.length > 20);
  await browser.close();
  console.log('E2E OK');
})().catch(e => { console.error('E2E FAIL:', e.message); process.exit(1); });
