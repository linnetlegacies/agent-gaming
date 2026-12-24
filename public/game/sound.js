// All sound is made here, live. Every foot plays its own note, so each creature walks its own tune.
const NOTES = [0, 7, 12, 3, 10, 15, 5, 17, 19, 22, 24, 27];
let ctx = null, out = null, loud = null;
let on = true;
try { on = localStorage.getItem("ss-sound") !== "off"; } catch {}

export const soundOn = () => on;
export function setSound(v) {
  on = v;
  try { localStorage.setItem("ss-sound", v ? "on" : "off"); } catch {}
  if (v) wakeSound();
}
// Browsers only allow sound after a tap, so call this from one.
export function wakeSound() {
  if (!on) return;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createDynamicsCompressor();
      loud = ctx.createGain();
      loud.gain.value = 0.55;
      out.connect(loud).connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {}); // no speakers, no problem
  } catch {}
}
function tone(type, from, to, long, gain, delay = 0) {
  if (!on || !ctx || ctx.state !== "running") return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + long + 0.02);
}
export function footstep(limb, size, volume = 1) {
  const f = 261.6 * 2 ** (NOTES[limb % NOTES.length] / 12) * (size > 1.6 ? 0.5 : 1);
  tone("sine", f, f, 0.26, 0.22 * volume);
  tone("triangle", f * 4, f * 4, 0.05, 0.05 * volume);
}
export const hopSound = () => { tone("sine", 220, 760, 0.22, 0.3); tone("triangle", 330, 1100, 0.16, 0.08, 0.02); };
export const thud = () => tone("sine", 150, 55, 0.18, 0.35);
export const popSound = () => { tone("sine", 420, 980, 0.09, 0.3); tone("sine", 700, 1500, 0.09, 0.18, 0.09); };
export const tick = (high) => tone("triangle", high ? 880 : 440, high ? 880 : 440, high ? 0.35 : 0.12, 0.25);
export const scratch = () => tone("triangle", 180 + Math.random() * 60, 160, 0.03, 0.03);
export const cheer = () => [0, 4, 7, 12, 16, 19].forEach((n, i) => tone("triangle", 392 * 2 ** (n / 12), 392 * 2 ** (n / 12), 0.4, 0.2, i * 0.08));
export const aww = () => [7, 5, 3, 0].forEach((n, i) => tone("triangle", 262 * 2 ** (n / 12), 262 * 2 ** (n / 12), 0.3, 0.16, i * 0.13));

// A copy of the sound, to go in a video.
export function listen() {
  if (!on || !ctx) return null;
  const end = ctx.createMediaStreamDestination();
  loud.connect(end);
  return { track: end.stream.getAudioTracks()[0], stop: () => loud.disconnect(end) };
}
