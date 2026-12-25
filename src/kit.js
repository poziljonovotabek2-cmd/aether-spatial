// Shared materials and small geometry builders used by the stage and all models.
import * as T from 'three';
import { pi, tau, V } from './util.js';
export const group = (parent, x = 0, y = 0, z = 0) => {
  let g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
export const mesh = (p, geo, mat, x = 0, y = 0, z = 0) => {
  let m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  p.add(m);
  return m;
};
export const line = (p, points, color, opacity = 1, segments = false) => {
  const geo = new T.BufferGeometry().setFromPoints(points),
    mat = new T.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
  const m = segments ? new T.LineSegments(geo, mat) : new T.Line(geo, mat);
  p.add(m);
  return m;
};
export const arc = (p, r, c, o = 1, start = 0, len = tau, n = 150) =>
  line(
    p,
    Array.from({ length: n + 1 }, (_, i) =>
      V(r * Math.cos(start + (i * len) / n), 0, r * Math.sin(start + (i * len) / n)),
    ),
    c,
    o,
  );
export const basic = (c) => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }),
  metal = (c, m = 0.8, r = 0.32) =>
    new T.MeshStandardMaterial({ color: c, metalness: m, roughness: r, side: T.DoubleSide });
export const dark = metal(0x172637),
  steel = metal(0x849aa9),
  chrome = metal(0xbbcdd5, 0.92, 0.22),
  slate = metal(0x405366),
  black = metal(0x070d17, 0.54, 0.47),
  blue = basic(0x0095d6),
  glow = basic(0x00dcff),
  ice = basic(0xa4faff);
glow.color.multiplyScalar(2.3);
ice.color.multiplyScalar(2.4);
export const palette = new Set([dark, steel, chrome, slate, black, blue, glow, ice]);
// A radial light texture gives the projection a soft falloff without a full-screen noise pass.
const HAZE = 128,
  falloff = [1, 0.6, 0.28, 0.09, 0, 0],
  texels = new Uint8Array(HAZE * HAZE * 4).fill(255);
for (let i = 0; i < HAZE * HAZE; i++) {
  const x = ((i % HAZE) + 0.5) / HAZE - 0.5,
    y = (Math.floor(i / HAZE) + 0.5) / HAZE - 0.5,
    r = Math.min(4, Math.hypot(x, y) * 8),
    k = Math.floor(r);
  texels[i * 4 + 3] = 255 * (falloff[k] + (falloff[k + 1] - falloff[k]) * (r - k));
}
export const hazeTexture = new T.DataTexture(texels, HAZE, HAZE);
hazeTexture.magFilter = hazeTexture.minFilter = T.LinearFilter;
hazeTexture.needsUpdate = true;
export const halo = (p, w, h, x, y, z, c, o) => {
  const m = new T.Sprite(
    new T.SpriteMaterial({
      map: hazeTexture,
      color: c,
      opacity: o,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  m.position.set(x, y, z);
  m.scale.set(w, h, 1);
  p.add(m);
  return m;
};
export const box = (p, m, w, h, d, x = 0, y = 0, z = 0) => mesh(p, new T.BoxGeometry(w, h, d), m, x, y, z);
export const sphere = (p, m, r, x = 0, y = 0, z = 0, n = 28) =>
  mesh(p, new T.SphereGeometry(r, n, Math.max(6, (n / 2) | 0)), m, x, y, z);
export const torus = (p, m, r, t, z = 0, len = tau) =>
  mesh(p, new T.TorusGeometry(r, t, 8, Math.ceil((90 * len) / tau) + 6, len), m, 0, 0, z);
export const pipe = (p, m, pts, r = 0.025) =>
  mesh(p, new T.TubeGeometry(new T.CatmullRomCurve3(pts), Math.max(12, pts.length * 2), r, 7, false), m);
// Engine axis is +Z. Lathed cross sections generate bevels, lips and inner walls in one draw.
export function lathe(p, m, profile, z = 0, len = tau, n = 96) {
  let o = mesh(
    p,
    new T.LatheGeometry(
      profile.map(([r, l]) => new T.Vector2(r, l)),
      n,
      0,
      len,
    ),
    m,
    0,
    0,
    z,
  );
  o.rotation.x = pi / 2;
  return o;
}
export function band(p, m, r, z, d, w = 0.04, len = tau) {
  let a = d / 2,
    b = Math.min(0.025, d * 0.24, w * 0.35);
  return lathe(
    p,
    m,
    [
      [r - w, -a],
      [r - b, -a],
      [r, -a + b],
      [r, a - b],
      [r - b, a],
      [r - w, a],
      [r - w, -a],
    ],
    z,
    len,
    len === tau ? 96 : 16,
  );
}
export function around(n, fn) {
  for (let i = 0; i < n; i++) {
    let a = (i * tau) / n;
    fn(a, Math.cos(a), Math.sin(a), i);
  }
}
export function bolts(p, r, z, n = 36, s = 0.022, m = chrome) {
  around(n, (a, x, y) => {
    let b = mesh(p, new T.CylinderGeometry(s, s, 0.024, 6), m, x * r, y * r, z);
    b.rotation.x = pi / 2;
  });
}
// Sweep a cambered blade from root to tip, twisting along the radius.
export function rotor(p, r, z, count, depth) {
  let blade = [],
    idx = [];
  for (let i = 0; i <= 14; i++) {
    let t = i / 14,
      R = r * (0.19 + 0.8 * t);
    for (let j = 0; j <= 5; j++) {
      let v = j / 5,
        ang = t * t * 0.51 - t * 0.15 + (((v - 0.5) * tau) / count) * (1.36 - t * 0.3),
        Z = z + depth * ((v - 0.5) * (0.5 + 0.65 * t) + Math.sin(pi * v) * 0.19 - 0.25 * t * t);
      blade.push(R * Math.cos(ang), R * Math.sin(ang), Z);
      if (i && j) {
        let k = i * 6 + j;
        idx.push(k - 7, k - 1, k, k - 7, k, k - 6);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(blade, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  around(count, (a, x, y, i) => {
    mesh(p, geo, i % 3 ? steel : slate).rotation.z = a;
    let pts = [];
    for (let j = 0; j <= 14; j++) pts.push(V().fromArray(blade, (j * 6 + 5) * 3));
    pipe(p, chrome, pts, 0.006).rotation.z = a;
  });
}
