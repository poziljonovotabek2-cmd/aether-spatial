export const icons = {
  cube: 'M12 2 3 7v10l9 5 9-5V7L12 2Zm-9 5 9 5 9-5m-9 5v10',
  analysis: 'M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5M2 12h20m-10-5v10',
  holo: 'm12 2 10 6-10 6L2 8Zm-10 10 10 6 10-6M2 16l10 6 10-6',
  particles: 'M12 2v1m0 5v1m0 6v1m0 5v1M2 12h1m5 0h1m6 0h1m5 0h1M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  pulse: 'M1 12h6l3-9 4 18 3-9h6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2',
  present: 'M8 4H3v5m13-5h5v5M3 15v5h5m8 0h5v-5M8 9h8v6H8z',
  down: 'm6 9 6 6 6-6',
  camera: 'M3 6h12v12H3zM15 10l6-4v12l-6-4',
  off: 'M2 2l20 20M6 6H3v12h12v-3M10 6h5v5l6-5v11',
  axis: 'M12 2v12l9 5m-9-5-9 5m6-14 3-3 3 3M3 15v4h4m10 0h4v-4',
  hand: 'M7 13 4 10q-3-1-2 2l6 9q4 3 9 0l3-5V7q-2-2-3 0v5-8q-2-2-3 0v7-9q-2-2-3 0v9-7Q8 2 8 5v9',
  mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 6v4',
  shield: 'M12 2 4 5v7q0 6 8 10 8-4 8-10V5ZM8 12l3 3 5-6',
  spin: 'M21 9a9 9 0 0 0-16-3L3 9m0-6v6h6M3 15a9 9 0 0 0 16 3l2-3m0 6v-6h-6M10 9l5 3-5 3z',
  reset: 'M3 10a9 9 0 1 1 2 8M3 4v6h6',
  explode: 'M9 3H3v6m0-6 6 6m6-6h6v6m0-6-6 6M3 15v6h6m-6 0 6-6m6 6h6v-6m0 6-6-6',
  wire: 'M12 1 2 8l3 11 12 3 5-11ZM2 8l15 14-5-21-7 18 17-8L2 8',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  full: 'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6',
  settings:
    'M10 2h4l1 3 3 1 2-1 2 4-2 2v3l2 2-2 3-3-1-2 1-1 3h-4l-1-3-3-1-2 1-2-4 2-2v-3L2 8l2-3 3 1 2-1ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  close: 'M5 5l14 14M19 5 5 19',
  shot: 'M4 7h4l2-3h4l2 3h4v12H4zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9.5 9.5a2.5 2.5 0 1 1 3.500 2.300q-1 .5-1 1.700M12 16.500v.2',
  folder: 'M3 6h6l2 3h10v11H3zM12 12v5m-2.500-2.500h5',
  eye: 'M2 12q10-14 20 0-10 14-20 0M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
};
export const svg = (p, size = 24) =>
    `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><path d="${p}"/></svg>`,
  icon = (n) => svg(icons[n]);
export const sketches = [
  `<ellipse cx="14" cy="22" rx="11" ry="14"/><ellipse cx="14" cy="22" rx="8.5" ry="11.5"/><ellipse cx="14" cy="22" rx="2" ry="3"/><path d="m11 8 13-4q7 0 10 5l6 2q5 7 0 15l-18 6M19 6q17 5 9 24M25 5q15 6 8 23M34 9q8 7 2 18"/>` +
    Array.from(
      { length: 14 },
      (_, i) => `<path transform="rotate(${(i * 360) / 14} 14 22)" d="M14 19q-1-3 3-5"/>`,
    ).join(''),
  ...[0, 1].map(
    (j) =>
      `<circle cx="22" cy="22" r="${j ? 5 : 6}"/><circle cx="22" cy="22" r="${j ? 17 : 15}" stroke-dasharray="3 2"/>` +
      [0, 60, 120]
        .map((a) => `<ellipse transform="rotate(${a + j * 23} 22 22)" cx="22" cy="22" rx="20" ry="8"/>`)
        .join('') +
      (j ? '<circle cx="7" cy="12" r="3"/><circle cx="31" cy="35" r="2"/>' : ''),
  ),
  `<g transform="rotate(35 22 22)"><path d="M12 2c0 20 20 20 20 40M32 2c0 20-20 20-20 40M13 6h18M15 11h14M18 16h8M18 28h8M15 33h14M13 38h18"/></g>`,
  `<circle cx="22" cy="22" r="17"/><path d="M22 5 7 29l27 4-12-28-13 9 11 23 18-18-29-5 25 19M6 25l28-13-14 25"/>` +
    [0, 60, 120, 180, 240, 300]
      .map((a) => `<circle transform="rotate(${a} 22 22)" cx="22" cy="8" r="2"/>`)
      .join(''),
  `<path d="M22 39 5 22Q-2 2 18 7l4 5Q34 0 40 15l-2 9ZM4 17l18 22 1-26 15 11M5 22h10l3-7 7 15 3-10h10"/>`,
];
const fist =
  'M7 19l-3-5q-1-3 2-4V7q2-3 4 0V5q2-3 4 0v1q2-3 4 0v2q3-2 3 2v6l-4 5H9ZM6 10h7q2 3-1 4H9m1-7v3m4-4v4m4-2v4';
export const handsSVG = [
  icons.hand,
  'M9 22 4 15q-2-3 1-4l5 3 4-4-3-3-3 1q-3 1-2-2l6-3 5 4 4 7-3 8ZM13 4l4-1 4 5m-5-1 4-1',
  icons.hand,
  fist,
  'M9 22 4 14q0-3 3-2l3 2-5-10q0-3 3-2l5 9 3-9q2-2 3 1l-2 8q5 0 4 6l-4 5ZM10 14q5 0 4 3l-3 2m6-8-1 5',
  fist,
  'M8 22 3 13q0-3 3-2l3 3V3q2-3 4 0v7q2-3 4 0 5-1 4 5l-3 7ZM13 10v3m4-3v4',
  'M2 10h5v11H2zM7 11l5-6V2q4-1 4 4l-1 3h5q3 0 1 4l-2 7H7m10-7h4m-4 3h3',
];
