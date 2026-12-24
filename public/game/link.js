// A creature small enough to travel inside a link. The link holds the drawing, what it learned and its hops.
// Nothing is uploaded: the part after # never reaches the server. Names come from this list, so a link can't carry a message.
import { MAX_LIMBS } from "./rig.js";

export const NAMES = ["Noodle", "Biscuit", "Captain Sock", "Pickle", "Wobbles", "Doctor Beans", "Lady Toast", "Mister Puddle", "Sir Flop", "Jellybean",
  "Waffles", "Professor Knees", "Turnip", "Big Dave", "Button", "Crumpet", "Zigzag", "Potato", "Miss Spoon", "Bubbles", "Gravy", "Twiglet", "Moonpie",
  "Sprocket", "Dumpling", "Uncle Bob", "Fidget", "Marmalade", "Pudding", "Tickles", "Bonkers", "Count Wiggle", "Nugget", "Peanut", "Grandma Speed",
  "Scooter", "Tofu", "Banana Legs", "Doodlebug", "Mango", "Squiggle", "Old Tom", "Pancake", "Rocket", "Sausage", "Tumble", "Queen Hop", "Radish",
  "Lumpy", "Pebble", "Zippy", "Muffin", "Whiskers", "Clompers", "Teacup", "Gizmo", "Olive", "Plonk", "Cookie", "Stompy", "Ravioli", "Truffle", "Sparky", "Bumble"];
const PLACE_CODES = ["roofs", "snow", "ice", "moon", "bouncy", "hill", "beach", "stairs", "logs", "slide"]; // never reorder: old links use these numbers

export const MAX_LINES = 24, MAX_POINTS = 44, MAX_EYES = 6, HOPS = 3;

// Fewer points, same shape.
export function simplify(points, off = 5) {
  const keep = (from, to, out) => {
    const ax = points[from], ay = points[from + 1], dx = points[to] - ax, dy = points[to + 1] - ay;
    const l = dx * dx + dy * dy;
    let best = 0, at = -1;
    for (let i = from + 2; i < to; i += 2) {
      let f = l ? ((points[i] - ax) * dx + (points[i + 1] - ay) * dy) / l : 0;
      f = Math.max(0, Math.min(1, f));
      const d = Math.hypot(points[i] - ax - dx * f, points[i + 1] - ay - dy * f);
      if (d > best) { best = d; at = i; }
    }
    if (best > off) { keep(from, at, out); keep(at, to, out); } else out.push(points[to], points[to + 1]);
  };
  if (points.length < 4) return [...points, ...points].map(Math.round);
  const out = [points[0], points[1]];
  keep(0, points.length - 2, out);
  if (out.length / 2 > MAX_POINTS) return simplify(points, off * 1.4);
  return out.map((v) => Math.max(0, Math.min(1000, Math.round(v))));
}

class Bits {
  constructor(bytes) { this.bytes = bytes || []; this.at = 0; }
  put(v, n) {
    for (let i = n - 1; i >= 0; i--) {
      if (this.at % 8 === 0) this.bytes.push(0);
      if ((v >> i) & 1) this.bytes[this.at >> 3] |= 128 >> this.at % 8;
      this.at++;
    }
  }
  get(n) {
    let v = 0;
    for (let i = 0; i < n; i++, this.at++) {
      if (this.at >> 3 >= this.bytes.length) throw new Error("short");
      v = v * 2 + ((this.bytes[this.at >> 3] >> (7 - (this.at % 8))) & 1);
    }
    return v;
  }
}

export function pack({ drawing, brain, hops, place, name }) {
  const b = new Bits();
  b.put(1, 4);
  b.put(PLACE_CODES.indexOf(place), 4);
  b.put(NAMES.indexOf(name), 6);
  b.put(hops.length, 2);
  for (const h of hops) b.put(h, 13);
  b.put(brain.length, 8);
  for (const v of brain) b.put(Math.round(v * 100) + 100, 8);
  b.put(drawing.eyes.length, 3);
  for (const [x, y, r] of drawing.eyes) { b.put(x, 10); b.put(y, 10); b.put(r, 6); }
  b.put(drawing.lines.length, 5);
  for (const { c, p } of drawing.lines) {
    b.put(c, 3);
    b.put(p.length / 2, 6);
    for (const v of p) b.put(v, 10);
  }
  return btoa(String.fromCharCode(...b.bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

// Links come from anywhere, so every number is checked. Returns null if anything is off.
export function unpack(text) {
  try {
    if (!/^[\w-]{10,6000}$/.test(text)) return null;
    const b = new Bits([...atob(text.replaceAll("-", "+").replaceAll("_", "/"))].map((c) => c.charCodeAt(0)));
    if (b.get(4) !== 1) return null;
    const place = PLACE_CODES[b.get(4)], name = NAMES[b.get(6)];
    const hops = Array.from({ length: b.get(2) }, () => b.get(13));
    const brain = Array.from({ length: b.get(8) }, () => (b.get(8) - 100) / 100);
    const eyes = Array.from({ length: b.get(3) }, () => [b.get(10), b.get(10), b.get(6)]);
    const lines = Array.from({ length: b.get(5) }, () => ({ c: b.get(3), p: Array.from({ length: b.get(6) * 2 }, () => b.get(10)) }));
    const ok = place && name && hops.length <= HOPS && hops.every((h) => h < 4800) && brain.every((v) => v >= -1 && v <= 1)
      && brain.length <= 1 + MAX_LIMBS * 3 * 4 && eyes.length <= MAX_EYES && eyes.every((e) => e[2] > 5 && e.every((v) => v <= 1000))
      && lines.length > 0 && lines.length <= MAX_LINES
      && lines.every((l) => l.c < 7 && l.p.length >= 4 && l.p.length / 2 <= MAX_POINTS && l.p.every((v) => v <= 1000));
    return ok ? { drawing: { lines, eyes }, brain, hops, place, name } : null;
  } catch {
    return null;
  }
}
