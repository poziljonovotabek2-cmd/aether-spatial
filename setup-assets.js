// Copies the MediaPipe runtime and fonts out of node_modules and downloads the hand model once.
import { mkdir, copyFile, cp, stat, writeFile, rename } from 'node:fs/promises';

const MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const target = 'public/assets/hand.task';
const MIN_SIZE = 1_000_000;

await mkdir('public/assets', { recursive: true });
await cp('node_modules/@mediapipe/tasks-vision/wasm', 'public/assets/wasm', { recursive: true });
// The STEP/IGES kernel is LGPL-2.1: it ships as separate, replaceable files next to its licences.
await mkdir('public/assets/occt', { recursive: true });
for (const file of [
  'occt-import-js.js',
  'occt-import-js.wasm',
  'license.occt-import-js.txt',
  'license.occt.txt',
])
  await copyFile(`node_modules/occt-import-js/dist/${file}`, `public/assets/occt/${file}`);
for (const [font, weight] of [
  ['ibm-plex-mono', 400],
  ['orbitron', 600],
])
  await copyFile(
    `node_modules/@fontsource/${font}/files/${font}-latin-${weight}-normal.woff2`,
    `public/assets/${font}.woff2`,
  );

const existing = await stat(target).catch(() => null);
if (existing?.size > MIN_SIZE && !process.argv.includes('--force')) {
  console.log('Hand model already present.');
} else {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(MODEL, { signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw Error(`${res.status} ${res.statusText}`);
      const data = new Uint8Array(await res.arrayBuffer());
      if (data.length < MIN_SIZE) throw Error('Incomplete model');
      // Write aside, then rename, so an interrupted download never looks complete.
      await writeFile(target + '.part', data);
      await rename(target + '.part', target);
      console.log('Hand model downloaded.');
      break;
    } catch (error) {
      if (attempt === 3)
        console.warn(
          existing?.size > MIN_SIZE
            ? 'Refresh failed; keeping the existing hand model.'
            : 'Hand model unavailable; mouse control still works. Retry with: npm run assets.',
          error,
        );
      else await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }
}
