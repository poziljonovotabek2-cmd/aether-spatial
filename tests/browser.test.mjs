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

const cad = 'node_modules/occt-import-js/test/testfiles/';
const openFile = (page, file) => page.setInputFiles('#filePicker', file);
const fact = (page, label) => page.locator('#facts .row', { hasText: label }).locator('span').textContent();
/** A binary STL box resting on the origin. */
function stl(w, d, h) {
  const v = (i) => [i & 1 ? w : 0, i & 2 ? d : 0, i & 4 ? h : 0];
  const quads = [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 4, 6, 2],
    [1, 3, 7, 5],
  ];
  const triangles = quads.flatMap(([a, b, c, e]) => [
    [a, b, c],
    [a, c, e],
  ]);
  const out = Buffer.alloc(84 + 50 * triangles.length);
  out.writeUInt32LE(triangles.length, 80);
  triangles.forEach((t, i) => t.flatMap(v).forEach((n, k) => out.writeFloatLE(n, 84 + 50 * i + 12 + 4 * k)));
  return out;
}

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
    // A stalled computer is not a released hand.
    await page.evaluate(() => {
      for (const end = performance.now() + 900; performance.now() < end; );
    });
    await page.waitForTimeout(2000);
    assert.equal(await text(page, '#renderMode'), 'Wireframe', 'a stall must not release a held pose');
    // Taking the hand away does release it.
    await pose(null);
    await page.waitForTimeout(1000);
    await pose(2);
    await mode('Solid');
    for (let i = 0; i < 4; i++) await page.keyboard.press('+');
    await page.keyboard.press('w');
    await mode('Wireframe');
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
  async 'opens a STEP assembly: size, mass, report, reload'() {
    const page = await open();
    await openFile(page, cad + 'cax-if/as1_pe_203.stp');
    await nameIs(page, 'as1 pe 203');
    await page.waitForTimeout(1800);
    assert.equal(await text(page, '#parts'), '18');
    assert.equal(await text(page, '#factNote'), '');
    const mass = await fact(page, 'Mass');
    await page.selectOption('#material', 'Aluminium 6061');
    const ratio = parseFloat(await fact(page, 'Mass')) / parseFloat(mass);
    assert.ok(Math.abs(ratio - 2.7 / 7.85) < 0.01, `${ratio}`);
    await shot(page, 'step-assembly');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#saveReport')]);
    const csv = readFileSync(await download.path(), 'utf8')
      .trim()
      .split('\r\n');
    assert.equal(csv.length, 5 + 18);
    await page.click('#project .close');
    await page.keyboard.press('e');
    await expansionIs(page, '100%');
    await shot(page, 'step-exploded');
    await page.reload();
    await until(page, () => document.querySelector('#boot').hidden);
    await page.keyboard.press('o');
    await page.click('#projectList button');
    await nameIs(page, 'as1 pe 203');
    await page.waitForTimeout(1800);
    await page.click('#projectList [aria-label^=Remove]');
    await nameIs(page, 'Turbine Engine');
    assert.equal(await page.locator('#projectTools').isVisible(), false);
    return page;
  },
  async 'STEP units: one cube saved in inches, metres and mm is the same size'() {
    const page = await open({ stored: { object: 1 } });
    for (const file of ['cube-in', 'cube-m', 'cube-mm']) {
      await openFile(page, `${cad}cube-units/${file}.step`);
      await nameIs(page, file);
      await until(page, (v) => document.querySelector('#facts span').textContent === v, '1,000 mm');
      await page.waitForTimeout(1500);
    }
    return page;
  },
  async 'measures a known plate and cuts a section'() {
    const page = await open({ stored: { reduced: true } });
    await openFile(page, { name: 'plate.stl', mimeType: 'model/stl', buffer: stl(100, 60, 20) });
    await nameIs(page, 'plate');
    await page.waitForTimeout(700);
    assert.deepEqual(await page.locator('#facts span').allTextContents(), [
      '100 mm',
      '60 mm',
      '20 mm',
      '184 cm²',
      '120 cm³',
      '942 g',
      '12',
    ]);
    await page.selectOption('#fileUnit', 'in');
    assert.equal(await fact(page, 'Size X'), '2,540 mm');
    await page.selectOption('#fileUnit', 'mm');
    await page.click('#distanceTool');
    // Find two top corners through the app's own snapping, by clicking around the silhouette.
    const box = [455, 360]; /* the free space beside the panel */
    for (let dx = -60; dx <= 60 && (await page.locator('#measureRows .part').count()) < 1; dx += 120)
      await page.mouse.click(box[0] + dx, box[1]);
    await until(page, () => document.querySelectorAll('#measureRows .part').length === 1);
    assert.match(await text(page, '#measureRows b'), /^[\d.]+ mm$/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#project').isVisible(), true, 'Escape first ends measuring');
    await page.click('#sectionAxes [data-axis=x]');
    await page.waitForTimeout(500);
    assert.equal(await text(page, '#sectionValue'), 'X + 50 mm');
    await shot(page, 'section');
    // The cut face is drawn in orange, so it must appear in the exported image.
    const orange = async () => {
      const [d] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('s')]);
      const url = 'data:image/png;base64,' + readFileSync(await d.path()).toString('base64');
      return page.evaluate(async (src) => {
        const i = new Image();
        i.src = src;
        await i.decode();
        const c = document.createElement('canvas').getContext('2d');
        c.canvas.width = i.width;
        c.canvas.height = i.height;
        c.drawImage(i, 0, 0);
        const p = c.getImageData(0, 0, i.width, i.height).data;
        let n = 0;
        for (let k = 0; k < p.length; k += 4)
          if (p[k] > 180 && p[k + 1] > 90 && p[k + 1] < 200 && p[k + 2] < 90) n++;
        return n;
      }, url);
    };
    assert.ok((await orange()) > 300, 'the section is capped');
    await page.click('#sectionAxes [data-axis=""]');
    await page.waitForTimeout(300);
    assert.equal(await orange(), 0);
    return page;
  },
  async 'every mesh format gives the same plate'() {
    const page = await open({ stored: { object: 1, reduced: true } });
    const { zipSync, strToU8 } = await import('three/addons/libs/fflate.module.js');
    const v = Array.from({ length: 8 }, (_, i) => [i & 1 ? 100 : 0, i & 2 ? 60 : 0, i & 4 ? 20 : 0]);
    const f = [
      [0, 2, 3],
      [0, 3, 1],
      [4, 5, 7],
      [4, 7, 6],
      [0, 1, 5],
      [0, 5, 4],
      [2, 6, 7],
      [2, 7, 3],
      [0, 4, 6],
      [0, 6, 2],
      [1, 3, 7],
      [1, 7, 5],
    ];
    const list = (rows, fn) => rows.map(fn).join('\n');
    const obj =
      list(v, (p) => 'v ' + p.join(' ')) + '\n' + list(f, (t) => 'f ' + t.map((i) => i + 1).join(' '));
    const ply = `ply\nformat ascii 1.0\nelement vertex 8\nproperty float x\nproperty float y\nproperty float z\nelement face 12\nproperty list uchar int vertex_indices\nend_header\n${list(v, (p) => p.join(' '))}\n${list(f, (t) => '3 ' + t.join(' '))}\n`;
    const model = `<?xml version="1.0"?><model unit="centimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>${list(v, (p) => `<vertex x="${p[0] / 10}" y="${p[1] / 10}" z="${p[2] / 10}"/>`)}</vertices><triangles>${list(f, (t) => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`)}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`;
    const threeMf = zipSync({
      '_rels/.rels': strToU8(
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="r0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
      ),
      '[Content_Types].xml': strToU8(
        '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
      ),
      '3D/3dmodel.model': strToU8(model),
    });
    // glTF is in metres.
    const bin = Buffer.concat([
      Buffer.from(new Float32Array(v.flat().map((n) => n / 1000)).buffer),
      Buffer.from(new Uint16Array(f.flat()).buffer),
    ]);
    let json = JSON.stringify({
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name: 'Base_Plate' }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
      accessors: [
        {
          bufferView: 0,
          componentType: 5126,
          count: 8,
          type: 'VEC3',
          min: [0, 0, 0],
          max: [0.1, 0.06, 0.02],
        },
        { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' },
      ],
      bufferViews: [
        { buffer: 0, byteLength: 96 },
        { buffer: 0, byteOffset: 96, byteLength: 72 },
      ],
      buffers: [{ byteLength: 168 }],
    });
    json = json.padEnd(Math.ceil(json.length / 4) * 4);
    const head = Buffer.alloc(20),
      mid = Buffer.alloc(8);
    [0x46546c67, 2, 28 + json.length + bin.length, json.length, 0x4e4f534a].forEach((n, i) =>
      head.writeUInt32LE(n, i * 4),
    );
    [bin.length, 0x004e4942].forEach((n, i) => mid.writeUInt32LE(n, i * 4));
    const files = {
      'a.stl': stl(100, 60, 20),
      'b.obj': Buffer.from(obj),
      'c.ply': Buffer.from(ply),
      'd.3mf': Buffer.from(threeMf),
      'e.glb': Buffer.concat([head, Buffer.from(json), mid, bin]),
    };
    for (const [name, buffer] of Object.entries(files)) {
      await openFile(page, { name, mimeType: '', buffer });
      await nameIs(page, name[0]);
      assert.deepEqual(
        (await page.locator('#facts span').allTextContents()).slice(0, 6),
        ['100 mm', '60 mm', '20 mm', '184 cm²', '120 cm³', '942 g'],
        name,
      );
      await page.waitForTimeout(200);
    }
    await openFile(page, cad + 'cube-10x10mm/Cube 10x10.igs');
    await nameIs(page, 'Cube 10x10');
    assert.equal(await fact(page, 'Volume'), '1 cm³');
    // Dropping works like the button.
    await page.evaluate((text) => {
      const data = new DataTransfer();
      data.items.add(new File([text], 'dropped.obj'));
      for (const type of ['dragenter', 'drop'])
        document.body.dispatchEvent(
          new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }),
        );
    }, obj);
    await nameIs(page, 'dropped');
    assert.equal(await page.locator('#drop').isVisible(), false);
    return page;
  },
  async 'distances between plate corners are exact'() {
    const page = await open({ stored: { object: 1, reduced: true } });
    await openFile(page, { name: 'plate.stl', mimeType: '', buffer: stl(100, 60, 20) });
    await nameIs(page, 'plate');
    await page.waitForTimeout(500);
    await page.click('#distanceTool');
    const [a, b, d, e] = [
      [265, 334],
      [382, 240],
      [561, 372],
      [574, 435],
    ];
    for (const [from, to] of [
      [a, d],
      [a, b],
      [d, e],
    ]) {
      await page.mouse.click(...from);
      await page.mouse.click(...to);
    }
    assert.deepEqual(await page.locator('#measureRows b').allTextContents(), ['100 mm', '60 mm', '20 mm']);
    assert.deepEqual(await page.locator('#measureRows small').allTextContents(), [
      'ΔX 100  ΔY 0  ΔZ 0',
      'ΔX 0  ΔY 60  ΔZ 0',
      'ΔX 0  ΔY 0  ΔZ 20',
    ]);
    await page.mouse.click(...a);
    await page.mouse.click(...a);
    assert.equal(await page.locator('#measureRows b').count(), 3);
    await page.selectOption('#showUnit', 'in');
    assert.equal(await page.locator('#measureRows b').first().textContent(), '3.937 in');
    await shot(page, 'measured');
    return page;
  },
  async 'notes: pin, follow, edit, report, reload, delete'() {
    const page = await open({ stored: { object: 1, reduced: true } });
    await openFile(page, { name: 'plate.stl', mimeType: '', buffer: stl(100, 60, 20) });
    await nameIs(page, 'plate');
    await page.waitForTimeout(400);
    const add = async (x, y, words) => {
      await page.click('#noteTool');
      await page.mouse.click(x, y);
      await page.keyboard.type(words); // the new note is focused
    };
    await add(265, 334, 'Sharp corner, add 2 mm radius'); // shortcuts must not fire while typing
    await add(470, 300, 'Check flatness');
    assert.equal(await page.locator('.note').count(), 2);
    assert.equal(await text(page, '#name'), 'plate');
    await shot(page, 'notes');
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('#saveReport')]);
    const csv = readFileSync(await d.path(), 'utf8');
    assert.match(csv, /1,Part,"Sharp corner, add 2 mm radius",open,0,0,20/);
    await page.selectOption('#fileUp', 'y'); // the pin must stay on the same corner of the file
    await page.waitForTimeout(300);
    const [d2] = await Promise.all([page.waitForEvent('download'), page.click('#saveReport')]);
    assert.equal(readFileSync(await d2.path(), 'utf8'), csv);
    await page.selectOption('#fileUp', 'z');
    await page.locator('.note input').nth(1).check();
    await page.waitForTimeout(300);
    await page.reload();
    await until(page, () => document.querySelector('#boot').hidden);
    await page.keyboard.press('o');
    await page.click('#projectList button');
    await nameIs(page, 'plate');
    await page.waitForTimeout(400);
    assert.deepEqual(await page.locator('.note textarea').evaluateAll((a) => a.map((t) => t.value)), [
      'Sharp corner, add 2 mm radius',
      'Check flatness',
    ]);
    assert.equal(await page.locator('.note input').nth(1).isChecked(), true);
    await page.click('#project .close');
    await page.waitForTimeout(300);
    await shot(page, 'notes-reloaded');
    // With the panel closed the view is centred again: find the first pin by its label position.
    await page.keyboard.press('o');
    await page.waitForTimeout(300);
    await page.mouse.click(262, 333 - 26);
    assert.equal(await page.locator('.note.on textarea').inputValue(), 'Sharp corner, add 2 mm radius');
    await page.click('[aria-label="Delete note 1"]');
    assert.equal(await page.locator('.note').count(), 1);
    return page;
  },
  async 'a pin follows its part when the assembly explodes'() {
    const page = await open({ stored: { object: 1, reduced: true } });
    await openFile(page, cad + 'cax-if/as1-oc-214.stp');
    await nameIs(page, 'as1-oc-214');
    await page.waitForTimeout(500);
    await page.click('#noteTool');
    await page.mouse.click(400, 300);
    await page.keyboard.type('Follow me');
    await shot(page, 'pin-assembled');
    await page.locator('#name').click({ force: true });
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('e');
    await expansionIs(page, '100%');
    await page.waitForTimeout(300);
    await shot(page, 'pin-exploded');
    assert.equal(await page.locator('.note').count(), 1);
    return page;
  },
  async 'bad files explain themselves and leave the view alone'() {
    const page = await open({ stored: { object: 1 } });
    const cases = [
      ['x.sldprt', 'abc', /Export it as STEP/],
      ['x.step', 'not a step file', /not a readable STEP/],
      ['x.stl', '', /empty/],
      ['x.glb', 'junk junk junk junk junk', /could not be read/],
      [
        'x.gltf',
        JSON.stringify({
          asset: { version: '2.0' },
          scene: 0,
          scenes: [{ nodes: [0] }],
          nodes: [{ mesh: 0 }],
          meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
          accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
          bufferViews: [{ buffer: 0, byteLength: 36 }],
          buffers: [{ uri: 'https://example.com/a.bin', byteLength: 36 }],
        }),
        /needs/,
      ],
    ];
    const requests = [];
    page.on('request', (r) => r.url().includes('example.com') && requests.push(r.url()));
    for (const [name, content, expected] of cases) {
      await openFile(page, { name, mimeType: '', buffer: Buffer.from(content) });
      await until(
        page,
        (s) => new RegExp(s).test(document.querySelector('#importStatus').textContent),
        expected.source,
      );
    }
    assert.deepEqual(requests, [], 'files never cause network requests');
    assert.equal(await text(page, '#name'), 'Quantum Core');
    assert.equal(await page.locator('#projectList .part').count(), 0);
    page.problems = page.problems.filter((p) => !/STEP|JSON|glTF|Import|Error/i.test(p));
    return page;
  },
};

// SHARD=1/2 runs the first half, so two processes can share the work.
const [shard, shards] = (process.env.SHARD || '1/1').split('/').map(Number);
const queue = Object.entries(checks)
  .filter(([n]) => !process.env.ONLY || n.includes(process.env.ONLY))
  .filter((_, i) => i % shards === shard - 1);
if (!queue.length) {
  console.error('No checks match.');
  process.exit(2);
}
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
