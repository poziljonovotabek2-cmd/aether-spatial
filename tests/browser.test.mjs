// End-to-end checks against the production build in headless Chromium.
// Needs `npm run build` and Playwright (`npm i -D playwright && npx playwright install chromium`).
// Set SHOTS=dir to keep screenshots, ONLY=text to filter checks, URL=... to test a running server.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { preview } from 'vite';

let chromium;
try {
  const require = createRequire(import.meta.url);
  try {
    ({ chromium } = require('playwright'));
  } catch {
    ({ chromium } = require(execSync('npm root -g', { encoding: 'utf8' }).trim() + '/playwright'));
  }
} catch {
  console.error('Playwright is not installed; see the comment at the top of this file.');
  process.exit(2);
}

const server = process.env.URL ? null : await preview({ preview: { port: 0 }, logLevel: 'error' });
const url = process.env.URL || `http://localhost:${server.httpServer.address().port}/`;
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
  ],
});

async function open({ stored, width = 1100, height = 720, init, context: options, wait = true } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, ...options });
  // Software rendering is slow: use cheap graphics unless a check asks otherwise.
  const pref = { quality: 'Low', aa: false, bloom: 0, density: 15000, auto: false, ...stored };
  await context.addInitScript(
    (p) => (sessionStorage.seeded ||= ((localStorage.aether = p), '1')),
    typeof stored === 'string' ? stored : JSON.stringify(pref),
  );
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && page.problems.push(m.text()));
  page.on('response', (r) => r.status() >= 400 && page.problems.push(`${r.status()} ${r.url()}`));
  await page.goto(url);
  if (wait) await page.waitForFunction(() => document.querySelector('#boot').hidden, null, { timeout: 30000 });
  return page;
}
const text = (page, selector) => page.locator(selector).textContent();
const expansion = (page) => page.locator('#values span').nth(4).textContent();
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 20000 });
const expansionIs = (page, value) =>
  until(page, (v) => document.querySelectorAll('#values span')[4].textContent === v, value);
const nameIs = (page, value) => until(page, (v) => document.querySelector('#name').textContent === v, value);
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const pressed = (page, selector) => page.locator(selector).getAttribute('aria-pressed');

const checks = {
  async 'cycles every object and mode without errors'() {
    const page = await open();
    const names = ['Turbine Engine', 'Quantum Core', 'Orbital System', 'DNA Helix', 'Neural Sphere', 'Cyber Heart'];
    for (const i of [2, 3, 4, 5, 6, 1]) {
      await page.keyboard.press(String(i));
      await nameIs(page, names[i - 1]);
      await page.waitForTimeout(1500);
      for (const tab of [1, 2, 3, 0]) await page.locator('nav button').nth(tab).click();
      await page.keyboard.press('w');
      await until(page, () => document.querySelector('#renderMode').textContent === 'Wireframe');
      await page.keyboard.press('w');
    }
    return page;
  },
  async 'dragging does not interrupt an explode, and E reverses mid-flight'() {
    const page = await open({ stored: { object: 1 } });
    await page.keyboard.press('e');
    await page.waitForTimeout(150);
    await page.mouse.move(550, 300);
    await page.mouse.down();
    await page.mouse.move(600, 300, { steps: 3 });
    await page.mouse.up();
    await expansionIs(page, '100%');
    await page.keyboard.press('r');
    await expansionIs(page, '0%');
    await page.keyboard.press('e');
    await page.waitForTimeout(100);
    await page.keyboard.press('e');
    await page.waitForTimeout(1500);
    assert.equal(await expansion(page), '0%');
    assert.equal(await pressed(page, '#btn2'), 'false');
    return page;
  },
  async 'starts with damaged preferences'() {
    let page;
    for (const stored of ['{"theme":"Bogus","quality":7,"speed":null}', 'not json', 'null']) {
      if (page) await page.context().close();
      page = await open({ stored });
      assert.deepEqual(page.problems, []);
    }
    return page;
  },
  async 'remembers the last object'() {
    const page = await open();
    await page.keyboard.press('4');
    await nameIs(page, 'DNA Helix');
    await page.reload();
    await until(page, () => document.querySelector('#boot').hidden);
    assert.equal(await text(page, '#name'), 'DNA Helix');
    return page;
  },
  async 'component panel isolates, hides and restores'() {
    const page = await open({ stored: { object: 5 } });
    await page.click('#partsOpen');
    assert.equal(await page.locator('.part').count(), 18);
    await page.locator('.part button').nth(4).click();
    assert.equal(await text(page, '#parts'), '01 / 18');
    await shot(page, 'components');
    await page.locator('.part button').nth(4).click();
    assert.equal(await text(page, '#parts'), '18');
    await page.locator('.part button').nth(1).click();
    assert.equal(await text(page, '#parts'), '17 / 18');
    await page.click('#showAll');
    assert.equal(await text(page, '#parts'), '18');
    await page.locator('.part button').nth(1).click();
    await page.keyboard.press('r');
    assert.equal(await text(page, '#parts'), '18');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#partsPanel').isVisible(), false);
    return page;
  },
  async 'keyboard rotates, zooms and uses non-Latin layouts'() {
    const page = await open({ stored: { object: 1 } });
    const before = await page.locator('#values span').nth(1).textContent();
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    await until(page, (b) => document.querySelectorAll('#values span')[1].textContent !== b, before);
    await page.keyboard.press('+');
    await until(page, () => parseFloat(document.querySelectorAll('#values span')[3].textContent) > 1.05);
    await page.evaluate(() =>
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ц', code: 'KeyW', bubbles: true })),
    );
    assert.equal(await text(page, '#renderMode'), 'Wireframe');
    return page;
  },
  async 'panels manage focus and Space'() {
    const page = await open({ stored: { object: 1 } });
    await page.keyboard.press('Shift+?');
    assert.equal(await page.locator('#help').isVisible(), true);
    await shot(page, 'help');
    await page.keyboard.press('Escape');
    await page.click('#btn8');
    assert.equal(await page.locator('#settings').isVisible(), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'btn8');
    await page.keyboard.press('Space'); // focus came from the mouse: toggles presentation
    assert.equal(await page.locator('#exit').isVisible(), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#exit').isVisible(), false);
    await page.locator('nav button').nth(0).focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space'); // focus came from Tab: activates the button
    assert.equal(await text(page, '#renderMode'), 'Analysis');
    return page;
  },
  async 'exports a PNG with visible content'() {
    const page = await open({ stored: { object: 1, theme: 'Amber' } });
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('s')]);
    assert.match(download.suggestedFilename(), /^aether-quantum-core-.*\.png$/);
    const data = readFileSync(await download.path());
    assert.ok(data.length > 30000, `${data.length} bytes`);
    if (shots) writeFileSync(`${shots}/export.png`, data);
    return page;
  },
  async 'settings apply live and restore'() {
    const page = await open({ stored: { object: 1 } });
    await page.click('#btn8');
    await page.selectOption('#opttheme', 'Emerald');
    await page.selectOption('#optquality', 'High');
    await page.locator('#optaa').check();
    await page.locator('#optdensity').fill('20000');
    await page.waitForTimeout(400);
    assert.match(await page.evaluate(() => localStorage.aether), /"theme":"Emerald"/);
    await page.click('#restore');
    const saved = JSON.parse(await page.evaluate(() => localStorage.aether));
    assert.deepEqual([saved.theme, saved.object, saved.density], ['Cyan', 1, 28000]);
    return page;
  },
  async 'camera starts, reports state and releases'() {
    const page = await open({ stored: { object: 1, device: 'missing-camera' } });
    await page.click('#start');
    await until(page, () => document.querySelector('#state').textContent === 'Searching for hands');
    assert.equal(await page.locator('#enable').isVisible(), false);
    await shot(page, 'camera');
    await page.evaluate(() => (window.track = document.querySelector('video').srcObject.getVideoTracks()[0]));
    await page.keyboard.press('c');
    await until(page, () => window.track.readyState === 'ended');
    assert.equal(await text(page, '#state'), 'Mouse control');
    // MediaPipe reports its CPU delegate through console.error.
    page.problems = page.problems.filter((p) => !/XNNPACK|^[WIE]\d{4}|OpenGL|gl_context/.test(p));
    return page;
  },
  async 'blocked camera offers mouse control'() {
    const page = await open({
      stored: { object: 1 },
      init: () =>
        (navigator.mediaDevices.getUserMedia = async () => {
          throw new DOMException('denied', 'NotAllowedError');
        }),
    });
    await page.click('#start');
    await page.waitForSelector('#notice:not([hidden])');
    await page.click('#continue');
    assert.equal(await page.locator('#notice').isVisible(), false);
    page.problems = page.problems.filter((p) => !p.startsWith('Vision module:'));
    return page;
  },
  async 'runs without WebGL 2'() {
    const page = await open({
      stored: { object: 1 },
      init: () => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          return type.startsWith('webgl') ? null : original.call(this, type, ...rest);
        };
      },
    });
    assert.match(await text(page, '.status'), /Reduced graphics/);
    for (const key of ['h', 'p', 'w', 'e', 'l']) await page.keyboard.press(key);
    await page.locator('.part button').nth(2).click();
    await page.waitForTimeout(500);
    await shot(page, 'canvas2d');
    return page;
  },
  async 'layout fits common screens'() {
    let page;
    for (const [width, height] of [[390, 844], [844, 390], [820, 1180], [1366, 768], [2560, 1080]]) {
      if (page) await page.context().close();
      page = await open({ stored: { object: 3 }, width, height });
      await page.waitForTimeout(700);
      await shot(page, `layout-${width}`);
      const clipped = await page.evaluate(() =>
        [...document.querySelectorAll('#dock button,.launch button,nav button,.cluster button')]
          .filter((b) => b.offsetParent)
          .map((b) => [b.id || b.textContent, b.getBoundingClientRect()])
          .filter(([, r]) => r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1)
          .map(([n]) => n),
      );
      assert.deepEqual(clipped, [], `${width}x${height}`);
      assert.deepEqual(page.problems, []);
    }
    return page;
  },
};

const queue = Object.entries(checks).filter(([n]) => !process.env.ONLY || n.includes(process.env.ONLY));
let failed = 0;
async function worker() {
  for (let next; (next = queue.shift()); ) {
    const [name, run] = next,
      began = Date.now();
    try {
      const page = await run();
      assert.deepEqual(page.problems, [], 'console and network stay clean');
      await page.context().close();
      console.log(`ok    ${name} (${((Date.now() - began) / 1000).toFixed(1)}s)`);
    } catch (error) {
      failed++;
      console.log(`FAIL  ${name}\n      ${error.message.split('\n').slice(0, 12).join('\n      ')}`);
    }
  }
}
await Promise.all(Array.from({ length: 3 }, worker));
await browser.close();
await server?.close();
console.log(failed ? `${failed} failed` : 'All browser checks passed');
process.exit(failed ? 1 : 0);
