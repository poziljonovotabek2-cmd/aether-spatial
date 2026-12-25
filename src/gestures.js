// Pure hand-pose classification: no DOM, camera or WebGL, so it can be unit tested in Node.
export const gestures = [
  'Open palm',
  'Pinch',
  'Two hands',
  'Two fists',
  'Peace sign',
  'Closed fist',
  'Index point',
  'Thumbs up',
];
export const actions = ['Rotate', 'Grab & move', 'Zoom', 'Explode', 'Wireframe', 'Lock', 'Inspect', 'Reset'];
// Distances use frame-width units: z is already relative to image width.
export const span = (a, b, ratio = 16 / 9) =>
  Math.hypot(a.x - b.x, (a.y - b.y) / ratio, (a.z || 0) - (b.z || 0));
function center(points) {
  let p = { x: 0, y: 0, z: 0 };
  for (let v of points) for (let k of ['x', 'y', 'z']) p[k] += v[k] / points.length;
  return p;
}
export function classify(p, wasPinch, { threshold = 0.25, ratio = 16 / 9 } = {}) {
  const distance = (a, b) => span(a, b, ratio);
  let width = Math.max(distance(p[5], p[17]), distance(p[0], p[9]) * 0.65, 0.015),
    pinch = distance(p[4], p[8]) / width;
  const straight = (i) => {
    let a = distance(p[i - 3], p[i - 2]),
      b = distance(p[i - 2], p[i]),
      c = distance(p[i - 3], p[i]);
    return (
      (a * a + b * b - c * c) / (2 * a * b + 0.000001) < -0.48 &&
      distance(p[0], p[i]) > distance(p[0], p[i - 2]) + width * 0.13
    );
  };
  let [index, middle, ring, pinky] = [8, 12, 16, 20].map(straight);
  let closed = !index && !middle && !ring && !pinky;
  let up =
    closed &&
    p[4].y < p[3].y &&
    p[4].y < p[5].y - width * ratio * 0.23 &&
    distance(p[4], p[5]) > 0.55 * width &&
    Math.abs(p[4].x - p[2].x) < width * 0.62;
  // In a fist the index tip folds back to the knuckles; reaching past them means a pinch, whatever the other fingers do.
  let pinching =
    pinch < threshold + (wasPinch ? 0.13 : 0) && distance(p[0], p[8]) > distance(p[0], p[5]) * 1.08;
  let pose = up
    ? 7
    : closed && !pinching
      ? 5
      : pinching
        ? 1
        : index && middle && ring && pinky
          ? 0
          : index && middle && !ring && !pinky
            ? 4
            : index && !middle && !ring && !pinky
              ? 6
              : -1;
  return { pose, pinch, palm: center([p[0], p[5], p[9], p[13], p[17]]), grab: center([p[4], p[8]]), p };
}
