import * as T from 'three';
import { gsap } from 'gsap';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { $, all, pi, tau, V, clamp, lerp, rand, pad } from './util.js';
import { pref, save, freshDefaults, themes, settingsGroups } from './prefs.js';
import { group, mesh, line, arc, basic, ice, palette, hazeTexture, halo } from './kit.js';
import { buildModel } from './models.js';
import { buildImported } from './importer.js';
import { createWorkbench } from './workbench.js';
import { classify, span, gestures, actions } from './gestures.js';
import { icons, svg, icon, sketches, handsSVG } from './icons.js';
import { initAudio, mix, tone, suspendAudio, resumeAudio, closeAudio } from './audio.js';
// Under Vite every asset is served locally; opened from a plain static server the page falls back to the CDN.
const assets = import.meta.env ? new URL('assets/', document.baseURI).href : null;
const names = [
    'Turbine Engine',
    'Quantum Core',
    'Orbital System',
    'DNA Helix',
    'Neural Sphere',
    'Cyber Heart',
  ],
  modes = ['Explore', 'Analysis', 'Hologram', 'Particles', 'Wireframe'];
let id = pref.object,
  mode = 0,
  time = 0,
  started = false,
  busy = false,
  locked = false,
  gesture = -1,
  handCount = 0,
  lastInput = -10,
  adaptive = 1,
  ceiling = 1,
  ready = false,
  exploded = false;
const stage = (msg, n) => {
  $('#log').textContent = '> ' + msg;
  $('#progress').style.width = n + '%';
};
gsap.from('#boot svg>*', {
  opacity: 0,
  scale: 0.4,
  rotation: -60,
  transformOrigin: '50% 50%',
  stagger: 0.08,
  duration: 0.6,
});
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(35, 1, 0.1, 80),
  canvas = $('#scene');
const context = canvas.getContext('webgl2', { powerPreference: 'high-performance' });
const renderer = context ? new T.WebGLRenderer({ canvas, context }) : null,
  software = renderer ? null : canvas.getContext('2d');
camera.position.set(0, 1.5, 10);
camera.lookAt(0, -0.32, 0);
scene.background = new T.Color(0x03080e);
scene.fog = new T.FogExp2(0x03101b, 0.027);
let composer, bloom, environment;
if (renderer) {
  renderer.setPixelRatio(1);
  renderer.localClippingEnabled = true;
  // Compress bright metal highlights instead of clipping them to white; colours below 0.8 are untouched.
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.setSize(innerWidth, innerHeight, false);
  composer = new EffectComposer(
    renderer,
    new T.WebGLRenderTarget(innerWidth, innerHeight, { type: T.HalfFloatType, stencilBuffer: true }),
  );
  bloom = new UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), pref.bloom, 0.4, 1);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment();
  environment = pmrem.fromScene(room, 0.025);
  scene.environment = environment.texture;
  scene.environmentIntensity = 1;
  room.dispose();
  pmrem.dispose();
} else {
  if (!software) throw Error('No canvas renderer');
  $('.status').textContent = 'Reduced graphics · WebGL 2 unavailable';
}
const light = (c, s, x, y, z) => {
  const l = new T.DirectionalLight(c, s);
  l.position.set(x, y, z);
  scene.add(l);
};
light(0xe6f5ff, 3, -4, 7, 3);
light(0x3dafff, 3.7, 1, 2, -4);
light(0x4bdcff, 1.3, -3, -3, 1);
light(0xbfd2ff, 1, 5, 1, 4);
stage('Loading spatial environment', 28);
const atmosphere = group(scene);
halo(atmosphere, 22, 14, 0, 0.6, -5, 0x005ca3, 0.31);
halo(atmosphere, 13, 6, 0, -1, -3, 0x00acff, 0.15);
halo(atmosphere, 6, 1.35, 0, -1.95, 0, 0x00cfff, 0.33);
const floor = group(scene, 0, -2.02),
  grid = new T.GridHelper(70, 105, 0x147899, 0x135478);
grid.material.transparent = true;
grid.material.opacity = 0.28;
floor.add(grid);
const base = group(floor, 0, 0.025),
  ringGroup = group(base),
  wave = arc(base, 1, 0x12dfff);
[0.42, 0.61, 0.72, 1.03, 1.54, 1.95, 2.08, 2.15, 2.62, 2.68, 3.05, 3.48].forEach((r, i) =>
  arc(base, r, 0x00bfff, i % 3 === 0 ? 0.76 : 0.29),
);
for (let j = 0; j < 4; j++)
  for (let i = 0; i < 6; i++) {
    let r = [0.81, 1.94, 2.29, 2.72][j];
    let m = mesh(
      ringGroup,
      new T.RingGeometry(
        r,
        r + [0.03, 0.018, 0.045, 0.012][j],
        50,
        1,
        (i * tau) / 6 + j * 1.36,
        0.33 + (i % 3) * 0.26,
      ),
      basic(j === 2 ? 0x0078a3 : 0x00caff),
    );
    m.rotation.x = -pi / 2;
  }
let ticks = [];
for (let i = 0; i < 240; i++) {
  let a = (tau * i) / 240;
  for (let r of [2.42, 2.42 + (i % 10 === 0 ? 0.17 : i % 2 === 0 ? 0.08 : 0.04)])
    ticks.push(V(r * Math.cos(a), 0, r * Math.sin(a)));
}
line(ringGroup, ticks, 0x00d9ff, 0.74, true);
for (let i = 0; i < 12; i++) {
  let a = (i * pi) / 6;
  mesh(ringGroup, new T.SphereGeometry(0.021, 8, 6), ice.clone(), 2.69 * Math.cos(a), 0, 2.69 * Math.sin(a));
  line(
    base,
    [V(0.48 * Math.cos(a), 0, 0.48 * Math.sin(a)), V(3.05 * Math.cos(a), 0, 3.05 * Math.sin(a))],
    0x00aaff,
    0.23,
  );
}
const beam = mesh(
  atmosphere,
  new T.CylinderGeometry(1.75, 0.54, 2.65, 72, 1, true),
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;void main(){float a=pow(1.-v.y,3.)*(.075+.06*pow(abs(sin(v.x*370.)),20.));gl_FragColor=vec4(0.,.52,1.,a);}`,
  }),
  0,
  -0.68,
);
const dustGeo = new T.BufferGeometry().setFromPoints(
  Array.from({ length: 1450 }, () => V(rand(-11, 11), rand(-4, 7), rand(-10, 4))),
);
let dust = new T.Points(
  dustGeo,
  new T.PointsMaterial({
    size: 0.024,
    color: 0x41caff,
    transparent: true,
    opacity: 0.59,
    blending: T.AdditiveBlending,
    map: hazeTexture,
    depthWrite: false,
  }),
);
atmosphere.add(dust);
const root = group(scene),
  model = group(root),
  live = {
    get mode() {
      return mode;
    },
    get handCount() {
      return handCount;
    },
  };
let components = [],
  motions = [],
  solids = [],
  clouds = [],
  outlines = [],
  guides = [],
  framing = 1;
const uTime = { value: 0 },
  uScatter = { value: 0 },
  uScan = { value: pref.scan },
  uHand = { value: new T.Vector2(-5, -5) },
  uSize = { value: 1 };
const holo = new T.ShaderMaterial({
  uniforms: { t: uTime, scan: uScan },
  clipping: true,
  transparent: true,
  side: T.DoubleSide,
  depthWrite: true,
  blending: T.AdditiveBlending,
  vertexShader: `uniform float t;varying vec3 n,v;\n#include <clipping_planes_pars_vertex>\nvoid main(){vec4 p=modelViewMatrix*vec4(position,1.);p.x+=sin(t*5.+p.y*24.)*.002+step(.997,sin(p.y*7.+t*3.))*.013;n=normalize(normalMatrix*normal);v=p.xyz;gl_Position=projectionMatrix*p;vec4 mvPosition=p;\n#include <clipping_planes_vertex>\n}`,
  fragmentShader: `uniform float t,scan;varying vec3 n,v;\n#include <clipping_planes_pars_fragment>\nvoid main(){\n#include <clipping_planes_fragment>\nfloat rim=pow(1.-abs(dot(normalize(n),normalize(v))),2.);float sweep=pow(max(0.,cos(v.y*1.9-t*1.8)),34.);float bands=sin(gl_FragCoord.y*2.+t*3.)*.11*scan;float power=(.075+rim*.69+sweep*.28+bands+.025*sin(t*4.))*clamp(1.55+v.z*.075,.18,1.);gl_FragColor=vec4(.012,.69,1.,max(.015,power));}`,
});
const edgeMat = new T.LineBasicMaterial({ color: 0x36dfff, transparent: true, opacity: 0.73 }),
  highlight = basic(0x29dfff),
  ghost = new T.MeshBasicMaterial({ color: 0x00688c, opacity: 0.11, transparent: true }),
  particleMat = new T.ShaderMaterial({
    uniforms: { t: uTime, spread: uScatter, hand: uHand, sz: uSize },
    clipping: true,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `uniform float t,spread,sz;uniform vec2 hand;attribute float seed;varying float power;\n#include <clipping_planes_pars_vertex>\nvoid main(){vec3 p=position+vec3(sin(seed*99.),cos(seed*45.),sin(seed*147.))*(.008*sin(t*2.+seed*40.)+spread*seed*1.1);vec4 q=projectionMatrix*modelViewMatrix*vec4(p,1.);vec2 d=q.xy/q.w-hand;q.xy+=d*.65*exp(-dot(d,d)*45.);gl_Position=q;gl_PointSize=sz*(1.2+seed*2.45);power=.24+.69*seed;vec4 mvPosition=modelViewMatrix*vec4(p,1.);\n#include <clipping_planes_vertex>\n}`,
    fragmentShader: `varying float power;\n#include <clipping_planes_pars_fragment>\nvoid main(){\n#include <clipping_planes_fragment>\nfloat r=length(gl_PointCoord-.5);gl_FragColor=vec4(.08,.75,1.,power*(1.-smoothstep(.06,.5,r)));}`,
  });
let geoCount = 0,
  labels = [],
  sampleTotal = 0;
function sample() {
  clouds.forEach((m) => {
    m.removeFromParent();
    m.geometry.dispose();
  });
  clouds = [];
  sampleTotal = Math.min(pref.density, Math.round(48000 * adaptive));
  let v = V();
  for (let m of solids) {
    let n = Math.max(4, Math.round((sampleTotal * m.userData.area) / solids.area)),
      pos = new Float32Array(n * 3),
      seeds = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      m.userData.sampler.sample(v);
      v.toArray(pos, i * 3);
      seeds[i] = Math.random();
    }
    let geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('seed', new T.BufferAttribute(seeds, 1));
    let points = new T.Points(geo, particleMat);
    m.add(points);
    clouds.push(points);
  }
}
// Index of the slot used by files opened from the Project panel; `project` is the one on stage.
const IMPORTED = names.length;
let project = null;
const title = () => (id === IMPORTED ? project.data.title : names[id]);
function loadObject(k) {
  clearHover();
  workbench.clear();
  model.traverse((m) => {
    if (m.geometry) m.geometry.dispose();
    if (
      m.material &&
      !palette.has(m.material) &&
      ![particleMat, holo, edgeMat, highlight, ghost].includes(m.material)
    )
      m.material.dispose();
    if (m.userData.original && !palette.has(m.userData.original)) m.userData.original.dispose();
  });
  model.clear();
  components = [];
  motions = [];
  solids = [];
  clouds = [];
  outlines = [];
  guides = [];
  labels = [];
  geoCount = 0;
  id = k;
  edgeQueue = null;
  exploded = false;
  ({ components, motions } = id === IMPORTED ? buildImported(project, model) : buildModel(id, model, live));
  solids.area = 0;
  components.forEach((c) => {
    c.node.traverse((m) => {
      if (m.userData.label) labels.push(m);
      if (!m.isMesh) return;
      m.userData.component = c;
      m.userData.original = m.material;
      solids.push(m);
      geoCount += m.geometry.attributes.position.count;
      let sampler = new MeshSurfaceSampler(m).build(),
        a = sampler.distribution.at(-1);
      m.userData.sampler = sampler;
      m.userData.area = a;
      solids.area += a;
    });
    c.vertices = 0;
    c.node.traverse((m) => {
      if (m.isMesh) c.vertices += m.geometry.attributes.position.count;
    });
    if (c.delta.lengthSq() > 0) {
      const guide = line(model, [c.home, c.home.clone().add(c.delta)], 0x00dfff, 0.65);
      guide.userData.component = c;
      guides.push(guide);
    }
  });
  // Build edge buffers once, not during the render loop.
  sample();
  applyMode();
  updateUI();
  if (!$('#partsPanel').hidden) partsList();
  workbench.list();
}
// Extracting outlines takes over half a second for the turbine, so it is spread over frames.
let edgeQueue = null;
function buildEdges() {
  edgeQueue ||= [...solids];
}
const outlinesShown = () => !busy && (mode === 0 ? view.e > 0.07 : mode !== 3);
function stepEdges() {
  const until = performance.now() + 6;
  while (edgeQueue?.length && performance.now() < until) {
    const m = edgeQueue.pop();
    // Outlining a huge mesh would freeze the page for seconds.
    if (m.geometry.index?.count > 900000) continue;
    const edges = new T.LineSegments(new T.EdgesGeometry(m.geometry, 24), edgeMat);
    edges.visible = outlinesShown();
    m.add(edges);
    outlines.push(edges);
  }
}
function applyMode(particles = false) {
  let dots = particles || mode === 3;
  if (!dots && mode !== 0) buildEdges();
  solids.forEach((m) => {
    m.material = mode === 2 ? holo : mode === 4 ? ghost : m.userData.original;
    m.visible = true;
    m.layers.set(dots ? 1 : 0);
  });
  outlines.forEach((m) => (m.visible = !dots && (mode === 4 || mode === 1 || mode === 2)));
  edgeMat.opacity = mode === 1 ? 0.36 : mode === 2 ? 0.23 : 0.81;
  clouds.forEach((m) => (m.visible = dots));
  model.traverse((o) => {
    if (o.isSprite || (o.isLine && !o.isLineSegments && !guides.includes(o))) o.visible = !dots;
  });
  clearHover();
}
all('[data-icon]').forEach((e) => e.insertAdjacentHTML('afterbegin', icon(e.dataset.icon)));
all('.heading').forEach((e) => {
  e.innerHTML += icon('down');
  e.setAttribute('aria-expanded', 'true');
  e.onclick = () => e.setAttribute('aria-expanded', String(!e.parentNode.classList.toggle('fold')));
});
$('#library').innerHTML = names
  .map(
    (n, i) =>
      `<button class="item"><small>${pad(i + 1)}</small><svg viewBox="0 0 44 44">${sketches[i]}</svg>${n}</button>`,
  )
  .join('');
$('#gestures').innerHTML = gestures
  .map(
    (s, i) =>
      `<div class="gesture">${i === 2 || i === 3 ? `<svg viewBox="0 0 38 26"><path transform="translate(0 3) scale(.8)" d="${handsSVG[i]}"/><path transform="translate(38 3) scale(-.8 .8)" d="${handsSVG[i]}"/></svg>` : svg(handsSVG[i])}${s}<small>${actions[i]}</small></div>`,
  )
  .join('');
$('#values').innerHTML =
  ['X', 'Y', 'Z', 'Scale', 'Expansion']
    .map(
      (n, i) =>
        `<div class="row"><div>${i < 3 ? `<b class="xyz">${n}</b>Rotation ${n}` : n}</div><span></span></div>`,
    )
    .join('') + '<div class="meter"><div></div></div>';
$('#clock').append(document.createElement('time'));
$('nav').innerHTML = ['cube', 'analysis', 'holo', 'particles']
  .map((n, i) => `<button>${icon(n)}${modes[i]}</button>`)
  .join('');
const dock = [
    ['spin', 'Auto rotate · A'],
    ['reset', 'Reset view · R'],
    ['explode', 'Exploded view · E'],
    ['wire', 'Wireframe · W'],
    ['particles', 'Particles · P'],
    ['sound', 'Sound · M'],
    ['camera', 'Camera · C'],
    ['full', 'Fullscreen · F'],
    ['settings', 'Settings'],
    ['shot', 'Save image · S'],
    ['folder', 'Project · O'],
  ],
  dockOrder = [0, 1, 2, 3, 4, 10, 5, 6, 9, 7, 8];
$('#dock').innerHTML = dockOrder
  .map((i) => {
    const [n, s] = dock[i];
    return `${[2, 10, 5, 9].includes(i) ? '<i></i>' : ''}<button aria-label="${s}" data-tip="${s}" id="btn${i}">${icon(n)}</button>`;
  })
  .join('');
const items = all('.item'),
  tabs = all('nav button'),
  buttons = dock.map((_, i) => $('#btn' + i)),
  rows = all('#values span'),
  gestureRows = all('.gesture');
const press = (e, on) => {
  e.classList.toggle('on', on);
  e.setAttribute('aria-pressed', String(on));
};
function updateUI() {
  items.forEach((e, i) => press(e, i === id));
  tabs.forEach((e, i) => press(e, mode === i));
  canvas.setAttribute('aria-label', '3D view of ' + title());
  $('#name').textContent = $('#selected').textContent = title();
  $('#idLabel').textContent = id === IMPORTED ? 'Project' : 'Object  /  ' + pad(id + 1);
  const shown = components.filter((c) => c.node.visible).length;
  $('#parts').textContent = (shown < components.length ? pad(shown) + ' / ' : '') + pad(components.length);
  $('#verts').textContent = geoCount.toLocaleString('en-US');
  $('#renderMode').textContent = mode === 0 ? 'Solid' : modes[mode];
  buttons[5].innerHTML = icon(pref.mute ? 'mute' : 'sound');
  [
    pref.auto,
    false,
    exploded,
    mode === 4,
    mode === 3,
    !pref.mute,
    !!stream,
    !!document.fullscreenElement,
    !$('#settings').hidden,
    false,
    !$('#project').hidden,
  ].forEach((a, i) => (i === 1 ? 0 : press(buttons[i], a)));
}
let messageEnd;
function notify(s, ms = 1550) {
  $('#message').textContent = s;
  $('#message').hidden = false;
  clearTimeout(messageEnd);
  messageEnd = setTimeout(() => ($('#message').hidden = true), ms);
}
document.addEventListener('pointerover', (e) => {
  if (e.target.closest('button') && !e.target.closest('button').contains(e.relatedTarget))
    tone(1170, 920, 0.033);
});
let densityTimer;
function resample() {
  clearTimeout(densityTimer);
  densityTimer = setTimeout(() => {
    if (busy) return resample();
    sample();
    applyMode();
  }, 140);
}
function preferences() {
  const options = $('#options');
  options.innerHTML = '';
  for (const [name, list] of Object.entries(settingsGroups)) {
    let title = document.createElement('h4');
    title.textContent = name;
    options.append(title);
    for (let [key, [label, min, max, step]] of Object.entries(list)) {
      let row = document.createElement('label');
      row.textContent = label;
      let select = Array.isArray(min),
        check = min === undefined,
        input = document.createElement(select ? 'select' : 'input');
      input.id = 'opt' + key;
      if (select) min.forEach((x) => input.add(new Option(x || 'Default', x)));
      else if (check) input.type = 'checkbox';
      else Object.assign(input, { type: 'range', min, max, step });
      if (check) input.checked = key === 'camera' ? !!(stream || pending) : pref[key];
      else input.value = pref[key];
      if (key !== 'camera') input.title = String(pref[key]);
      input.oninput = () => {
        if (key !== 'camera') {
          pref[key] = check ? input.checked : select ? input.value : +input.value;
          input.title = String(pref[key]);
        }
        if (key === 'camera') {
          cameraToggle(input.checked);
          return;
        }
        if (key === 'device' && (stream || pending)) {
          stopCamera();
          cameraToggle(true);
        }
        if (key === 'density') resample();
        if (key === 'quality' || key === 'aa') {
          adaptive = ceiling = 1;
          resize();
        }
        if (key === 'auto') lastInput = -10;
        configure();
        save();
      };
      row.append(input);
      options.append(row);
    }
  }
  devices();
}
async function devices() {
  try {
    let el = $('#optdevice'),
      found = await navigator.mediaDevices.enumerateDevices();
    el.length = 1;
    for (let d of found)
      if (d.kind === 'videoinput' && d.deviceId)
        el.add(new Option(d.label || 'Camera ' + el.length, d.deviceId));
    el.value = pref.device;
    if (el.selectedIndex < 0) el.value = '';
  } catch {}
}
function configure() {
  mix();
  grid.visible = pref.grid;
  atmosphere.visible = pref.atmosphere;
  uScan.value = pref.scan;
  if (bloom) {
    bloom.strength = pref.bloom;
    bloom.enabled = pref.bloom > 0 && adaptive > 0.56;
    const samples = !pref.aa || adaptive < 0.8 ? 0 : ['Low', 'Medium'].includes(pref.quality) ? 2 : 4;
    for (const t of [composer.renderTarget1, composer.renderTarget2])
      if (t.samples !== samples) {
        t.samples = samples;
        t.dispose();
      }
  }
  let [c, h] = themes[pref.theme];
  document.body.style.setProperty('--c', c);
  canvas.style.filter = h ? `hue-rotate(${h}deg)` : 'none';
  $('video').style.transform = pref.mirror ? 'scaleX(-1)' : 'none';
  $('video').hidden = !stream || !pref.preview;
  $('#mini').hidden = !pref.preview;
  updateUI();
}
// Settings, components and help share one slot: opening a panel closes the others and closing returns focus.
const panels = {
  settings: preferences,
  partsPanel: partsList,
  help: () => {},
  project: () => workbench.list(),
};
let opener = null;
function togglePanel(name, force) {
  const el = $('#' + name),
    open = force === undefined ? el.hidden : force;
  if (open === !el.hidden) return;
  if (open) {
    const previous = document.activeElement;
    for (const other of Object.keys(panels)) $('#' + other).hidden = true;
    if (!previous?.closest('.panel')) opener = previous;
    panels[name]();
    drawer(null);
    el.hidden = false;
    el.querySelector('.close').focus({ preventScroll: true });
  } else {
    const inside = el.contains(document.activeElement);
    el.hidden = true;
    isolateHover(null);
    if (inside) (opener?.offsetParent ? opener : $('#showLeft')).focus({ preventScroll: true });
  }
  updateUI();
}
// Side drawers only exist on small screens; at most one is open.
function drawer(open) {
  for (const side of ['Left', 'Right']) {
    const el = $('#' + side.toLowerCase());
    el.classList.toggle('show', el === open);
    $('#show' + side).setAttribute('aria-expanded', String(el === open));
  }
}
// The camera error is modal: the page behind it is inert until it is answered.
let noticeOpener = null;
function notice(open) {
  if (open === !$('#notice').hidden) return;
  if (open) noticeOpener = document.activeElement;
  $('#notice').hidden = !open;
  $('#hud').inert = open;
  for (const name of Object.keys(panels)) $('#' + name).inert = open;
  if (open) $('#retry').focus();
  else (noticeOpener?.offsetParent ? noticeOpener : buttons[6]).focus({ preventScroll: true });
}
const closePanels = () => Object.keys(panels).forEach((n) => togglePanel(n, false)),
  toggleSettings = (force) => togglePanel('settings', force);
all('.panel .close').forEach((b) => (b.onclick = () => togglePanel(b.closest('.panel').id, false)));
function isolateHover(c) {
  clearHover();
  // A part shown on its own keeps its real material.
  if (!c || busy || components.every((o) => o === c || !o.node.visible)) return;
  hoverPart = c;
  c.node.traverse((m) => {
    if (m.userData.original) m.material = highlight;
  });
}
function visibility(fn) {
  components.forEach((c) => (c.node.visible = fn(c)));
  clearHover();
  partsList();
  updateUI();
  workbench.refresh();
}
function partsList() {
  const list = $('#partsRows'),
    focused = list.contains(document.activeElement)
      ? [...list.querySelectorAll('button')].indexOf(document.activeElement)
      : -1;
  list.innerHTML = '';
  const visible = components.filter((c) => c.node.visible);
  components.forEach((c) => {
    const row = document.createElement('div'),
      solo = document.createElement('button'),
      eye = document.createElement('button'),
      name = document.createElement('span'),
      count = document.createElement('small'),
      alone = visible.length === 1 && visible[0] === c;
    row.className = 'part';
    row.classList.toggle('off', !c.node.visible);
    name.textContent = c.name;
    count.textContent = c.vertices.toLocaleString('en-US') + ' vtx';
    solo.append(name, count);
    solo.title = alone ? 'Show all components' : 'Isolate ' + c.name;
    press(solo, alone);
    solo.onclick = () => {
      visibility((o) => alone || o === c);
      tone();
    };
    eye.innerHTML = icon('eye');
    eye.setAttribute('aria-label', 'Show ' + c.name);
    press(eye, c.node.visible);
    eye.onclick = () => {
      visibility((o) => (o === c ? !c.node.visible : o.node.visible));
      tone();
    };
    row.onpointerenter = () => isolateHover(c);
    row.onpointerleave = () => isolateHover(null);
    row.append(solo, eye);
    list.append(row);
  });
  if (focused >= 0) list.querySelectorAll('button')[focused]?.focus();
}
$('#showAll').onclick = () => {
  visibility(() => true);
  tone();
};
$('#partsOpen').onclick = () => togglePanel('partsPanel');
$('#helpOpen').onclick = () => togglePanel('help');
$('#restore').onclick = () => {
  stopCamera();
  Object.assign(pref, freshDefaults(), { object: pref.object });
  save();
  preferences();
  adaptive = ceiling = 1;
  resize();
  resample();
  configure();
};
const home = () => ({
  x: [0.09, 0.26, 0.34, 0, 0.17, 0.04, 0.42][id],
  y: [-0.86, 0.1, -0.16, 0.33, 0.1, -0.29, -0.62][id],
  z: [-0.12, 0.1, -0.15, -0.32, 0, 0.06, 0][id],
  s: 1,
  e: 0,
  px: 0,
  py: 0,
});
let view = home(),
  target = { ...view },
  velocity = { x: 0, y: 0 },
  transition = { scale: 1, scan: 0 },
  previousMode = 0;
function enter() {
  if (started) return;
  started = true;
  initAudio(() => notify('Audio unavailable'));
  $('.launch').hidden = true;
  $('.hint').hidden = false;
  if (!pref.reduced)
    gsap.fromTo(transition, { scale: 0.86 }, { scale: 1, duration: 0.7, ease: 'power3.out' });
}
function manual() {
  lastInput = performance.now() / 1000;
  velocity.x = velocity.y = 0;
}
function reset() {
  if (busy || locked) return;
  manual();
  setMode(0);
  exploded = false;
  if (components.some((c) => !c.node.visible)) visibility(() => true);
  // Drop whole turns so the view takes the short way home.
  for (const k of ['x', 'y']) {
    const turns = Math.round((target[k] - home()[k]) / tau) * tau;
    target[k] -= turns;
    view[k] -= turns;
  }
  gsap.to(target, { ...home(), duration: pref.reduced ? 0 : 0.65, ease: 'power3.inOut', overwrite: true });
  updateUI();
  tone(450, 1330, 0.35);
  notify('View restored');
}
function setMode(k) {
  if (busy || mode === k) return;
  previousMode = mode;
  mode = k;
  applyMode();
  updateUI();
  tone();
  if (k === 3)
    gsap.fromTo(uScatter, { value: 1 }, { value: 0, duration: pref.reduced ? 0 : 0.85, overwrite: true });
  if (!pref.reduced) gsap.fromTo(transition, { scan: 1 }, { scan: 0, duration: 0.65, overwrite: 'auto' });
}
function switchObject(k, entry = null) {
  if (busy || (id === k && entry === project)) return;
  manual();
  busy = true;
  tone(160, 2400, 0.8, true);
  gsap.killTweensOf(uScatter);
  applyMode(true);
  let dur = pref.reduced ? 0.01 : 0.54;
  gsap
    .timeline({
      onComplete() {
        busy = false;
        applyMode();
      },
    })
    .to(uScatter, { value: 1, duration: dur * 0.48 })
    .to(transition, { scale: 0.018, duration: dur * 0.52, ease: 'power3.in' })
    .call(() => {
      project = entry;
      loadObject(k);
      if (k < IMPORTED) pref.object = k;
      save();
      view = home();
      target = { ...view };
      applyMode(true);
      transition.scan = 1;
    })
    .to(transition, { scale: 1, scan: 0, duration: dur * 1.34, ease: 'power3.out' })
    .to(uScatter, { value: 0, duration: dur * 1.3 }, '<');
}
function explode() {
  if (locked) return;
  manual();
  if (renderer && mode === 0) buildEdges();
  exploded = !exploded;
  let end = exploded ? 1 : 0;
  gsap.killTweensOf(target, 'e');
  gsap.to(target, { e: end, duration: pref.reduced ? 0 : 0.8, ease: 'power2.inOut' });
  updateUI();
  tone(end ? 230 : 1600, end ? 1600 : 230, 0.76, true);
}
function present() {
  let hide = $('#hud').classList.toggle('hide');
  closePanels();
  $('#exit').hidden = !hide;
  if (tabbing) $(hide ? '#exit' : '#present').focus();
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notify('Fullscreen unavailable');
  }
}
const commands = [
  () => {
    pref.auto = !pref.auto;
    lastInput = -10;
  },
  reset,
  explode,
  () => setMode(mode === 4 ? previousMode : 4),
  () => setMode(mode === 3 ? 0 : 3),
  () => {
    pref.mute = !pref.mute;
    mix();
  },
  () => cameraToggle(!stream && !pending),
  fullscreen,
  () => toggleSettings(),
  () => (capture = true),
  () => togglePanel('project'),
];
// The WebGL buffer is only readable in the frame that drew it, so frame() calls this right after rendering.
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
let capture = false;
function saveImage() {
  capture = false;
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const c = out.getContext('2d');
  c.filter = canvas.style.filter || 'none';
  c.drawImage(canvas, 0, 0);
  c.filter = 'none';
  c.scale(out.width / innerWidth, out.height / innerHeight);
  workbench.draw(c, innerWidth, innerHeight, themes[pref.theme][0]);
  out.toBlob((blob) => {
    if (!blob) {
      notify('Image export failed');
      return;
    }
    download(
      blob,
      'aether-' +
        title()
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, '-') +
        '-' +
        new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') +
        '.png',
    );
    notify('Image saved');
  }, 'image/png');
}
function command(i) {
  if (!ready || (busy && i >= 1 && i <= 4)) return;
  enter();
  commands[i]();
  if (!$('#settings').hidden) $('#optauto').checked = pref.auto;
  save();
  updateUI();
  tone();
}
buttons.forEach((b, i) => (b.onclick = () => command(i)));
items.forEach(
  (b, i) =>
    (b.onclick = () => {
      enter();
      switchObject(i);
      drawer(null);
    }),
);
tabs.forEach(
  (b, i) =>
    (b.onclick = () => {
      enter();
      setMode(i);
    }),
);
$('#present').onclick = $('#exit').onclick = present;
$('#mouse').onclick = enter;
$('#start').onclick = () => {
  enter();
  cameraToggle(true);
};
$('#enable').onclick = () => command(6);
$('#retry').onclick = () => cameraToggle(true);
$('#continue').onclick = () => {
  notice(false);
  stopCamera();
};
for (let side of ['Left', 'Right'])
  $('#show' + side).onclick = () => {
    const el = $('#' + side.toLowerCase());
    drawer(el.classList.contains('show') ? null : el);
  };
drawer(null);
addEventListener('fullscreenchange', updateUI);
// Space activates a button reached with Tab, but toggles presentation after a mouse click left focus behind.
let tabbing = false;
addEventListener('pointerdown', () => (tabbing = false), true);
const nudge = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
addEventListener('keydown', (e) => {
  if (e.key === 'Tab') tabbing = true;
  if (!ready || e.ctrlKey || e.metaKey || e.altKey) return;
  // Fall back to the physical key so shortcuts work on Cyrillic, Greek, Arabic and other layouts.
  let k = e.key.toLowerCase();
  if (k.length === 1 && k > '~')
    k = e.code === 'Slash' ? '/' : e.code.replace(/^(Key|Digit)/, '').toLowerCase();
  if (k === 'escape') {
    if (e.repeat) return;
    if (!$('#notice').hidden) return notice(false);
    if (workbench.escape()) return;
    if (Object.keys(panels).some((n) => !$('#' + n).hidden)) closePanels();
    else if (!$('#exit').hidden) present();

    drawer(null);
    return;
  }
  if (e.target.matches('input,select,textarea') || !$('#notice').hidden) return;
  if (nudge[k] || (k.length === 1 && '+=-_'.includes(k))) {
    if (e.target.closest('.panel') || busy || locked) return;
    e.preventDefault();
    enter();
    manual();
    if (!nudge[k]) {
      zoom(target.s * (k === '-' || k === '_' ? 0.9 : 1 / 0.9) ** pref.zoom);
      return;
    }
    const [x, y] = nudge[k];
    if (e.shiftKey) move(x * 0.02, y * 0.02);
    else {
      take('x,y');
      target.y += x * 0.12 * pref.speed;
      target.x += y * 0.12 * pref.speed;
    }
    return;
  }
  if (e.repeat) return;
  if (k === ' ') {
    if (e.target instanceof HTMLButtonElement && (tabbing || e.target.closest('.panel'))) return;
    e.preventDefault();
    if (e.target instanceof HTMLButtonElement) e.target.blur();
    present();
    return;
  }
  if (k === '?' || k === '/') {
    e.preventDefault();
    togglePanel('help');
    return;
  }
  if (k === 'l') {
    togglePanel('partsPanel');
    return;
  }
  if (/^[1-6]$/.test(k)) {
    enter();
    switchObject(+k - 1);
    return;
  }
  if (k === 'h') {
    enter();
    setMode(mode === 2 ? 0 : 2);
    return;
  }
  let i = 'arewpmcf'.indexOf(k);
  if (k === 's') i = 9;
  if (k === 'o') i = 10;
  if (k === 'n') workbench.toggleNote();
  if (k === 'd') workbench.toggleMeasure();
  if (k === 'x') workbench.toggleSection();
  if (i >= 0) command(i);
});
const ray = new T.Raycaster(),
  cursor = new T.Vector2();
let inspected = null,
  hoverPart = null;
const restoreMaterial = (m) => (m.material = mode === 2 ? holo : mode === 4 ? ghost : m.userData.original);
function clearHover() {
  if (hoverPart) {
    hoverPart.node.traverse((m) => {
      if (m.userData.original) restoreMaterial(m);
    });
    hoverPart = null;
  }
  if (inspected) {
    restoreMaterial(inspected);
    inspected = null;
  }
  $('#inspect').hidden = true;
}
function inspect(x, y) {
  clearHover();
  if (busy || hoverPart) return;
  cursor.set((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight);
  ray.layers.enableAll();
  ray.setFromCamera(cursor, camera);
  let hit = ray.intersectObjects(
    solids.filter((m) => m.userData.component.node.visible),
    false,
  )[0];
  if (!hit) return;
  inspected = hit.object;
  inspected.material = highlight;
  const tip = $('#inspect');
  tip.textContent =
    inspected.userData.component.name +
    ' // ' +
    inspected.geometry.attributes.position.count.toLocaleString() +
    ' VTX';
  tip.hidden = false;
  tip.style.left = clamp(x + 14, 5, innerWidth - tip.offsetWidth - 8) + 'px';
  tip.style.top = Math.max(5, y - 38) + 'px';
}
const pointers = new Map();
let lastPointer = 0;
// Input takes over only the values it changes; the rest of a reset or explode still finishes.
const take = (props) => gsap.killTweensOf(target, props);
function rotate(dx, dy, dt) {
  take('x,y');
  let a = pref.speed * 5;
  target.y += dx * a;
  target.x += dy * a;
  velocity.y = clamp((dx * a) / dt, -3, 3);
  velocity.x = clamp((dy * a) / dt, -3, 3);
}
function move(dx, dy) {
  take('px,py');
  target.px = clamp(target.px + dx * 6.38 * camera.aspect, -camera.aspect * 2.5, camera.aspect * 2.5);
  target.py = clamp(target.py - dy * 6.38, -1.95, 1.95);
}
function zoom(s) {
  take('s');
  target.s = clamp(s, 0.45, 3);
  notify('Zoom  //  ' + Math.round(100 * target.s) + '%', 650);
}
canvas.oncontextmenu = (e) => e.preventDefault();
let pressed = null,
  picking = 45;
canvas.onpointerdown = (e) => {
  pressed = pointers.size || e.button ? null : { x: e.clientX, y: e.clientY };
  enter();
  clearHover();
  drawer(null);
  if (locked || busy) return;
  manual();
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, e);
  lastPointer = e.timeStamp;
};
canvas.onpointermove = (e) => {
  let prev = pointers.get(e.pointerId);
  if (!prev) {
    if (
      (mode === 1 || id === 2 || workbench.measuring()) &&
      !gestureActive() &&
      e.timeStamp - lastPointer > picking
    ) {
      const began = performance.now();
      if (workbench.measuring()) workbench.move(e.clientX, e.clientY);
      else inspect(e.clientX, e.clientY);
      // Large imported meshes take longer to search: look less often so moving stays smooth.
      picking = Math.max(45, (performance.now() - began) * 6);
      lastPointer = e.timeStamp;
    }
    return;
  }
  if (busy || locked) {
    // Keep following the pointer so the model does not jump when control returns.
    pointers.set(e.pointerId, e);
    lastPointer = e.timeStamp;
    return;
  }
  manual();
  let dx = (e.clientX - prev.clientX) / innerWidth,
    dy = (e.clientY - prev.clientY) / innerHeight;
  if (pointers.size === 2) {
    let other = [...pointers.values()].find((p) => p.pointerId !== e.pointerId),
      dist = (p) => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY);
    zoom(target.s * (dist(e) / Math.max(1, dist(prev))) ** pref.zoom);
    move(dx / 2, dy / 2);
  } else if (e.buttons === 2) move(dx, dy);
  else rotate(dx, dy, Math.max(0.01, (e.timeStamp - lastPointer) / 1000));
  pointers.set(e.pointerId, e);
  lastPointer = e.timeStamp;
};
canvas.onpointerup = canvas.onpointercancel = (e) => {
  pointers.delete(e.pointerId);
  if (e.timeStamp - lastPointer > 100) velocity.x = velocity.y = 0;
  if (workbench.measuring()) {
    if (
      !busy &&
      e.type === 'pointerup' &&
      pressed &&
      Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 6
    )
      workbench.click(e.clientX, e.clientY);
  } else if (
    e.type === 'pointerup' &&
    pressed &&
    !busy &&
    Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 6 &&
    workbench.openPin(e.clientX, e.clientY)
  )
    return;
  else if ((id === 2 || mode === 1) && e.type === 'pointerup') inspect(e.clientX, e.clientY);
};
canvas.onpointerleave = (e) => e.pointerType !== 'touch' && clearHover();
canvas.onwheel = (e) => {
  e.preventDefault();
  if (locked || busy) return;
  enter();
  manual();
  zoom(
    target.s *
      Math.exp(
        -clamp(e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1), -400, 400) *
          pref.zoom *
          0.001,
      ),
  );
};
canvas.ondblclick = () => workbench.measuring() || reset();
const video = $('video'),
  mini = $('#mini').getContext('2d'),
  hud = $('#overlay').getContext('2d'),
  inputCanvas = document.createElement('canvas'),
  inputCtx = inputCanvas.getContext('2d');
inputCanvas.width = 640;
inputCanvas.height = 360;
// Follow the real sensor shape (4:3 webcams, rotated phones) so the skeleton stays on the hand.
function fitVideo() {
  if (!video.videoWidth) return;
  palmRatio = video.videoWidth / video.videoHeight;
  inputCanvas.height = Math.round(640 / palmRatio);
  mini.canvas.height = Math.round(384 / palmRatio);
}
video.addEventListener('resize', fitVideo);
let stream = null,
  detector = null,
  loadingVision = null,
  pending = false,
  session = 0,
  frameToken,
  history = [],
  detected = [],
  lastSeen = 0,
  lastDetect = 0,
  lastVideo = -1,
  candidate = -1,
  candidateAt = 0,
  activeAt = 0,
  baseline = null,
  latched = -1,
  absentAt = 0,
  releaseAt = 0,
  holdProgress = 0,
  trail = [],
  palmRatio = 16 / 9;
const gestureActive = () => gesture >= 0;
async function vision() {
  if (detector) return detector;
  if (loadingVision) return loadingVision;
  loadingVision = (async () => {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    const files = await FilesetResolver.forVisionTasks(
      assets
        ? assets + 'wasm'
        : 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm',
    );
    const modelAssetPath = assets
      ? assets + 'hand.task'
      : 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
    const create = (delegate) =>
      HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.6,
        minTrackingConfidence: 0.56,
        minHandPresenceConfidence: 0.57,
      });
    try {
      return await create('GPU');
    } catch (e) {
      console.warn('Vision GPU unavailable, using CPU', e);
      return await create('CPU');
    }
  })();
  try {
    return (detector = await loadingVision);
  } finally {
    loadingVision = null;
  }
}
function stopCamera() {
  session++;
  pending = false;
  if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frameToken);
  else cancelAnimationFrame(frameToken);
  stream?.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
  stream = null;
  latched = -1;
  history = [];
  lastVideo = -1;
  lost();
  $('#enable').hidden = false;
  $('#enable').innerHTML = icon('off') + 'Camera offline';
  $('#state').textContent = 'Mouse control';
  if ($('#optcamera')) $('#optcamera').checked = false;
  configure();
}
function visionError(e) {
  console.error('Vision module:', e);
  let text =
    {
      NotAllowedError: 'Camera access was not granted.',
      NotFoundError: 'No camera was detected.',
      NotReadableError: 'Camera is busy or unavailable.',
      OverconstrainedError: 'The selected camera is unavailable.',
    }[e.name] ||
    e.userMessage ||
    'Could not load the hand model or vision runtime. Check the asset installation.';
  stopCamera();
  $('#notice p').textContent = text + ' You can continue using mouse controls.';
  notice(true);
}
async function cameraToggle(on) {
  notice(false);
  if (!on) {
    stopCamera();
    return;
  }
  if (pending || stream) return;
  let token = ++session;
  pending = true;
  $('#enable').innerHTML = icon('camera') + 'Cancel initialization';
  $('#state').textContent = 'Requesting access';
  try {
    if (!navigator.mediaDevices?.getUserMedia)
      throw { userMessage: 'Camera access requires localhost or HTTPS.' };
    const request = (device) =>
      navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(device ? { deviceId: { exact: device } } : { facingMode: 'user' }),
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
    let result;
    try {
      result = await request(pref.device);
    } catch (e) {
      if (!pref.device || !['OverconstrainedError', 'NotFoundError'].includes(e.name) || token !== session)
        throw e;
      pref.device = '';
      save();
      notify('Saved camera missing · Using default');
      result = await request('');
    }
    if (token !== session) {
      result.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = result;
    stream.getVideoTracks()[0].onended = () => {
      if (token === session) visionError({ userMessage: 'The camera was disconnected.' });
    };
    video.srcObject = stream;
    $('#state').textContent = 'Loading vision';
    await Promise.all([video.play(), vision()]);
    if (token !== session) return;
    pending = false;
    configure();
    if (!$('#settings').hidden) {
      $('#optcamera').checked = true;
      devices();
    }
    $('#enable').hidden = true;
    $('#state').textContent = 'Searching for hands';
    $('#sensor').classList.remove('fold');
    notify('Vision online · Show an open palm');
    fitVideo();
    schedule(token);
  } catch (e) {
    if (token === session) visionError(e);
  }
}
function schedule(token) {
  const callback = (now) => {
    if (token !== session) return;
    if (
      !document.hidden &&
      video.readyState >= 2 &&
      video.currentTime !== lastVideo &&
      now - lastDetect > 1000 / (adaptive < 0.8 ? 15 : 27)
    ) {
      lastVideo = video.currentTime;
      let dt = clamp((now - lastDetect) / 1000, 0.012, 0.15);
      lastDetect = now;
      try {
        inputCtx.drawImage(video, 0, 0, 640, inputCanvas.height);
        const result = detector.detectForVideo(inputCanvas, performance.now());
        track(result, now, dt);
      } catch (e) {
        console.error(e);
        // A detector that failed mid-stream stays broken: drop it so Retry builds a new one.
        try {
          detector?.close();
        } catch {}
        detector = null;
        visionError({ userMessage: 'Hand tracking stopped unexpectedly.' });
        return;
      }
    }
    schedule(token);
  };
  frameToken = video.requestVideoFrameCallback
    ? video.requestVideoFrameCallback(callback)
    : requestAnimationFrame(callback);
}
function lost() {
  if (handCount) tone(410, 160, 0.2);
  if (gesture === 1) tone(530, 180, 0.15);
  handCount = 0;
  detected = [];
  trail = [];
  candidate = -1;
  gesture = -1;
  baseline = null;
  locked = false;
  holdProgress = 0;
  uHand.value.set(-5, -5);
  mini.clearRect(0, 0, 384, mini.canvas.height);
  $('#hands').textContent = '00 hands';
  if (stream) $('#state').textContent = 'Searching for hands';
  gestureRows.forEach((e) => e.classList.remove('on'));
  clearHover();
}
function track(result, now, dt) {
  let prev = history.slice();
  history = [];
  for (let [i, points] of result.landmarks.entries()) {
    let side = result.handedness?.[i]?.[0];
    if (side && side.score < 0.56) continue;
    let p = points.map((o) => ({ x: pref.mirror ? 1 - o.x : o.x, y: o.y, z: o.z }));
    let old = prev.sort((a, b) => span(a.p[0], p[0], palmRatio) - span(b.p[0], p[0], palmRatio))[0];
    if (old && span(old.p[0], p[0], palmRatio) < 0.24) {
      prev.shift();
      let alpha = 1 - Math.pow(pref.smooth, dt * 30);
      p.forEach((v, j) => {
        for (let k in v) v[k] = lerp(old.p[j][k], v[k], alpha);
      });
    } else old = null;
    history.push({
      ...classify(p, old?.pose === 1, { threshold: pref.pinch, ratio: palmRatio }),
      identity: old?.identity || Symbol(),
    });
  }
  if (!history.length) {
    absentAt ||= now;
    if (now - lastSeen > 155 && handCount) lost();
    return;
  }
  if (now - lastSeen > 230) {
    baseline = null;
    candidateAt = now;
    activeAt = now;
  }
  let a = history[0],
    b = history[1];
  // Only frames without a hand count as letting go; a stalled computer sends no frames at all.
  if (absentAt && now - absentAt > 600) latched = -1;
  absentAt = 0;
  lastSeen = now;
  detected = history;
  handCount = history.length;
  let g = b ? (a.pose === 0 && b.pose === 0 ? 2 : a.pose === 5 && b.pose === 5 ? 3 : -1) : a.pose;
  const pose = g;
  if (pointers.size || busy) g = -1;
  if (candidate !== g) {
    candidate = g;
    candidateAt = now;
  }
  if (g !== gesture && now - candidateAt >= (g === -1 ? 110 : 80)) {
    if (gesture === 1) tone(530, 180, 0.15);
    if (gesture === 6) clearHover();
    gesture = g;
    activeAt = now;
    locked = g === 5;
    baseline = null;
    holdProgress = 0;
    gestureRows.forEach((e, i) => e.classList.toggle('on', i === g));
    if (g >= 0) {
      manual();
      tone(g === 1 ? 240 : 590, g === 1 ? 790 : 1060, 0.13);
      notify(g === 5 ? 'Locked' : 'Gesture recognized · ' + gestures[g], 700);
    }
  }
  // A hold fires once until its own pose is really let go, whatever else the app is doing meanwhile.
  if (pose !== latched) {
    if (!releaseAt) releaseAt = now;
    if (now - releaseAt > 220) latched = -1;
  } else releaseAt = 0;
  let point = g === 1 ? a.grab : g === 6 ? a.p[8] : a.palm;
  uHand.value.set(point.x * 2 - 1, 1 - point.y * 2);
  trail.push(point);
  if (trail.length > 9) trail.shift();
  if (pref.preview) {
    mini.clearRect(0, 0, 384, mini.canvas.height);
    for (let hand of detected) drawHand(mini, hand.p, 384, mini.canvas.height, false);
  }
  if (g < 0 || g !== gesture || busy || pointers.size) return;
  lastInput = now / 1000;
  let gap = b ? Math.hypot(a.palm.x - b.palm.x, (a.palm.y - b.palm.y) / palmRatio) : 0;
  if (!baseline || (!b && a.identity !== baseline.identity)) {
    baseline = { ...point, gap: Math.max(0.035, gap), s: target.s, e: target.e, identity: a.identity };
    if (g === 3) {
      gsap.killTweensOf(target, 'e');
      tone(220, 1500, 0.62, true);
    }
  }
  let dx = point.x - baseline.x,
    dy = point.y - baseline.y;
  if (g === 0 || g === 1) {
    if (Math.hypot(dx, dy) > 0.003) {
      (g === 0 ? rotate : move)(dx * pref.sensitivity, dy * pref.sensitivity, dt);
      baseline.x = point.x;
      baseline.y = point.y;
    } else velocity.x = velocity.y = 0;
  }
  if (g === 2) zoom(baseline.s * (gap / baseline.gap) ** (pref.zoom * pref.sensitivity));
  if (g === 3) {
    target.e = clamp(baseline.e + (gap - baseline.gap) * 2.4 * pref.sensitivity, 0, 1);
    if (exploded !== target.e > 0.5) {
      exploded = !exploded;
      updateUI();
    }
    notify('Expansion // ' + Math.round(100 * target.e) + '%', 450);
  }
  if (g === 6) inspect(point.x * innerWidth, point.y * innerHeight);
  if (g === 4 || g === 7) {
    holdProgress = clamp((now - activeAt) / ((g === 4 ? 500 : 800) * pref.hold), 0, 1);
    gestureRows[g].style.setProperty('--hold', 100 * holdProgress + '%');
    if (holdProgress === 1 && latched !== g) {
      latched = g;
      releaseAt = 0;
      if (g === 4) commands[3]();
      else reset();
    }
  }
}
const bones = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [5, 9, 10, 11, 12],
  [9, 13, 14, 15, 16],
  [13, 17, 18, 19, 20],
  [17, 0],
];
function drawHand(c, p, w, h, big) {
  c.save();
  c.strokeStyle = c.fillStyle = themes[pref.theme][0];
  c.globalAlpha = big ? 0.64 : 1;
  c.lineWidth = big ? 1.25 : 2;
  c.beginPath();
  for (let bone of bones) bone.forEach((i, k) => c[k ? 'lineTo' : 'moveTo'](p[i].x * w, p[i].y * h));
  c.stroke();
  p.forEach(({ x, y }, i) => {
    c.beginPath();
    c.arc(x * w, y * h, i && i % 4 === 0 ? 5 + Math.sin(time * 6) : 2, 0, tau);
    c.fill();
    if (big && pref.debug) c.fillText(i, x * w + 6, y * h);
  });
  c.restore();
}
function drawOverlay() {
  let w = innerWidth,
    h = innerHeight,
    c = hud;
  c.clearRect(0, 0, w, h);
  c.font = '10px Plex,monospace';
  c.strokeStyle = c.fillStyle = themes[pref.theme][0];
  c.lineWidth = 1;
  if (!$('#hud').classList.contains('hide')) {
    // Reference reticles stay screen-aligned as the object rotates.
    if (w > 975 && h > 660) {
      const side = reticle;
      c.save();
      for (let x of [side, w - side]) {
        let dir = x < w / 2 ? 1 : -1;
        c.globalAlpha = 0.48;
        c.beginPath();
        for (let y of [h * 0.215, h * 0.756]) {
          c.moveTo(x - 5, y);
          c.lineTo(x + 5, y);
          c.moveTo(x, y - 5);
          c.lineTo(x, y + 5);
        }
        c.stroke();
        for (let j = -20; j <= 20; j++) {
          c.globalAlpha = j === 0 ? 0.92 : j % 5 ? 0.22 : 0.45;
          let y = h * (0.476 + j * 0.0081);
          c.fillRect(x, y, dir * (j === 0 ? 15 : j % 5 ? 4 : 9), 1);
        }
        c.globalAlpha = 0.65;
        c.textAlign = 'center';
        c.font = '9px Plex,monospace';
        c.fillText(x < w / 2 ? 'Y' : 'Z', x, h * 0.297);
      }
      c.restore();
    }
    if (view.e > 0.09 || mode === 1 || id === 3) {
      let occupied = [];
      function annotation(obj, name, i) {
        let p = obj.getWorldPosition(V()).project(camera);
        if (p.z > 1) return;
        let x = ((p.x + 1) * w) / 2,
          y = ((1 - p.y) * h) / 2,
          s = i % 2 ? 1 : -1,
          endX = x + 63 * s,
          endY = y - 43 - (i % 4) * 13;
        if (occupied.some((a) => Math.abs(a[0] - endX) < 130 && Math.abs(a[1] - endY) < 24)) return;
        occupied.push([endX, endY]);
        const text = name.toUpperCase(),
          width = c.measureText(text).width + 10,
          // Keep the whole label between the side panels.
          left = clamp(s === 1 ? endX + 20 : endX - 20 - width, labelInset, w - labelInset - width);
        c.globalAlpha = 0.72;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(endX, endY);
        c.lineTo(s === 1 ? left : left + width, endY);
        c.stroke();
        c.fillRect(x - 2, y - 2, 4, 4);
        c.save();
        c.globalAlpha = 0.78;
        c.fillStyle = '#04121b';
        c.fillRect(left, endY - 8, width, 16);
        c.restore();
        c.globalAlpha = 1;
        c.textAlign = 'left';
        c.fillText(text, left + 5, endY + 3);
      }
      if (view.e > 0.09 || mode === 1)
        components.forEach((part, i) => part.node.visible && annotation(part.node, part.name, i));
      else labels.forEach((o, i) => annotation(o, o.userData.label, i));
      c.textAlign = 'left';
      c.globalAlpha = 1;
    }
    if (transition.scan > 0.01) {
      c.globalAlpha = transition.scan;
      let y = h * (0.8 - 0.6 * transition.scan);
      c.fillRect(w * 0.29, y, w * 0.42, 1);
      c.globalAlpha = 1;
    }
  }
  if (!busy) workbench.draw(c, w, h, themes[pref.theme][0]);
  if (!handCount) return;
  if (pref.skeleton) {
    detected.forEach((o) => drawHand(c, o.p, w, h, true));
    trail.forEach((v, i) => {
      c.globalAlpha = i * 0.06;
      c.fillRect(v.x * w, v.y * h, 4, 4);
    });
    c.globalAlpha = 1;
  }
  let a = detected[0],
    pt = gesture === 1 ? a.grab : gesture === 6 ? a.p[8] : a.palm,
    x = pt.x * w,
    y = pt.y * h;
  if (gesture === 1 || gesture === 6 || holdProgress) {
    c.beginPath();
    c.lineWidth = 2;
    c.arc(x, y, 18, -pi / 2, tau * (holdProgress || 1) - pi / 2);
    c.stroke();
    if (gesture === 1) {
      let p = root.position.clone().project(camera);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo((1 + p.x) * w * 0.5, (1 - p.y) * h * 0.5);
      c.stroke();
    }
  }
  if ((gesture === 2 || gesture === 3) && detected[1]) {
    let b = detected[1].palm;
    c.beginPath();
    c.setLineDash([5, 6]);
    c.moveTo(x, y);
    c.lineTo(b.x * w, b.y * h);
    c.stroke();
    c.setLineDash([]);
    c.fillText(
      Math.round(span(pt, b, palmRatio) * 100) + '% SPAN',
      (x + b.x * w) / 2,
      (y + b.y * h) / 2 - 12,
    );
  }
  if (pref.debug)
    c.fillText('PINCH / ' + a.pinch.toFixed(3) + ' · ' + (gestures[a.pose] || 'NEUTRAL'), x + 20, y + 27);
}
let reticle = 0,
  labelInset = 4;
function resize() {
  let w = innerWidth,
    h = innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  let ratio =
    Math.min(devicePixelRatio, 1.7) *
    { Low: 0.68, Medium: 0.86, High: 1, Ultra: 1.24 }[pref.quality] *
    adaptive;
  ratio = Math.min(ratio, Math.sqrt(3900000 / (w * h)));
  uSize.value = ratio;
  if (renderer) {
    renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
    composer.setSize(Math.round(w * ratio), Math.round(h * ratio));
  } else {
    canvas.width = w;
    canvas.height = h;
  }
  framing = Math.min(1, camera.aspect * (w > 975 && h > 660 ? 0.79 : 1.14));
  base.scale.setScalar(Math.min(1, camera.aspect * 1.12));
  labelInset = w > 975 && h > 660 ? $('#left').getBoundingClientRect().right + 6 : 4;
  reticle = Math.max($('#left').offsetWidth + w * 0.048, w * 0.234);
  $('#overlay').width = w;
  $('#overlay').height = h;
}
addEventListener('resize', resize);
let last = 0,
  measure = 0,
  frames = 0,
  fps = 0,
  slow = 0,
  telemetryAt = 0,
  motionClock = 0,
  previewTime = 0;
const setText = (e, s) => {
  if (e.textContent !== s) e.textContent = s;
};
function telemetry(now) {
  if (now - telemetryAt < 110) return;
  telemetryAt = now;
  setText($('#clock time'), new Date().toTimeString().slice(0, 8));
  $('#fps').textContent = fps || '—';
  $('#frame').innerHTML =
    'Frame &nbsp; <b>' +
    (fps ? (1000 / fps).toFixed(1) : '—') +
    ' ms</b> &nbsp; // &nbsp; ' +
    (renderer ? 'WebGL 2' : 'Canvas 2D');
  [view.x, view.y, view.z, view.s, view.e].forEach((v, i) =>
    setText(
      rows[i],
      i < 3
        ? (((v * 180) / pi) % 360).toFixed(1) + '°'
        : i === 3
          ? v.toFixed(2) + '×'
          : Math.round(v * 100) + '%',
    ),
  );
  $('#values .meter div').style.width = view.e * 100 + '%';
  if (stream && !pending) {
    $('#hands').textContent = pad(handCount) + ' hands';
    $('#state').textContent = !handCount
      ? 'Searching for hands'
      : locked
        ? 'Locked'
        : gesture >= 0
          ? gestures[gesture]
          : 'Hand tracking active';
  }
  if (locked) {
    $('#message').hidden = false;
    $('#message').textContent = 'Locked';
  } else if ($('#message').textContent === 'Locked') $('#message').hidden = true;
}
// Drop resolution after sustained slow frames; climb back when there is headroom, never past a level that already failed.
let fast = 0,
  climbed = false;
function scaleQuality(next, failed) {
  if (failed && climbed) ceiling = next;
  climbed = !failed;
  adaptive = next;
  slow = fast = 0;
  resize();
  configure();
  if (!busy) {
    sample();
    applyMode();
  }
}
// Slide the picture into the free space beside (or above) an open panel, so the model is never hidden behind it.
const offset = { x: 0, y: 0 };
function makeRoom(dt) {
  const w = innerWidth,
    h = innerHeight,
    open = ['project', 'partsPanel'].find((n) => !$('#' + n).hidden),
    goal = { x: 0, y: 0 };
  if (open) {
    const panel = $('#' + open);
    if (w > 975) goal.x = w / 2 - (labelInset + panel.offsetLeft) / 2;
    else if (w <= 540) goal.y = panel.offsetHeight / 2 - h * 0.04;
  }
  const k = pref.reduced ? 1 : 1 - Math.exp(-dt * 9);
  let moved = false;
  for (const axis of ['x', 'y']) {
    const next = Math.abs(goal[axis] - offset[axis]) < 0.5 ? goal[axis] : lerp(offset[axis], goal[axis], k);
    moved ||= next !== offset[axis];
    offset[axis] = next;
  }
  if (moved || (camera.view?.enabled && (camera.view.fullWidth !== w || camera.view.fullHeight !== h)))
    camera.setViewOffset(w, h, offset.x, offset.y, w, h);
}
function frame(now) {
  stepEdges();
  let dt = clamp((now - last) * 0.001 || 0.016, 0, 0.06);
  last = now;
  frames++;
  if (!measure) measure = now;
  if (now - measure >= 1000) {
    fps = Math.round((frames * 1000) / (now - measure));
    measure = now;
    frames = 0;
    slow = fps < 29 ? slow + 1 : 0;
    fast = fps >= 50 ? fast + 1 : 0;
    if (slow >= 3 && adaptive > 0.55) scaleQuality(Math.max(0.52, adaptive * 0.8), true);
    else if (fast >= 10 && adaptive < ceiling) scaleQuality(Math.min(ceiling, adaptive / 0.8), false);
  }
  if (handCount && now - lastSeen > 400) lost();
  time += dt;
  uTime.value = time;
  const motion = pref.reduced ? 0 : dt;
  if (!locked) {
    motionClock += motion;
    let idle = !pointers.size && !gestureActive() && !busy;
    if (idle) {
      let decay = Math.pow(pref.inertia, dt * 17);
      velocity.x *= decay;
      velocity.y *= decay;
      target.x += velocity.x * dt;
      target.y += velocity.y * dt;
      if (pref.auto && !pref.reduced && now / 1000 - lastInput > 3) {
        if (started) target.y += dt * pref.speed * (id === 0 ? 0.083 : 0.19);
        else {
          previewTime += dt;
          target.y = home().y + 0.082 * Math.sin(previewTime * 0.43);
        }
      }
    }
    for (let key of ['x', 'y', 'z', 's', 'e', 'px', 'py'])
      view[key] = lerp(view[key], target[key], pref.reduced ? 1 : 1 - Math.exp(-dt * 14));
    for (let fn of motions) fn(motionClock, motion);
  }
  makeRoom(dt);
  root.rotation.set(view.x, view.y, view.z, 'YXZ');
  root.position.set(view.px, view.py + 0.036 * Math.sin(motionClock * 1.23), 0);
  root.scale.setScalar(
    (framing * (id === 3 ? 0.8 : 1) * view.s * transition.scale) / (1 + view.e * (id === 0 ? 0.59 : 0.28)),
  );
  components.forEach((c) => c.node.position.copy(c.home).addScaledVector(c.delta, view.e));
  guides.forEach((l) => (l.visible = view.e > 0.07 && l.userData.component.node.visible));
  if (mode === 0 && !busy) {
    if (view.e > 0.07) buildEdges();
    edgeMat.opacity = 0.28 * view.e;
    for (let m of outlines) m.visible = view.e > 0.07;
  }
  ringGroup.rotation.y += motion * 0.052;
  dust.rotation.y -= motion * 0.012;
  let phase = (motionClock * 0.29) % 1;
  wave.scale.setScalar(0.45 + 2.55 * phase);
  wave.material.opacity = (1 - phase) * 0.64;
  workbench.update(!busy && mode < 2);
  if (renderer) composer.render();
  else drawSoftware();
  if (capture) saveImage();
  drawOverlay();
  telemetry(now);
  requestAnimationFrame(frame);
}
// Software projection path: additive point splats from sampled mesh surfaces.
const projection = new T.Matrix4(),
  mvp = new T.Matrix4(),
  vertex = V();
function drawSoftware() {
  const c = software,
    w = canvas.width,
    h = canvas.height;
  c.fillStyle = '#030911';
  c.fillRect(0, 0, w, h);
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  if (pref.atmosphere) {
    const grad = c.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, h * 0.69);
    grad.addColorStop(0, '#074368');
    grad.addColorStop(1, '#030911');
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#3ab2eb77';
    mvp.multiplyMatrices(projection, dust.matrixWorld);
    for (let i = 0; i < dustGeo.attributes.position.count; i++) {
      vertex.fromBufferAttribute(dustGeo.attributes.position, i).applyMatrix4(mvp);
      c.fillRect(w * (0.5 + vertex.x * 0.5), h * (0.5 - vertex.y * 0.5), 1.4, 1.4);
    }
  }
  function lines(obj, col, opacity) {
    let pos = obj.geometry.attributes.position;
    mvp.multiplyMatrices(projection, obj.matrixWorld);
    c.beginPath();
    c.strokeStyle = col;
    c.globalAlpha = opacity;
    for (let i = 0; i < pos.count; i++) {
      vertex.fromBufferAttribute(pos, i).applyMatrix4(mvp);
      if (Math.abs(vertex.z) > 1) continue;
      c[i === 0 || (obj.isLineSegments && i % 2 === 0) ? 'moveTo' : 'lineTo'](
        w * (0.5 + vertex.x * 0.5),
        h * (0.5 - vertex.y * 0.5),
      );
    }
    c.stroke();
    c.globalAlpha = 1;
  }
  if (pref.grid) {
    c.strokeStyle = '#103044';
    c.beginPath();
    for (let i = -20; i <= 20; i++) {
      c.moveTo(w * 0.5 + i * h * 0.048, h * 0.48);
      c.lineTo(w * 0.5 + i * h * 0.29, h);
    }
    for (let i = 0; i < 17; i++) {
      let y = h * (0.48 + 0.004 * i * i);
      c.moveTo(0, y);
      c.lineTo(w, y);
    }
    c.stroke();
  }
  base.traverse((o) => {
    if (o.isLine) lines(o, '#00ccff', o.material.opacity);
  });
  guides.forEach((o) => {
    if (o.visible) lines(o, '#00eaff', 0.8);
  });
  if (mode !== 4 || busy) {
    let r = mode === 3 || busy ? 1.7 : mode === 2 ? 2 : 2.65;
    c.globalCompositeOperation = 'lighter';
    for (let o of clouds) {
      if (!o.parent.userData.component.node.visible) continue;
      let pos = o.geometry.attributes.position,
        orig = o.parent.userData.original;
      mvp.multiplyMatrices(projection, o.matrixWorld);
      c.fillStyle =
        inspected === o.parent
          ? '#ffffff'
          : orig.isMeshBasicMaterial
            ? '#07efff'
            : mode === 3
              ? '#31bde3'
              : mode === 2
                ? '#0069a1'
                : '#4789ac';
      for (let i = 0; i < pos.count; i++) {
        let seed = o.geometry.attributes.seed.getX(i);
        vertex.fromBufferAttribute(pos, i);
        vertex.x += Math.sin(seed * 99) * uScatter.value;
        vertex.y += Math.cos(seed * 45) * uScatter.value;
        vertex.applyMatrix4(mvp);
        c.globalAlpha = 0.26 + seed * 0.54;
        c.fillRect(w * (0.5 + vertex.x * 0.5), h * (0.5 - vertex.y * 0.5), r * seed + 0.65, r * seed + 0.65);
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  if (mode !== 3 && !busy) {
    buildEdges();
    for (let o of outlines)
      if (o.parent.userData.component.node.visible)
        lines(o, o.parent === inspected ? 'white' : '#46dafa', mode === 4 ? 0.69 : mode === 1 ? 0.48 : 0.2);
  }
  if (mode === 2) {
    c.fillStyle = `rgba(0,8,14,${pref.scan})`;
    for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
  }
}
function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
const workbench = createWorkbench({
  canvas,
  camera,
  scene,
  root,
  notify,
  tone,
  download,
  clearHover,
  canClip: !!renderer,
  ready: () => ready,
  components: () => components,
  solids: () => solids,
  imported: () => id === IMPORTED,
  showPanel: () => {
    enter();
    togglePanel('project', true);
  },
  idle: async () => {
    while (busy) await wait(50);
  },
  show(entry) {
    // The same file again means its orientation changed: rebuild it in place.
    if (id === IMPORTED && entry === project) {
      loadObject(IMPORTED);
      return;
    }
    switchObject(IMPORTED, entry);
  },
  leave: () => switchObject(pref.object),
  reveal: (component) => visibility((c) => c === component || c.node.visible),
  clip(planes) {
    for (const m of [holo, ghost, highlight, edgeMat, particleMat, ...solids.map((o) => o.userData.original)])
      m.clippingPlanes = planes;
  },
});
$('#openStart').onclick = () => {
  enter();
  togglePanel('project', true);
  $('#openFile').click();
};
async function boot() {
  $('#hud').inert = true;
  if (!document.fullscreenEnabled) buttons[7].hidden = true;
  await wait(160);
  stage('Initializing vision module', 43);
  if (!navigator.mediaDevices?.getUserMedia) $('#state').textContent = 'Mouse only';
  await wait(160);
  stage('Calibrating sensor matrix', 59);
  resize();
  await wait(145);
  stage('Loading holographic assets', 76);
  loadObject(id);
  configure();
  frame(performance.now());
  await wait(160);
  stage(renderer ? 'System ready' : 'Reduced graphics · WebGL 2 unavailable', 100);
  await wait(230);
  clearTimeout(timeout);
  ready = true;
  $('#hud').inert = false;
  $('#boot').style.opacity = 0;
  $('#boot').style.pointerEvents = 'none';
  setTimeout(() => ($('#boot').hidden = true), 460);
  if (!pref.reduced) {
    gsap.from('#left,#right', { opacity: 0, y: 18, duration: 0.7 });
    gsap.from('#caption,#bottom,header,footer', { opacity: 0, duration: 0.6, stagger: 0.07 });
    gsap.fromTo(transition, { scale: 0.7, scan: 1 }, { scale: 1, scan: 0, duration: 1, ease: 'power3.out' });
  }
}
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  stopCamera();
  errorBoot('WebGL context lost');
});
canvas.addEventListener('webglcontextrestored', () => location.reload());
addEventListener('visibilitychange', () => {
  measure = frames = 0;
  if (document.hidden) {
    suspendAudio();
    lost();
  } else resumeAudio();
});
addEventListener('pagehide', (e) => {
  if (stream || pending) stopCamera();
  if (e.persisted) return;
  detector?.close();
  closeAudio();
  scene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  environment?.dispose();
  hazeTexture.dispose();
  composer?.dispose();
  bloom?.dispose();
  renderer?.dispose();
});
boot().catch(errorBoot);
