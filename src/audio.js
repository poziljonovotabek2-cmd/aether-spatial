import { pref } from './prefs.js';
import { rand } from './util.js';
// Procedural audio: a persistent quiet sine bed, and short self-terminating voice envelopes.
let ac, master, hum, noise;
export function initAudio(onError) {
  if (ac) {
    ac.resume();
    return;
  }
  try {
    ac = new AudioContext();
    master = ac.createGain();
    master.connect(ac.destination);
    hum = ac.createGain();
    hum.connect(master);
    let o = ac.createOscillator();
    o.frequency.value = 49;
    o.connect(hum);
    o.start();
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    let data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = rand(-1, 1);
    mix();
    tone(320, 960, 0.58);
  } catch (e) {
    console.warn(e);
    onError?.();
  }
}
export function mix() {
  if (master) {
    master.gain.setTargetAtTime(pref.mute ? 0 : pref.volume, ac.currentTime, 0.025);
    hum.gain.setTargetAtTime(pref.ambient ? 0.028 : 0, ac.currentTime, 0.04);
  }
}
export function tone(a = 670, b = 890, d = 0.105, mech = false) {
  if (!master || pref.mute || !(mech ? pref.mechanical : pref.sounds)) return;
  let t = ac.currentTime,
    o = mech ? ac.createBufferSource() : ac.createOscillator(),
    f = ac.createBiquadFilter(),
    g = ac.createGain(),
    pan = ac.createStereoPanner();
  if (mech) o.buffer = noise;
  let freq = mech ? f.frequency : o.frequency;
  freq.setValueAtTime(a, t);
  freq.exponentialRampToValueAtTime(b, t + d);
  pan.pan.value = rand(-0.22, 0.22);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(d < 0.05 ? 0.02 : 0.1, t + 0.009);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(f).connect(g).connect(pan).connect(master);
  o.start();
  o.stop(t + d + 0.02);
  o.onended = () => [o, f, g, pan].forEach((n) => n.disconnect());
}
export const suspendAudio = () => ac?.suspend(),
  resumeAudio = () => ac?.resume(),
  closeAudio = () => ac?.close();
