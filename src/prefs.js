import { materials, units } from './units.js';
export const themes = {
  Cyan: ['#36e7ff', 0],
  Amber: ['#ffb547', -153],
  Purple: ['#c293ff', 82],
  Emerald: ['#25ffbc', -38],
};
// Every adjustable preference: [label] is a checkbox, [label,[options]] a select, [label,min,max,step] a slider.
export const settingsGroups = {
  Graphics: {
    quality: ['Quality', ['Low', 'Medium', 'High', 'Ultra']],
    bloom: ['Bloom intensity', 0, 1.6, 0.05],
    density: ['Particle density', 15000, 48000, 1000],
    grid: ['Grid visibility'],
    scan: ['Scanlines', 0, 1, 0.05],
    atmosphere: ['Atmosphere'],
    aa: ['Anti-aliasing'],
  },
  'Hand tracking': {
    camera: ['Camera enabled'],
    device: ['Camera input', ['']],
    preview: ['Preview visibility'],
    skeleton: ['Hand overlay'],
    sensitivity: ['Sensitivity', 0.3, 2, 0.05],
    smooth: ['Smoothing', 0, 0.93, 0.01],
    pinch: ['Pinch threshold', 0.12, 0.43, 0.01],
    debug: ['Debug mode'],
    mirror: ['Mirror camera'],
  },
  Interaction: {
    speed: ['Rotation speed', 0.1, 3, 0.1],
    zoom: ['Zoom sensitivity', 0.2, 2, 0.1],
    auto: ['Auto rotation'],
    inertia: ['Inertia', 0, 0.95, 0.01],
    hold: ['Gesture hold time', 0.4, 2, 0.1],
  },
  Audio: {
    volume: ['Master volume', 0, 1, 0.01],
    sounds: ['Interface sounds'],
    ambient: ['Ambient sound'],
    mechanical: ['Mechanical sounds'],
  },
  Engineering: {
    unit: ['Display units', Object.keys(units)],
    material: ['Material', Object.keys(materials)],
    customDensity: ['Custom density', 0.01, 25, 0.01],
  },
  Appearance: { theme: ['Theme', Object.keys(themes)], reduced: ['Reduced motion'] },
};
export const defaults = {
  quality: 'High',
  bloom: 0.3,
  density: 28000,
  grid: true,
  scan: 0.55,
  atmosphere: true,
  aa: true,
  device: '',
  preview: true,
  skeleton: true,
  sensitivity: 1,
  smooth: 0.5,
  pinch: 0.25,
  debug: false,
  mirror: true,
  speed: 1,
  zoom: 1,
  auto: true,
  inertia: 0.6,
  hold: 1,
  volume: 0.32,
  sounds: true,
  ambient: true,
  mechanical: true,
  theme: 'Cyan',
  reduced: false,
  mute: false,
  object: 0,
  unit: 'mm',
  material: 'Steel',
  customDensity: 7.85,
};
export const OBJECT_COUNT = 6;
/** Merge stored preferences over the defaults, dropping anything unknown, mistyped or out of range. */
export function sanitize(stored, base = defaults) {
  const out = { ...base };
  if (!stored || typeof stored !== 'object') return out;
  const specs = Object.assign({}, ...Object.values(settingsGroups));
  for (const key of Object.keys(defaults)) {
    const value = stored[key],
      spec = specs[key];
    if (typeof value !== typeof defaults[key]) continue;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) continue;
      if (key === 'object') {
        if (Number.isInteger(value) && value >= 0 && value < OBJECT_COUNT) out.object = value;
      } else out[key] = Math.min(spec[2], Math.max(spec[1], value));
    } else if (key !== 'device' && Array.isArray(spec?.[1])) {
      if (spec[1].includes(value)) out[key] = value;
    } else out[key] = value;
  }
  return out;
}
/** Defaults for this visitor: honour the operating system's reduced motion setting. */
export const freshDefaults = () => ({
  ...defaults,
  reduced: !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
});
function load() {
  try {
    return JSON.parse(localStorage.aether || '{}');
  } catch {
    return {};
  }
}
export const pref = sanitize(load(), freshDefaults());
export const save = () => {
  try {
    localStorage.aether = JSON.stringify(pref);
  } catch {}
};
