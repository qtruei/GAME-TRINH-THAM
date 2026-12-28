// Requires Playwright and Chrome. Run against a local MVC instance with a fresh browser context.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ baseURL: process.argv[2] || 'http://127.0.0.1:5387',
      viewport: { width: 1366, height: 768 } });
    for (const path of ['/api/world/manifest', '/data/village-manifest.json']) {
      const response = await page.request.get(path);
      assert.equal(response.status(), 200);
      const zone = (await response.json()).zones.find(z => z.id === 'ba-kien');
      assert.equal(zone.name, 'Dinh Bá Kiến');
    }
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.locator('#btn-enter').click({ timeout: 150000 });
    await page.locator('#btn-skip-intro').click();
    const wine = page.locator('#btn-belt-wine');
    const cancel = page.getByText('Cất bầu rượu', { exact: true });
    const map = page.locator('#map-modal');
    const locked = () => page.waitForFunction(() => document.pointerLockElement?.id === 'village-canvas');
    for (const [width, height] of [[1366, 768], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      await wine.waitFor();
      await locked();
      await page.locator('#hud.has-look-lock').waitFor();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await page.keyboard.press('b');
      await page.waitForFunction(() => !document.pointerLockElement);
      await wine.click();
      await page.waitForFunction(() => !document.pointerLockElement);
      await cancel.click();
      await cancel.waitFor({ state: 'hidden' });
      await locked();
      assert.equal(await page.locator('#belt-wine-count').innerText(), '2');
      await page.keyboard.press('m');
      await map.waitFor();
      const text = await map.innerText();
      assert.match(text, /Đang ở\s*·\s*Dinh Bá Kiến/i);
      assert.match(text, /KHU IV\s+Dinh Bá Kiến/i);
      await page.keyboard.press('Escape');
      await map.waitFor({ state: 'hidden' });
      await locked();
      await page.keyboard.press('1');
      await page.waitForFunction(() => !document.pointerLockElement);
      await cancel.click();
      await cancel.waitFor({ state: 'hidden' });
      await locked();
      console.log('PASS', width, height, 'B, wine, cancel, map, shortcut 1');
      await page.keyboard.press('Tab');
      const notebook = page.locator('#notebook-modal');
      await notebook.waitFor();
      await page.waitForTimeout(300);
      await page.setViewportSize({width:width - 16, height:height - 9});
      await page.waitForFunction(w => document.querySelector('#village-canvas').style.width === w + 'px', width - 16);
      await page.keyboard.press('Escape');
      await notebook.waitFor({ state:'hidden' });
      await locked();
      await page.waitForFunction(() => window.__VILLAGE_QA__.getFrameStats().samples >= 5);
      const perf = await page.evaluate(() => window.__VILLAGE_QA__.getPerfStats());
      assert.ok(perf.drawCalls > 0 && perf.triangles > 0 && perf.avgFrameMs > 0);
      console.log('PASS notebook, resize, resume and passive frame statistics');
    }
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
