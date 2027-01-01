// A drawing on paper, photographed, becomes a creature. Everything here runs on the device and the photo is never sent.
//   find()   works out which marks are ink, fills the shape in, and splits it into a body and limbs, as lines rig.js understands.
//   read()   does that for a picture file and cuts the drawing out of its paper.
//   cutOut() cuts the picture at the joints, so the real drawing moves like a paper puppet.
// A creature from paper has drawing.photo = { src, n, x, y, w, h }: the picture, how many lines stand for it, and where it is on the board.
import { PEN, buildRig } from "./rig.js";
import { simplify } from "./link.js";
import { boneFrame } from "./draw.js";

const SIDE = 360; // the longest side when looking for the drawing
const KEEP = 440; // the longest side of the picture that is kept
const SPREAD = 800; // how much of the board it fills

// ------------------------------------------------------------- looking at the picture
// How bright the paper is, place by place, so shadows and yellow lamps don't count as ink.
function paperLevel(rgba, w, h) {
  const cell = Math.max(8, Math.round(Math.max(w, h) / 15));
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
  const grid = [0, 1, 2].map((c) => {
    const g = new Float32Array(gw * gh), all = new Uint32Array(256);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      const bins = new Uint32Array(256);
      let n = 0;
      for (let y = gy * cell; y < Math.min(h, (gy + 1) * cell); y++) for (let x = gx * cell; x < Math.min(w, (gx + 1) * cell); x++) { const v = rgba[(y * w + x) * 4 + c]; bins[v]++; all[v]++; n++; }
      let v = 255;
      for (let left = n * 0.2; v > 0 && (left -= bins[v]) > 0; v--);
      g[gy * gw + gx] = v;
    }
    let top = 255;
    for (let left = w * h * 0.2; top > 0 && (left -= all[top]) > 0; top--);
    // The brightest neighbour, so a coloured-in patch is compared with the paper beside it. A dark table stays dark.
    const wide = g.map((_, i) => {
      const x = i % gw, y = (i - x) / gw;
      let m = top * 0.6;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && x + dx < gw && y + dy >= 0 && y + dy < gh) m = Math.max(m, g[(y + dy) * gw + x + dx]);
      return m;
    });
    return wide.map((_, i) => {
      const x = i % gw, y = (i - x) / gw;
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && x + dx < gw && y + dy >= 0 && y + dy < gh) { s += wide[(y + dy) * gw + x + dx]; n++; }
      return s / n;
    });
  });
  // Positions are fractions of the picture, so the same levels work at any size.
  return (c, fx, fy) => {
    const x = Math.max(0, Math.min(gw - 1, (fx * w) / cell - 0.5)), y = Math.max(0, Math.min(gh - 1, (fy * h) / cell - 0.5));
    const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1), g = grid[c];
    const a = g[y0 * gw + x0] * (1 - x + x0) + g[y0 * gw + x1] * (x - x0), b = g[y1 * gw + x0] * (1 - x + x0) + g[y1 * gw + x1] * (x - x0);
    return Math.max(1, a * (1 - y + y0) + b * (y - y0));
  };
}

// Distance from every pixel to the nearest one where on(i) is true.
function distances(w, h, on) {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = on(i) ? 0 : 1e6;
  const S = Math.SQRT2;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    let v = d[i];
    if (x) v = Math.min(v, d[i - 1] + 1);
    if (y) { v = Math.min(v, d[i - w] + 1); if (x) v = Math.min(v, d[i - w - 1] + S); if (x < w - 1) v = Math.min(v, d[i - w + 1] + S); }
    d[i] = v;
  }
  for (let y = h - 1, i = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) {
    let v = d[i];
    if (x < w - 1) v = Math.min(v, d[i + 1] + 1);
    if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + S); if (x) v = Math.min(v, d[i + w - 1] + S); }
    d[i] = v;
  }
  return d;
}
function around(w, h, i, fn) {
  const x = i % w, y = (i - x) / w;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if ((dx || dy) && x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) fn(i + dy * w + dx, dx && dy ? Math.SQRT2 : 1);
  }
}
// Groups of pixels that touch each other.
function pieces(w, h, on) {
  const id = new Int32Array(w * h).fill(-1), list = [];
  for (let s = 0; s < id.length; s++) {
    if (id[s] >= 0 || !on(s)) continue;
    const at = [s];
    id[s] = list.length;
    for (let k = 0; k < at.length; k++) around(w, h, at[k], (j) => { if (id[j] < 0 && on(j)) { id[j] = list.length; at.push(j); } });
    list.push(at);
  }
  return { id, list };
}
function bounds(w, at) {
  let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
  for (const i of at) { const x = i % w, y = (i - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1, side: Math.max(x1 - x0, y1 - y0) + 1 };
}
// Shortest ways from some pixels to all others in a region. Slow pixels are ones near the edge, so paths keep to the middle.
function walk(w, h, from, on, slow) {
  const cost = new Map(), back = new Map(), buckets = [];
  const add = (i, c, b) => { if (c < (cost.get(i) ?? Infinity)) { cost.set(i, c); back.set(i, b); (buckets[Math.floor(c)] ??= []).push(i); } };
  for (const i of from) add(i, 0, -1);
  for (let c = 0; c < buckets.length; c++) for (let k = 0; k < (buckets[c]?.length ?? 0); k++) {
    const i = buckets[c][k], mine = cost.get(i);
    if (Math.floor(mine) !== c) continue;
    around(w, h, i, (j, step) => { if (on(j)) add(j, mine + step * (slow ? slow(j) : 1), i); });
  }
  const far = () => { let best = -1, d = -1; for (const [i, c] of cost) if (c > d) { d = c; best = i; } return [best, d]; };
  const path = (i) => { const out = []; for (; i !== -1 && i !== undefined; i = back.get(i)) out.push(i); return out.reverse(); };
  return { cost, far, path };
}
// The edge of a solid shape, as pixels in order.
function edge(w, h, on, start) {
  const AROUND = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const sx = start % w, sy = (start - sx) / w, out = [];
  const is = (x, y) => x >= 0 && y >= 0 && x < w && y < h && on(y * w + x);
  let x = sx, y = sy, dir = 6;
  for (let n = 0; n < 8 * (w + h); n++) {
    out.push([x, y]);
    let k = 0;
    for (; k < 8; k++) { const [dx, dy] = AROUND[(dir + 6 + k) % 8]; if (is(x + dx, y + dy)) { dir = (dir + 6 + k) % 8; x += dx; y += dy; break; } }
    if (k === 8 || (x === sx && y === sy)) break;
  }
  return out;
}

const INK_RGB = [[255, 90, 54], [255, 180, 0], [47, 191, 113], [31, 143, 255], [139, 92, 246], [255, 111, 181], [35, 38, 58]];
function inkOf([r, g, b]) {
  const top = Math.max(r, g, b), low = Math.min(r, g, b);
  if (top - low < 46) return 6;
  const hue = (p) => { const m = Math.max(...p), l = m - Math.min(...p) || 1; return ((m === p[0] ? (p[1] - p[2]) / l + 6 : m === p[1] ? (p[2] - p[0]) / l + 2 : (p[0] - p[1]) / l + 4) % 6) * 60; };
  const mine = hue([r, g, b]);
  let best = 0, far = 999;
  for (let i = 0; i < 6; i++) { let d = Math.abs(hue(INK_RGB[i]) - mine); d = Math.min(d, 360 - d); if (d < far) { far = d; best = i; } }
  return best;
}

// Finds the drawing in a picture. Returns null if nothing in it has a body, otherwise
//   lines: the body and limbs on the 1000 by 1000 board, solid: which pixels are the drawing, box: where it is,
//   toBoard: pixels to board, level: how bright the paper is.
export function find(rgba, w, h) {
  const level = paperLevel(rgba, w, h), size = w * h;
  const ink = new Float32Array(size), tone = new Float32Array(size * 3);
  for (let i = 0; i < size; i++) {
    const fx = ((i % w) + 0.5) / w, fy = (Math.floor(i / w) + 0.5) / h;
    let least = 1;
    for (let c = 0; c < 3; c++) { const t = Math.min(1, rgba[i * 4 + c] / level(c, fx, fy)); tone[i * 3 + c] = t; if (t < least) least = t; }
    ink[i] = 1 - least;
  }
  const strong = Float32Array.from(ink).sort()[Math.floor(size * 0.985)];
  const limit = Math.max(0.11, Math.min(0.3, strong * 0.42));
  let on = new Uint8Array(size);
  for (let i = 0; i < size; i++) on[i] = ink[i] > limit ? 1 : 0;
  // A strip of table or shadow along one side.
  const strip = (long, deepest, at) => {
    let cut = 0;
    for (let d = 0; d < deepest; d++) { let n = 0; for (let k = 0; k < long; k++) n += on[at(d, k)]; if (n > long * 0.6) cut = d + 3; }
    for (let d = 0; d < cut; d++) for (let k = 0; k < long; k++) on[at(d, k)] = 0;
  };
  strip(h, w * 0.14, (d, k) => k * w + d);
  strip(h, w * 0.14, (d, k) => k * w + w - 1 - d);
  strip(w, h * 0.14, (d, k) => d * w + k);
  strip(w, h * 0.14, (d, k) => (h - 1 - d) * w + k);
  // Dust, the table around the paper, and lines printed right across it aren't the drawing.
  // A drawing may touch the edge of the picture too, but it also reaches the middle and isn't flat.
  for (const at of pieces(w, h, (i) => on[i]).list) {
    let touch = 0, middle = false;
    for (const i of at) {
      const x = i % w, y = (i - x) / w;
      if (x < 2 || x > w - 3 || y < 2 || y > h - 3) touch++;
      if (x > w * 0.25 && x < w * 0.75 && y > h * 0.25 && y < h * 0.75) middle = true;
    }
    const b = bounds(w, at), flat = Math.min(b.x1 - b.x0, b.y1 - b.y0) < Math.max(w, h) * 0.05;
    if (at.length < 10 || (touch && (!middle || flat || touch > (w + h) * 0.6))) for (const i of at) on[i] = 0;
  }

  // Close small gaps in the lines and fill the inside. Everything in the picture, biggest first.
  const fill = (gap) => {
    const near = distances(w, h, (i) => on[i]);
    const open = new Uint8Array(size), todo = [];
    const go = (i) => { if (!open[i] && near[i] > gap) { open[i] = 1; todo.push(i); } };
    for (let x = 0; x < w; x++) { go(x); go((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { go(y * w); go(y * w + w - 1); }
    while (todo.length) { const i = todo.pop(), x = i % w; if (x) go(i - 1); if (x < w - 1) go(i + 1); if (i >= w) go(i - w); if (i < size - w) go(i + w); }
    const out = distances(w, h, (i) => open[i]);
    return pieces(w, h, (i) => on[i] || out[i] > gap + 0.5).list.sort((a, b) => b.length - a.length);
  };
  const depth = (at) => { const mine = new Set(at), d = distances(w, h, (i) => !mine.has(i)); return { d, most: at.reduce((a, i) => Math.max(a, d[i]), 0) }; };
  let shape = [];
  for (let again = 0; again < 4; again++) {
    // The biggest, unless something nearly as big is closer to the middle.
    const weight = (at) => { const b = bounds(w, at); return at.length * (1.4 - Math.hypot((b.x0 + b.x1) / 2 / w - 0.5, (b.y0 + b.y1) / 2 / h - 0.5) * 1.6); };
    const list = fill(1.2).slice(0, 30).map((at) => [weight(at), at]).sort((a, b) => b[0] - a[0]).map((o) => o[1]);
    shape = list[0] ?? [];
    // One huge shape is the edge of the sheet, with the drawing inside it.
    if (shape.length > size * 0.72) {
      const mine = new Set(shape);
      const marks = pieces(w, h, (i) => on[i]).list.filter((at) => mine.has(at[0])).sort((a, b) => bounds(w, b).side - bounds(w, a).side);
      if (marks.length > 1) { for (const i of marks[0]) on[i] = 0; continue; }
    }
    // A head or a leg drawn a little apart from the rest is joined on with a short line.
    const side = bounds(w, shape).side, to = distances(w, h, ((s) => (i) => s.has(i))(new Set(shape)));
    let joined = false;
    for (const at of list.slice(1, 12)) {
      if (at.length < shape.length * 0.01 || bounds(w, at).side < side * 0.1) continue;
      const a = at.reduce((m, i) => (to[i] < to[m] ? i : m));
      if (to[a] > side * 0.1) continue;
      let x = a % w, y = Math.floor(a / w);
      for (let n = 0; n < side && to[y * w + x] > 0; n++) {
        let next = y * w + x;
        on[next] = 1;
        if (x) on[next - 1] = 1;
        if (y) on[next - w] = 1;
        around(w, h, next, (j) => { if (to[j] < to[next]) next = j; });
        if (next === y * w + x) break;
        x = next % w; y = Math.floor(next / w);
      }
      joined = true;
    }
    if (!joined) break;
  }
  // The outline doesn't quite close? Look for the smallest gap to bridge that gives it a real inside, and take only that inside.
  if (shape.length >= 60) {
    const side = bounds(w, shape).side, now = depth(shape).most, mine = new Set(shape);
    const tries = [4, 7, 11, 16].filter((g) => g < side * 0.09).map((g) => fill(g).find((at) => at.some((i) => mine.has(i)))).filter(Boolean).map((at) => ({ at, ...depth(at) }));
    const best = Math.max(now, ...tries.map((t) => t.most));
    if (now < side * 0.1 && now < best * 0.6) {
      const t = tries.find((o) => o.most >= best * 0.6), core = distances(w, h, (i) => t.d[i] > t.most * 0.5);
      shape = [...new Set([...shape, ...t.at.filter((i) => core[i] <= t.most * 0.5 + 1)])];
    }
  }
  if (shape.length < 60) return null;
  const box = bounds(w, shape), u = SPREAD / box.side; // u: board units in a pixel
  if (box.side < Math.max(w, h) * 0.12) return null; // a speck
  const solid = new Uint8Array(size);
  for (const i of shape) solid[i] = 1;

  // The body is the thick part. What is left after rubbing that out is limbs.
  const deep = distances(w, h, (i) => !solid[i]);
  // Right at the edge of the picture counts as the edge of the shape.
  for (const i of shape) { const x = i % w, y = (i - x) / w; deep[i] = Math.min(deep[i], x + 1, w - x, y + 1, h - y); }
  const most = shape.reduce((a, i) => Math.max(a, deep[i]), 0);
  if (most * u < 34) return null;
  const r = Math.max(most * 0.5, 22 / u);
  const thick = pieces(w, h, (i) => deep[i] > r).list.map((at) => {
    const core = new Uint8Array(size);
    for (const i of at) core[i] = 1;
    const d = distances(w, h, (i) => core[i]);
    return { d, at: shape.filter((i) => d[i] <= r + 0.7) };
  }).sort((a, b) => b.at.length - a.at.length);
  const body = new Uint8Array(size);
  for (const i of thick[0].at) body[i] = 1;
  // A head, or the next part of a caterpillar, joins the body together with the neck between them.
  let big = thick.slice(1, 6).filter((t) => t.at.length > thick[0].at.length * 0.2);
  for (let again = true; again; ) {
    again = false;
    for (const t of big) {
      const toBody = distances(w, h, (i) => body[i]), toThis = distances(w, h, ((s) => (i) => s.has(i))(new Set(t.at)));
      let least = Infinity;
      for (const i of shape) least = Math.min(least, toBody[i] + toThis[i]);
      if (least * u > 260) continue;
      const neck = new Set(shape.filter((i) => toBody[i] + toThis[i] <= least + r * 0.5));
      // The neck has to be drawn. Two parts with only air between them aren't joined.
      const way = walk(w, h, [t.at[0]], (i) => neck.has(i) || body[i] || toThis[i] === 0);
      if (!way.cost.has(thick[0].at[0])) continue;
      for (const i of neck) body[i] = 1;
      for (const i of t.at) body[i] = 1;
      big = big.filter((o) => o !== t);
      again = true;
      break;
    }
  }
  let away = distances(w, h, (i) => body[i]);
  const parts = [];
  for (const at of pieces(w, h, (i) => solid[i] && !body[i]).list) {
    if (at.reduce((a, i) => Math.max(a, away[i]), 0) * u < 62) { for (const i of at) body[i] = 1; continue; } // a bump, not a limb
    parts.push(at);
  }
  const whole = pieces(w, h, (i) => body[i]);
  const trunk = whole.list.sort((a, b) => b.length - a.length)[0];
  away = distances(w, h, ((s) => (i) => s.has(i))(new Set(trunk)));

  const X = (x) => 500 + (x - (box.x0 + box.x1) / 2) * u, Y = (y) => 500 + (y - (box.y0 + box.y1) / 2) * u;
  const colour = (at) => {
    const s = [0, 0, 0];
    let n = 0;
    for (const i of at) if (on[i] && ink[i] > limit) { const k = ink[i] * ink[i]; n += k; for (let c = 0; c < 3; c++) s[c] += tone[i * 3 + c] * 255 * k; }
    return n ? inkOf(s.map((v) => v / n)) : 6;
  };
  const asLine = (path, c) => {
    // Pixels make a staircase, so each point is the middle of its neighbours.
    const p = [];
    for (let k = 0; k < path.length; k++) {
      const reach = Math.min(3, k, path.length - 1 - k);
      let x = 0, y = 0;
      for (let j = -reach; j <= reach; j++) { const i = path[k + j]; x += i % w; y += Math.floor(i / w); }
      p.push(X(x / (reach * 2 + 1)), Y(y / (reach * 2 + 1)));
    }
    return { c, p: simplify(p, 6) };
  };
  const length = (path) => path.length * 1.15 * u;

  const ring = edge(w, h, ((s) => (i) => s.has(i))(new Set(trunk)), trunk.reduce((a, i) => Math.min(a, i), Infinity));
  const outline = ring.map(([x, y]) => [X(x), Y(y)]).flat();
  const lines = [{ c: colour(trunk), p: simplify([...outline, outline[0], outline[1]], 6) }];

  const limbs = [];
  for (const at of parts) {
    const mine = new Set(at), is = (i) => mine.has(i);
    // Legs whose feet touch are still two legs: each pixel belongs to the place on the body it is nearest to.
    const roots = at.filter((i) => away[i] < 2.2);
    if (!roots.length) continue;
    const touching = new Set(roots);
    const clumps = pieces(w, h, (i) => touching.has(i)).list.filter((c) => c.length > 1 || roots.length < 3);
    const ways = clumps.map((c) => walk(w, h, c, is));
    clumps.forEach((clump, k) => {
      const own = at.filter((i) => ways.every((o, j) => j === k || (ways[k].cost.get(i) ?? 1e9) < (o.cost.get(i) ?? 1e9)));
      if (!own.length) return;
      const has = ((s) => (i) => s.has(i))(new Set(own));
      const mx = clump.reduce((a, i) => a + (i % w), 0) / clump.length, my = clump.reduce((a, i) => a + Math.floor(i / w), 0) / clump.length;
      const root = clump.reduce((a, i) => (Math.hypot((i % w) - mx, Math.floor(i / w) - my) < Math.hypot((a % w) - mx, Math.floor(a / w) - my) ? i : a));
      if (!has(root)) return;
      const slow = (i) => 1 + 7 / deep[i];
      const way = walk(w, h, [root], has, slow);
      const main = way.path(walk(w, h, [root], has).far()[0]);
      if (length(main) < 78) return;
      // Stick people: a back with arms and legs on it. Each one that is long enough becomes its own line.
      const tree = [main], spots = [];
      while (tree.length < 6) {
        const all = new Set(tree.flat());
        const off = walk(w, h, all, has);
        const [tip, d] = off.far();
        if (d * u < Math.max(95, length(main) * 0.2)) break;
        const twig = walk(w, h, all, has, slow).path(tip);
        if (twig.length < 2) break;
        const on0 = main.indexOf(twig[0]);
        tree.push(twig);
        if (on0 >= 0) spots.push(on0);
      }
      const c = colour(own), last = Math.max(0, ...spots);
      if (spots.length && length(main.slice(last)) > 85 && length(main.slice(0, last)) > 40) limbs.push(main.slice(0, last + 1), main.slice(last));
      else limbs.push(main);
      for (const twig of tree.slice(1)) limbs.push(twig);
      for (const l of limbs) l.c ??= c;
    });
  }
  limbs.sort((a, b) => b.length - a.length);
  for (const l of limbs.slice(0, 14)) lines.push(asLine(l, l.c));
  return { lines, solid, box, u, level, x: X(box.x0 - 0.5), y: Y(box.y0 - 0.5) };
}

// ------------------------------------------------------------- pictures, in a browser
const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const loaded = new Map();
export function load(photo) {
  if (!photo || !/^data:image\/(png|webp);base64,/.test(photo.src)) return Promise.resolve();
  if (loaded.has(photo.src)) return Promise.resolve(loaded.get(photo.src));
  const img = new Image();
  img.src = photo.src;
  return img.decode().then(() => { loaded.set(photo.src, img); return img; }, () => {});
}
export const pictureOf = (photo) => photo && loaded.get(photo.src);

// A picture file in, a drawing out. Null if there is no creature in it.
export async function read(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url;
    await img.decode();
    let part = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    const look = (longest) => {
      const k = longest / Math.max(part.w, part.h), c = canvasOf(part.w * k, part.h * k), x = c.getContext("2d", { willReadFrequently: true });
      x.fillStyle = "#fff";
      x.fillRect(0, 0, c.width, c.height);
      x.imageSmoothingQuality = "high";
      x.drawImage(img, part.x, part.y, part.w, part.h, 0, 0, c.width, c.height);
      return { c, x, data: x.getImageData(0, 0, c.width, c.height) };
    };
    let small = look(SIDE), got = find(small.data.data, small.c.width, small.c.height);
    if (!got) return null;
    // A small drawing on a big sheet: look again, closer.
    if (got.box.side < SIDE * 0.72) {
      const k = part.w / small.c.width, { x0, y0, x1, y1, side } = got.box, room = side * 0.14 + 4, before = part;
      const left = Math.max(0, x0 - room) * k, top = Math.max(0, y0 - room) * k;
      part = { x: left, y: top, w: Math.min(before.w, (x1 + 1 + room) * k) - left, h: Math.min(before.h, (y1 + 1 + room) * k) - top };
      const near = look(SIDE), better = find(near.data.data, near.c.width, near.c.height);
      // Only if it still sees the same thing.
      if (better && better.box.side > SIDE * 0.5 && better.lines.length >= got.lines.length - 1) { small = near; got = better; } else part = before;
    }
    const { box, level, solid, u } = got, sw = small.c.width, sh = small.c.height;
    const bw = box.x1 - box.x0 + 1, bh = box.y1 - box.y0 + 1, grow = KEEP / box.side;
    // The shape to cut along, a little soft at the edge.
    const mask = canvasOf(sw, sh), m = mask.getContext("2d"), bits = m.createImageData(sw, sh);
    for (let i = 0; i < solid.length; i++) bits.data[i * 4 + 3] = solid[i] ? 255 : 0;
    m.putImageData(bits, 0, 0);
    const cut = canvasOf(bw * grow, bh * grow), x = cut.getContext("2d", { willReadFrequently: true });
    const fx = part.w / sw, fy = part.h / sh;
    x.imageSmoothingQuality = "high";
    x.drawImage(img, part.x + box.x0 * fx, part.y + box.y0 * fy, bw * fx, bh * fy, 0, 0, cut.width, cut.height);
    const px = x.getImageData(0, 0, cut.width, cut.height), d = px.data;
    // Make the paper white, whatever the light was like.
    for (let yy = 0, i = 0; yy < cut.height; yy++) for (let xx = 0; xx < cut.width; xx++, i += 4) {
      const ax = (box.x0 + (xx + 0.5) / grow) / sw, ay = (box.y0 + (yy + 0.5) / grow) / sh;
      for (let c = 0; c < 3; c++) { const t = d[i + c] / level(c, ax, ay); d[i + c] = Math.max(0, Math.min(255, (t > 0.9 ? 1 : t * 1.11) * 255)); }
    }
    x.putImageData(px, 0, 0);
    x.globalCompositeOperation = "destination-in";
    x.drawImage(mask, box.x0, box.y0, bw, bh, 0, 0, cut.width, cut.height);
    let src = cut.toDataURL("image/webp", 0.82);
    if (!src.startsWith("data:image/webp")) src = cut.toDataURL("image/png");
    const photo = { src, n: got.lines.length, x: got.x, y: got.y, w: bw * u, h: bh * u };
    await load(photo);
    const drawing = { lines: got.lines, eyes: [], photo };
    return buildRig(drawing) ? drawing : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Which bones each spot of the picture belongs to: 0 is the body, then one for each bone in the order of buildSkin.
// Spots near a joint belong to both sides of it, so no gap opens when it bends.
export function share(rig, photo) {
  const { body, welds } = rig.parts, W = (i) => rig.ox + rig.x[i] / rig.k, H = (i) => rig.oy + rig.y[i] / rig.k;
  const bones = [];
  rig.pieces.forEach((mine, limb) => mine.forEach(([a, b], n) => bones.push({ limb, n, last: n === mine.length - 1, ax: W(a), ay: H(a), bx: W(b), by: H(b), real: rig.parts.limbs[limb].line.i < photo.n })));
  const toLine = (x, y, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-9)));
    return Math.hypot(x - ax - dx * f, y - ay - dy * f);
  };
  const hulls = [body, ...welds].map((l) => l.pts);
  const shut = [body, ...welds].map((l) => l.closed);
  const toBody = (x, y) => {
    let d = Infinity;
    for (let s = 0; s < hulls.length; s++) {
      const p = hulls[s];
      let inn = false;
      for (let i = shut[s] ? 0 : 1, j = shut[s] ? p.length - 1 : 0; i < p.length; j = i++) {
        d = Math.min(d, toLine(x, y, p[j][0], p[j][1], p[i][0], p[i][1]));
        if (shut[s] && p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) inn = !inn;
      }
      if (inn) return 0;
    }
    return d;
  };
  return (x, y) => {
    const db = toBody(x, y);
    let best = -1, dl = Infinity;
    bones.forEach((b, i) => { if (b.real) { const d = toLine(x, y, b.ax, b.ay, b.bx, b.by); if (d < dl) { dl = d; best = i; } } });
    const out = [];
    const isBody = best < 0 || db < PEN * 0.35 || db < dl * 0.4 || (db < dl && dl > 70);
    if (isBody) out.push(0); else out.push(best + 1);
    const R = 34;
    bones.forEach((b, i) => {
      if (!b.real || i === best && !isBody) return;
      const near = Math.hypot(x - b.ax, y - b.ay) < R || (!b.last && Math.hypot(x - b.bx, y - b.by) < R);
      if (near && (isBody ? b.n === 0 : b.limb === bones[best].limb)) out.push(i + 1);
    });
    return out;
  };
}

const puppets = new WeakMap();
// The picture, cut at the joints. Returns null until the picture has loaded.
export function cutOut(drawing, rig) {
  const img = pictureOf(drawing.photo);
  if (!img) return null;
  if (puppets.has(drawing)) return puppets.get(drawing);
  const { x: px, y: py, w: pw, h: ph } = drawing.photo, { k, ox, oy } = rig;
  const all = canvasOf(img.naturalWidth, img.naturalHeight), ax = all.getContext("2d", { willReadFrequently: true });
  ax.drawImage(img, 0, 0);
  const W = all.width, H = all.height, from = ax.getImageData(0, 0, W, H).data, unit = pw / W;
  const count = 1 + rig.joints, piles = Array.from({ length: count }, () => []);
  const owners = share(rig, drawing.photo), GRAIN = 3; // decided for blocks of 3 by 3 pixels, which is quick and can't be seen
  for (let y = 0; y < H; y += GRAIN) for (let x = 0; x < W; x += GRAIN) {
    let any = false;
    for (let b = 0; b < GRAIN && !any; b++) for (let a = 0; a < GRAIN; a++) if (x + a < W && y + b < H && from[((y + b) * W + x + a) * 4 + 3] > 8) { any = true; break; }
    if (any) for (const o of owners(px + (x + 1.5) * unit, py + (y + 1.5) * (ph / H))) piles[o].push(x, y);
  }
  const frames = [{ x: rig.cx, y: rig.cy, c: 1, s: 0 }];
  for (let j = 0; j < rig.joints; j++) frames.push(boneFrame(rig.x, rig.y, rig.ja[j], rig.jb[j]));
  const rim = Math.ceil((0.0425 / k) / unit);
  const bits = piles.map((spots, f) => {
    if (!spots.length) return null;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let i = 0; i < spots.length; i += 2) { x0 = Math.min(x0, spots[i]); x1 = Math.max(x1, spots[i] + GRAIN); y0 = Math.min(y0, spots[i + 1]); y1 = Math.max(y1, spots[i + 1] + GRAIN); }
    const c = canvasOf(x1 - x0 + rim * 2, y1 - y0 + rim * 2), q = c.getContext("2d");
    for (let i = 0; i < spots.length; i += 2) q.drawImage(all, spots[i], spots[i + 1], GRAIN, GRAIN, spots[i] - x0 + rim, spots[i + 1] - y0 + rim, GRAIN, GRAIN);
    // The white paper edge.
    const back = canvasOf(c.width, c.height), e = back.getContext("2d");
    for (let a = 0; a < 16; a++) e.drawImage(c, Math.cos(a * Math.PI / 8) * rim, Math.sin(a * Math.PI / 8) * rim);
    e.globalCompositeOperation = "source-in";
    e.fillStyle = "#fff";
    e.fillRect(0, 0, c.width, c.height);
    const s = unit * k;
    return { f, c, back, s, x: (px + (x0 - rim) * unit - ox) * k, y: (py + (y0 - rim) * unit - oy) * k, home: frames[f] };
  }).filter(Boolean);
  bits.sort((a, b) => b.f - a.f); // limbs first, then the body in front of where they turn
  const paint = (ctx, now, run, which) => {
    for (const b of bits) {
      const to = now[b.f];
      ctx.save();
      ctx.transform(to.c, to.s, -to.s, to.c, to.x, to.y);
      if (b.f === 0 && run.rig.squish) ctx.transform(1 / run.tall, 0, -run.lean, run.tall, 0, 0);
      ctx.transform(b.home.c, -b.home.s, b.home.s, b.home.c, 0, 0);
      ctx.translate(b.x - b.home.x, b.y - b.home.y);
      ctx.scale(b.s, b.s);
      ctx.drawImage(b[which], 0, 0);
      ctx.restore();
    }
  };
  puppets.set(drawing, paint);
  return paint;
}
