// Units, materials and number formatting. Everything is stored in millimetres.
export const units = { mm: 1, cm: 10, m: 1000, in: 25.4 };
/** Typical densities in g/cm³. */
export const materials = {
  Steel: 7.85,
  'Stainless steel': 8.0,
  'Aluminium 6061': 2.7,
  'Titanium Ti-6Al-4V': 4.43,
  Brass: 8.5,
  Copper: 8.96,
  'Cast iron': 7.2,
  ABS: 1.04,
  PLA: 1.24,
  PETG: 1.27,
  Nylon: 1.14,
  Custom: null,
};
export const densityOf = (pref) => materials[pref.material] ?? pref.customDensity;
/** Four or more significant digits without trailing zeros. */
export function number(v) {
  if (!Number.isFinite(v)) return '—';
  const size = Math.abs(v),
    digits = size >= 1000 ? 1 : size >= 100 ? 2 : size >= 1 ? 3 : size >= 0.01 ? 4 : 6;
  return v.toLocaleString('en-US', { maximumFractionDigits: digits });
}
export const length = (mm, unit) => number(mm / units[unit]) + ' ' + unit;
// Areas and volumes read best in cm for metric files.
export const area = (mm2, unit) =>
  unit === 'in' ? number(mm2 / 645.16) + ' in²' : number(mm2 / 100) + ' cm²';
export const volume = (mm3, unit) =>
  unit === 'in' ? number(mm3 / 16387.064) + ' in³' : number(mm3 / 1000) + ' cm³';
export const grams = (mm3, density) => (mm3 / 1000) * density;
export const mass = (g) => (g >= 1000 ? number(g / 1000) + ' kg' : number(g) + ' g');

/** One CSV row per part. Names come from files, so cells that a spreadsheet would run as formulas are quoted. */
export function report(title, parts, unit, material, density, notes = []) {
  const cell = (v) => {
    let s = String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const f = units[unit],
    round = (v) => Number(v.toPrecision(7));
  const rows = [
    ['Model', title],
    ['Material', material],
    ['Density (g/cm3)', density],
    [],
    [
      'Part',
      `X (${unit})`,
      `Y (${unit})`,
      `Z (${unit})`,
      `Area (${unit}2)`,
      `Volume (${unit}3)`,
      'Mass (g)',
      'Closed solid',
    ],
    ...parts.map((p) => [
      p.name,
      ...p.size.map((v) => round(v / f)),
      round(p.area / f ** 2),
      round(p.volume / f ** 3),
      round(grams(p.volume, density)),
      p.closed === null ? 'not checked' : p.closed ? 'yes' : 'no',
    ]),
  ];
  if (notes.length)
    rows.push(
      [],
      ['Note', 'Part', 'Text', 'Status', `X (${unit})`, `Y (${unit})`, `Z (${unit})`],
      ...notes.map((n, i) => [
        i + 1,
        n.name,
        n.text,
        n.done ? 'done' : 'open',
        ...n.at.map((v) => Number((v / f).toFixed(4)) + 0),
      ]),
    );
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
