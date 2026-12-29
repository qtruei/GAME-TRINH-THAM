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
      const lamp = page.locator('#pill-lantern');
      const before = await lamp.textContent();
      for (const key of ['f', 'm', 'p']) await page.keyboard.press(key);
      assert.equal(await lamp.textContent(), before);
      assert.equal(await map.isVisible(), false);
      assert.ok(await notebook.isVisible());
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
    // Exercise long text on a separate copy of the inspector without changing the game state.
    const fixture = await browser.newPage();
    const panel = await page.locator('#inspector-panel').evaluate(el => el.outerHTML);
    await fixture.setContent('<!doctype html><div id="hud" class="hud is-inspector-open">' + panel + '</div>');
    await fixture.addStyleTag({url: new URL('/css/village.css',page.url()).href});
    await fixture.evaluate(() => {
      const get = id => document.getElementById(id);
      get('inspector-panel').className = 'inspector-panel has-specimen';
      get('inspector-specimen-frame').classList.remove('hidden');
      get('inspector-title').textContent = 'Con dao dính máu bên thi thể Lý Cường';
      get('inspector-tag').textContent = 'Khu IV · Nhà ngang dinh Bá Kiến';
      get('inspector-body').textContent = 'Dấu vết trên lưỡi dao. '.repeat(40);
      get('inspector-tabs').classList.remove('hidden');
      for (const text of ['Quan sát', 'Khám nghiệm', 'Ghi chép']) {
        const button = document.createElement('button');
        button.className = 'inspector-tab-btn';
        button.textContent = text;
        get('inspector-tabs').append(button);
      }
    });
    for (const [width, height] of [[390,844],[844,390],[1920,1080]]) {
      await fixture.setViewportSize({width,height});
      assert.ok(await fixture.locator('#inspector-panel').evaluate(el => {
        const rect = el.getBoundingClientRect();
        const close = el.querySelector('#btn-close-inspector').getBoundingClientRect();
        return el.scrollWidth <= el.clientWidth && rect.left >= 0 && rect.right <= innerWidth &&
          close.right <= rect.right && close.top >= 0 && close.bottom <= innerHeight;
      }), 'Inspector overflow at ' + width);
      await page.setViewportSize({width,height});
      await page.waitForTimeout(500);
      const cards = ['.zone-card','.status-stack','.compass-card','.stealth-hud-bar'];
      const boxes = await Promise.all(cards.map(s => page.locator('#hud '+s).boundingBox()));
      console.log(width, boxes);
      boxes.forEach((a,i) => {
        assert.ok(a && a.x >= 0 && a.x+a.width <= width, cards[i]);
        for (const b of boxes.slice(i+1)) assert.ok(a.x+a.width <= b.x || b.x+b.width <= a.x ||
          a.y+a.height <= b.y || b.y+b.height <= a.y, 'HUD overlap');
      });
      assert.ok(await page.locator('#hud .zone-code').evaluate(el => el.scrollWidth <= el.clientWidth));
    }
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
