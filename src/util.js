import * as T from 'three';
export const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
export const pi = Math.PI,
  tau = pi * 2,
  V = (...a) => new T.Vector3(...a),
  clamp = T.MathUtils.clamp,
  lerp = T.MathUtils.lerp,
  rand = (a, b) => a + (b - a) * Math.random(),
  pad = (n) => String(n).padStart(2, '0');
