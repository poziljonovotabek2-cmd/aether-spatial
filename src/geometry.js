// Exact mesh measurements in the units of the file. No DOM or WebGL, so it can be unit tested.
import * as T from 'three';

const triangleCount = (geo) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
const corner = (geo, i) => (geo.index ? geo.index.getX(i) : i);

/** Give coincident vertices a shared number. `shift` moves the rounding grid by a fraction of a cell. */
function weld(geo, cell, shift) {
  const pos = geo.attributes.position,
    ids = new Uint32Array(pos.count),
    seen = new Map();
  const q = (v) => Math.floor(v / cell + shift);
  for (let i = 0; i < pos.count; i++) {
    const key = q(pos.getX(i)) + ',' + q(pos.getY(i)) + ',' + q(pos.getZ(i));
    let n = seen.get(key);
    if (n === undefined) seen.set(key, (n = seen.size));
    ids[i] = n;
  }
  return ids;
}
/** A solid is closed when every edge is matched by the same edge running the other way. */
function edgesMatch(geo, ids) {
  const balance = new Map(),
    n = triangleCount(geo) * 3;
  for (let i = 0; i < n; i += 3) {
    const t = [ids[corner(geo, i)], ids[corner(geo, i + 1)], ids[corner(geo, i + 2)]];
    if (t[0] === t[1] || t[1] === t[2] || t[2] === t[0]) continue;
    for (let k = 0; k < 3; k++) {
      const a = t[k],
        b = t[(k + 1) % 3],
        key = Math.min(a, b) * 67108864 + Math.max(a, b),
        next = (balance.get(key) || 0) + (a < b ? 1 : -1);
      if (next) balance.set(key, next);
      else balance.delete(key);
    }
  }
  return balance.size === 0;
}
const cellOf = (geo) => {
  geo.computeBoundingBox();
  return Math.max(geo.boundingBox.getSize(new T.Vector3()).length() * 2e-6, 1e-12);
};
// Coincident points can straddle one rounding grid, so a second, shifted grid gets a say.
const isClosed = (geo, cell) => [0.5, 0.17].some((shift) => edgesMatch(geo, weld(geo, cell, shift)));

export const CHECK_LIMIT = 600000;
/** Area, signed volume, bounds and whether the surface is closed (null: too large to check). */
export function measureGeometry(geo) {
  const pos = geo.attributes.position,
    a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    cell = cellOf(geo),
    // Measuring from the middle keeps parts far from the origin precise.
    origin = geo.boundingBox.getCenter(new T.Vector3()),
    triangles = triangleCount(geo);
  let area = 0,
    volume = 0;
  for (let i = 0; i < triangles * 3; i += 3) {
    a.fromBufferAttribute(pos, corner(geo, i)).sub(origin);
    b.fromBufferAttribute(pos, corner(geo, i + 1)).sub(origin);
    c.fromBufferAttribute(pos, corner(geo, i + 2)).sub(origin);
    volume += a.dot(b.clone().cross(c)) / 6;
    area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return {
    area,
    volume,
    triangles,
    box: geo.boundingBox.clone(),
    closed: triangles > CHECK_LIMIT ? null : isClosed(geo, cell),
  };
}

/** Split a mesh into its disconnected bodies; internal cavities stay with the body around them. */
export function splitBodies(geo, limit = 300) {
  const triangles = triangleCount(geo);
  if (triangles > CHECK_LIMIT) return [geo];
  const ids = weld(geo, cellOf(geo), 0.5),
    parent = new Map();
  const find = (x) => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r);
    while (parent.get(x) !== r) [x] = [parent.get(x), parent.set(x, r)];
    return r;
  };
  for (const id of ids) if (!parent.has(id)) parent.set(id, id);
  for (let i = 0; i < triangles * 3; i += 3) {
    const r = find(ids[corner(geo, i)]);
    parent.set(find(ids[corner(geo, i + 1)]), r);
    parent.set(find(ids[corner(geo, i + 2)]), r);
  }
  const shells = new Map();
  for (let i = 0; i < triangles * 3; i += 3) {
    const r = find(ids[corner(geo, i)]);
    if (!shells.has(r)) shells.set(r, []);
    shells.get(r).push(corner(geo, i), corner(geo, i + 1), corner(geo, i + 2));
  }
  if (shells.size < 2 || shells.size > limit) return [geo];
  const pick = (list) => {
    const out = new T.BufferGeometry();
    for (const [name, attr] of Object.entries(geo.attributes)) {
      const data = new attr.array.constructor(list.length * attr.itemSize);
      list.forEach((v, i) => {
        for (let k = 0; k < attr.itemSize; k++)
          data[i * attr.itemSize + k] = attr.array[v * attr.itemSize + k];
      });
      out.setAttribute(name, new T.BufferAttribute(data, attr.itemSize, attr.normalized));
    }
    return out;
  };
  const bodies = [...shells.values()].map((list) => {
    const shape = pick(list),
      { box, volume } = measureGeometry(shape);
    return { list, box, volume };
  });
  const solid = bodies.filter((b) => b.volume >= 0);
  if (!solid.length) return bodies.map((b) => pick(b.list));
  for (const cavity of bodies.filter((b) => b.volume < 0)) {
    const around = solid.filter((b) => b.box.containsBox(cavity.box)).sort((a, b) => a.volume - b.volume)[0];
    if (around) for (const v of cavity.list) around.list.push(v);
    else solid.push(cavity);
  }
  return solid.map((b) => pick(b.list));
}

/** Diameter and centre of the circle through three points, or null when they are in line. */
export function circleThrough(a, b, c) {
  const u = b.clone().sub(a),
    v = c.clone().sub(a),
    n = u.clone().cross(v),
    d = 2 * n.lengthSq();
  if (n.length() < 1e-9 * u.length() * v.length() || d === 0) return null;
  const toCentre = v
    .clone()
    .cross(n)
    .multiplyScalar(-u.lengthSq())
    .add(u.clone().cross(n).multiplyScalar(v.lengthSq()))
    .divideScalar(-d);
  return { centre: a.clone().add(toCentre), diameter: 2 * toCentre.length() };
}
