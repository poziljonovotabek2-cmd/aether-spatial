import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import * as T from 'three';
import { classify } from '../src/gestures.js';
import { defaults, sanitize, settingsGroups, themes } from '../src/prefs.js';
import { circleThrough, measureGeometry, splitBodies } from '../src/geometry.js';
import { axes, buildImported, prepare } from '../src/importer.js';
import { grams, length, mass, report, volume } from '../src/units.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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

const near = (a, b, tolerance = 1e-3) =>
  assert.ok(Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const boxAt = (w, h, d, x = 0, y = 0, z = 0) => new T.BoxGeometry(w, h, d).translate(x, y, z);
test('geometry: box volume, area and closed check', () => {
  const m = measureGeometry(boxAt(10, 20, 30, 1000, -500, 70));
  near(m.volume, 6000);
  near(m.area, 2200);
  assert.equal(m.closed, true);
  const soup = measureGeometry(boxAt(10, 20, 30).toNonIndexed());
  assert.equal(soup.closed, true, 'STL-style triangles count as closed too');
});
test('geometry: a missing face is reported', () => {
  const g = boxAt(1, 1, 1);
  g.setIndex([...g.index.array].slice(6));
  assert.equal(measureGeometry(g).closed, false);
});
test('geometry: loose bodies split, cavities stay inside their body', () => {
  const hollow = boxAt(4, 4, 4);
  hollow.setIndex([...hollow.index.array].reverse());
  const all = mergeGeometries([boxAt(10, 10, 10), hollow, boxAt(2, 2, 2, 50)]),
    bodies = splitBodies(all).map((g) => measureGeometry(g).volume);
  assert.equal(bodies.length, 2);
  near(bodies[0], 1000 - 64);
  near(bodies[1], 8);
});
test('geometry: circle through three points', () => {
  const at = (deg) =>
    new T.Vector3(5 + 6 * Math.cos((deg * Math.PI) / 180), 2, -3 + 6 * Math.sin((deg * Math.PI) / 180));
  const c = circleThrough(at(10), at(100), at(250));
  near(c.diameter, 12);
  near(c.centre.distanceTo(new T.Vector3(5, 2, -3)), 0);
  assert.equal(circleThrough(new T.Vector3(), new T.Vector3(1), new T.Vector3(2)), null);
});
test('units: conversion, mass and safe report', () => {
  assert.equal(length(25.4, 'in'), '1 in');
  assert.equal(volume(1000, 'mm'), '1 cm³');
  assert.equal(mass(grams(1e6, 7.85)), '7.85 kg');
  const csv = report(
    '=cmd()',
    [{ name: '-2+3, "x"', size: [1, 2, 3], area: 22, volume: 6, closed: null }],
    'mm',
    'Steel',
    7.85,
  );
  assert.match(csv, /Model,'=cmd\(\)/);
  assert.ok(
    csv.includes(
      [`"'-2+3, ""x""`, 1, 2, 3, 22, 6, 0.0471, 'not checked'].join(',').replace('x""', 'x""' + '"'),
    ),
  );
});
test('import: parts are named, centred, scaled and exploded', async () => {
  const material = new T.MeshStandardMaterial(),
    part = (name, x) => ({ name, meshes: [{ geometry: boxAt(10, 10, 40, x, 0, 100), material }] });
  const data = await prepare('my_file', {
    up: 'z',
    parts: [part('bolt', 0), part('bolt', 30), part('nut', 60)],
  });
  assert.deepEqual(
    data.parts.map((p) => p.name),
    ['bolt #1', 'bolt #2', 'nut'],
  );
  const parent = new T.Group(),
    { components } = buildImported({ data, up: 'z' }, parent);
  const box = new T.Box3().setFromObject(parent),
    size = box.getSize(new T.Vector3());
  near(size.length(), 3.7);
  near(size.y / size.x, 40 / 70); // the file's Z axis stands upright
  near(box.getCenter(new T.Vector3()).length(), 0);
  assert.ok(components[0].delta.x < 0 && components[2].delta.x > 0);
  near(axes('z')[0].clone().cross(axes('z')[1]).dot(axes('z')[2]), 1);
});
test('import: empty or damaged geometry is refused', async () => {
  const bad = boxAt(1, 1, 1);
  bad.attributes.position.array[0] = NaN;
  const parts = [{ name: '', meshes: [{ geometry: bad, material: new T.MeshStandardMaterial() }] }];
  await assert.rejects(prepare('x', { up: 'y', parts }), /No surfaces/);
});

test('import: blank normals are rebuilt', async () => {
  const g = boxAt(1, 2, 3);
  g.attributes.normal.array.fill(0);
  const { parts } = await prepare('x', {
    up: 'z',
    parts: [{ name: '', meshes: [{ geometry: g, material: new T.MeshStandardMaterial() }] }],
  });
  near(Math.hypot(...parts[0].meshes[0].geometry.attributes.normal.array.slice(0, 3)), 1);
});

test('report: notes follow the parts, multi-line text stays in one cell', () => {
  const csv = report('m', [], 'in', 'Steel', 7.85, [
    { name: 'Bolt', text: 'Too long\nuse "M8"', done: true, at: [25.4, 0, -50.8] },
  ]);
  assert.ok(csv.endsWith('1,Bolt,"Too long\nuse ""M8""",done,1,0,-2\r\n'), csv);
});
