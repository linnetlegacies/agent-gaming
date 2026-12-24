// The places creatures run. One a day, the same for everyone.
// shape gives the height of the ground. The rest is how the place feels underfoot and how it looks.
import { fsin, rng } from "./sim.js";

const STEP = 0.1, FROM = -30, TO = 170;

export class World {
  constructor(spec) {
    Object.assign(this, { gravity: 1, wind: 0, grip: 0.9, bounce: 0, drag: 0.9996 }, spec);
    const n = Math.round((TO - FROM) / STEP) + 2;
    this.h = new Float64Array(n);
    const raw = spec.shape ? spec.shape(rng(spec.seed ?? 7)) : () => 0;
    for (let i = 0; i < n; i++) {
      const x = FROM + i * STEP;
      const ease = x < 2 ? 0 : x > 6 ? 1 : (x - 2) / 4; // flat where they start
      this.h[i] = -raw(x) * ease * ease * (3 - 2 * ease);
    }
  }
  groundAt(x) {
    const f = (x - FROM) / STEP;
    if (f <= 0) return this.h[0];
    const i = Math.floor(f);
    if (i >= this.h.length - 1) return this.h[this.h.length - 1];
    return this.h[i] + (this.h[i + 1] - this.h[i]) * (f - i);
  }
  slopeAt(x) {
    const f = (x - FROM) / STEP;
    const i = Math.floor(f);
    if (i < 0 || i >= this.h.length - 1) return 0;
    return (this.h[i + 1] - this.h[i]) / STEP;
  }
}

const mod = (a, b) => a - b * Math.floor(a / b);
const wave = (x, long, high) => high * (0.5 + 0.5 * fsin((x / long) * 6.283185307179586));
// A row of rounded bumps, each a little different.
const bumps = (gap, wide, low, high) => (random) => {
  const list = Array.from({ length: 90 }, (_, i) => [7 + i * gap + random() * gap * 0.35, low + random() * (high - low)]);
  return (x) => {
    let h = 0;
    for (const [at, tall] of list) {
      const d = (x - at) / wide;
      if (d > -1 && d < 1) h = Math.max(h, tall * (1 - d * d));
    }
    return h;
  };
};

export const PLACES = {
  roofs: {
    name: "Rooftops", say: "Up one roof and down the next.",
    grip: 1,
    shape: () => (x) => { const t = mod(x, 9) / 9; return 0.6 * (t < 0.5 ? t * 2 : 2 - t * 2); },
    look: { sky: "#1c2a63", glow: "#2b3d85", far: ["city", "#2a3a7c"], mid: ["roofs", "#223069"], ground: "#a63d40", top: "#ffffff", thick: 0.16, bricks: "#8c3034", props: ["chimney"], sky2: "moon", fall: "#ffffff", text: "#fff" },
  },
  snow: {
    name: "Fresh snow", say: "Soft bumps, and a bit slippy.",
    grip: 0.7,
    shape: () => (x) => wave(x, 7, 0.3) + wave(x + 2, 3.1, 0.12),
    look: { sky: "#a9dcf0", glow: "#c6e9f6", far: ["hills", "#d9f0f8"], mid: ["pines", "#3c8d7a"], ground: "#ffffff", top: "#e3f3fa", thick: 0.22, props: ["pine", "snowball"], sky2: "sun", fall: "#ffffff", text: "#17324a" },
  },
  ice: {
    name: "Frozen lake", say: "Hardly any grip at all.",
    grip: 0.13,
    look: { sky: "#f6b8c2", glow: "#fbd3d3", far: ["peaks", "#d78fae"], mid: ["pines", "#8f5f94"], ground: "#8fd3ea", top: "#dff7ff", thick: 0.12, props: ["reed"], sky2: "sun", text: "#4a1f3d" },
  },
  moon: {
    name: "The Moon", say: "Everything weighs a third as much.",
    gravity: 0.33, drag: 0.9999,
    shape: bumps(5.5, 1.1, 0.12, 0.34),
    look: { sky: "#14132b", glow: "#1e1c3f", far: ["peaks", "#2b2852"], mid: ["hills", "#3a3668"], ground: "#c8c3da", top: "#e9e6f4", thick: 0.14, props: ["rock"], sky2: "earth", stars: true, text: "#fff" },
  },
  bouncy: {
    name: "Bouncy castle", say: "What goes down comes back up.",
    bounce: 0.72,
    shape: () => (x) => wave(x, 5, 0.3),
    look: { sky: "#6fd0fb", glow: "#97defd", far: ["hills", "#59bce8"], mid: ["castle", "#ffcf3f"], ground: "#ff5d9e", top: "#ffd23f", thick: 0.2, stripes: "#e8468a", props: ["flag"], sky2: "sun", text: "#0f3350" },
  },
  hill: {
    name: "The long climb", say: "Uphill the whole way.",
    grip: 1.2,
    shape: () => (x) => x * 0.1 + wave(x, 7, 0.18),
    look: { sky: "#ffd86b", glow: "#ffe69b", far: ["peaks", "#f2a65a"], mid: ["hills", "#7cc05c"], ground: "#3f9150", top: "#7ed067", thick: 0.18, props: ["flower", "bush"], sky2: "sun", text: "#4b3205" },
  },
  beach: {
    name: "Windy beach", say: "The wind pushes back.",
    wind: -0.8, grip: 0.9,
    shape: () => (x) => wave(x, 11, 0.42),
    look: { sky: "#8ee0dc", glow: "#b4ece8", far: ["sea", "#2a9fb4"], mid: ["hills", "#f0d08f"], ground: "#eebf6d", top: "#fbe0a3", thick: 0.2, props: ["windsock", "shell"], sky2: "sun", blow: "#ffffff", text: "#0d4048" },
  },
  stairs: {
    name: "Cushion stairs", say: "One step up, then another.",
    grip: 1.1,
    shape: () => (x) => {
      const n = Math.floor(x / 2.4), t = x / 2.4 - n;
      return 0.24 * (n + (t < 0.72 ? 0 : (t - 0.72) / 0.28));
    },
    look: { sky: "#f4c9a8", glow: "#f8dac2", far: ["windows", "#e6ae86"], mid: ["sofa", "#cf8a6a"], ground: "#6a55c9", top: "#9d8cf0", thick: 0.24, stripes: "#5a46b4", props: ["lamp", "ball"], text: "#4a2412" },
  },
  logs: {
    name: "Log jam", say: "Mind the logs.",
    shape: bumps(3.6, 0.42, 0.18, 0.36),
    look: { sky: "#cfeab0", glow: "#dff2c9", far: ["trunks", "#a9d08a"], mid: ["pines", "#5c9d55"], ground: "#8a5a35", top: "#6db04a", thick: 0.16, props: ["mushroom", "bush"], text: "#23401a" },
  },
  slide: {
    name: "The big slide", say: "Downhill. Rolling is allowed.",
    grip: 0.35,
    shape: () => (x) => -x * 0.2 + wave(x, 9, 0.5),
    look: { sky: "#5b46c4", glow: "#7560d8", far: ["peaks", "#4a37a8"], mid: ["hills", "#3c2b92"], ground: "#27c2a0", top: "#7af0d0", thick: 0.18, props: ["crystal", "flag"], sky2: "moon", stars: true, text: "#fff" },
  },
};
const ORDER = ["roofs", "snow", "bouncy", "moon", "logs", "ice", "hill", "slide", "stairs", "beach"];

const made = {};
export const makeWorld = (id) => (made[id] ??= new World({ id, ...PLACES[id] }));

// Days since December 24, 2026 where the player is, so a new place opens at their midnight.
export const dayNumber = (d = new Date()) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 11, 24)) / 86400000);
export const placeFor = (day) => ORDER[mod(day, ORDER.length)];
export const FLAT = new World({ id: "flat", name: "Flat" });
