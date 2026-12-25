import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import * as T from 'three';
import { classify } from '../src/gestures.js';
import { defaults, sanitize, settingsGroups, themes } from '../src/prefs.js';
import { buildModel } from '../src/models.js';

for (const file of readdirSync('src').filter((f) => f.endsWith('.js')))
  test(`${file} parses`, () => {
    const r = spawnSync(process.execPath, ['--input-type=module', '--check'], {
      input: readFileSync(`src/${file}`, 'utf8'),
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
  });

const square = { threshold: 0.25, ratio: 1 };
function hand(fingers) {
  const pt = (x, y) => ({ x, y, z: 0 });
  const p = [pt(0.5, 0.75), pt(0.4, 0.69), pt(0.33, 0.64), pt(0.29, 0.58), pt(0.24, 0.57)];
  for (let i = 0; i < 4; i++) {
    const x = 0.35 + i * 0.1;
    p.push(pt(x, 0.5), pt(x, 0.39), pt(x, fingers[i] ? 0.31 : 0.49), pt(x, fingers[i] ? 0.23 : 0.58));
  }
  return p;
}
for (const [name, n, pose] of [
  ['palm', 4, 0],
  ['peace', 2, 4],
  ['fist', 0, 5],
  ['point', 1, 6],
])
  test(`gesture: ${name}, both hands and sizes`, () => {
    const p = hand(Array.from({ length: n }, () => true));
    assert.equal(classify(p, false, square).pose, pose);
    const mirrored = p.map(({ x, y, z }) => ({ x: 1 - 0.6 * x, y: y * 0.6, z }));
    assert.equal(classify(mirrored, false, square).pose, pose);
  });
test('gesture: pinch entry, hysteresis and release', () => {
  const p = hand([1, 1, 1, 1]);
  p[4] = { ...p[8] };
  assert.equal(classify(p, false, square).pose, 1);
  p[4].x += 0.09;
  assert.equal(classify(p, true, square).pose, 1);
  assert.equal(classify(p, false, square).pose, 0);
  p[4].x += 0.06;
  assert.equal(classify(p, true, square).pose, 0);
});
test('gesture: pinch with the other fingers curled is not a fist', () => {
  const p = hand([]);
  p[7] = { x: 0.3, y: 0.38, z: 0 };
  p[8] = { x: 0.26, y: 0.44, z: 0 };
  p[4] = { x: 0.27, y: 0.45, z: 0 };
  assert.equal(classify(p, false, square).pose, 1);
  const fist = hand([]);
  fist[4] = { ...fist[8] };
  assert.equal(classify(fist, false, square).pose, 5);
});
test('gesture: thumbs up', () => {
  const p = hand([]);
  p[4] = { x: 0.3, y: 0.27, z: 0 };
  assert.equal(classify(p, false, square).pose, 7);
});

test('preferences: damaged storage never yields an unusable value', () => {
  for (const bad of [
    null,
    1,
    'x',
    [],
    { theme: 'Bogus' },
    { density: 'abc', speed: null, bloom: NaN },
    { object: 9 },
    { object: 1.5 },
    { quality: 'constructor' },
  ])
    assert.deepEqual(sanitize(bad), defaults);
  assert.equal(sanitize({ evil: 1 }).evil, undefined);
});
test('preferences: valid values survive and numbers are clamped', () => {
  const p = sanitize({ theme: 'Amber', density: 1e9, zoom: -4, device: 'cam', mute: true, object: 5 });
  assert.deepEqual(
    [p.theme, p.density, p.zoom, p.device, p.mute, p.object],
    ['Amber', 48000, 0.2, 'cam', true, 5],
  );
});
test('preferences: every setting has a valid default', () => {
  assert.deepEqual(sanitize(defaults), defaults);
  for (const group of Object.values(settingsGroups))
    for (const key of Object.keys(group)) assert.ok(key === 'camera' || key in defaults, key);
  assert.ok(themes[defaults.theme]);
});

for (const [id, count] of [
  [0, 11],
  [1, 13],
  [2, 10],
  [3, 2],
  [4, 3],
  [5, 18],
])
  test(`model ${id + 1}: components, finite geometry, animation`, () => {
    const parent = new T.Group();
    const { components, motions } = buildModel(id, parent, { mode: 1, handCount: 1 });
    assert.equal(components.length, count);
    assert.equal(new Set(components.map((c) => c.name)).size, count, 'names are unique');
    let vertices = 0;
    parent.traverse((m) => {
      if (!m.isMesh) return;
      const { position, normal } = m.geometry.attributes;
      vertices += position.count;
      assert.equal(normal.count, position.count);
      assert.ok(position.array.every(Number.isFinite));
      assert.ok(!m.geometry.index || m.geometry.index.array.every((i) => i < position.count));
    });
    assert.ok(vertices > 1000 && vertices < 250_000, `${vertices} vertices`);
    for (const t of [0, 1, 500]) for (const move of motions) move(t, 0.016);
    parent.updateMatrixWorld(true);
    parent.traverse((m) => assert.ok(m.matrixWorld.elements.every(Number.isFinite)));
  });
