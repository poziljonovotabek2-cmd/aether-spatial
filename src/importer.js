// Turns CAD and mesh files into named parts. Every file is read inside the browser and never uploaded.
import * as T from 'three';
import { measureGeometry, splitBodies } from './geometry.js';

export const ACCEPT = '.step,.stp,.iges,.igs,.stl,.3mf,.glb,.gltf,.obj,.ply';
const MAX_BYTES = 300e6,
  MAX_TRIANGLES = 6e6,
  MAX_PARTS = 300;
const extension = (name) => name.toLowerCase().split('.').pop();
/** An error whose message is meant for the person using the app. */
export class ImportError extends Error {}

// Under Vite the CAD kernel is a local asset; from a plain static server it comes from the CDN.
const kernel = () =>
  import.meta.env
    ? new URL('assets/occt/', document.baseURI).href
    : 'https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/';

/** STEP and IGES need a CAD kernel, which runs in a worker so the view stays responsive. */
function readCad(buffer, method, signal) {
  const source = `importScripts(${JSON.stringify(kernel() + 'occt-import-js.js')});
    onmessage = async ({ data: { bytes, method } }) => {
      try {
        const occt = await occtimportjs({ locateFile: (f) => ${JSON.stringify(kernel())} + f });
        const r = occt[method](bytes, { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.0005, angularDeflection: 0.25 });
        const names = {};
        (function walk(n, parent) {
          const name = n.name || parent;
          n.meshes.forEach((i) => (names[i] = name));
          n.children.forEach((c) => walk(c, name));
        })(r.success && r.root || { meshes: [], children: [] }, '');
        const move = [];
        const meshes = (r.meshes || []).map((m, i) => {
          const out = { name: m.name, group: names[i] || '', color: m.color, position: new Float32Array(m.attributes.position.array),
            normal: m.attributes.normal && new Float32Array(m.attributes.normal.array), index: new Uint32Array(m.index.array) };
          move.push(out.position.buffer, out.index.buffer);
          if (out.normal) move.push(out.normal.buffer);
          return out;
        });
        postMessage({ ok: r.success, meshes }, move);
      } catch (e) {
        postMessage({ error: String(e?.message || e) });
      }
    };`;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' })),
    worker = new Worker(url);
  return new Promise((resolve, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
    worker.onerror = (e) => reject(new ImportError('The CAD reader could not start. ' + (e.message || '')));
    worker.onmessage = ({ data }) => {
      if (data.error) {
        console.error('CAD reader:', data.error);
        reject(new ImportError('The CAD reader stopped. The file may be damaged or too complex.'));
      } else if (!data.ok) reject(new ImportError('This is not a readable STEP or IGES file.'));
      else resolve(data.meshes);
    };
    worker.postMessage({ bytes: new Uint8Array(buffer), method }, [buffer]);
  }).finally(() => {
    worker.terminate();
    URL.revokeObjectURL(url);
  });
}
const plain = () => new T.MeshStandardMaterial({ color: 0x9db2c0, metalness: 0.55, roughness: 0.42 });

function cadParts(meshes) {
  if (!meshes.length)
    throw new ImportError('No solid geometry in this file. An assembly may only point to other part files.');
  const materials = new Map();
  return meshes.map((m) => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(m.position, 3));
    if (m.normal) geometry.setAttribute('normal', new T.BufferAttribute(m.normal, 3));
    geometry.setIndex(new T.BufferAttribute(m.index, 1));
    const key = String(m.color);
    if (!materials.has(key)) {
      const material = plain();
      if (m.color) material.color.setRGB(...m.color);
      materials.set(key, material);
    }
    const generic = !m.name || /^(solid|compound|shell|part|body|open shell)\d*$/i.test(m.name);
    return {
      name: generic && m.group ? m.group : m.name || 'Part',
      meshes: [{ geometry, material: materials.get(key) }],
    };
  });
}

/** Bake every visible mesh of a loaded scene into plain geometry, one part per named node. */
function sceneParts(root, keyOf) {
  root.updateMatrixWorld(true);
  const parts = new Map(),
    single = new T.Matrix4();
  root.traverse((m) => {
    if (!m.isMesh || !m.geometry.attributes.position) return;
    for (let k = 0; k < (m.isInstancedMesh ? m.count : 1); k++) {
      const matrix = m.matrixWorld.clone();
      if (m.isInstancedMesh) {
        m.getMatrixAt(k, single);
        matrix.multiply(single);
      }
      const geometry = new T.BufferGeometry();
      for (const name of ['position', 'normal', 'uv', 'color']) {
        const attr = m.geometry.attributes[name];
        if (!attr) continue;
        // Packed or interleaved data becomes ordinary floats before it is transformed.
        const data = new Float32Array(attr.count * attr.itemSize);
        for (let i = 0; i < attr.count; i++)
          for (let j = 0; j < attr.itemSize; j++) data[i * attr.itemSize + j] = attr.getComponent(i, j);
        geometry.setAttribute(name, new T.BufferAttribute(data, attr.itemSize));
      }
      const count = geometry.attributes.position.count,
        index = m.geometry.index
          ? Uint32Array.from(m.geometry.index.array)
          : Uint32Array.from({ length: count - (count % 3) }, (_, i) => i);
      // A mirrored node turns its triangles inside out.
      if (matrix.determinant() < 0)
        for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
      geometry.setIndex(new T.BufferAttribute(index, 1));
      geometry.applyMatrix4(matrix);
      const owner = keyOf?.(m) || m,
        key = m.isInstancedMesh ? owner.uuid + k : owner.uuid;
      if (!parts.has(key)) parts.set(key, { name: owner.name || owner.parent?.name || '', meshes: [] });
      const material = Array.isArray(m.material) ? m.material[0] : m.material;
      parts.get(key).meshes.push({
        geometry,
        material: material?.isMeshBasicMaterial || material?.isMeshStandardMaterial ? material : plain(),
      });
    }
  });
  return [...parts.values()];
}

async function readMesh(ext, file, buffer, others) {
  // Files may only refer to other files dropped with them, never to the internet.
  const local = new Map(others.map((f) => [f.name, URL.createObjectURL(f)])),
    manager = new T.LoadingManager();
  manager.setURLModifier((url) => {
    if (/^(blob|data):/.test(url)) return url;
    const found = local.get(decodeURIComponent(url).split(/[\\/]/).pop());
    if (!found)
      throw new ImportError(
        `This file needs “${url.slice(0, 80)}”. Drop all its files together, or use GLB.`,
      );
    return found;
  });
  const text = () => new TextDecoder().decode(buffer);
  try {
    if (ext === 'stl') {
      const { STLLoader } = await import('three/addons/loaders/STLLoader.js');
      const geo = new STLLoader().parse(buffer);
      return { parts: sceneParts(new T.Mesh(geo, plain())), up: 'z' };
    }
    if (ext === 'ply') {
      const { PLYLoader } = await import('three/addons/loaders/PLYLoader.js');
      const geo = new PLYLoader().parse(buffer);
      if (!geo.index) throw new ImportError('This PLY file is a point cloud. AETHER needs a surface mesh.');
      const material = plain();
      material.vertexColors = !!geo.attributes.color;
      return { parts: sceneParts(new T.Mesh(geo, material)), up: 'z' };
    }
    if (ext === 'obj') {
      const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
      const root = new OBJLoader(manager).parse(text());
      root.traverse((m) => m.isMesh && (m.material = plain()));
      return { parts: sceneParts(root), up: 'y' };
    }
    if (ext === '3mf') {
      const [{ ThreeMFLoader }, { unzipSync, strFromU8 }] = await Promise.all([
        import('three/addons/loaders/3MFLoader.js'),
        import('three/addons/libs/fflate.module.js'),
      ]);
      const root = new ThreeMFLoader(manager).parse(buffer);
      const models = unzipSync(new Uint8Array(buffer), { filter: (f) => f.name.endsWith('.model') });
      const unit = Object.values(models)
        .map((b) => strFromU8(b.subarray(0, 4000)).match(/<model[^>]*\sunit="(\w+)"/)?.[1])
        .find(Boolean);
      const scale = { micron: 0.001, foot: 304.8 }[unit];
      if (scale) root.scale.multiplyScalar(scale);
      return {
        parts: sceneParts(root),
        up: 'z',
        unit: { centimeter: 'cm', inch: 'in', meter: 'm' }[unit] || 'mm',
      };
    }
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
    ]);
    const gltf = await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, '');
    // A mesh with several materials loads as a group of meshes; keep it as one part.
    const node = (m) =>
      gltf.parser.associations.get(m)?.nodes === undefined && m.parent?.isGroup ? m.parent : m;
    return { parts: sceneParts(gltf.scene, node), up: 'y', unit: 'm' };
  } finally {
    // Textures are decoded by now.
    for (const url of local.values()) URL.revokeObjectURL(url);
  }
}

const breathe = () => new Promise((r) => setTimeout(r));
/** Read a file into { title, unit, up, parts }; sizes stay in the units of the file. */
export async function readModel(file, others = [], { signal, status = () => {} } = {}) {
  const ext = extension(file.name);
  if (!ACCEPT.split(',').includes('.' + ext)) {
    const native = { sldprt: 1, sldasm: 1, ipt: 1, iam: 1, f3d: 1, prt: 1, catpart: 1, dwg: 1, fcstd: 1 }[
      ext
    ];
    throw new ImportError(
      native
        ? 'Native CAD files cannot be read directly. Export it as STEP first.'
        : 'Unsupported file type. Use STEP, IGES, STL, 3MF, GLB, OBJ or PLY.',
    );
  }
  if (file.size > MAX_BYTES) throw new ImportError('This file is over 300 MB. Export a simplified version.');
  if (!file.size) throw new ImportError('This file is empty.');
  status('Reading ' + file.name);
  const buffer = await file.arrayBuffer();
  let result;
  if (['step', 'stp', 'iges', 'igs'].includes(ext))
    result = {
      parts: cadParts(await readCad(buffer, ext[0] === 's' ? 'ReadStepFile' : 'ReadIgesFile', signal)),
      up: 'z',
      unit: 'mm',
    };
  else
    try {
      result = await readMesh(ext, file, buffer, others);
    } catch (e) {
      if (e instanceof ImportError) throw e;
      console.error(e);
      const packed = /DRACO/i.test(e.message);
      throw new ImportError(
        packed
          ? 'Draco-compressed GLB is not supported. Export it without compression.'
          : 'This file could not be read. It may be damaged.',
      );
    }
  signal?.throwIfAborted();
  status('Checking geometry');
  await breathe();
  return prepare(file.name.replace(/\.[^.]+$/, ''), result, signal);
}

/** Some exporters write blank normals, which would leave the model unlit. */
function hasNormals(geo) {
  const n = geo.attributes.normal?.array;
  if (!n) return false;
  for (let i = 0; i < n.length; i += 3) if (!(n[i] ** 2 + n[i + 1] ** 2 + n[i + 2] ** 2 > 0.25)) return false;
  return true;
}
export async function prepare(title, { parts, up, unit = 'mm' }, signal) {
  const usable = (g) =>
    g.index.count >= 3 && g.attributes.position.array.every(Number.isFinite) && !g.boundingBox?.isEmpty();
  parts = parts
    .map((p) => ({ ...p, meshes: p.meshes.filter((m) => usable(m.geometry)) }))
    .filter((p) => p.meshes.length);
  if (!parts.length) throw new ImportError('No surfaces were found in this file.');
  const triangles = parts.flatMap((p) => p.meshes).reduce((n, m) => n + m.geometry.index.count / 3, 0);
  if (triangles > MAX_TRIANGLES)
    throw new ImportError('More than 6 million triangles. Export a simplified version.');
  // One mesh often holds several loose bodies: separate them so they can be exploded and isolated.
  if (parts.length === 1 && parts[0].meshes.length === 1) {
    const [{ name, meshes }] = parts,
      bodies = splitBodies(meshes[0].geometry);
    if (bodies.length > 1)
      parts = bodies.map((geometry, i) => ({
        name: (name || 'Body') + ' ' + (i + 1),
        meshes: [{ geometry, material: meshes[0].material }],
      }));
  }
  for (const [i, p] of parts.entries()) {
    signal?.throwIfAborted();
    if (i % 10 === 9) await breathe();
    const box = new T.Box3();
    p.area = p.volume = 0;
    p.closed = true;
    for (const m of p.meshes) {
      if (!m.geometry.index)
        m.geometry.setIndex(Array.from({ length: m.geometry.attributes.position.count }, (_, k) => k));
      if (!hasNormals(m.geometry)) m.geometry.computeVertexNormals();
      m.material.side = T.DoubleSide;
    }
    // Several materials can share one solid, so the closed check needs the whole part.
    const whole = p.meshes.length === 1 ? p.meshes[0].geometry : joined(p.meshes.map((m) => m.geometry));
    const stats = measureGeometry(whole);
    box.union(stats.box);
    Object.assign(p, { box, area: stats.area, volume: Math.abs(stats.volume), closed: stats.closed });
  }
  parts = parts.filter((p) => p.area > 0);
  if (!parts.length) throw new ImportError('No surfaces were found in this file.');
  // Hundreds of tiny parts would drown the list and slow drawing: group the smallest.
  if (parts.length > MAX_PARTS) {
    parts.sort((a, b) => b.area - a.area);
    const rest = parts.splice(MAX_PARTS - 1);
    parts.push({
      name: `${rest.length} small parts`,
      meshes: rest.flatMap((p) => p.meshes),
      box: rest.reduce((b, p) => b.union(p.box), new T.Box3()),
      area: rest.reduce((n, p) => n + p.area, 0),
      volume: rest.reduce((n, p) => n + p.volume, 0),
      closed: rest.every((p) => p.closed) ? true : rest.some((p) => p.closed === false) ? false : null,
    });
  }
  // Unique names make the list and the report unambiguous.
  const used = new Map();
  for (const p of parts) {
    const name =
        (p.name || 'Part')
          .replace(/[_\s]+/g, ' ')
          .trim()
          .slice(0, 60) || 'Part',
      n = (used.get(name) || 0) + 1;
    used.set(name, n);
    p.name = name;
    p.nth = n;
  }
  for (const p of parts) if (used.get(p.name) > 1) p.name += ' #' + p.nth;
  return {
    title:
      title
        .replace(/[_\s]+/g, ' ')
        .trim()
        .slice(0, 60) || 'Model',
    unit,
    up,
    parts,
    triangles,
  };
}
function joined(list) {
  const total = list.reduce((n, g) => n + g.index.count, 0),
    data = new Float32Array(total * 3);
  let o = 0;
  for (const g of list)
    for (let i = 0; i < g.index.count; i++, o += 3) {
      const v = g.index.getX(i);
      data[o] = g.attributes.position.getX(v);
      data[o + 1] = g.attributes.position.getY(v);
      data[o + 2] = g.attributes.position.getZ(v);
    }
  return new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(data, 3));
}

/** Axes of the file as directions in the view (which is Y-up). */
export const axes = (up) =>
  up === 'z'
    ? [new T.Vector3(1, 0, 0), new T.Vector3(0, 0, -1), new T.Vector3(0, 1, 0)]
    : [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1)];
export const modelBox = (parts) => parts.reduce((b, p) => b.union(p.box), new T.Box3());

/** Place an imported model on the stage: centred, scaled to fit, with an exploded layout. */
export function buildImported(entry, parent) {
  const box = modelBox(entry.data.parts),
    centre = box.getCenter(new T.Vector3()),
    diagonal = box.getSize(new T.Vector3()).length(),
    scale = 3.7 / diagonal,
    [x, y, z] = axes(entry.up),
    turn = new T.Matrix4().makeBasis(x, y, z),
    placed = entry.data.parts.map((p) =>
      p.box.getCenter(new T.Vector3()).sub(centre).multiplyScalar(scale).applyMatrix4(turn),
    );
  entry.scale = scale;
  const spread = placed.reduce((m, v) => Math.max(m, v.length()), 0);
  const components = entry.data.parts.map((p, i) => {
    const node = new T.Group(),
      home = placed[i],
      delta = home.clone().multiplyScalar(spread > 0.4 ? 1.25 : 0);
    // Parts that share a centre (a pin in a bush) separate along the vertical axis instead.
    if (entry.data.parts.length > 1 && delta.length() < 0.12)
      delta.y += (i % 2 ? -1 : 1) * (0.5 + 0.25 * Math.floor(i / 2) * (i < 12));
    if (entry.data.parts.length === 1) delta.set(0, 0, 0);
    node.position.copy(home);
    node.userData.name = p.name;
    parent.add(node);
    const place = new T.Matrix4()
      .makeTranslation(-home.x, -home.y, -home.z)
      .multiply(turn)
      .multiply(new T.Matrix4().makeScale(scale, scale, scale))
      .multiply(new T.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z));
    for (const m of p.meshes) node.add(new T.Mesh(m.geometry.clone().applyMatrix4(place), m.material));
    return { name: p.name, node, home: home.clone(), delta, part: p };
  });
  return { components, motions: [] };
}
