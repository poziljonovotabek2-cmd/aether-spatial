import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pi, tau, V, rand, pad } from './util.js';
import {
  group,
  mesh,
  line,
  arc,
  basic,
  metal,
  dark,
  steel,
  chrome,
  slate,
  black,
  blue,
  glow,
  ice,
  halo,
  box,
  sphere,
  torus,
  pipe,
  lathe,
  band,
  around,
  bolts,
  rotor,
} from './kit.js';
let model, components, motions, live;
const part = (name, x = 0, y = 0, z = 0, dx = x, dy = y, dz = z) => {
  const node = group(model, x, y, z);
  components.push({ name, node, home: node.position.clone(), delta: V(dx, dy, dz) });
  node.userData.name = name;
  return node;
};
function turbine() {
  let shaft = part('Drive shaft', 0, 0, 0, 0, 0, 0);
  band(shaft, dark, 0.255, -0.09, 3.46, 0.245);
  let fan = part('Intake rotor', 0, 0, 1.5, 0, 0, 1.74);
  rotor(fan, 1.34, 0, 26, 0.42);
  motions.push((t, d) => (fan.rotation.z += d * (live.mode === 1 ? 1.65 : 0.17)));
  let hub = part('Spinner cone', 0, 0, 1.63, 0, 0, 2.34);
  lathe(hub, slate, [
    [0.345, -0.3],
    [0.345, 0],
    [0.32, 0.1],
    [0.25, 0.23],
    [0.15, 0.34],
    [0.055, 0.393],
    [0, 0.4],
  ]);
  band(hub, chrome, 0.35, 0.025, 0.06);
  torus(hub, glow, 0.325, 0.018, 0.098);
  torus(hub, steel, 0.236, 0.012, 0.25);
  torus(hub, glow, 0.071, 0.011, 0.388);
  sphere(hub, ice, 0.041, 0, 0, 0.395);
  bolts(hub, 0.306, 0.139, 16, 0.014);
  let lip = part('Inlet shroud', 0, 0, 1.48, 0, 0, 1.18);
  lathe(lip, slate, [
    [1.32, -0.44],
    [1.32, 0.22],
    [1.335, 0.275],
    [1.4, 0.32],
    [1.46, 0.31],
    [1.5, 0.255],
    [1.5, -0.41],
    [1.32, -0.44],
  ]);
  torus(lip, chrome, 1.415, 0.076, 0.252);
  torus(lip, glow, 1.334, 0.016, 0.249);
  torus(lip, blue, 1.493, 0.013, 0.243);
  band(lip, black, 1.326, 0.035, 0.27, 0.009);
  band(lip, glow, 1.322, 0.133, 0.028, 0.01);
  bolts(lip, 1.422, 0.323, 64, 0.017, dark);
  band(lip, dark, 1.51, -0.09, 0.54);
  band(lip, glow, 1.518, 0.151, 0.048);
  band(lip, chrome, 1.52, 0.098, 0.03);
  band(lip, glow, 1.513, -0.306, 0.025);
  around(24, (a, x, y, i) => {
    let g = group(lip);
    g.rotation.z = a;
    band(g, i % 4 ? slate : steel, 1.526, -0.096, 0.32, 0.045, tau / 24 - 0.011);
    for (let j = 0; j < 4; j++) box(g, black, 0.026, 0.042, 0.185, 1.52, j * 0.053 + 0.06, -0.09);
    box(g, steel, 0.06, 0.05, 0.39, 1.51, 0, -0.1);
    box(g, ice, 0.026, 0.043, 0.12, 1.545, 0, -0.1);
  });
  let drum = part('Bypass housing', 0, 0, 0.735, 0, 0, 0.57);
  lathe(drum, dark, [
    [0.98, -0.66],
    [1.24, -0.45],
    [1.43, 0.34],
    [1.43, 0.44],
    [1.21, 0.44],
    [1.03, -0.4],
    [0.98, -0.66],
  ]);
  rotor(drum, 1.25, 0.22, 32, 0.3);
  band(drum, chrome, 1.45, 0.33, 0.09);
  band(drum, glow, 1.445, 0.24, 0.05);
  band(drum, black, 1.38, -0.075, 0.49);
  around(18, (a, x, y, i) => {
    let g = group(drum);
    g.rotation.z = a;
    band(g, i % 3 ? steel : slate, 1.414, -0.024, 0.439, 0.07, 0.33);
    box(g, chrome, 0.099, 0.066, 0.62, 1.397, 0, -0.03);
    box(g, black, 0.038, 0.15, 0.28, 1.405, 0.09, -0.03);
    for (let j = 0; j < 7; j++) box(g, slate, 0.044, 0.125, 0.017, 1.425, 0.09, j * 0.036 - 0.133);
    box(g, glow, 0.02, 0.032, 0.18, 1.396, 0.31, -0.02);
  });
  for (let j = 0; j < 4; j++) {
    let g = part('Compressor stage 0' + (j + 1), 0, 0, 0.34 - j * 0.245, 0, 0, 0.18 - j * 0.37),
      r = 1.27 - j * 0.081;
    band(g, black, r - 0.07, 0, 0.28, r - 0.44);
    band(g, steel, r, 0.06, 0.085);
    band(g, glow, r - 0.01, 0, 0.036);
    band(g, slate, r, -0.058, 0.057);
    rotor(g, r - 0.08, 0.1, 28, 0.16);
    bolts(g, r - 0.021, 0.114, 40, 0.014);
    around(
      44,
      (a, x, y, i) => (box(g, i % 4 ? slate : chrome, 0.079, 0.054, 0.18, r * x, r * y, 0).rotation.z = a),
    );
    motions.push((t, d) => (g.rotation.z += d * (j % 2 ? 1 : -1) * 0.12));
  }
  let casing = part('Fuel manifold', 0, 0, -0.72, 0, 0, -1.22);
  band(casing, dark, 1, 0, 0.55, 0.34);
  band(casing, chrome, 1.03, -0.18, 0.064);
  band(casing, glow, 1.007, -0.11, 0.037);
  band(casing, blue, 1.007, 0.15, 0.028);
  around(20, (a, x, y, i) => {
    let g = group(casing);
    g.rotation.z = a;
    pipe(
      g,
      i % 3 ? steel : glow,
      [V(1.04, 0, -0.34), V(1.13, 0, -0.22), V(1.14, 0.07, 0.4), V(1.33, 0.1, 0.89), V(1.41, 0.1, 1.18)],
      i % 3 ? 0.037 : 0.018,
    );
    box(g, slate, 0.21, 0.17, 0.26, 1.06, 0, 0);
    box(g, chrome, 0.055, 0.103, 0.13, 1.177, 0, 0);
    box(g, blue, 0.035, 0.05, 0.096, 1.196, 0, 0);
  });
  let exhaust = part('Exhaust nozzle', 0, 0, -1.49, 0, 0, -1.95);
  lathe(exhaust, black, [
    [0.68, -0.64],
    [0.84, -0.62],
    [1, 0.29],
    [1, 0.51],
    [0.8, 0.51],
    [0.68, -0.64],
  ]);
  band(exhaust, steel, 1.06, 0.34, 0.18);
  band(exhaust, glow, 1.067, 0.345, 0.056);
  band(exhaust, chrome, 1.057, 0.19, 0.067);
  band(exhaust, glow, 1.025, 0.105, 0.073);
  torus(exhaust, glow, 0.711, 0.027, -0.6);
  rotor(exhaust, 0.72, -0.4, 18, 0.2);
  around(28, (a, x, y, i) => {
    let g = group(exhaust);
    g.rotation.z = a;
    lathe(
      g,
      i % 2 ? steel : slate,
      [
        [0.85, -0.66],
        [0.91, -0.63],
        [1.047, 0.06],
        [0.955, 0.06],
        [0.85, -0.66],
      ],
      0,
      0.21,
      5,
    );
    pipe(g, dark, [V(0.889, 0, -0.61), V(0.986, 0, -0.33), V(1.05, 0, 0.04)], 0.027);
    box(g, glow, 0.038, 0.041, 0.12, 1.047, 0, -0.038);
  });
}
function quantum() {
  const core = part('Plasma nucleus');
  sphere(core, ice, 0.405);
  halo(core, 3, 3, 0, 0, 0, 0x00beff, 0.63);
  motions.push((t) => core.scale.setScalar(1 + 0.07 * Math.sin(t * 4)));
  for (let j = 0; j < 4; j++) {
    let r = 0.68 + j * 0.29,
      p = part('Magnetic gimbal 0' + (j + 1), 0, 0, 0, 0, (j - 1.5) * 0.86, 0);
    torus(p, steel, r, 0.065);
    torus(p, glow, r + 0.074, 0.017);
    torus(p, blue, r - 0.076, 0.017);
    around(12, (a, x, y, i) => {
      let g = group(p);
      g.rotation.z = a;
      band(g, i % 2 ? slate : dark, r + 0.126, 0, 0.16, 0.13, 0.376);
      band(g, ice, r + 0.13, 0, 0.032, 0.02, 0.25);
      sphere(g, glow, 0.046, x * 0 + r, 0, 0.08, 10);
    });
    motions.push((t) => p.rotation.set(t * (j + 1) * 0.22, j * 1.07 + t * 0.26, t * 0.35));
  }
  for (let j = 0; j < 8; j++) {
    let a = (j * pi) / 4,
      g = part('Ion electrode ' + pad(j + 1), 0, 0, 0, Math.cos(a), Math.sin(a), 0);
    g.rotation.z = a;
    const pts = Array.from({ length: 18 }, (_, i) =>
      V(0.38 + i * 0.06, rand(-0.074, 0.074), rand(-0.08, 0.08)),
    );
    pipe(g, glow, pts, 0.011);
    let orb = sphere(g, ice, 0.045, 1.34);
    motions.push((t) => {
      g.rotation.z = a + t * 0.35;
      orb.position.x = 1 + 0.58 * Math.cos(t * 2 + a);
    });
  }
}
function orbital() {
  let sun = part('Sol');
  sphere(sun, basic(0xffc475), 0.23);
  halo(sun, 1.8, 1.8, 0, 0, 0, 0xff9f39, 0.89);
  const planetNames = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
  planetNames.forEach((name, i) => {
    const r = 0.43 + i * 0.286,
      size = [0.049, 0.079, 0.096, 0.061, 0.18, 0.147, 0.11, 0.097][i],
      planet = part(name, 0, 0, 0, 0, (i - 3.5) * 0.32, 0);
    arc(planet, r, 0x45cbff, 0.44);
    let orbit = group(planet),
      pivot = group(orbit, r);
    const material = metal(
      [0x8e90ab, 0xefbb78, 0x198bcc, 0xd86641, 0xffc9a0, 0xe0b978, 0x7bd5ec, 0x455bd6][i],
      0.14,
      0.6,
    );
    material.onBeforeCompile = (s) =>
      (s.fragmentShader = s.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb*= .87 + .13*sin(vNormal.y*49.+sin(vNormal.x*13.));',
      ));
    let body = sphere(pivot, material, size);
    if (i === 5 || i === 6)
      for (let k = 0; k < 4; k++)
        torus(pivot, k % 2 ? steel : blue, size * (1.46 + k * 0.15), 0.006).rotation.x = 1.16;
    let moon = group(pivot);
    if (i > 1) sphere(moon, steel, 0.025, size * 1.55);
    motions.push((t) => {
      orbit.rotation.y = i * 2.46 + t * (0.55 / (i + 1));
      body.rotation.y = t;
      moon.rotation.y = t * 1.2;
    });
  });
  let belt = part('Asteroid belt', 0, 0, 0, 0, -0.2, 0);
  around(330, (a, x, z) => {
    let r = rand(1.39, 1.48);
    mesh(belt, new T.IcosahedronGeometry(rand(0.004, 0.018)), steel, x * r, rand(-0.04, 0.04), z * r);
  });
  motions.push((t) => (belt.rotation.y = t * 0.07));
}
function dna() {
  const colors = [glow, basic(0xffac56), basic(0x9988ff), basic(0x36fbd0)];
  for (let j = 0; j < 2; j++) {
    let p = part('Backbone ' + (j ? 'B' : 'A'), 0, 0, 0, j ? 1.2 : -1.2, 0, 0),
      pts = [];
    for (let i = 0; i < 36; i++) {
      let a = i * 0.36 + j * pi,
        x = 0.72 * Math.cos(a),
        y = (i - 17.5) * 0.1,
        z = 0.72 * Math.sin(a);
      pts.push(V(x, y, z));
      sphere(p, i % 3 ? chrome : ice, 0.088, x, y, z, 12);
      let b = group(p, 0, y);
      b.rotation.y = -a;
      box(b, colors[(i + j * 2) % 4], 0.53, 0.049, 0.049, 0.366);
      sphere(b, colors[(i + j * 2) % 4], 0.052, 0.073, 0, 0, 8);
      if (i % 10 === 0 && j === 0) {
        let node = group(p, x * 1.22, y, z * 1.22);
        node.userData.label = ['A–T', 'G–C', 'T–A', 'C–G'][i / 10];
      }
    }
    pipe(p, blue, pts, 0.064);
    pipe(
      p,
      ice,
      pts.map((v) => v.clone().multiply(V(1.09, 1, 1.09))),
      0.014,
    );
  }
}
function neural() {
  for (let j = 0; j < 3; j++) {
    let r = 0.6 + j * 0.5,
      N = 60 + j * 70,
      p = part('Synaptic layer ' + (j + 1), 0, 0, 0, (j - 1) * 1.52, 0, 0),
      pts = [],
      links = [];
    for (let i = 0; i < N; i++) {
      let y = 1 - ((i + 0.5) * 2) / N,
        a = i * 2.399963,
        b = Math.sqrt(1 - y * y),
        v = V(b * Math.cos(a), y, b * Math.sin(a)).multiplyScalar(r);
      pts.push(v);
      sphere(p, i % 5 ? glow : ice, i % 5 ? 0.021 : 0.044, ...v.toArray(), 8);
      for (let k = 0; k < i; k++) if (pts[k].distanceTo(v) < 0.48) links.push(pts[k], v);
    }
    line(p, links, 0x009fe9, 0.34, true);
    for (let i = 0; i < 14; i++) {
      let k = 2 * Math.floor((Math.random() * links.length) / 2),
        dot = group(p);
      sphere(dot, ice, 0.025, 0, 0, 0, 8);
      motions.push((t) => dot.position.lerpVectors(links[k], links[k + 1], (t * 0.66 + i * 0.21) % 1));
    }
    motions.push((t) => {
      p.rotation.y = t * 0.12 * (j % 2 ? -1 : 1);
      p.scale.setScalar(1 + 0.025 * Math.sin(t * 3 + j) + (live.handCount ? 0.1 * Math.sin(t * 5 + j) : 0));
    });
  }
}
function heart() {
  const path = (a) =>
    V(
      1.52 * Math.sin(a) ** 3,
      (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.093 + 0.14,
      0,
    );
  let body = part('Pulse chamber'),
    shape = new T.Shape(
      Array.from({ length: 121 }, (_, i) => {
        let v = path((i * tau) / 120);
        return new T.Vector2(v.x, v.y);
      }),
    );
  mesh(
    body,
    new T.ExtrudeGeometry(shape, { depth: 0.49, bevelSegments: 6, bevelSize: 0.1, bevelThickness: 0.13 }),
    dark,
    0,
    0,
    -0.245,
  );
  pipe(
    body,
    glow,
    Array.from({ length: 121 }, (_, i) => path((i * tau) / 120).setZ(0.38)),
    0.031,
  );
  for (let j = 0; j < 16; j++) {
    let a = ((j + 0.5) * tau) / 16,
      v = path(a),
      p = part('Armor segment ' + pad(j + 1), 0, 0, 0, v.x * 0.7, v.y * 0.7, 0.48);
    let pts = Array.from({ length: 9 }, (_, i) => path(a + (i - 4) * 0.043).setZ(0.39));
    pipe(p, j % 2 ? steel : slate, pts, 0.118);
    pipe(
      p,
      glow,
      pts.map((q) => q.clone().setZ(0.507)),
      0.016,
    );
    pipe(
      p,
      blue,
      [v.clone().multiplyScalar(0.87).setZ(0.4), v.clone().multiplyScalar(0.65).setZ(0.424), V(0, 0, 0.46)],
      0.016,
    );
    sphere(p, chrome, 0.043, v.x, v.y, 0.524);
  }
  let heart = part('Energy pump', 0, 0, 0.47, 0, 0, 1.34);
  torus(heart, chrome, 0.53, 0.085);
  torus(heart, glow, 0.445, 0.03);
  bolts(heart, 0.53, 0.091, 18, 0.028);
  sphere(heart, glow, 0.342);
  torus(heart, ice, 0.3, 0.014, 0.214);
  let pulse = torus(heart, blue, 0.44, 0.012);
  motions.push((t) => {
    heart.scale.setScalar(1 + 0.135 * Math.pow(Math.max(0, Math.sin(t * 5)), 8));
    pulse.scale.setScalar(1 + ((t * 0.8) % 1) * 1.8);
  });
}
// Keep indices when merging: expanding them multiplied the vertex count by about five.
// Flatten static subtrees per assembly/material while preserving animated pivots.
function batch(g) {
  const buckets = new Map();
  for (let m of [...g.children]) {
    if (m.isGroup) {
      batch(m);
      continue;
    }
    if (!m.isMesh) continue;
    let list = buckets.get(m.material) || [];
    list.push(m);
    buckets.set(m.material, list);
  }
  for (const [material, items] of buckets) {
    if (items.length < 2) continue;
    const list = items.map((m) => {
      m.updateMatrix();
      let geo = m.geometry.clone();
      if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
      geo.deleteAttribute('uv');
      geo.applyMatrix4(m.matrix);
      g.remove(m);
      return geo;
    });
    let merged = mergeGeometries(list);
    if (merged) mesh(g, merged, material);
    else g.add(...items);
    list.forEach((g) => g.dispose());
  }
}
const builders = [turbine, quantum, orbital, dna, neural, heart];
/** Build object `id` into `parent`. `state` exposes live `mode` and `handCount` to the animations. */
export function buildModel(id, parent, state) {
  model = parent;
  live = state;
  components = [];
  motions = [];
  builders[id]();
  components.forEach((c) => {
    // Static fasteners, ducts and panels share a transform within an engine stage.
    if (id === 0) {
      const nested = [];
      c.node.updateWorldMatrix(true, true);
      c.node.traverse((o) => {
        if (o.isMesh && o.parent !== c.node) nested.push(o);
      });
      for (const m of nested) c.node.attach(m);
      for (const child of [...c.node.children]) if (child.isGroup) c.node.remove(child);
    }
    batch(c.node);
  });
  return { components, motions };
}
