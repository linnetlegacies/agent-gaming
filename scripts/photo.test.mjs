// A photo of a drawing on paper must come out as a creature with the right legs, and nothing in a photo may break it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import demo from "../public/drawing/demo.js";
import { find, share } from "../public/game/photo.js";
import { buildRig, sort } from "../public/game/rig.js";
import { RUN_SECONDS, Runner } from "../public/game/sim.js";
import { makeWorld } from "../public/game/worlds.js";

let s = 7;
const random = () => ((s = (s * 48271) % 2147483647) / 2147483647);
const W = 270, H = 360;
// Paper in uneven light with grain, and ink where ink(x, y) says so.
function photo(ink, pen = [40, 40, 50]) {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const light = 1 - 0.4 * (x / W) * (y / H), on = ink(x, y);
    [245, 238, 220].forEach((v, c) => { d[i + c] = (on ? pen[c] : v) * light + random() * 10 - 5; });
    d[i + 3] = 255;
  }
  return find(d, W, H);
}
const seg = (x, y, [ax, ay, bx, by]) => { const dx = bx - ax, dy = by - ay, f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - ax - dx * f, y - ay - dy * f); };
const oval = (x, y, cx, cy, rx, ry) => Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);
const legs = [80, 115, 150, 185].map((x) => [x, 198, x - 4, 262]);
const beast = (x, y) => oval(x, y, 132, 160, 74, 42) < 2.2 || legs.some((l) => seg(x, y, l) < 2.2);

const limbs = (got) => sort({ lines: got.lines, eyes: [] }).limbs.length;
assert.equal(limbs(photo(beast)), 4, "four legs");
assert.equal(photo(beast, [200, 50, 40]).lines[0].c, 0, "red pen becomes the nearest colour");
assert.equal(limbs(photo((x, y) => beast(x, y) || x < 12 || y > H - 9)), 4, "the table at the edge isn't part of it");
assert.equal(limbs(photo((x, y) => (y % 30 === 4 && random() > 0.1 ? false : beast(x, y)))), 4, "small gaps in the lines are fine");
assert.equal(limbs(photo((x, y) => oval(x, y, 132, 160, 74, 42) < 42 && Math.hypot((x - 132) / 74, (y - 160) / 42) < 1 || beast(x, y))), 4, "coloured in");
const person = [[135, 130, 135, 215], [90, 160, 135, 150], [135, 150, 180, 160], [135, 215, 105, 290], [135, 215, 165, 290]];
assert.equal(limbs(photo((x, y) => oval(x, y, 135, 95, 34, 34) < 2.2 || person.some((l) => seg(x, y, l) < 2.2))), 4, "a stick person has two arms and two legs");

assert.ok(photo(() => false) === null, "blank paper isn't a creature");
assert.ok(photo((x, y) => Math.abs(y - 180) < 2) === null, "a line isn't a creature");
for (let i = 0; i < 12; i++) {
  const marks = Array.from({ length: 1 + Math.floor(random() * 9) }, () => [random() * W, random() * H, random() * W, random() * H]), thick = 1 + random() * 14;
  const got = photo((x, y) => marks.some((l) => seg(x, y, l) < thick));
  if (got) { assert.ok(got.lines.length <= 24 && got.lines.every((l) => l.p.length >= 4 && l.p.length <= 88 && l.p.every((v) => v >= 0 && v <= 1000)), "fits in a link"); buildRig({ lines: got.lines, eyes: [] }); }
}

// The example on /drawing/ still runs, and every part of its picture belongs to something.
const rig = buildRig(demo.drawing);
assert.ok(new Runner(rig, Float64Array.from(demo.brain), makeWorld("snow")).run(RUN_SECONDS, []) > 25, "make /drawing/demo.js again: its creature no longer runs");
const owner = share(rig, demo.drawing.photo);
assert.deepEqual(owner(500, 480), [0], "the middle is body");
for (const [, bones] of rig.pieces.entries()) { const [, b] = bones.at(-1); assert.ok(owner(rig.ox + rig.x[b] / rig.k, rig.oy + rig.y[b] / rig.k).every((o) => o > 0), "the end of a leg moves with the leg"); }

// The promise on the page: a photo is read here and never sent.
const code = readFileSync(new URL("../public/game/photo.js", import.meta.url), "utf8");
assert.doesNotMatch(code, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|https?:/);
console.log("ok: drawings from paper");
