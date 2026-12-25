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

async function open({ stored, width = 1100, height = 720, init, beforeLoad, context: options } = {}) {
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
  await beforeLoad?.(page);
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector('#boot').hidden, null, { timeout: 30000 });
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
    const names = [
      'Turbine Engine',
      'Quantum Core',
      'Orbital System',
      'DNA Helix',
      'Neural Sphere',
      'Cyber Heart',
    ];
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
  async 'inertia 0 survives a reload'() {
    const page = await open({ stored: { object: 1, inertia: 0 } });
    for (const value of await page.locator('#values span').allTextContents())
      assert.doesNotMatch(value, /NaN/);
    return page;
  },
  async 'gestures: hold fires once, reset completes, fist locks'() {
    const page = await open({
      stored: { object: 1, smooth: 0 },
      // Replace MediaPipe with scripted landmarks: pose = extended fingers, or 'thumb'.
      beforeLoad: (p) =>
        p.route(/vision_bundle.*\.js/, async (route) => {
          const source = await (await route.fetch()).text();
          const names = ['FilesetResolver', 'HandLandmarker'].map(
            (n) => source.match(new RegExp(`as ${n}\\b`)) && n,
          );
          assert.deepEqual(names, ['FilesetResolver', 'HandLandmarker']);
          await route.fulfill({
            contentType: 'text/javascript',
            body: `export const FilesetResolver={forVisionTasks:async()=>({})};
              const hand=(f,thumb)=>{const q=(x,y)=>({x:.3+x*.4,y:y,z:0}),p=[q(.5,.75),q(.4,.69),q(.33,.64),q(.29,.58),q(.24,.57)];
              for(let i=0;i<4;i++){const x=.35+i*.1,u=i<f;p.push(q(x,.5),q(x,.39),q(x,u?.31:.49),q(x,u?.23:.58))}
              if(thumb)p[4]=q(.3,.2);return p};
              export const HandLandmarker={createFromOptions:async()=>({close(){},detectForVideo(){const s=window.pose;
              return s==null?{landmarks:[]}:{landmarks:[hand(s==='thumb'?0:s,s==='thumb')],handedness:[[{score:1}]]}}})};`,
          });
        }),
    });
    const mode = (value) =>
      until(page, (v) => document.querySelector('#renderMode').textContent === v, value);
    const pose = (value) => page.evaluate((v) => (window.pose = v), value);
    const state = (value) => until(page, (v) => document.querySelector('#state').textContent === v, value);
    await page.click('#start');
    await state('Searching for hands');
    await pose(2);
    await mode('Wireframe');
    await page.keyboard.press('3'); // still holding peace while the object changes
    await nameIs(page, 'Orbital System');
    await page.waitForTimeout(3000);
    assert.equal(await text(page, '#renderMode'), 'Wireframe', 'a held pose must not fire twice');
    for (let i = 0; i < 4; i++) await page.keyboard.press('+');
    await pose('thumb'); // straight from peace
    await mode('Solid');
    await pose(4); // open palm while the reset is still running
    await until(page, () => document.querySelectorAll('#values span')[3].textContent === '1.00×');
    await pose(0);
    await state('Locked');
    await page.keyboard.press('e');
    assert.equal(await pressed(page, '#btn2'), 'false', 'fist lock blocks explode');
    await pose(null);
    await state('Searching for hands');
    return page;
  },
  async 'modal and panels: focus, Space, phone sheet'() {
    const page = await open({
      stored: { object: 1 },
      width: 390,
      height: 844,
      init: () =>
        (navigator.mediaDevices.getUserMedia = async () => {
          throw new DOMException('denied', 'NotAllowedError');
        }),
    });
    await page.click('#start');
    await page.waitForSelector('#notice:not([hidden])');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'retry');
    assert.equal(await page.evaluate(() => document.querySelector('#hud').inert), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.querySelector('#hud').inert), false);
    await page.keyboard.press('l');
    await page.keyboard.press('c');
    await page.waitForSelector('#notice:not([hidden])');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#partsPanel').isVisible(), true, 'Escape closes only the notice');
    await page.keyboard.press('Escape');
    await page.click('#showLeft');
    await page.click('#partsOpen');
    assert.equal(await page.locator('#left').isVisible(), false, 'drawer closes behind the panel');
    await page.locator('.part button').nth(4).click();
    await page.locator('.part').last().scrollIntoViewIfNeeded();
    await shot(page, 'phone-sheet');
    const close = await page.locator('#partsPanel .close').boundingBox();
    const sheet = await page.locator('#partsPanel').boundingBox();
    assert.ok(close.y >= sheet.y - 1 && close.height >= 40, 'Close stays on screen');
    await page.locator('#partsPanel .close').focus();
    await page.keyboard.press('Space');
    assert.equal(await page.locator('#partsPanel').isVisible(), false);
    assert.equal(await page.locator('#exit').isVisible(), false);
    page.problems = page.problems.filter((p) => !p.startsWith('Vision module:'));
    return page;
  },
  async 'drag held through a switch does not jump; reset takes the short way'() {
    const page = await open({ stored: { object: 1, speed: 3 } });
    const y = async () => parseFloat(await page.locator('#values span').nth(1).textContent());
    await page.mouse.move(400, 300);
    await page.mouse.down();
    await page.keyboard.press('4');
    await page.waitForTimeout(200);
    await page.mouse.move(700, 300, { steps: 4 });
    await nameIs(page, 'DNA Helix');
    await page.waitForTimeout(2500);
    const before = await y();
    await page.mouse.move(701, 300);
    await page.waitForTimeout(600);
    assert.ok(Math.abs((await y()) - before) < 5, `${before} -> ${await y()}`);
    await page.mouse.up();
    await page.keyboard.press('r');
    await until(page, () => document.querySelectorAll('#values span')[1].textContent === '18.9°');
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
    for (const [width, height] of [
      [568, 320],
      [390, 844],
      [844, 390],
      [820, 1180],
      [1366, 768],
      [2560, 1080],
    ]) {
      if (page) await page.context().close();
      page = await open({ stored: { object: 3 }, width, height });
      await page.waitForTimeout(700);
      await shot(page, `layout-${width}`);
      const clipped = await page.evaluate(() =>
        [...document.querySelectorAll('#dock button,.launch button,nav button,.cluster button')]
          .filter((b) => b.offsetParent)
          .map((b) => [b.id || b.textContent, b.getBoundingClientRect()])
          .filter(
            ([, r]) => r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1,
          )
          .map(([n]) => n),
      );
      assert.deepEqual(clipped, [], `${width}x${height}`);
      assert.deepEqual(page.problems, []);
    }
    return page;
  },
};

// SHARD=1/2 runs the first half, so two processes can share the work.
const [shard, shards] = (process.env.SHARD || '1/1').split('/').map(Number);
const queue = Object.entries(checks)
  .filter(([n]) => !process.env.ONLY || n.includes(process.env.ONLY))
  .filter((_, i) => i % shards === shard - 1);
let failed = 0;
async function worker() {
  for (let next; (next = queue.shift());) {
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
await Promise.all(Array.from({ length: shards > 1 ? 2 : 3 }, worker));
await browser.close();
await server?.close();
console.log(failed ? `${failed} failed` : 'All browser checks passed');
process.exit(failed ? 1 : 0);
